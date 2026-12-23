import type { Order } from './App';
import { SHEETS_WEBAPP_URL } from './components/Inventory';
import { cafePayments } from './orderMath';

/** Apps Script answers 200 even when it fails, so the body has to be checked too. */
export async function postToSheets<T>(payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(SHEETS_WEBAPP_URL, {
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

/** Logs café sales only, so an order's total always equals its payments. */
export async function logOrder(order: Order) {
  await postToSheets({
    action: 'logOrder',
    order: {
      orderId: order.id,
      orderTotal: order.cafeTotal,
      items: order.items.map(item => ({
        itemId: item.menuItemId ?? item.id,
        count: item.quantity,
        ...(item.menuItemId ? { price: item.price, memo: item.memo || '' } : {}),
      })),
      payments: cafePayments(order).map(split => ({
        method: methodCodes[split.method],
        amount: split.amount,
      })),
    },
  });
}

export async function logExpense(date: string, item: string, amount: number) {
  await postToSheets({ action: 'logExpense', date, item, amount });
}
