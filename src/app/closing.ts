import type { Order } from './App';
import type { Mode } from './components/Inventory';
import { summarizeOrders, type DaySummary, type PaidMethod } from './orderMath';
import { closeDay, type CloseMode, type CloseResult } from './sheets';

const STORAGE_KEYS: Record<Mode, string> = {
  live: 'menu_system_unconfirmed_closing_v1',
  test: 'menu_system_test_unconfirmed_closing_v1',
};

/** A closing that was sent, but whose reply has not reached this device. */
type UnconfirmedClosing = {
  date: string;
  closeId: string;
  closeMode: CloseMode;
  /** The amounts in the request. */
  sent: DaySummary;
  /** Every order the day's log includes once the request is saved, and their totals. */
  orderKeys: string[];
  total: DaySummary;
};

/** Order numbers start again after a closing, so the time is needed too. */
export const orderKey = (order: Order) => `${order.id}@${order.timestamp.getTime()}`;

export function readUnconfirmedClosing(mode: Mode): UnconfirmedClosing | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS[mode]) ?? 'null');
  } catch {
    return null;
  }
}

function subtract(a: DaySummary, b: DaySummary): DaySummary {
  const payments = { ...a.payments };
  (Object.keys(payments) as PaidMethod[]).forEach(method => {
    payments[method] -= b.payments[method];
  });
  return { orderCount: a.orderCount - b.orderCount, total: a.total - b.total, payments };
}

const send = (mode: Mode, { date, closeId, sent, closeMode }: UnconfirmedClosing) =>
  closeDay(mode, date, closeId, sent, closeMode);

/**
 * Logs the day's orders exactly once. If an earlier closing of the same day is unconfirmed,
 * it is first sent again unchanged, which the sheet recognizes if it was already saved.
 * Only what changed since then, such as new or cancelled orders, is then added to the log.
 */
export async function saveClosing(
  mode: Mode,
  date: string,
  orders: Order[],
  closeMode: CloseMode
): Promise<CloseResult> {
  const orderKeys = orders.map(orderKey);
  const closeId = orderKeys.join();
  const total = summarizeOrders(orders);
  let closing: UnconfirmedClosing = { date, closeId, closeMode, sent: total, orderKeys, total };

  const earlier = readUnconfirmedClosing(mode);
  if (earlier?.date === date) {
    const result = await send(mode, earlier);

    // A conflict means that the earlier closing was never saved, so start over.
    if (result.status !== 'conflict') {
      if (earlier.orderKeys.join() === closeId) {
        localStorage.removeItem(STORAGE_KEYS[mode]);
        return result;
      }
      closing = {
        ...closing,
        closeId: `${earlier.closeId}|${closeId}`,
        closeMode: 'combine',
        sent: subtract(total, earlier.total),
      };
    }
  }

  try {
    localStorage.setItem(STORAGE_KEYS[mode], JSON.stringify(closing));
  } catch (error) {
    console.error('Failed to remember the closing locally:', error);
  }

  const result = await send(mode, closing);
  localStorage.removeItem(STORAGE_KEYS[mode]);
  return result;
}
