import type { Order } from './App';
import { webAppUrl, type InventoryItem, type Mode } from './components/Inventory';
import { cafePayments, formatLocalDateKey, orderDateKey, type DaySummary } from './orderMath';

export type DailyLog = {
  date: string;
  orders_count: number;
  revenue: number;
  cash_amount: number;
  line_amount: number;
  jko_amount: number;
  card_amount: number;
  settled_at: string;
};

export type MessageDraft = { id: string; subject: string; message: string };

export type CloseMode = 'check' | 'combine';

export type CloseResult =
  | { status: 'created' | 'combined' | 'already_logged'; saved: DailyLog }
  | { status: 'conflict'; existing: DailyLog };

/** Apps Script answers 200 even when it fails, so the body has to be checked too. */
async function postToSheets<T>(mode: Mode, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(webAppUrl(mode), {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const body = await res.json();
  if (!body?.ok) throw new Error(body?.error || 'Unexpected response');
  return body.result as T;
}

const methodCodes: Record<string, string> = {
  現金: 'cash',
  'LINE Pay': 'line',
  街口支付: 'jko',
  刷卡: 'card',
};

/**
 * Logs café sales only, so an order's total always equals its payments.
 * A refund is the same order again with negative amounts.
 */
export async function logOrder(mode: Mode, order: Order, { refund = false } = {}) {
  const sign = refund ? -1 : 1;

  await postToSheets(mode, {
    action: 'logOrder',
    date: orderDateKey(order),
    order: {
      orderId: order.id,
      orderTotal: order.cafeTotal * sign,
      items: order.items.map(item => ({
        itemId: item.menuItemId ?? item.id,
        count: item.quantity,
        ...(item.menuItemId ? { price: item.price, memo: item.memo || '' } : {}),
      })),
      payments: cafePayments(order).map(split => ({
        method: methodCodes[split.method],
        amount: split.amount * sign,
      })),
    },
  });
}

export async function logExpense(mode: Mode, date: string, item: string, amount: number) {
  await postToSheets(mode, { action: 'logExpense', date, item, amount });
}

/** Resending a draft with the same id never emails it twice. */
export async function sendMessage(mode: Mode, { id, subject, message }: MessageDraft) {
  return postToSheets<{ status: 'sent' | 'limit' }>(mode, {
    action: 'sendMessage',
    messageId: id,
    subject,
    message,
  });
}

/**
 * Uses its own action so that an Apps Script without it answers "Unknown action"
 * and writes nothing, instead of overwriting the day's log.
 */
export async function closeDay(
  mode: Mode,
  date: string,
  closeId: string,
  summary: DaySummary,
  closeMode: CloseMode
): Promise<CloseResult> {
  return postToSheets<CloseResult>(mode, {
    action: 'closeDay',
    mode: closeMode,
    date,
    closeId,
    settledAt: new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
    orderCount: summary.orderCount,
    revenue: summary.total,
    cashAmount: summary.payments['現金'],
    lineAmount: summary.payments['LINE Pay'],
    jkoAmount: summary.payments['街口支付'],
    cardAmount: summary.payments['刷卡'],
  });
}

const isDateKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

function toDateKey(value: string) {
  if (isDateKey(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : formatLocalDateKey(parsed);
}

async function getRows<T>(mode: Mode, action: string): Promise<T[]> {
  const res = await fetch(`${webAppUrl(mode)}?action=${action}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error(rows?.error || 'Unexpected response');
  return rows as T[];
}

export async function fetchLatestLog(mode: Mode): Promise<DailyLog | null> {
  return (await getRows<DailyLog>(mode, 'daily_summary'))
    .map(row => ({ ...row, date: toDateKey(row.date) }))
    .reduce<DailyLog | null>((latest, row) => (!latest || row.date >= latest.date ? row : latest), null);
}

export async function fetchExpenses(mode: Mode): Promise<Expense[]> {
  return (await getRows<ExpenseRow>(mode, 'expense'))
    .map(row => ({ ...row, date: toDateKey(row.date), sheetDate: row.date }))
    .filter(expense => isDateKey(expense.date));
}

/** Revenue by day, as yyyy-MM-dd, and revenue and expenses by month, as yyyy-MM. */
export type SalesHistory = {
  days: Map<string, number>;
  months: Map<string, { revenue: number; expense: number }>;
  expenses: Expense[];
};

type ExpenseRow = {
  date: string;
  amount: number;
  item: string;
  /** Its row in the sheet. A script that cannot change expenses leaves this out. */
  row?: number;
};

/** Keeps the date as the sheet gave it, to check that the row is still the same one. */
export type Expense = ExpenseRow & { sheetDate: string };

type MonthlyRow = { month: string; income: number; expense: number };

/** The monthly_raw tab goes back to 2022, but a script without this action cannot read it. */
async function fetchMonthlyRows(mode: Mode): Promise<MonthlyRow[]> {
  try {
    return await getRows<MonthlyRow>(mode, 'monthly');
  } catch (error) {
    if (error instanceof Error && error.message === 'Unknown action') return [];
    throw error;
  }
}

/**
 * Months missing from monthly_raw are added up from the daily logs and expenses, which
 * is also how that tab works out its recent months.
 */
export async function fetchHistory(mode: Mode): Promise<SalesHistory> {
  const [logs, expenses, monthlyRows] = await Promise.all([
    getRows<DailyLog>(mode, 'daily_summary'),
    fetchExpenses(mode),
    fetchMonthlyRows(mode),
  ]);

  const days: SalesHistory['days'] = new Map();
  const months: SalesHistory['months'] = new Map();
  const add = (date: string, revenue: number, expense: number) => {
    const month = date.slice(0, 7);
    const sum = months.get(month) ?? { revenue: 0, expense: 0 };
    months.set(month, { revenue: sum.revenue + revenue, expense: sum.expense + expense });
  };

  logs.forEach(row => {
    const date = toDateKey(row.date);
    if (!isDateKey(date)) return;
    // Some past days have more than one row, which count as a single log.
    days.set(date, (days.get(date) ?? 0) + row.revenue);
    add(date, row.revenue, 0);
  });

  expenses.forEach(expense => add(expense.date, 0, expense.amount));

  // The tab already lists future months, as zeros.
  monthlyRows
    .filter(row => row.income !== 0 || row.expense !== 0)
    .forEach(row => months.set(row.month, { revenue: row.income, expense: row.expense }));

  return { days, months, expenses };
}

/** A paid order in the orders tab. */
export type LoggedOrder = {
  date: string;
  /** From 0 to 23. Null for early orders, which were logged without a time. */
  hour: number | null;
  /** -1 for a refund, which is the same order again with a negative total. */
  sign: 1 | -1;
  items: { id: string; quantity: number }[];
};

type OrderRow = {
  date: string;
  time: string;
  total: number;
  items: { itemId?: string; count?: number }[];
};

/** Reads 3:02:32 PM, and the date in 1899 that the script answers for a cell holding a time. */
function toHour(time: string) {
  const match = /(\d{1,2}):\d{2}(?::\d{2})?\s*([AP]M)?/i.exec(time);
  if (!match) return null;
  const hour = Number(match[1]);
  return match[2] ? (hour % 12) + (match[2].toUpperCase() === 'PM' ? 12 : 0) : hour;
}

/** Orders of drinks or food. Merchandise is left out, as it is in the revenue. */
export async function fetchOrders(mode: Mode): Promise<LoggedOrder[]> {
  return (await getRows<OrderRow>(mode, 'orders'))
    .map(({ date, time, total, items }): LoggedOrder => ({
      date: toDateKey(date),
      hour: toHour(time),
      sign: total < 0 ? -1 : 1,
      items: items
        .map(item => ({ id: String(item.itemId ?? ''), quantity: Number(item.count ?? 0) }))
        .filter(({ id }) => /^[df]-/.test(id)),
    }))
    .filter(({ date, items }) => isDateKey(date) && items.length > 0);
}

/** The Apps Script holds the code, because this app is public. */
export async function checkOwnerCode(mode: Mode, code: string) {
  return postToSheets<{ status: 'ok' | 'wrong' | 'locked' | 'not_set' }>(mode, {
    action: 'checkOwnerCode',
    code,
  });
}

/**
 * Corrects an expense, or deletes it when updated is null. Answers 'changed' and writes
 * nothing if its row in the sheet is no longer the same.
 */
export async function changeExpense(
  mode: Mode,
  code: string,
  changeId: string,
  expense: Expense,
  updated: { date: string; amount: number; item: string } | null
) {
  return postToSheets<{ status: 'saved' | 'changed' }>(mode, {
    action: 'changeExpense',
    code,
    changeId,
    row: expense.row,
    original: { date: expense.sheetDate, amount: expense.amount, item: expense.item },
    updated,
  });
}

/**
 * Changes an item, or adds it when original is null. Answers 'changed' and writes nothing
 * if the item in the sheet is no longer the same.
 */
export async function saveItem(
  mode: Mode,
  code: string,
  original: InventoryItem | null,
  updated: InventoryItem,
  /** A JPEG data URL, or null to keep the current photo. */
  photo: string | null
) {
  const values = ({ item_name, price, active }: InventoryItem) => ({ item_name, price, active });

  return postToSheets<{ status: 'saved' | 'changed' }>(mode, {
    action: 'saveItem',
    code,
    itemId: updated.item_id,
    original: original && values(original),
    updated: values(updated),
    photo,
  });
}
