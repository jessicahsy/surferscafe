import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, DollarSign } from 'lucide-react';

type Props = {
  /** In the order they were logged. */
  todayExpenses: { item: string; amount: number }[];
  onLoad: () => Promise<void>;
  onSubmit: (item: string, amount: number) => Promise<void>;
  onCancel: () => void;
};

export function ExpenseEntry({ todayExpenses, onLoad, onSubmit, onCancel }: Props) {
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [saveCount, setSaveCount] = useState(0);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');

  // Loads again after a save, which discards a load still running.
  useEffect(() => {
    let alive = true;

    onLoad()
      .then(() => {
        if (alive) setLoadState('ready');
      })
      .catch(error => {
        console.error("Failed to load today's expenses:", error);
        if (alive) setLoadState('failed');
      });

    return () => {
      alive = false;
    };
  }, [onLoad, saveCount]);

  const parsedAmount = useMemo(() => Number(amount.replace(/[^0-9.]/g, '')), [amount]);
  const isValid = item.trim().length > 0 && parsedAmount > 0;

  const handleSave = async () => {
    if (!isValid || submitting) return;
    setSubmitting(true);
    setStatus('');

    try {
      await onSubmit(item.trim(), parsedAmount);
      setItem('');
      setAmount('');
      setSaveCount(count => count + 1);
    } catch (error) {
      console.error(error);
      setStatus('儲存失敗，請稍後再試。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="px-4 py-5 md:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-stone-900">
            <DollarSign className="h-6 w-6 text-amber-700" />
            <h2 className="text-2xl font-semibold tracking-tight">支出紀錄</h2>
          </div>
          <button
            onClick={onCancel}
            className="inline-flex items-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
          >
            <ArrowLeft className="h-4 w-4" /> 返回
          </button>
        </div>

        <div className="rounded-[32px] border border-stone-200 bg-white p-6 shadow-sm">
          <div className="grid gap-6">
            <div>
              <label className="mb-2 block text-sm font-medium text-stone-700">項目</label>
              <input
                value={item}
                onChange={e => setItem(e.target.value)}
                placeholder="輸入支出項目名称"
                className="w-full rounded-3xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-none focus:border-stone-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-stone-700">金額</label>
              <input
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="輸入金額"
                className="w-full rounded-3xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-none focus:border-stone-400"
                inputMode="decimal"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                onClick={handleSave}
                disabled={!isValid || submitting}
                className="flex-1 rounded-3xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-400"
              >
                儲存支出
              </button>
              <button
                onClick={onCancel}
                className="flex-1 rounded-3xl border border-stone-200 bg-white px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
              >
                取消
              </button>
            </div>

            {status && (
              <p
                role="alert"
                className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
              >
                {status}
              </p>
            )}
          </div>
        </div>

        {todayExpenses.length > 0 && (
          <section className="mt-6 rounded-[32px] border border-stone-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-stone-900">今日支出</h3>
            <ul className="mt-3 divide-y divide-stone-100">
              {todayExpenses.map((expense, index) => (
                <li key={index} className="flex items-baseline gap-4 py-3 text-stone-900">
                  <span className="min-w-0 flex-1 break-words">{expense.item}</span>
                  <span className="shrink-0 font-semibold tabular-nums">${expense.amount.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {/* A day without expenses shows nothing, so a list that is not there yet has to say so. */}
        {loadState === 'loading' && todayExpenses.length === 0 && (
          <p className="mt-6 text-center text-stone-500">讀取中…</p>
        )}
        {loadState === 'failed' && (
          <p className="mt-6 text-center text-rose-700">無法讀取 Google Sheet 的今日支出</p>
        )}
      </div>
    </div>
  );
}
