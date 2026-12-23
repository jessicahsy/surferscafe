import type { Order, PaymentMethod, PaymentSplit } from './App';

export type PaidMethod = Exclude<PaymentMethod, '待付款'>;

export const PAID_METHODS: PaidMethod[] = ['現金', 'LINE Pay', '街口支付', '刷卡'];

export type PaymentTotals = Record<PaidMethod, number>;

/** Café totals for one day. Merchandise is in neither revenue nor payments. */
export type DaySummary = {
  orderCount: number;
  total: number;
  payments: PaymentTotals;
};

const emptyTotals = (): PaymentTotals => ({ 現金: 0, 'LINE Pay': 0, 街口支付: 0, 刷卡: 0 });

export function formatLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const orderDateKey = (order: Order) => formatLocalDateKey(order.timestamp);

export const isUnpaid = (order: Order) => order.status === '待付款';

function merchTotal(order: Order) {
  return order.items
    .filter(item => item.category === '商品')
    .reduce((sum, item) => sum + item.price * item.quantity, 0);
}

/** What the customer pays: café items plus merchandise. */
export const amountDue = (order: Order) => order.cafeTotal + merchTotal(order);

/** What is still owed. Part of a split payment may already have been paid. */
export function unpaidAmount(order: Order) {
  return order.paymentSplits
    .filter(split => split.method === '待付款')
    .reduce((sum, split) => sum + split.amount, 0);
}

/**
 * The café share of each payment, adding up to cafeTotal. Merchandise cash is moved to
 * its own counter by hand, so merchandise comes out of cash first, then other methods.
 */
export function cafePayments(order: Order): PaymentSplit[] {
  const splits = order.paymentSplits.map(split => ({ ...split }));
  const paid = splits.reduce((sum, split) => sum + split.amount, 0);
  let merch = Math.max(0, paid - order.cafeTotal);

  [...splits]
    .sort((a, b) => Number(b.method === '現金') - Number(a.method === '現金'))
    .forEach(split => {
      const taken = Math.min(split.amount, merch);
      split.amount -= taken;
      merch -= taken;
    });

  return splits.filter(split => split.amount > 0);
}

/** Marks the outstanding part of an order as paid with the given method. */
export function payOrder(order: Order, method: PaidMethod): Order {
  const paymentSplits: PaymentSplit[] = [];

  order.paymentSplits.forEach(split => {
    const paidWith = split.method === '待付款' ? method : split.method;
    const existing = paymentSplits.find(s => s.method === paidWith);
    if (existing) existing.amount += split.amount;
    else paymentSplits.push({ method: paidWith, amount: split.amount });
  });

  return { ...order, paymentSplits, status: '完成' };
}

/** Every paid order counts, whether or not anyone marked it 完成. */
export function summarizeOrders(orders: Order[]): DaySummary {
  const summary: DaySummary = {
    orderCount: 0,
    total: 0,
    payments: emptyTotals(),
  };

  orders.filter(order => !isUnpaid(order)).forEach(order => {
    summary.orderCount += 1;
    summary.total += order.cafeTotal;
    cafePayments(order).forEach(split => {
      summary.payments[split.method as PaidMethod] += split.amount;
    });
  });

  return summary;
}

/** Days before today that still have orders on this device, oldest first. */
export function findUnclosedDays(orders: Order[], today: string): string[] {
  return [...new Set(orders.map(orderDateKey))].filter(date => date < today).sort();
}
