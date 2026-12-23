/**
 * Google Apps Script behind the POS. This file is the source copy: after changing it,
 * paste it into the sheet's Extensions > Apps Script editor, then use
 * Deploy > Manage deployments > Edit > New version, so the web app URL stays the same.
 *
 * Helper messages are emailed to the address in the script property MESSAGE_EMAIL
 * (Project Settings > Script properties). Changing expenses and items needs the code in the
 * script property OWNER_CODE. This file is public, so never write either of them here.
 */
/**
12-22-26:
- overwrite/duplicate
- message inbox
- history view

12-23-26
- inventory edit
- owner code for edits
 */
const SHEET_NAMES = {
  inventory: 'inventory',
  inventoryChanges: 'inventory_changes',
  itemPhotos: 'item_photos',
  orders: 'orders',
  dailySummary: 'daily_summary',
  expense: 'expense',
  expenseChanges: 'expense_changes',
  monthly: 'monthly_raw',
};

const SUMMARY_FIELDS = [
  'orders_count',
  'revenue',
  'cash_amount',
  'line_amount',
  'jko_amount',
  'card_amount',
];

// Anyone can reach the web app URL, so this caps how much mail it can send.
const MAX_MESSAGES_PER_DAY = 20;
const MAX_SUBJECT_LENGTH = 100;
const MAX_MESSAGE_LENGTH = 2000;

// The script cannot tell devices apart, so a lock applies to everyone.
const MAX_WRONG_CODES = 5;
const CODE_LOCK_MS = 60 * 60 * 1000;

const MAX_ITEM_NAME_LENGTH = 50;
// A cell holds at most 50,000 characters.
const MAX_PHOTO_LENGTH = 50000;

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'inventory';

  if (action === 'inventory') return jsonResponse(getInventory());
  if (action === 'orders') return jsonResponse(getOrders());
  if (action === 'daily_summary') return jsonResponse(getDailySummary());
  if (action === 'expense') return jsonResponse(getExpenses());
  if (action === 'monthly') return jsonResponse(getMonthly());

  return jsonResponse({ error: 'Unknown action' });
}

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};

    const action = body.action;

    if (action === 'logOrder') return jsonResponse({ ok: true, result: logOrder(body) });
    if (action === 'closeDay') return jsonResponse({ ok: true, result: closeDay(body) });
    if (action === 'logExpense') return jsonResponse({ ok: true, result: logExpense(body) });
    if (action === 'checkOwnerCode') return jsonResponse({ ok: true, result: checkOwnerCode(body) });
    if (action === 'changeExpense') {
      requireOwnerCode_(body);
      return jsonResponse({ ok: true, result: changeExpense(body) });
    }
    if (action === 'saveItem') {
      requireOwnerCode_(body);
      return jsonResponse({ ok: true, result: saveItem(body) });
    }
    if (action === 'sendMessage') return jsonResponse({ ok: true, result: sendMessage(body) });

    // Devices still showing the old page. It clears its orders whatever the answer, so
    // this has to keep saving: today's date, replacing any earlier log, as before.
    if (action === 'logDailySummary') {
      const today = formatDate_(new Date(), 'yyyy-MM-dd');
      const result = closeDay(Object.assign({}, body, { date: today, mode: 'overwrite' }));
      return jsonResponse({ ok: true, result });
    }

    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: String(err) });
  }
}

/** Answers 'ok', 'wrong', 'locked' after too many wrong codes, or 'not_set'. */
function checkOwnerCode(body) {
  const code = String(body.code || '').trim();

  // Locked so that guesses sent at the same time are all counted.
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const properties = PropertiesService.getScriptProperties();
    const expected = String(properties.getProperty('OWNER_CODE') || '').trim();
    if (!expected) return { status: 'not_set' };

    const attempts = safeParseJson_(properties.getProperty('wrongCodes'), { count: 0, lockedUntil: 0 });
    if (Date.now() < attempts.lockedUntil) return { status: 'locked' };

    if (code === expected) {
      if (attempts.count > 0) properties.deleteProperty('wrongCodes');
      return { status: 'ok' };
    }

    const count = attempts.count + 1;
    const locked = count >= MAX_WRONG_CODES;
    properties.setProperty('wrongCodes', JSON.stringify(
      locked ? { count: 0, lockedUntil: Date.now() + CODE_LOCK_MS } : { count, lockedUntil: 0 }
    ));
    return { status: locked ? 'locked' : 'wrong' };
  } finally {
    lock.releaseLock();
  }
}

/** Throws, because an app from before this check takes any other answer as saved. */
function requireOwnerCode_(body) {
  const { status } = checkOwnerCode(body);
  if (status !== 'ok') throw new Error(`Owner code ${status}`);
}

function getInventory() {
  const photos = getItemPhotos_();
  return readRows_(SHEET_NAMES.inventory).map(row => {
    const item = toItem_(row);
    return Object.assign(item, { image_url: photos[item.item_id] || item.image_url });
  });
}

function toItem_(row) {
  return {
    item_id: String(row.item_id || '').trim(),
    item_name: String(row.item_name || '').trim(),
    category: String(row.category || '').trim(),
    price: Number(row.price || 0),
    active: Number(row.active || 0),
    image_url: String(row.image_url || '').trim(),
  };
}

/** Photos taken in the app, by item id. They replace the image_url of the inventory tab. */
function getItemPhotos_() {
  const photos = {};
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.itemPhotos)) return photos;

  readRows_(SHEET_NAMES.itemPhotos).forEach(row => { photos[row.item_id] = row.photo; });
  return photos;
}

/**
 * Changes one item, or adds one when original is null. An item keeps its id, because past
 * orders refer to it. Nothing is written if the item no longer matches what the person was
 * looking at. The old values are first copied to the inventory_changes tab, because anyone
 * can reach the web app URL.
 */
function saveItem(body) {
  const itemId = String(body.itemId || '');
  const original = body.original || null;
  const given = body.updated || {};
  const photo = body.photo ? String(body.photo) : '';
  const updated = {
    item_name: String(given.item_name || '').trim(),
    price: Number(given.price),
    active: Number(given.active) === 1 ? 1 : 0,
  };

  if (!itemId || (!original && !/^[dfm]-[a-z0-9-]{1,60}$/.test(itemId))) throw new Error('Invalid item id');
  // A name starting with = would run as a formula.
  if (!updated.item_name || updated.item_name.length > MAX_ITEM_NAME_LENGTH || updated.item_name[0] === '=') {
    throw new Error('Invalid item name');
  }
  // The price of 其他 is typed for each order, so its own price is 0.
  if (!(updated.price > 0 || (updated.price === 0 && itemId.endsWith('-other')))) {
    throw new Error('Invalid item price');
  }
  if (photo && (photo.length > MAX_PHOTO_LENGTH || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo))) {
    throw new Error('Invalid item photo');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sheet = getSheet_(SHEET_NAMES.inventory);
    const values = sheet.getDataRange().getValues();
    const headers = normalizeHeaders_(values[0]);
    const items = values.slice(1).map(row => toItem_(rowToObject_(headers, row)));
    const index = items.findIndex(item => item.item_id === itemId);
    const current = index < 0 ? null : items[index];
    const matches = other => ['item_name', 'price', 'active'].every(field => current[field] === other[field]);

    // It already matches when the same change is sent again after a lost reply.
    if (current ? !matches(updated) && !(original && matches(original)) : original) {
      return { status: 'changed' };
    }

    if (photo) saveItemPhoto_(itemId, photo);

    if (!current || !matches(updated) || photo) {
      const old = current || { item_name: '', price: '', active: '' };
      const changes = getOrCreateSheet_(SHEET_NAMES.inventoryChanges, [
        'changed_at', 'item_id', 'change',
        'old_name', 'old_price', 'old_active',
        'new_name', 'new_price', 'new_active', 'new_photo',
      ]);
      changes.appendRow([
        formatDate_(new Date(), 'yyyy-MM-dd HH:mm:ss'), itemId, current ? 'edit' : 'add',
        old.item_name, old.price, old.active,
        updated.item_name, updated.price, updated.active, photo ? 'yes' : '',
      ]);
    }

    let rowNumber = index + 2;
    if (!current) {
      const added = Object.assign({ item_id: itemId, category: itemId[0] }, updated);
      sheet.appendRow(headers.map(header => (header in added ? added[header] : '')));
      rowNumber = sheet.getLastRow();
    }
    ['item_name', 'price', 'active'].forEach(field => {
      if (current && current[field] === updated[field]) return;
      const cell = sheet.getRange(rowNumber, headers.indexOf(field) + 1);
      // Otherwise a name such as 1-2 would become a date.
      if (field === 'item_name') cell.setNumberFormat('@');
      cell.setValue(updated[field]);
    });

    SpreadsheetApp.flush();
    return { status: 'saved' };
  } finally {
    lock.releaseLock();
  }
}

function saveItemPhoto_(itemId, photo) {
  const sheet = getOrCreateSheet_(SHEET_NAMES.itemPhotos, ['item_id', 'photo']);
  const index = sheet.getDataRange().getValues().findIndex(row => row[0] === itemId);

  if (index > 0) sheet.getRange(index + 1, 2).setValue(photo);
  else sheet.appendRow([itemId, photo]);
}

function getOrCreateSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const existing = ss.getSheetByName(name);
  if (existing) return existing;

  const sheet = ss.insertSheet(name, ss.getSheets().length);
  sheet.appendRow(headers);
  return sheet;
}

function getOrders() {
  return readRows_(SHEET_NAMES.orders).map(order => ({
    order_id: String(order.order_id || '').trim(),
    date: toDateKey_(order.date),
    time: String(order.time || '').trim(),
    items: safeParseJson_(order.items, []),
    total: Number(order.total || 0),
    payment_methods: safeParseJson_(order.payment_methods, []),
  }));
}

function getDailySummary() {
  return readRows_(SHEET_NAMES.dailySummary).map(toDailyLog_);
}

function getExpenses() {
  const values = getSheet_(SHEET_NAMES.expense).getDataRange().getValues();
  const headers = normalizeHeaders_(values[0]);

  return values.slice(1)
    .map((row, index) => Object.assign(toExpense_(rowToObject_(headers, row)), { row: index + 2 }))
    .filter(expense => expense.date || expense.amount || expense.item);
}

function toExpense_(row) {
  return {
    date: toDateKey_(row.date),
    amount: Number(row.amount || 0),
    item: String(row.item || '').trim(),
  };
}

/** Income and expenses for each month. The tab goes back further than the daily logs. */
function getMonthly() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.monthly)) return [];

  return readRows_(SHEET_NAMES.monthly)
    .map(row => ({
      month: row.date instanceof Date
        ? formatDate_(row.date, 'yyyy-MM')
        : String(row.date || '').trim().replace('/', '-'),
      income: Number(row.income || 0),
      expense: Number(row.expense || 0),
    }))
    .filter(row => /^\d{4}-\d{2}$/.test(row.month));
}

/** A refund arrives as the same order with a negative total and negative payments. */
function logOrder(body) {
  const sheet = getSheet_(SHEET_NAMES.orders);
  const order = body.order || {};
  const now = new Date();

  const row = [
    String(order.id || order.orderId || '').trim(),
    isDateKey_(body.date) ? body.date : formatDate_(now, 'yyyy-MM-dd'),
    JSON.stringify(order.items || []),
    Number(order.cafeTotal || order.orderTotal || order.total || 0),
    JSON.stringify(
      normalizePaymentMethods_(
        order.paymentSplits || order.payment_methods || order.payments || []
      )
    ),
    formatDate_(now, 'h:mm:ss a'),
  ];

  sheet.appendRow(row);
  return row;
}

function logExpense(body) {
  const sheet = getSheet_(SHEET_NAMES.expense);

  const date = String(body.date || body.Date || '').trim();
  const amount = Number(body.Amount || body.amount || 0);
  const item = String(body.Item || body.item || '').trim();

  if (!date) throw new Error('Missing expense date');
  if (!item) throw new Error('Missing expense item');
  if (!amount || amount <= 0) throw new Error('Invalid expense amount');

  sheet.appendRow([date, amount, item]);

  return { date, amount, item };
}

/**
 * Corrects one expense, or deletes it when updated is null. Nothing is written if the row
 * no longer matches what the person was looking at. The old values are first copied to the
 * expense_changes tab, because anyone can reach the web app URL.
 */
function changeExpense(body) {
  const row = Number(body.row);
  const original = body.original || {};
  const updated = body.updated && {
    date: String(body.updated.date || ''),
    amount: Number(body.updated.amount || 0),
    item: String(body.updated.item || '').trim(),
  };

  if (!Number.isInteger(row) || row < 2) throw new Error('Invalid expense row');
  if (!body.changeId) throw new Error('Missing change id');
  if (updated === undefined) throw new Error('Missing updated expense');
  if (updated && !isDateKey_(updated.date)) throw new Error('Invalid expense date');
  if (updated && !updated.item) throw new Error('Missing expense item');
  if (updated && !(updated.amount > 0)) throw new Error('Invalid expense amount');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    // The same change sent again, because the first reply never reached the device.
    const properties = PropertiesService.getScriptProperties();
    if (properties.getProperty('lastExpenseChange') === String(body.changeId)) return { status: 'saved' };

    const sheet = getSheet_(SHEET_NAMES.expense);
    const values = sheet.getDataRange().getValues();
    const headers = normalizeHeaders_(values[0]);
    if (row > values.length) return { status: 'changed' };

    const current = toExpense_(rowToObject_(headers, values[row - 1]));
    if (
      current.date !== original.date ||
      current.amount !== original.amount ||
      current.item !== original.item
    ) {
      return { status: 'changed' };
    }

    const changes = getOrCreateSheet_(SHEET_NAMES.expenseChanges, [
      'changed_at', 'change',
      'old_date', 'old_amount', 'old_item',
      'new_date', 'new_amount', 'new_item',
    ]);
    changes.appendRow(
      [formatDate_(new Date(), 'yyyy-MM-dd HH:mm:ss'), updated ? 'edit' : 'delete']
        .concat(current.date, current.amount, current.item)
        .concat(updated ? [updated.date, updated.amount, updated.item] : ['', '', ''])
    );

    if (updated) {
      ['date', 'amount', 'item'].forEach(field => {
        if (updated[field] !== current[field]) {
          sheet.getRange(row, headers.indexOf(field) + 1).setValue(updated[field]);
        }
      });
    } else {
      sheet.deleteRow(row);
    }

    SpreadsheetApp.flush();
    properties.setProperty('lastExpenseChange', String(body.changeId));
    return { status: 'saved' };
  } finally {
    lock.releaseLock();
  }
}

/** Emails a helper's message. The recipient never comes from the request. */
function sendMessage(body) {
  const id = String(body.messageId || '');
  const subject = String(body.subject || '').replace(/\s+/g, ' ').trim();
  const message = String(body.message || '').trim();

  if (!id || id.length > 64) throw new Error('Invalid message id');
  if (!subject || subject.length > MAX_SUBJECT_LENGTH) throw new Error('Invalid message subject');
  if (!message || message.length > MAX_MESSAGE_LENGTH) throw new Error('Invalid message');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const properties = PropertiesService.getScriptProperties();
    const today = formatDate_(new Date(), 'yyyy-MM-dd');
    const stored = safeParseJson_(properties.getProperty('sentMessages'), {});
    const sentIds = stored.date === today ? stored.ids : [];

    // The same message sent again, because the first reply never reached the device.
    if (sentIds.includes(id)) return { status: 'sent' };
    if (sentIds.length >= MAX_MESSAGES_PER_DAY) return { status: 'limit' };

    emailOwner_(`[小幫手留言] ${subject}`, message);
    properties.setProperty(
      'sentMessages',
      JSON.stringify({ date: today, ids: sentIds.concat(id) })
    );
    return { status: 'sent' };
  } finally {
    lock.releaseLock();
  }
}

/** Run this once in the editor: it asks for permission to send email, then sends a test. */
function sendTestMessage() {
  emailOwner_('[小幫手留言] 測試', '收到這封信，就表示留言功能可以寄信了。');
}

function emailOwner_(subject, body) {
  const to = PropertiesService.getScriptProperties().getProperty('MESSAGE_EMAIL');
  if (!to) throw new Error('Missing script property: MESSAGE_EMAIL');

  try {
    MailApp.sendEmail({ to, subject, body, name: 'Surfers Cafe POS' });
  } catch (err) {
    // Errors go back to a public page, and this one can contain the address.
    console.error(err);
    throw new Error('Email could not be sent');
  }
}

/**
 * Logs one day. If that day already has a log, nothing is written unless mode says
 * whether to 'combine' with it or 'overwrite' it. The caller gets the existing log
 * back so it can ask.
 */
function closeDay(body) {
  const date = String(body.date || '');
  if (!isDateKey_(date)) throw new Error('Invalid closing date');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sheet = getSheet_(SHEET_NAMES.dailySummary);
    const values = sheet.getDataRange().getValues();
    const headers = normalizeHeaders_(values[0]);

    const matches = [];
    values.slice(1).forEach((row, index) => {
      const log = toDailyLog_(rowToObject_(headers, row));
      if (log.date === date) matches.push({ rowNumber: index + 2, log });
    });

    // Some past days have more than one row, so treat them as a single log.
    const existing = matches.length === 0 ? null : matches.reduce((sum, match) => {
      if (!sum) return Object.assign({}, match.log);
      SUMMARY_FIELDS.forEach(field => { sum[field] += match.log[field]; });
      sum.settled_at = match.log.settled_at;
      return sum;
    }, null);

    // The same closing sent again, because the first reply never reached the device.
    const properties = PropertiesService.getScriptProperties();
    const closeKey = closeKey_(date, body.closeId);
    if (existing && body.closeId && properties.getProperty('lastClose') === closeKey) {
      return { status: 'already_logged', saved: existing };
    }

    const mode = body.mode || 'check';
    if (existing && mode !== 'combine' && mode !== 'overwrite') {
      return { status: 'conflict', existing };
    }

    const saved = {
      date,
      orders_count: Number(body.orderCount || 0),
      revenue: Number(body.revenue || 0),
      cash_amount: Number(body.cashAmount || 0),
      line_amount: Number(body.lineAmount || 0),
      jko_amount: Number(body.jkoAmount || 0),
      card_amount: Number(body.cardAmount || 0),
      settled_at: String(body.settledAt || formatDate_(new Date(), 'h:mm:ss a')),
    };

    if (existing && mode === 'combine') {
      SUMMARY_FIELDS.forEach(field => { saved[field] += existing[field]; });
    }

    if (existing) {
      SUMMARY_FIELDS.concat('settled_at').forEach(field => {
        sheet.getRange(matches[0].rowNumber, headers.indexOf(field) + 1).setValue(saved[field]);
      });
      matches.slice(1).reverse().forEach(match => sheet.deleteRow(match.rowNumber));
    } else {
      sheet.appendRow([date].concat(SUMMARY_FIELDS.map(field => saved[field]), saved.settled_at));
    }

    SpreadsheetApp.flush();
    properties.setProperty('lastClose', closeKey);

    const status = !existing ? 'created' : mode === 'combine' ? 'combined' : 'overwritten';
    return { status, saved };
  } finally {
    lock.releaseLock();
  }
}

/** Hashed because script properties are limited to 9 KB each. */
function closeKey_(date, closeId) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    `${date}|${closeId}`
  );
  return Utilities.base64Encode(digest);
}

function toDailyLog_(row) {
  const log = { date: toDateKey_(row.date) };
  SUMMARY_FIELDS.forEach(field => { log[field] = Number(row[field] || 0); });
  log.settled_at = row.settled_at instanceof Date
    ? formatDate_(row.settled_at, 'h:mm:ss a')
    : String(row.settled_at || '').trim();
  return log;
}

function normalizePaymentMethods_(payments) {
  if (!Array.isArray(payments)) return [];

  return payments.map(split => {
    if (Array.isArray(split)) {
      return {
        method: String(split[0] || '').trim(),
        amount: Number(split[1] || 0),
      };
    }

    return {
      method: String(split.method || '').trim(),
      amount: Number(split.amount || split.value || 0),
    };
  });
}

function isDateKey_(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function toDateKey_(value) {
  return value instanceof Date ? formatDate_(value, 'yyyy-MM-dd') : String(value || '').trim();
}

function formatDate_(date, pattern) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), pattern);
}

function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error(`Missing sheet: ${name}`);
  return sheet;
}

function readRows_(name) {
  const values = getSheet_(name).getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = normalizeHeaders_(values[0]);

  return values.slice(1)
    .filter(row => row.some(cell => cell !== '' && cell !== null))
    .map(row => rowToObject_(headers, row));
}

function normalizeHeaders_(headers) {
  return headers.map(h =>
    String(h || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
  );
}

function rowToObject_(headers, row) {
  const obj = {};
  headers.forEach((header, index) => {
    obj[header] = row[index];
  });
  return obj;
}

function safeParseJson_(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (Array.isArray(value)) return value;
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(String(value));
  } catch (err) {
    return fallback;
  }
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
