import type { Order } from './App';
import { webAppUrl, type Mode } from './components/Inventory';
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

export type CloseMode = 'check' | 'combine' | 'overwrite';

export type CloseResult =
  | { status: 'created' | 'combined' | 'overwritten' | 'already_logged'; saved: DailyLog }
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

function toDateKey(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : formatLocalDateKey(parsed);
}

const AMOUNT_FIELDS = [
  'orders_count',
  'revenue',
  'cash_amount',
  'line_amount',
  'jko_amount',
  'card_amount',
] as const;

/** Adds the logs up under the given date, which can also be a month. */
function addLogs(date: string, logs: DailyLog[]): DailyLog {
  const total = { ...logs[logs.length - 1], date };
  AMOUNT_FIELDS.forEach(field => {
    total[field] = logs.reduce((sum, log) => sum + log[field], 0);
  });
  return total;
}

function groupLogs(logs: DailyLog[], keyOf: (log: DailyLog) => string) {
  const groups = new Map<string, DailyLog[]>();
  logs.forEach(log => {
    const key = keyOf(log);
    groups.set(key, [...(groups.get(key) ?? []), log]);
  });
  return [...groups].sort(([a], [b]) => b.localeCompare(a));
}

/**
 * One log per day, newest first. Some past days have more than one row, which count
 * as a single log, as they do in the Apps Script.
 */
function toDailyLogs(rows: unknown): DailyLog[] {
  if (!Array.isArray(rows)) throw new Error('Unexpected response');

  const logs = (rows as DailyLog[])
    .map(row => ({ ...row, date: toDateKey(row.date) }))
    .filter(row => /^\d{4}-\d{2}-\d{2}$/.test(row.date));

  return groupLogs(logs, log => log.date).map(([date, sameDay]) => addLogs(date, sameDay));
}

export async function fetchLatestLog(mode: Mode): Promise<DailyLog | null> {
  const res = await fetch(`${webAppUrl(mode)}?action=daily_summary`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  return toDailyLogs(await res.json())[0] ?? null;
}

export type OwnerResult =
  | { status: 'ok'; logs: DailyLog[] }
  | { status: 'wrong' | 'locked' | 'not_set' };

/** The Apps Script checks the code, so the history never leaves the sheet without it. */
export async function fetchOwnerLogs(mode: Mode, code: string): Promise<OwnerResult> {
  const result = await postToSheets<OwnerResult>(mode, { action: 'ownerLogs', code });
  return result.status === 'ok' ? { ...result, logs: toDailyLogs(result.logs) } : result;
}

export type MonthlyLog = { month: string; total: DailyLog; days: DailyLog[] };

/** Newest month first, with its days in the order given. */
export function groupByMonth(logs: DailyLog[]): MonthlyLog[] {
  return groupLogs(logs, log => log.date.slice(0, 7)).map(([month, days]) => ({
    month,
    total: addLogs(month, days),
    days,
  }));
}
