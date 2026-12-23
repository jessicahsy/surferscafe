import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { Order } from '../App';
import { isUnpaid, orderDateKey, summarizeOrders } from '../orderMath';
import { fetchLatestLog, type DailyLog } from '../sheets';

type Props = {
  today: string;
  orders: Order[];
  unclosedDays: string[];
  onCloseDay: (date: string) => void;
  onStart: () => void;
};

const money = (value: number) => `$${value.toLocaleString()}`;

export function Home({ today, orders, unclosedDays, onCloseDay, onStart }: Props) {
  const [log, setLog] = useState<DailyLog | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  // Read again after a day is closed, so the page shows the log just saved.
  const unclosedKey = unclosedDays.join();
  useEffect(() => {
    let alive = true;
    setState('loading');

    fetchLatestLog()
      .then(latest => {
        if (!alive) return;
        setLog(latest);
        setState('ready');
      })
      .catch(error => {
        console.error('Failed to load the latest daily log:', error);
        if (alive) setState('failed');
      });

    return () => {
      alive = false;
    };
  }, [today, unclosedKey]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">今日 {today}</h2>
      </div>

      {unclosedDays.map(date => {
        const dayOrders = orders.filter(order => orderDateKey(order) === date);
        const summary = summarizeOrders(dayOrders);
        const unpaidCount = dayOrders.filter(isUnpaid).length;

        return (
          <div
            key={date}
            className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-amber-300 bg-amber-50 p-5"
          >
            <div>
              <p className="flex items-center gap-2 font-semibold text-amber-900">
                <AlertTriangle className="h-5 w-5" />
                {date} 尚未結算
              </p>
              <p className="mt-1 text-sm text-stone-700">
                {summary.orderCount} 張已付款訂單 · 營業額 {money(summary.total)}
                {unpaidCount > 0 && ` · ${unpaidCount} 張未付款`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCloseDay(date)}
              className="rounded-2xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
            >
              結算這一天
            </button>
          </div>
        );
      })}

      <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-medium text-stone-500">最近一次結算</p>
        {state === 'loading' && <p className="mt-3 text-stone-500">讀取中…</p>}
        {state === 'failed' && <p className="mt-3 text-rose-700">無法讀取 Google Sheet 的結算紀錄</p>}
        {state === 'ready' && !log && <p className="mt-3 text-stone-500">尚無結算紀錄</p>}
        {state === 'ready' && log && (
          <>
            <p className="mt-2 text-lg font-semibold text-stone-900">{log.date}</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight text-stone-900">{money(log.revenue)}</p>
            <p className="mt-3 text-sm text-stone-600">
              {log.orders_count} 張訂單 · 現金 {money(log.cash_amount)} · LINE Pay {money(log.line_amount)} ·
              街口支付 {money(log.jko_amount)} · 刷卡 {money(log.card_amount)}
            </p>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={onStart}
        className="w-full rounded-2xl bg-stone-900 px-4 py-5 text-lg font-semibold text-white shadow-lg transition hover:bg-stone-800"
      >
        開始點餐
      </button>
    </div>
  );
}
