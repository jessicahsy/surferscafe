import { useState, type FormEvent } from 'react';
import { FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import type { Mode } from './Inventory';
import { BarChart, money, type Bar } from './BarChart';
import { Expenses } from './Expenses';
import { MonthCard, cardClass, dayTitle, monthTitle, monthsOf, pad } from './MonthCard';
import { TestModeDialog } from './TestMode';
import { YearTable } from './YearTable';
import { fetchHistory, type SalesHistory } from '../sheets';

const tabs = [
  ['months', '每月'],
  ['years', '每年'],
  ['days', '每日'],
  ['expenses', '支出'],
] as const;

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
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('months');
  const [askingTest, setAskingTest] = useState(false);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">營業紀錄</h2>
        <div className="flex gap-1 rounded-2xl border border-stone-200 bg-white p-1">
          {tabs.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold transition sm:px-4 ${
                tab === value ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'months' && <Months months={history.months} />}
      {tab === 'years' && <Years months={history.months} />}
      {tab === 'days' && <Days days={history.days} />}
      {tab === 'expenses' && (
        <Expenses mode={mode} expenses={history.expenses} onChanged={onReload} />
      )}

      {onEnterTest && (
        <button
          type="button"
          onClick={() => setAskingTest(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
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

type Sums = { revenue: number; expense: number };

const measures = [
  { title: '營業額', of: (sums: Sums) => sums.revenue },
  { title: '盈餘（營業額 − 支出）', of: (sums: Sums) => sums.revenue - sums.expense },
];

const yearsOf = (months: SalesHistory['months']) =>
  [...new Set([...months.keys()].map(month => month.slice(0, 4)))].sort();

/** Revenue and profit for every month, one column per year. */
function Months({ months }: { months: SalesHistory['months'] }) {
  if (months.size === 0) return <p className="text-stone-500">尚無結算紀錄</p>;

  const years = yearsOf(months);
  const keys = years.flatMap(year => range(12).map(index => `${year}-${pad(index + 1)}`));

  return measures.map(measure => {
    const valueOf = (month: string) => {
      const sums = months.get(month);
      return sums ? measure.of(sums) : null;
    };

    return (
      <section key={measure.title} className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">{measure.title}</h3>
        <BarChart
          bars={keys.map(month => ({
            key: month,
            title: monthTitle(month),
            axisLabel: month.endsWith('-01') ? month.slice(0, 4) : '',
            value: valueOf(month),
          }))}
        />
        <YearTable years={years} valueOf={valueOf} />
      </section>
    );
  });
}

/** Revenue and profit for every year. */
function Years({ months }: { months: SalesHistory['months'] }) {
  if (months.size === 0) return <p className="text-stone-500">尚無結算紀錄</p>;

  const thisYear = String(new Date().getFullYear());

  return measures.map(measure => {
    const bars = yearsOf(months).map(year => {
      const unfinished = year === thisYear;
      const value = [...months]
        .filter(([month]) => month.startsWith(year))
        .reduce((sum, [, sums]) => sum + measure.of(sums), 0);
      return {
        key: year,
        title: unfinished ? `${year}（至今）` : year,
        axisLabel: unfinished ? `${year}\n至今` : year,
        value,
      };
    });

    return (
      <section key={measure.title} className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">{measure.title}</h3>
        <BarChart bars={bars} />
        <AmountList bars={bars} />
      </section>
    );
  });
}

function AmountList({ bars }: { bars: Bar[] }) {
  return (
    <ul className="mt-6 gap-x-10 text-sm sm:columns-2">
      {bars.map(({ key, title, value }) => (
        <li key={key} className="flex break-inside-avoid justify-between border-b border-stone-100 py-2">
          <span className="text-stone-700">{title}</span>
          <span
            className={`font-semibold tabular-nums ${(value ?? 0) < 0 ? 'text-rose-700' : 'text-stone-900'}`}
          >
            {money(value ?? 0)}
          </span>
        </li>
      ))}
    </ul>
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
      <AmountList bars={logged} />
    </MonthCard>
  );
}
