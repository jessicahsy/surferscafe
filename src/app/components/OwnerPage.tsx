import { useState, type FormEvent } from 'react';
import { FlaskConical, ReceiptText } from 'lucide-react';
import { toast } from 'sonner';
import type { Mode } from './Inventory';
import { BarChart, money } from './BarChart';
import { Expenses } from './Expenses';
import { MonthCard, buttonClass, cardClass, dayTitle, monthTitle, monthsOf, pad } from './MonthCard';
import { TestModeDialog } from './TestMode';
import { YearTable } from './YearTable';
import { fetchHistory, type SalesHistory } from '../sheets';

type Sums = { revenue: number; expense: number };

// Named after the tabs of the Google Sheet.
const measures = {
  收入: (sums: Sums) => sums.revenue,
  支出: (sums: Sums) => sums.expense,
  利潤: (sums: Sums) => sums.revenue - sums.expense,
};

const tabs = ['收入', '支出', '利潤', '每日'] as const;

/** Keeps helpers from opening the page by accident. It is not security: this code is public. */
const OWNER_CODE = '261';

const codeErrors = {
  wrong: '安全碼不對',
  failed: '無法讀取 Google Sheet 的結算紀錄，請再試一次',
};

type Props = {
  mode: Mode;
  onEnterTest: () => void;
};

/** Asks for the code each time it is opened, because helpers share the device. */
export function OwnerPage({ mode, onEnterTest }: Props) {
  const [history, setHistory] = useState<SalesHistory | null>(null);

  const reload = () => {
    fetchHistory(mode)
      .then(setHistory)
      .catch(error => {
        console.error('Failed to reload the sales history:', error);
        toast.error('無法重新讀取 Google Sheet，請重新開啟營業紀錄');
      });
  };

  return history ? (
    <History
      mode={mode}
      history={history}
      onReload={reload}
      onEnterTest={mode === 'live' ? onEnterTest : undefined}
    />
  ) : (
    <CodeForm mode={mode} onUnlock={setHistory} />
  );
}

function CodeForm({ mode, onUnlock }: { mode: Mode; onUnlock: (history: SalesHistory) => void }) {
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<keyof typeof codeErrors | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (checking || !code.trim()) return;

    // Chinese keyboards can type full-width digits.
    if (code.normalize('NFKC').trim() !== OWNER_CODE) {
      setCode('');
      setError('wrong');
      return;
    }

    setChecking(true);
    setError(null);
    try {
      onUnlock(await fetchHistory(mode));
    } catch (reason) {
      console.error('Failed to load the sales history:', reason);
      setError('failed');
      setChecking(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-md px-4 py-8 md:px-6">
      <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold tracking-tight">營業紀錄</h2>
        <label htmlFor="owner-code" className="mt-4 block text-sm font-medium text-stone-500">
          安全碼
        </label>
        {/* Not a password field, so the shared device never offers to save the code. */}
        <input
          id="owner-code"
          type="text"
          autoFocus
          autoComplete="off"
          inputMode="numeric"
          value={code}
          onChange={event => setCode(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-2xl tracking-widest text-stone-900 outline-none [-webkit-text-security:disc] focus:border-stone-400"
        />
        {error && (
          <p role="alert" className="mt-3 font-medium text-rose-700">
            {codeErrors[error]}
          </p>
        )}
        <button
          type="submit"
          disabled={checking || !code.trim()}
          className="mt-5 w-full rounded-2xl bg-stone-900 px-4 py-3 font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300"
        >
          {checking ? '讀取中…' : '進入'}
        </button>
      </div>
    </form>
  );
}

type HistoryProps = {
  mode: Mode;
  history: SalesHistory;
  onReload: () => void;
  /** Left out in test mode, where the banner leads back to live mode. */
  onEnterTest?: () => void;
};

function History({ mode, history, onReload, onEnterTest }: HistoryProps) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('收入');
  const [showingExpenses, setShowingExpenses] = useState(false);
  const [askingTest, setAskingTest] = useState(false);

  if (showingExpenses) {
    return (
      <Expenses
        mode={mode}
        expenses={history.expenses}
        onChanged={onReload}
        onBack={() => setShowingExpenses(false)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">營業紀錄</h2>
        <button
          type="button"
          onClick={() => setShowingExpenses(true)}
          className={buttonClass}
        >
          <ReceiptText className="h-4 w-4" />
          支出記錄
        </button>
      </div>

      <div className="flex gap-1 rounded-2xl border border-stone-200 bg-white p-1">
        {tabs.map(name => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
            className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
              tab === name ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      {tab === '每日' ? (
        <Days days={history.days} />
      ) : (
        <Months key={tab} months={history.months} measure={measures[tab]} />
      )}

      {onEnterTest && (
        <button
          type="button"
          onClick={() => setAskingTest(true)}
          className={`w-full ${buttonClass}`}
        >
          <FlaskConical className="h-4 w-4" />
          測試模式
        </button>
      )}

      {onEnterTest && askingTest && (
        <TestModeDialog onConfirm={onEnterTest} onCancel={() => setAskingTest(false)} />
      )}
    </div>
  );
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

type MonthsProps = {
  months: SalesHistory['months'];
  measure: (sums: Sums) => number;
};

/** One measure by month and by year. */
function Months({ months, measure }: MonthsProps) {
  if (months.size === 0) return <p className="text-stone-500">尚無結算紀錄</p>;

  const valueOf = (month: string) => {
    const sums = months.get(month);
    return sums ? measure(sums) : null;
  };
  const years = [...new Set([...months.keys()].map(month => month.slice(0, 4)))].sort();
  const thisYear = String(new Date().getFullYear());

  const monthBars = years.flatMap(year =>
    range(12).map(index => {
      const month = `${year}-${pad(index + 1)}`;
      return {
        key: month,
        title: monthTitle(month),
        axisLabel: index === 0 ? year : '',
        value: valueOf(month),
      };
    })
  );
  const yearBars = years.map(year => {
    const unfinished = year === thisYear;
    return {
      key: year,
      title: unfinished ? `${year}（至今）` : year,
      axisLabel: unfinished ? `${year}\n至今` : year,
      value: monthBars
        .filter(bar => bar.key.startsWith(year))
        .reduce((sum, bar) => sum + (bar.value ?? 0), 0),
    };
  });

  return (
    <>
      <section className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">每月</h3>
        <BarChart bars={monthBars} />
        <YearTable years={years} valueOf={valueOf} />
      </section>
      <section className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">每年</h3>
        <BarChart bars={yearBars} />
        {/* Room for the second line under an unfinished year. */}
        <div className="h-4" />
      </section>
    </>
  );
}

/** Revenue for each day of one month. */
function Days({ days }: { days: SalesHistory['days'] }) {
  const months = monthsOf(days.keys());
  const [month, setMonth] = useState(months[months.length - 1]);

  if (!month) return <p className="text-stone-500">尚無結算紀錄</p>;

  const [year, monthNumber] = month.split('-').map(Number);
  const bars = range(new Date(year, monthNumber, 0).getDate()).map(index => {
    const date = `${month}-${pad(index + 1)}`;
    return {
      key: date,
      title: dayTitle(date),
      axisLabel: index % 7 === 0 ? `${monthNumber}/${index + 1}` : '',
      value: days.get(date) ?? null,
    };
  });
  const logged = bars.filter(bar => bar.value !== null);

  return (
    <MonthCard
      label="營業額"
      months={months}
      month={month}
      total={logged.reduce((sum, bar) => sum + bar.value!, 0)}
      onMonthChange={setMonth}
    >
      <BarChart key={month} bars={bars} />
      <ul className="mt-6 gap-x-10 text-sm sm:columns-2">
        {logged.map(({ key, title, value }) => (
          <li key={key} className="flex break-inside-avoid justify-between border-b border-stone-100 py-2">
            <span className="text-stone-700">{title}</span>
            <span className="font-semibold tabular-nums text-stone-900">{money(value!)}</span>
          </li>
        ))}
      </ul>
    </MonthCard>
  );
}
