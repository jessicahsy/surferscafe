import { useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, FlaskConical, Package, ReceiptText } from 'lucide-react';
import { toast } from 'sonner';
import type { Mode } from './Inventory';
import { Items, type ItemsProps } from './Items';
import { BarChart, money } from './BarChart';
import { Expenses } from './Expenses';
import { ArrowButton, MonthCard, buttonClass, cardClass, dayTitle, monthTitle, monthsOf, pad } from './MonthCard';
import { TestModeDialog } from './TestMode';
import { YearTable } from './YearTable';
import { fetchHistory, type SalesHistory } from '../sheets';

type Sums = { revenue: number; expense: number };

type Measure = {
  name: string;
  of: (sums: Sums) => number;
  /** Whether more is better. Spending is neither. */
  moreIsBetter: boolean;
  tint: string;
};

// Named after the tabs of the Google Sheet.
const measures: Measure[] = [
  { name: '收入', of: sums => sums.revenue, moreIsBetter: true, tint: '5 150 105' },
  { name: '支出', of: sums => sums.expense, moreIsBetter: false, tint: '120 113 108' },
  { name: '利潤', of: sums => sums.revenue - sums.expense, moreIsBetter: true, tint: '5 150 105' },
];

/** Keeps helpers from opening the page by accident. It is not security: this code is public. */
const OWNER_CODE = '261';

const codeErrors = {
  wrong: '安全碼不對',
  failed: '無法讀取 Google Sheet 的結算紀錄，請再試一次',
};

type Props = {
  mode: Mode;
  items: Omit<ItemsProps, 'mode' | 'onBack'>;
  onEnterTest: () => void;
};

/** Asks for the code each time it is opened, because helpers share the device. */
export function OwnerPage({ mode, items, onEnterTest }: Props) {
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
      items={items}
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
  items: Props['items'];
  onReload: () => void;
  /** Left out in test mode, where the banner leads back to live mode. */
  onEnterTest?: () => void;
};

function History({ mode, history, items, onReload, onEnterTest }: HistoryProps) {
  const [page, setPage] = useState<'history' | 'items' | 'expenses'>('history');
  const [askingTest, setAskingTest] = useState(false);

  if (page === 'items') {
    return <Items mode={mode} {...items} onBack={() => setPage('history')} />;
  }

  if (page === 'expenses') {
    return (
      <Expenses
        mode={mode}
        expenses={history.expenses}
        onChanged={onReload}
        onBack={() => setPage('history')}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">營業紀錄</h2>
        <div className="flex gap-3">
          <button type="button" onClick={() => setPage('items')} className={buttonClass}>
            <Package className="h-4 w-4" />
            品項管理
          </button>
          <button type="button" onClick={() => setPage('expenses')} className={buttonClass}>
            <ReceiptText className="h-4 w-4" />
            支出記錄
          </button>
        </div>
      </div>

      {history.months.size === 0 ? (
        <p className="text-stone-500">尚無結算紀錄</p>
      ) : (
        <Overview history={history} />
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

/** One year against the year before, then every year side by side. */
function Overview({ history: { months, days } }: { history: SalesHistory }) {
  const years = [...new Set([...months.keys()].map(month => month.slice(0, 4)))].sort();
  const [year, setYear] = useState(years[years.length - 1]);
  const [measure, setMeasure] = useState(measures[0]);
  const [month, setMonth] = useState<string | null>(null);

  const now = new Date();
  const isThisYear = year === String(now.getFullYear());
  const lastYear = String(Number(year) - 1);
  const yearIndex = years.indexOf(year);
  const hasLastYear = years.includes(lastYear);

  const valueOf = (key: string, { of }: Measure) => {
    const sums = months.get(key);
    return sums ? of(sums) : null;
  };
  /** Adds up the first months of a year. */
  const total = (of: Measure, inYear: string, count = 12) =>
    range(count).reduce((sum, index) => sum + (valueOf(`${inYear}-${pad(index + 1)}`, of) ?? 0), 0);

  // This month is not over, so comparing it with a whole month would look like a drop.
  const comparedMonths = isThisYear ? now.getMonth() : 12;

  const showYear = (next: string) => {
    setYear(next);
    setMonth(null);
  };

  const dailyMonths = monthsOf(days.keys());

  return (
    <>
      <section className={cardClass}>
        <div className="flex items-center justify-between">
          <ArrowButton
            label="上一年"
            disabled={yearIndex === 0}
            onClick={() => showYear(years[yearIndex - 1])}
          >
            <ChevronLeft className="h-5 w-5" />
          </ArrowButton>
          <h3 className="text-2xl font-semibold tracking-tight text-stone-900">
            {year}
            {isThisYear && <span className="ml-2 text-base font-medium text-stone-500">至今</span>}
          </h3>
          <ArrowButton
            label="下一年"
            disabled={yearIndex === years.length - 1}
            onClick={() => showYear(years[yearIndex + 1])}
          >
            <ChevronRight className="h-5 w-5" />
          </ArrowButton>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 md:gap-3">
          {measures.map(option => (
            <button
              key={option.name}
              type="button"
              aria-pressed={option === measure}
              onClick={() => setMeasure(option)}
              className={`min-w-0 rounded-2xl border-2 p-2.5 text-left transition md:p-4 ${
                option === measure
                  ? 'border-stone-900 bg-white'
                  : 'border-transparent bg-stone-50 hover:bg-stone-100'
              }`}
            >
              <span className="block text-sm font-medium text-stone-500">{option.name}</span>
              <span className="mt-1 block text-lg font-semibold tracking-tight text-stone-900 md:text-3xl">
                {money(total(option, year))}
              </span>
              {hasLastYear && comparedMonths > 0 && (
                <Change
                  label={isThisYear && comparedMonths < 12 ? `1–${comparedMonths}月較去年` : '較去年'}
                  current={total(option, year, comparedMonths)}
                  previous={total(option, lastYear, comparedMonths)}
                  moreIsBetter={option.moreIsBetter}
                />
              )}
            </button>
          ))}
        </div>

        <div className="mt-6 flex gap-4 text-sm text-stone-700">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-sky-700" />
            {year}
          </span>
          {hasLastYear && (
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-stone-400" />
              {lastYear}
            </span>
          )}
        </div>

        <BarChart
          bars={range(12).map(index => {
            const key = `${year}-${pad(index + 1)}`;
            return {
              key,
              title: `${index + 1}月`,
              axisLabel: String(index + 1),
              value: valueOf(key, measure),
              previous: hasLastYear ? valueOf(`${lastYear}-${pad(index + 1)}`, measure) : undefined,
            };
          })}
          selected={month}
          onSelect={key => setMonth(key === month ? null : key)}
        />

        {month && !dailyMonths.includes(month) && (
          <p className="mt-4 text-center text-sm text-stone-500">{monthTitle(month)}沒有每日紀錄</p>
        )}
        {!month && dailyMonths.some(key => key.startsWith(year)) && (
          <p className="mt-4 text-center text-sm text-stone-500">點一個月份看每日營業額</p>
        )}
      </section>

      {month && dailyMonths.includes(month) && (
        <Days
          days={days}
          months={dailyMonths}
          month={month}
          onMonthChange={next => {
            setYear(next.slice(0, 4));
            setMonth(next);
          }}
        />
      )}

      <section className={cardClass}>
        <h3 className="text-lg font-semibold text-stone-900">歷年比較：{measure.name}</h3>
        <YearTable years={years} valueOf={key => valueOf(key, measure)} tint={measure.tint} />
      </section>
    </>
  );
}

type ChangeProps = {
  label: string;
  current: number;
  previous: number;
  moreIsBetter: boolean;
};

function Change({ label, current, previous, moreIsBetter }: ChangeProps) {
  // A percentage of nothing, or of a loss, has no meaning.
  if (previous <= 0) return null;

  const percent = Math.round(((current - previous) / previous) * 100);
  const color = !moreIsBetter || percent === 0
    ? 'text-stone-700'
    : percent > 0
    ? 'text-emerald-700'
    : 'text-rose-700';

  return (
    <span className="mt-1 block text-xs text-stone-500 md:text-sm">
      <span className={`block font-semibold tabular-nums ${color}`}>
        {percent > 0 ? '▲' : percent < 0 ? '▼' : ''} {Math.abs(percent)}%
      </span>
      {label}
    </span>
  );
}

type DaysProps = {
  days: SalesHistory['days'];
  months: string[];
  month: string;
  onMonthChange: (month: string) => void;
};

/** Revenue for each day of one month. */
function Days({ days, months, month, onMonthChange }: DaysProps) {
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
      label="每日營業額"
      months={months}
      month={month}
      total={logged.reduce((sum, bar) => sum + bar.value!, 0)}
      onMonthChange={onMonthChange}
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
