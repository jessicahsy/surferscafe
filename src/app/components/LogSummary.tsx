import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { DailyLog } from '../sheets';

type Props = {
  /** One log with an empty title, or two titled logs to compare side by side. */
  logs: { title: string; log: DailyLog }[];
  /** Show the breakdown without a toggle. */
  alwaysOpen?: boolean;
};

export const money = (value: number) => `$${value.toLocaleString()}`;

export function toDetails(log: DailyLog): [string, string][] {
  return [
    // A few early logs have revenue but no order count.
    ['訂單數', log.orders_count === 0 && log.revenue > 0 ? '—' : String(log.orders_count)],
    ['現金', money(log.cash_amount)],
    ['LINE Pay', money(log.line_amount)],
    ['街口支付', money(log.jko_amount)],
    ['刷卡', money(log.card_amount)],
  ];
}

/** Revenue up front, with the breakdown hidden until it is asked for unless `alwaysOpen`. */
export function LogSummary({ logs, alwaysOpen = false }: Props) {
  const [expanded, setExpanded] = useState(false);

  const details = logs.map(({ log }) => toDetails(log));
  const sameRevenue = logs.length > 1 && logs.every(({ log }) => log.revenue === logs[0].log.revenue);
  const sameDetails = details.every(rows => String(rows) === String(details[0]));

  return (
    <div>
      <div className="flex gap-3">
        {logs.map(({ title, log }) => (
          <div key={title} className="flex-1 rounded-2xl bg-stone-50 px-4 py-4">
            <p className="text-sm text-stone-500">{title}營業額</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight text-stone-900">{money(log.revenue)}</p>
          </div>
        ))}
      </div>

      {sameRevenue && (
        <p className="mt-3 text-sm font-medium text-rose-700">
          {sameDetails ? '兩筆紀錄完全相同，可能是重複結算' : '營業額相同，但明細不同'}
        </p>
      )}

      {!alwaysOpen && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(prev => !prev)}
          className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-sm font-medium text-stone-500 transition hover:bg-stone-50"
        >
          {expanded ? '收起明細' : '查看明細'}
          <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}

      {(alwaysOpen || expanded) && (
        <table className="mt-2 w-full text-sm text-stone-700">
          {logs.length > 1 && (
            <thead>
              <tr className="text-stone-500">
                <th />
                {logs.map(({ title }) => (
                  <th key={title} className="py-1 text-right font-medium">{title}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {details[0].map(([label], row) => (
              <tr key={label} className="border-t border-stone-100">
                <td className="py-2">{label}</td>
                {details.map((rows, column) => (
                  <td key={logs[column].title} className="py-2 text-right font-semibold text-stone-900">
                    {rows[row][1]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
