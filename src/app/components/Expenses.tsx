import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, ChartColumn, Check, ChevronDown, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import type { Mode } from './Inventory';
import { CodeDialog } from './CodeDialog';
import { MonthTrend } from './MonthTrend';
import { BarChart } from './BarChart';
import { CategoryBar, CategoryToggles } from './CategoryAmounts';
import { ArrowButton, MonthCard, buttonClass, cardClass, dayTitle, monthTitle, monthsOf, pad } from './MonthCard';
import { categoryOf, expenseCategories, type ExpenseCategory } from '../expenseCategories';
import { enterClass } from '../transitions';
import { formatLocalDateKey } from '../orderMath';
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

const UNSORTED_COLOR = '#d6d3d1';

function sumByCategory(expenses: Expense[]) {
  const sums = new Map<ExpenseCategory, number>();
  expenses.forEach(({ item, amount }) => {
    const category = categoryOf(item);
    sums.set(category, (sums.get(category) ?? 0) + amount);
  });
  return sums;
}

const monthName = (month: string) => `${Number(month.slice(5))}月`;

function monthBefore(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  return formatLocalDateKey(new Date(year, monthNumber - 2, 1)).slice(0, 7);
}

/** The total spent by each day of a month. This month stops at today, or at an expense dated later. */
function runningTotals(month: string, expenses: Expense[]) {
  const [year, monthNumber] = month.split('-').map(Number);
  const today = formatLocalDateKey(new Date());
  const lastDay = today.startsWith(month)
    ? Math.max(Number(today.slice(8)), ...expenses.map(({ date }) => Number(date.slice(8))))
    : new Date(year, monthNumber, 0).getDate();

  let total = 0;
  return Array.from({ length: lastDay }, (_, index) => {
    const date = `${month}-${pad(index + 1)}`;
    total += expenses.filter(expense => expense.date === date).reduce((sum, { amount }) => sum + amount, 0);
    return total;
  });
}

/** One month's total, categories and expenses, or a year with a bar for each month. Expenses can only be changed after pressing 編輯 and entering the code. */
export function Expenses({ mode, expenses, monthlySums, onChanged, onBack }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  /** The security code while editing. */
  const [code, setCode] = useState<string | null>(null);
  const editing = code !== null;
  const [askingCode, setAskingCode] = useState(false);
  const [opened, setOpened] = useState<Expense | null>(null);
  /** Categories taken out of the year view. A month always counts everything. */
  const [hidden, setHidden] = useState<ExpenseCategory[]>([]);
  /** Shows the year with a bar for each month, instead of one month. */
  const [ofYear, setOfYear] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | null>(null);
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

  const monthByCategory = sumByCategory(shown);
  /** Kept from month to month, unless a month has none of it. */
  const category = selectedCategory && monthByCategory.has(selectedCategory) ? selectedCategory : null;
  const inCategory = (list: Expense[]) =>
    category ? list.filter(({ item }) => categoryOf(item) === category) : list;

  const logs = inCategory(shown);
  const listed = expanded === month ? logs : logs.slice(0, LISTED_AT_FIRST);

  const lastMonth = month && monthBefore(month);
  const lastMonthExpenses = expenses.filter(expense => lastMonth && expense.date.startsWith(lastMonth));

  const inYear = expenses.filter(expense => year && expense.date.startsWith(year));
  const inYearByCategory = sumByCategory(inYear);
  const hiddenHere = hidden.filter(category => inYearByCategory.has(category));

  const yearBars = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${pad(index + 1)}`;
    const total = totals.get(key);
    const sums = sumByCategory(inYear.filter(({ date }) => date.startsWith(key)));
    const sorted = sums.size > 0;
    const parts = sorted
      ? expenseCategories
          .filter(category => sums.has(category) && !hidden.includes(category))
          .map(category => ({ color: category.color, value: sums.get(category)! }))
      : [{ color: UNSORTED_COLOR, value: total ?? 0 }];
    return {
      key,
      title: `${index + 1}月`,
      axisLabel: String(index + 1),
      value: total === undefined ? null : parts.reduce((sum, { value }) => sum + value, 0),
      parts,
      /** Has a total, but no expenses to sort into categories. */
      unsorted: total !== undefined && !sorted,
    };
  });
  const sumOf = (bars: typeof yearBars) => bars.reduce((sum, { value }) => sum + (value ?? 0), 0);
  const unsortedBars = yearBars.filter(({ unsorted }) => unsorted);

  // Older months only have a total, and an older script does not say which row each expense is in.
  const canEdit = shown.some(expense => expense.row);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">支出記錄</h2>
        <div className="flex gap-3">
          {canEdit && !ofYear && (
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
          <button type="button" onClick={ofYear ? () => setOfYear(false) : onBack} className={buttonClass}>
            <ArrowLeft className="h-4 w-4" />
            返回
          </button>
        </div>
      </div>

      {!month && <p className="text-stone-500">尚無支出紀錄</p>}

      {month && ofYear && (
        <section key="year" className={`${cardClass} ${enterClass}`}>
          <div className="flex items-center justify-between">
            <ArrowButton
              label="上一年"
              disabled={!earlierMonth}
              onClick={() => earlierMonth && setSelected(earlierMonth)}
            >
              <ChevronLeft className="h-5 w-5" />
            </ArrowButton>
            <div className="text-center">
              <h3 className="text-sm font-medium text-stone-500">{year}年支出</h3>
              <p className="mt-1 text-4xl font-semibold tracking-tight text-stone-900">
                ${sumOf(yearBars).toLocaleString()}
              </p>
              {hiddenHere.length > 0 && (
                <p className="mt-1 text-sm text-stone-500">
                  不含{hiddenHere.map(({ name }) => name).join('、')}
                </p>
              )}
            </div>
            <ArrowButton
              label="下一年"
              disabled={!laterMonth}
              onClick={() => laterMonth && setSelected(laterMonth)}
            >
              <ChevronRight className="h-5 w-5" />
            </ArrowButton>
          </div>
          <BarChart
            bars={yearBars}
            onSelect={key => {
              if (!totals.has(key)) return;
              setSelected(key);
              setOfYear(false);
            }}
          />
          <p className="mt-4 text-center text-sm text-stone-500">點一個月份看明細。</p>
          <div className="mt-6 border-t border-stone-100 pt-4">
            {inYear.length > 0 && (
              <CategoryToggles
                amounts={inYearByCategory}
                hidden={hidden}
                onToggle={category =>
                  // Kept in the order of the list, for the line under the total.
                  setHidden(
                    expenseCategories.filter(option => hidden.includes(option) !== (option === category))
                  )
                }
              />
            )}
            {unsortedBars.length > 0 && (
              <div className="flex items-center gap-3 px-2 py-2.5 text-stone-900">
                <span className="h-3.5 w-3.5 shrink-0 rounded-sm" style={{ background: UNSORTED_COLOR }} />
                <span className="flex-1">未分類</span>
                <span className="font-semibold tabular-nums">${sumOf(unsortedBars).toLocaleString()}</span>
                {/* As wide as the percentage and the eye of the categories. */}
                <span className="w-[4.5rem]" />
              </div>
            )}
          </div>
        </section>
      )}

      {month && !ofYear && (
        <div key="month" className={enterClass}>
          <MonthCard
            label="支出"
            months={months}
            month={month}
            total={totals.get(month) ?? 0}
            onMonthChange={setSelected}
            action={
              <button
                type="button"
                onClick={() => setOfYear(true)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-stone-100 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-200"
              >
                <ChartColumn className="h-4 w-4" />
                看全年
              </button>
            }
          >
            {shown.length > 0 && (
              <div className="mt-6">
                <CategoryBar
                  amounts={monthByCategory}
                  selected={category}
                  onSelect={setSelectedCategory}
                />
                <div className="mt-6 border-t border-stone-100 pt-6">
                  <MonthTrend
                    key={month}
                    title={`${category?.name ?? '全部'}累計支出`}
                    current={{ name: monthName(month), totals: runningTotals(month, logs) }}
                    previous={
                      lastMonth && lastMonthExpenses.length > 0
                        ? {
                            name: monthName(lastMonth),
                            totals: runningTotals(lastMonth, inCategory(lastMonthExpenses)),
                          }
                        : undefined
                    }
                  />
                </div>
              </div>
            )}
          </MonthCard>
        </div>
      )}

      {month && !ofYear && (
        <section ref={listRef} className={`${cardClass} ${scrollTargetClass}`}>
          <h3 className="text-lg font-semibold text-stone-900">
            {monthTitle(month)}
            {category?.name ?? ''}明細
            {logs.length > 0 && (
              <span className="ml-2 text-sm font-medium text-stone-500">{logs.length} 筆</span>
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
          {logs.length > LISTED_AT_FIRST && (
            <button
              type="button"
              onClick={() => setExpanded(expanded === month ? null : month)}
              className={`mt-4 w-full ${buttonClass}`}
            >
              {expanded === month ? '顯示較少' : `顯示更多（還有 ${logs.length - LISTED_AT_FIRST} 筆）`}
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
