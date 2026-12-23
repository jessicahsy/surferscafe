import { money } from './BarChart';
import { LineChart } from './LineChart';
import { monthBefore, pad } from './MonthCard';
import { formatLocalDateKey } from '../orderMath';

type Entry = { date: string; amount: number };

type Props = {
  title: string;
  month: string;
  /** This month's. */
  entries: Entry[];
  /** Last month's, or null when there is nothing to compare. */
  previous: Entry[] | null;
};

const AXIS_DAYS = [1, 5, 10, 15, 20, 25, 30];

const monthName = (month: string) => `${Number(month.slice(5))}月`;

/** The total by each day of a month. This month stops at today, or at an entry dated later. */
function runningTotals(month: string, entries: Entry[]) {
  const [year, monthNumber] = month.split('-').map(Number);
  const today = formatLocalDateKey(new Date());
  const lastDay = today.startsWith(month)
    ? Math.max(Number(today.slice(8)), ...entries.map(({ date }) => Number(date.slice(8))))
    : new Date(year, monthNumber, 0).getDate();

  let total = 0;
  return Array.from({ length: lastDay }, (_, index) => {
    const date = `${month}-${pad(index + 1)}`;
    total += entries.filter(entry => entry.date === date).reduce((sum, { amount }) => sum + amount, 0);
    return total;
  });
}

/** One month against the month before. Running totals, because daily amounts would only show as spikes. */
export function MonthTrend({ title, month, entries, previous }: Props) {
  const lastMonth = monthBefore(month);
  const current = { name: monthName(month), color: '#1c1917', values: runningTotals(month, entries) };
  const before = previous && {
    name: monthName(lastMonth),
    color: '#a8a29e',
    values: runningTotals(lastMonth, previous),
  };
  const days = Math.max(28, current.values.length, before?.values.length ?? 0);

  return (
    <LineChart
      // The day pointed at belongs to one month.
      key={month}
      title={title}
      lines={before ? [current, before] : [current]}
      labels={Array.from({ length: days }, (_, index) =>
        AXIS_DAYS.includes(index + 1) ? String(index + 1) : ''
      )}
      initial={current.values.length - 1}
      nameOf={index => `${index + 1}日`}
      // A shorter month has reached its total by its last day.
      valueAfterEnd={line => (line === before ? line.values[line.values.length - 1] : undefined)}
      format={money}
    />
  );
}
