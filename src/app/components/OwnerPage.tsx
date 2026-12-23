import { useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, FlaskConical } from 'lucide-react';
import type { Mode } from './Inventory';
import { LogSummary, money, toDetails } from './LogSummary';
import { TestModeDialog } from './TestMode';
import { fetchOwnerLogs, groupByMonth, type DailyLog, type MonthlyLog } from '../sheets';

type Tab = 'days' | 'months';

const tabs: [Tab, string][] = [
  ['days', '每日'],
  ['months', '每月'],
];

const monthLabel = (month: string) => `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

function dayLabel(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = '日一二三四五六'[new Date(year, month - 1, day).getDay()];
  return `${month}/${day}（${weekday}）`;
}

const codeErrors = {
  wrong: '安全碼不對',
  locked: '輸入錯誤太多次，請一小時後再試',
  not_set: 'Google Sheet 尚未設定安全碼',
  failed: '無法連線到 Google Sheet，請再試一次',
};

type Props = {
  mode: Mode;
  onEnterTest: () => void;
};

/** Asks for the code each time it is opened, because helpers share the device. */
export function OwnerPage({ mode, onEnterTest }: Props) {
  const [months, setMonths] = useState<MonthlyLog[] | null>(null);

  return months ? (
    <History months={months} onEnterTest={mode === 'live' ? onEnterTest : undefined} />
  ) : (
    <CodeForm mode={mode} onUnlock={logs => setMonths(groupByMonth(logs))} />
  );
}

function CodeForm({ mode, onUnlock }: { mode: Mode; onUnlock: (logs: DailyLog[]) => void }) {
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<keyof typeof codeErrors | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (checking || !code.trim()) return;
    setChecking(true);
    setError(null);

    try {
      // Chinese keyboards can type full-width digits.
      const result = await fetchOwnerLogs(mode, code.normalize('NFKC').trim());
      if (result.status === 'ok') {
        onUnlock(result.logs);
        return;
      }
      setCode('');
      setError(result.status);
    } catch (reason) {
      console.error('Failed to open the owner page:', reason);
      setError('failed');
    }
    setChecking(false);
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-md px-4 py-8 md:px-6">
      <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold tracking-tight">老闆專區</h2>
        <label htmlFor="owner-code" className="mt-4 block text-sm font-medium text-stone-500">
          安全碼
        </label>
        {/* Not a password field, so the shared device never offers to save the code. */}
        <input
          id="owner-code"
          type="text"
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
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
          {checking ? '確認中…' : '進入'}
        </button>
      </div>
    </form>
  );
}

type HistoryProps = {
  months: MonthlyLog[];
  /** Left out in test mode, where the banner leads back to live mode. */
  onEnterTest?: () => void;
};

/** Past daily logs and monthly totals. */
function History({ months, onEnterTest }: HistoryProps) {
  const [tab, setTab] = useState<Tab>('days');
  /** Index into months, which start with the newest. */
  const [selected, setSelected] = useState(0);
  const [askingTest, setAskingTest] = useState(false);

  const current = months[selected];

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">老闆專區</h2>
        <div className="flex gap-1 rounded-2xl border border-stone-200 bg-white p-1">
          {tabs.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
              className={`rounded-xl px-5 py-2 text-sm font-semibold transition ${
                tab === value ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!current && <p className="text-stone-500">尚無結算紀錄</p>}

      {current && tab === 'days' && (
        <>
          <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <MonthButton
                label="上個月"
                disabled={selected === months.length - 1}
                onClick={() => setSelected(selected + 1)}
              >
                <ChevronLeft className="h-5 w-5" />
              </MonthButton>
              <h3 className="text-lg font-semibold text-stone-900">{monthLabel(current.month)}</h3>
              <MonthButton
                label="下個月"
                disabled={selected === 0}
                onClick={() => setSelected(selected - 1)}
              >
                <ChevronRight className="h-5 w-5" />
              </MonthButton>
            </div>
            <LogSummary logs={[{ title: '', log: current.total }]} />
          </div>

          <ul className="divide-y divide-stone-100 overflow-hidden rounded-[28px] border border-stone-200 bg-white shadow-sm">
            {current.days.map(log => (
              <LogRow key={log.date} title={dayLabel(log.date)} log={log} />
            ))}
          </ul>
        </>
      )}

      {tab === 'months' && months.length > 0 && (
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-[28px] border border-stone-200 bg-white shadow-sm">
          {months.map(({ month, total, days }, index) => (
            <LogRow
              key={month}
              title={monthLabel(month)}
              log={total}
              extra={['營業天數', `${days.length} 天`]}
              onOpenDays={() => {
                setSelected(index);
                setTab('days');
                window.scrollTo(0, 0);
              }}
            />
          ))}
        </ul>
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

type MonthButtonProps = {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
};

function MonthButton({ label, disabled, onClick, children }: MonthButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-2xl border border-stone-200 p-3 text-stone-700 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:text-stone-300 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

type LogRowProps = {
  title: string;
  log: DailyLog;
  extra?: [string, string];
  onOpenDays?: () => void;
};

/** One day or month: revenue up front, the breakdown on tap. */
function LogRow({ title, log, extra, onOpenDays }: LogRowProps) {
  const [expanded, setExpanded] = useState(false);
  const details = [...(extra ? [extra] : []), ...toDetails(log)];

  return (
    <li>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(prev => !prev)}
        className="flex w-full items-center gap-3 px-6 py-4 text-left transition hover:bg-stone-50"
      >
        <span className="font-medium text-stone-700">{title}</span>
        <span className="ml-auto text-2xl font-semibold tabular-nums tracking-tight text-stone-900">
          {money(log.revenue)}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-stone-500 transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="bg-stone-50 px-6 pb-4 pt-1">
          <dl className="text-sm text-stone-700">
            {details.map(([label, value]) => (
              <div key={label} className="flex justify-between border-b border-stone-200 py-2 last:border-0">
                <dt>{label}</dt>
                <dd className="font-semibold tabular-nums text-stone-900">{value}</dd>
              </div>
            ))}
          </dl>
          {onOpenDays && (
            <button
              type="button"
              onClick={onOpenDays}
              className="mt-2 w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              查看每日紀錄
            </button>
          )}
        </div>
      )}
    </li>
  );
}
