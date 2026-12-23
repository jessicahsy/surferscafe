import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import type { Mode } from './Inventory';
import { MonthCard, dayTitle, monthsOf } from './MonthCard';
import { changeExpense, type Expense } from '../sheets';

type Props = {
  mode: Mode;
  expenses: Expense[];
  /** Reads the sheet again. */
  onChanged: () => void;
};

/** Logged expenses, one month at a time. Tapping one opens it for correction. */
export function Expenses({ mode, expenses, onChanged }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);

  const months = monthsOf(expenses.map(expense => expense.date));
  // The selected month disappears when its only expense is deleted.
  const month = selected && months.includes(selected) ? selected : months[months.length - 1];

  if (!month) return <p className="text-stone-500">尚無支出紀錄</p>;

  const shown = expenses
    .filter(expense => expense.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <MonthCard
        label="支出"
        months={months}
        month={month}
        total={shown.reduce((sum, expense) => sum + expense.amount, 0)}
        onMonthChange={setSelected}
      >
        <ul className="mt-6 divide-y divide-stone-100">
          {shown.map((expense, index) => (
            <li key={expense.row ?? index}>
              <button
                type="button"
                disabled={!expense.row}
                onClick={() => setEditing(expense)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition enabled:hover:bg-stone-50"
              >
                <span className="w-24 shrink-0 text-sm text-stone-500">{dayTitle(expense.date)}</span>
                <span className="min-w-0 flex-1 break-words text-stone-900">{expense.item}</span>
                <span className="font-semibold tabular-nums text-stone-900">
                  ${expense.amount.toLocaleString()}
                </span>
                {expense.row && <Pencil aria-label="修改" className="h-4 w-4 shrink-0 text-stone-400" />}
              </button>
            </li>
          ))}
        </ul>
      </MonthCard>

      {editing && (
        <ExpenseDialog
          mode={mode}
          expense={editing}
          onClose={() => setEditing(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

const fieldClass =
  'mt-2 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-none focus:border-stone-400';

type DialogProps = {
  mode: Mode;
  expense: Expense;
  onClose: () => void;
  onChanged: () => void;
};

function ExpenseDialog({ mode, expense, onClose, onChanged }: DialogProps) {
  const [date, setDate] = useState(expense.date);
  const [item, setItem] = useState(expense.item);
  const [amount, setAmount] = useState(String(expense.amount));
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // One id for each change, so that trying again after a lost reply never changes a second row.
  const [ids] = useState(() => ({ save: crypto.randomUUID(), remove: crypto.randomUUID() }));

  const isValid = Boolean(date) && item.trim() !== '' && Number(amount) > 0;

  const submit = async (updated: { date: string; item: string; amount: number } | null) => {
    if (saving) return;
    setSaving(true);
    setFailed(false);

    try {
      const { status } = await changeExpense(mode, updated ? ids.save : ids.remove, expense, updated);
      if (status === 'changed') toast.error('這筆支出在 Google Sheet 已經變更，請再看一次');
      else toast.success(updated ? '支出已修改' : '支出已刪除');
      onChanged();
      onClose();
    } catch (error) {
      console.error('Failed to change an expense:', error);
      setFailed(true);
      setSaving(false);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (isValid) submit({ date, item: item.trim(), amount: Number(amount) });
  };

  const close = () => {
    if (saving) return;
    // The change may have been saved even though the reply was lost.
    if (failed) onChanged();
    onClose();
  };

  return (
    <Dialog.Root open onOpenChange={open => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-[28px] bg-white p-6 shadow-2xl"
        >
          <Dialog.Title className="text-2xl font-semibold tracking-tight text-stone-900">
            {confirming ? '刪除這筆支出？' : '修改支出'}
          </Dialog.Title>

          {confirming ? (
            <p className="mt-4 text-lg text-stone-900">
              {dayTitle(expense.date)} {expense.item} ${expense.amount.toLocaleString()}
            </p>
          ) : (
            <form id="expense-form" onSubmit={save} className="mt-4 space-y-4 text-sm font-medium text-stone-500">
              <label className="block">
                日期
                <input
                  type="date"
                  value={date}
                  onChange={event => setDate(event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="block">
                項目
                <input value={item} onChange={event => setItem(event.target.value)} className={fieldClass} />
              </label>
              <label className="block">
                金額
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={event => setAmount(event.target.value.normalize('NFKC').replace(/[^0-9.]/g, ''))}
                  className={fieldClass}
                />
              </label>
            </form>
          )}

          {failed && (
            <p role="alert" className="mt-4 font-medium text-rose-700">
              未能寫入 Google Sheet，請再試一次
            </p>
          )}

          <div className="mt-6 flex gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={confirming ? () => setConfirming(false) : close}
              className="flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 font-semibold text-stone-700 transition hover:bg-stone-100 disabled:text-stone-300"
            >
              取消
            </button>
            {confirming ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => submit(null)}
                className="flex-1 rounded-2xl bg-rose-700 px-4 py-3 font-semibold text-white transition hover:bg-rose-800 disabled:bg-stone-300"
              >
                {saving ? '刪除中…' : '確定刪除'}
              </button>
            ) : (
              <button
                type="submit"
                form="expense-form"
                disabled={saving || !isValid}
                className="flex-1 rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800 disabled:bg-stone-300"
              >
                {saving ? '儲存中…' : '儲存'}
              </button>
            )}
          </div>

          {!confirming && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setFailed(false);
                setConfirming(true);
              }}
              className="mt-3 w-full rounded-2xl px-4 py-3 font-semibold text-rose-700 transition hover:bg-rose-50 disabled:text-stone-300"
            >
              刪除這筆支出
            </button>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
