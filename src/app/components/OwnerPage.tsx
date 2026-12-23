import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, FlaskConical } from 'lucide-react';
import type { Mode } from './Inventory';
import { LogSummary, money, toDetails } from './LogSummary';
import { TestModeDialog } from './TestMode';
import { RevenueChart } from './RevenueChart';
import { toRanges, type Granularity } from '../periods';
import { fetchOwnerLogs, type DailyLog } from '../sheets';

const granularities: [Granularity, string][] = [
  ['day', '日'],
  ['week', '週'],
  ['month', '月'],
  ['year', '年'],
];

/** Where the button in an opened row leads: the same period in more detail. */
const finer: Partial<Record<Granularity, { granularity: Granularity; label: string }>> = {
  month: { granularity: 'day', label: '查看每日紀錄' },
  year: { granularity: 'month', label: '查看每月紀錄' },
};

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
  const [logs, setLogs] = useState<DailyLog[] | null>(null);

  return logs ? (
    <History logs={logs} onEnterTest={mode === 'live' ? onEnterTest : undefined} />
  ) : (
    <CodeForm mode={mode} onUnlock={setLogs} />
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
  logs: DailyLog[];
  /** Left out in test mode, where the banner leads back to live mode. */
  onEnterTest?: () => void;
};

/** Revenue as a chart, with the logs behind it below. */
function History({ logs, onEnterTest }: HistoryProps) {
  const [granularity, setGranularity] = useState<Granularity>('day');
  /** Null shows the newest range. */
  const [rangeKey, setRangeKey] = useState<string | null>(null);
  const [askingTest, setAskingTest] = useState(false);

  const ranges = useMemo(() => toRanges(logs, granularity), [logs, granularity]);
  const index = Math.max(0, ranges.findIndex(range => range.key === rangeKey));
  const current = ranges[index];
  const detail = finer[granularity];

  const show = (next: Granularity, key: string | null) => {
    setGranularity(next);
    setRangeKey(key);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">營業紀錄</h2>
        <div className="flex gap-1 rounded-2xl border border-stone-200 bg-white p-1">
          {granularities.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={granularity === value}
              onClick={() => show(value, null)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                granularity === value ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!current && <p className="text-stone-500">尚無結算紀錄</p>}

      {current && (
        <>
          <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <RangeButton
                label="較早"
                disabled={index === ranges.length - 1}
                onClick={() => setRangeKey(ranges[index + 1].key)}
              >
                <ChevronLeft className="h-5 w-5" />
              </RangeButton>
              <h3 className="text-lg font-semibold text-stone-900">{current.title}</h3>
              <RangeButton
                label="較晚"
                disabled={index === 0}
                onClick={() => setRangeKey(ranges[index - 1].key)}
              >
                <ChevronRight className="h-5 w-5" />
              </RangeButton>
            </div>
            <LogSummary logs={[{ title: '', log: current.total }]} />
            <RevenueChart key={`${granularity} ${current.key}`} periods={current.periods} />
          </div>

          <ul className="divide-y divide-stone-100 overflow-hidden rounded-[28px] border border-stone-200 bg-white shadow-sm">
            {[...current.periods].reverse().map(
              ({ key, title, total, dayCount }) =>
                total && (
                  <LogRow
                    key={key}
                    title={title}
                    log={total}
                    extra={granularity === 'day' ? undefined : ['營業天數', `${dayCount} 天`]}
                    detail={
                      detail && {
                        label: detail.label,
                        onOpen: () => {
                          show(detail.granularity, key);
                          window.scrollTo(0, 0);
                        },
                      }
                    }
                  />
                )
            )}
          </ul>
        </>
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

type RangeButtonProps = {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
};

function RangeButton({ label, disabled, onClick, children }: RangeButtonProps) {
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
  detail?: { label: string; onOpen: () => void };
};

/** One period: revenue up front, the breakdown on tap. */
function LogRow({ title, log, extra, detail }: LogRowProps) {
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
          {detail && (
            <button
              type="button"
              onClick={detail.onOpen}
              className="mt-2 w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              {detail.label}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
