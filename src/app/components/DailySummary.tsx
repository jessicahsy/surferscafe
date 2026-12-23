import { useMemo, type ReactNode } from 'react';
import { format } from 'date-fns';
import { Store, ClipboardList, CreditCard } from 'lucide-react';
import type { Order } from '../App';
import { PAID_METHODS, isUnpaid, summarizeOrders } from '../orderMath';

type Props = {
  orders: Order[];
  onSettleToday: () => void;
};

function StatCard({
  title,
  value,
  subtext,
  icon,
  accent,
  big = false,
}: {
  title: string;
  value: string;
  subtext?: string;
  icon: ReactNode;
  accent: string;
  big?: boolean;
}) {
  return (
    <div
      className={`rounded-[28px] border border-stone-200 bg-white p-5 shadow-sm ${
        big ? 'md:p-6' : ''
      }`}
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-stone-500">{title}</p>
          {subtext && <p className="mt-1 text-xs text-stone-400">{subtext}</p>}
        </div>
        <div className={`rounded-2xl p-3 ${accent}`}>{icon}</div>
      </div>
      <p className={`font-semibold tracking-tight text-stone-900 ${big ? 'text-4xl' : 'text-3xl'}`}>
        {value}
      </p>
    </div>
  );
}

export function DailySummary({ orders, onSettleToday }: Props) {
  const today = format(new Date(), 'yyyy-MM-dd');

  const todayOrders = useMemo(
    () => orders.filter(order => format(order.timestamp, 'yyyy-MM-dd') === today),
    [orders, today]
  );

  const summary = useMemo(() => summarizeOrders(todayOrders), [todayOrders]);
  const unpaidCount = todayOrders.filter(isUnpaid).length;

  const paymentBreakdown = PAID_METHODS
    .map(method => ({ method, amount: summary.payments[method] }))
    .filter(item => item.amount > 0);

  return (
    <div className="px-4 py-5 md:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">總覽</h2>
            <p className="mt-1 text-sm text-stone-500">{format(new Date(), 'yyyy年MM月dd日')}</p>
          </div>

          <button
            onClick={onSettleToday}
            className="rounded-2xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white shadow transition hover:bg-stone-800"
          >
            今日結算
          </button>
        </div>

        <div className="mb-8 grid grid-cols-3 items-stretch gap-4">
          <div className="col-span-2 h-full">
            <StatCard
              title="咖啡廳營業額"
              subtext="已付款訂單，不含商品"
              value={`$${summary.total.toLocaleString()}`}
              icon={<Store className="h-5 w-5 text-amber-700" />}
              accent="bg-amber-100"
            />
          </div>

          <div className="col-span-1 h-full">
            <StatCard
              title="今日訂單數"
              value={`${summary.orderCount}`}
              subtext={unpaidCount > 0 ? `已付款，另有 ${unpaidCount} 張未付款` : '已付款'}
              icon={<ClipboardList className="h-5 w-5 text-stone-700" />}
              accent="bg-stone-100"
            />
          </div>
        </div>

        <div className="rounded-[28px] border border-stone-200 bg-white p-5 shadow-sm md:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-stone-500">付款方式統計</p>
              <p className="mt-1 text-xs text-stone-400">依今日已付款訂單加總，不含商品</p>
            </div>
            <div className="rounded-2xl bg-stone-100 p-3">
              <CreditCard className="h-5 w-5 text-stone-700" />
            </div>
          </div>

          {paymentBreakdown.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-200 bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
              今天還沒有付款資料
            </div>
          ) : (
            <div className="space-y-3">
              {paymentBreakdown.map(item => (
                <div
                  key={item.method}
                  className="flex items-center justify-between rounded-3xl border border-stone-200 bg-stone-50 px-4 py-4"
                >
                  <span className="font-medium text-stone-700">
                    {item.method}
                  </span>
                  <span className="text-lg font-semibold tracking-tight text-stone-900">
                    ${item.amount.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}