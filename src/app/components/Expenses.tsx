import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import type { Mode } from './Inventory';
import { CodeDialog } from './CodeDialog';
import { BarChart } from './BarChart';
import { CategoryPie } from './CategoryPie';
import { ArrowButton, MonthCard, buttonClass, cardClass, dayTitle, monthTitle, monthsOf, pad } from './MonthCard';
import { SegmentedTabs } from './SegmentedTabs';
import { categoryOf, expenseCategories, type ExpenseCategory } from '../expenseCategories';
import { scrollTargetClass, useScrollTo } from '../useScrollTo';
import { changeExpense, type Expense, type SalesHistory } from '../sheets';

type Props = {
  mode: Mode;
  expenses: Expense[];
  /** Goes back further than the expenses, which were not listed one by one at first. */
  monthlySums: SalesHistory['months'];
  /** Reads the sheet again. */
  onChanged: () => void;
  onBack: () => void;
};

const LISTED_AT_FIRST = 10;

function sumByCategory(expenses: Expense[]) {
  const sums = new Map<ExpenseCategory, number>();
  expenses.forEach(({ item, amount }) => {
    const category = categoryOf(item);
    sums.set(category, (sums.get(category) ?? 0) + amount);
  });
  return sums;
}

/** One month's total, then charts, then its expenses. They can only be changed after pressing 編輯 and entering the code. */
export function Expenses({ mode, expenses, monthlySums, onChanged, onBack }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  /** The security code while editing. */
  const [code, setCode] = useState<string | null>(null);
  const editing = code !== null;
  const [askingCode, setAskingCode] = useState(false);
  const [opened, setOpened] = useState<Expense | null>(null);
  const [hidden, setHidden] = useState<ExpenseCategory[]>([]);
  const [pieOfYear, setPieOfYear] = useState(false);
  /** The month listed in full. */
  const [expanded, setExpanded] = useState<string | null>(null);
  const [listRef, scrollToList] = useScrollTo<HTMLElement>();

  const totals = new Map<string, number>();
  expenses.forEach(({ date, amount }) => {
    const key = date.slice(0, 7);
    totals.set(key, (totals.get(key) ?? 0) + amount);
  });
  monthlySums.forEach(({ expense }, key) => {
    if (!totals.has(key) && expense !== 0) totals.set(key, expense);
  });

  const months = monthsOf(totals.keys());
  // The selected month disappears when its only expense is deleted.
  const month = selected && months.includes(selected) ? selected : months[months.length - 1];

  const year = month?.slice(0, 4);
  /** The month to open in another year: its latest. */
  const earlierMonth = months.filter(key => year && key < year).pop();
  const laterMonths = months.filter(key => year && key.slice(0, 4) > year);
  const laterMonth = laterMonths.filter(key => key.startsWith(laterMonths[0].slice(0, 4))).pop();

  const shown = expenses
    .filter(expense => month && expense.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));

  const listed = expanded === month ? shown : shown.slice(0, LISTED_AT_FIRST);

  const inYear = expenses.filter(expense => year && expense.date.startsWith(year));
  const hiddenIn = (key: string) =>
    inYear
      .filter(({ date, item }) => date.startsWith(key) && hidden.includes(categoryOf(item)))
      .reduce((sum, { amount }) => sum + amount, 0);
  const pieExpenses = pieOfYear ? inYear : shown;
  /** Months of this year that have a total but no expenses to sort. */
  const hasUnsorted = months.some(
    key => year && key.startsWith(year) && !inYear.some(({ date }) => date.startsWith(key))
  );
  const yearTab = `${year}年`;
  const monthTab = `${Number(month?.slice(5))}月`;

  // Older months only have a total, and an older script does not say which row each expense is in.
  const canEdit = shown.some(expense => expense.row);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">支出記錄</h2>
        <div className="flex gap-3">
          {canEdit && (
            <button
              type="button"
              onClick={() => (editing ? setCode(null) : setAskingCode(true))}
              className={
                editing
                  ? 'flex items-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-800'
                  : buttonClass
              }
            >
              {editing ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
              {editing ? '完成' : '編輯'}
            </button>
          )}
          <button type="button" onClick={onBack} className={buttonClass}>
            <ArrowLeft className="h-4 w-4" />
            返回
          </button>
        </div>
      </div>

      {!month && <p className="text-stone-500">尚無支出紀錄</p>}

      {month && (
        <MonthCard
          label="支出"
          months={months}
          month={month}
          total={totals.get(month) ?? 0}
          onMonthChange={setSelected}
        >
          <div className="mt-6 flex items-center justify-between border-t border-stone-100 pt-6">
            <ArrowButton
              label="上一年"
              disabled={!earlierMonth}
              onClick={() => earlierMonth && setSelected(earlierMonth)}
            >
              <ChevronLeft className="h-5 w-5" />
            </ArrowButton>
            <h3 className="text-center text-lg font-semibold text-stone-900">
              {year}年每月支出
              {hidden.length > 0 && (
                <span className="block text-sm font-medium text-stone-500">
                  不含{hidden.map(({ name }) => name).join('、')}
                </span>
              )}
            </h3>
            <ArrowButton
              label="下一年"
              disabled={!laterMonth}
              onClick={() => laterMonth && setSelected(laterMonth)}
            >
              <ChevronRight className="h-5 w-5" />
            </ArrowButton>
          </div>
          <BarChart
            bars={Array.from({ length: 12 }, (_, index) => {
              const key = `${year}-${pad(index + 1)}`;
              const total = totals.get(key);
              return {
                key,
                title: `${index + 1}月`,
                axisLabel: String(index + 1),
                value: total === undefined ? null : total - hiddenIn(key),
              };
            })}
            selected={month}
            onSelect={key => totals.has(key) && setSelected(key)}
          />

          {inYear.length > 0 && (
            <div className="mt-6 border-t border-stone-100 pt-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-stone-900">支出分類</h3>
                <SegmentedTabs
                  options={[monthTab, yearTab]}
                  active={pieOfYear ? yearTab : monthTab}
                  onChange={option => setPieOfYear(option === yearTab)}
                />
              </div>
              {pieExpenses.length === 0 ? (
                <p className="text-center text-stone-500">這個月沒有支出明細，無法分類</p>
              ) : (
                <CategoryPie
                  amounts={sumByCategory(pieExpenses)}
                  hidden={hidden}
                  onToggle={category =>
                    // Kept in the order of the list, for the line above the bars.
                    setHidden(
                      expenseCategories.filter(option => hidden.includes(option) !== (option === category))
                    )
                  }
                />
              )}
              <p className="mt-4 text-center text-sm text-stone-500">
                點一個分類，圖表就不計入
                {pieOfYear && hasUnsorted && '。沒有支出明細的月份不在圓餅圖內'}
              </p>
            </div>
          )}
        </MonthCard>
      )}

      {month && (
        <section ref={listRef} className={`${cardClass} ${scrollTargetClass}`}>
          <h3 className="text-lg font-semibold text-stone-900">
            {monthTitle(month)}明細
            {shown.length > 0 && (
              <span className="ml-2 text-sm font-medium text-stone-500">{shown.length} 筆</span>
            )}
          </h3>
          {shown.length === 0 && <p className="mt-6 text-center text-stone-500">沒有支出明細</p>}
          {editing && canEdit && (
            <p className="mt-4 text-center text-sm font-medium text-stone-700">點一筆支出來修改或刪除</p>
          )}
          <ul className={editing ? 'mt-3 space-y-2' : 'mt-3 divide-y divide-stone-100'}>
            {listed.map((expense, index) => {
              const category = categoryOf(expense.item);
              return (
                <li key={expense.row ?? index}>
                  <button
                    type="button"
                    disabled={!editing || !expense.row}
                    onClick={() => setOpened(expense)}
                    className={`flex w-full items-center gap-3 px-3 py-3 text-left transition ${
                      editing ? 'rounded-2xl border border-stone-300 bg-stone-50 hover:bg-stone-100' : ''
                    }`}
                  >
                    <span className="w-20 shrink-0 text-sm text-stone-500 sm:w-24">{dayTitle(expense.date)}</span>
                    <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                      <span className="block min-w-0 flex-1 break-words text-stone-900">{expense.item}</span>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-stone-500 sm:w-24 sm:text-sm">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: category.color }} />
                        {category.name}
                      </span>
                    </span>
                    <span className="w-16 shrink-0 text-right font-semibold tabular-nums text-stone-900">
                      ${expense.amount.toLocaleString()}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {shown.length > LISTED_AT_FIRST && (
            <button
              type="button"
              onClick={() => setExpanded(expanded === month ? null : month)}
              className={`mt-4 w-full ${buttonClass}`}
            >
              {expanded === month ? '顯示較少' : `顯示更多（還有 ${shown.length - LISTED_AT_FIRST} 筆）`}
              <ChevronDown className={`h-4 w-4 ${expanded === month ? 'rotate-180' : ''}`} />
            </button>
          )}
        </section>
      )}

      {askingCode && (
        <CodeDialog
          mode={mode}
          onUnlock={entered => {
            setAskingCode(false);
            setCode(entered);
            scrollToList();
          }}
          onCancel={() => setAskingCode(false)}
        />
      )}

      {opened && code !== null && (
        <ExpenseDialog
          mode={mode}
          code={code}
          expense={opened}
          onClose={() => setOpened(null)}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}

export const fieldClass =
  'mt-2 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-stone-900 outline-none focus:border-stone-400';

type DialogProps = {
  mode: Mode;
  code: string;
  expense: Expense;
  onClose: () => void;
  onChanged: () => void;
};

function ExpenseDialog({ mode, code, expense, onClose, onChanged }: DialogProps) {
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
      const { status } = await changeExpense(mode, code, updated ? ids.save : ids.remove, expense, updated);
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
