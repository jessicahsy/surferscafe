import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, FlaskConical } from 'lucide-react';
import type { Order } from '../App';
import { isUnpaid, orderDateKey, summarizeOrders } from '../orderMath';
import type { Mode } from './Inventory';
import { LogSummary } from './LogSummary';
import { TestModeDialog } from './TestMode';
import { fetchLatestLog, type DailyLog } from '../sheets';

type Props = {
  mode: Mode;
  today: string;
  orders: Order[];
  unclosedDays: string[];
  onCloseDay: (date: string) => void;
  onStart: () => void;
  onOpenGuide: () => void;
  onEnterTest: () => void;
};

const money = (value: number) => `$${value.toLocaleString()}`;

export function Home({
  mode,
  today,
  orders,
  unclosedDays,
  onCloseDay,
  onStart,
  onOpenGuide,
  onEnterTest,
}: Props) {
  const [askingTest, setAskingTest] = useState(false);
  const [log, setLog] = useState<DailyLog | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  // Read again after a day is closed, so the page shows the log just saved.
  const unclosedKey = unclosedDays.join();
  useEffect(() => {
    let alive = true;
    setState('loading');

    fetchLatestLog(mode)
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
  }, [mode, today, unclosedKey]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">今日 {today}</h2>
        <button
          type="button"
          onClick={onOpenGuide}
          className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
        >
          <BookOpen className="h-4 w-4" />
          小幫手上手指南
        </button>
      </div>

      {unclosedDays.map(date => {
        const dayOrders = orders.filter(order => orderDateKey(order) === date);
        const summary = summarizeOrders(dayOrders);
        const unpaidCount = dayOrders.filter(isUnpaid).length;

        return (
          <div
            key={date}
            className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-rose-300 bg-rose-50 p-5"
          >
            <div>
              <p className="flex items-center gap-2 font-semibold text-rose-700">
                <AlertTriangle className="h-5 w-5" />
                {date} 尚未結算
              </p>
              <p className="mt-1 text-stone-700">
                營業額 <span className="text-2xl font-semibold text-stone-900">{money(summary.total)}</span>
              </p>
              {unpaidCount > 0 && <p className="mt-1 text-sm text-rose-700">{unpaidCount} 張未付款</p>}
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
            <p className="mb-4 mt-2 text-lg font-semibold text-stone-900">{log.date}</p>
            <LogSummary logs={[{ title: '', log }]} />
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

      {mode === 'live' && (
        <div className="pt-6 text-center">
          <button
            type="button"
            onClick={() => setAskingTest(true)}
            className="inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm text-stone-500 transition hover:bg-stone-100"
          >
            <FlaskConical className="h-4 w-4" />
            測試模式
          </button>
        </div>
      )}

      {askingTest && (
        <TestModeDialog onConfirm={onEnterTest} onCancel={() => setAskingTest(false)} />
      )}
    </div>
  );
}
