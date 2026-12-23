import { money } from './BarChart';
import { MonthCard, dayTitle, pad } from './MonthCard';

type Props = {
  /** Revenue by date, as yyyy-MM-dd. */
  days: Map<string, number>;
  /** The months with any log, oldest first. */
  months: string[];
  month: string;
  onMonthChange: (month: string) => void;
};

// Weeks start on Monday, to keep a weekend together.
const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const FIRST_WEEKEND_COLUMN = 5;

/** Revenue for each day of one month, and the average for each weekday. */
export function DailyCalendar({ days, months, month, onMonthChange }: Props) {
  const [year, monthNumber] = month.split('-').map(Number);
  const emptyBefore = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, monthNumber, 0).getDate();

  const cells = Array.from({ length: dayCount }, (_, index) => {
    const date = `${month}-${pad(index + 1)}`;
    return {
      date,
      day: index + 1,
      column: (emptyBefore + index) % 7,
      revenue: days.get(date) ?? null,
    };
  });
  const logged = cells.flatMap(({ column, revenue }) => (revenue === null ? [] : [{ column, revenue }]));
  const highest = Math.max(1, ...logged.map(({ revenue }) => revenue));

  // Days without a log are left out, because the café may have been closed.
  const averages = weekdays.map((_, column) => {
    const revenues = logged.filter(entry => entry.column === column).map(({ revenue }) => revenue);
    return revenues.length === 0
      ? null
      : Math.round(revenues.reduce((sum, revenue) => sum + revenue, 0) / revenues.length);
  });
  const highestAverage = Math.max(1, ...averages.map(average => average ?? 0));

  return (
    <MonthCard
      label="每日營業額"
      months={months}
      month={month}
      total={logged.reduce((sum, { revenue }) => sum + revenue, 0)}
      onMonthChange={onMonthChange}
    >
      <div className="mt-6 grid grid-cols-7 gap-1">
        {weekdays.map(weekday => (
          <div key={weekday} className="pb-1 text-center text-sm text-stone-500">
            {weekday}
          </div>
        ))}
        {cells.map(({ date, day, revenue }, index) => (
          <div
            key={date}
            title={`${dayTitle(date)} ${revenue === null ? '無紀錄' : money(revenue)}`}
            className={`min-h-14 rounded-lg p-1 sm:min-h-16 sm:p-2 ${
              revenue === null ? 'border border-dashed border-stone-200' : ''
            }`}
            style={{
              gridColumnStart: index === 0 ? emptyBefore + 1 : undefined,
              background:
                revenue === null
                  ? undefined
                  : `rgb(5 150 105 / ${0.06 + (Math.max(0, revenue) / highest) * 0.44})`,
            }}
          >
            <span className={`block text-xs ${revenue === null ? 'text-stone-400' : 'text-stone-600'}`}>
              {day}
            </span>
            {revenue !== null && (
              <span className="mt-1 block text-right text-[11px] font-semibold tabular-nums text-stone-900 sm:text-base">
                {revenue.toLocaleString()}
              </span>
            )}
          </div>
        ))}
      </div>

      <h4 className="mt-8 text-sm font-medium text-stone-500">平均每日營業額</h4>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center">
        {averages.map((average, column) => (
          <div key={weekdays[column]}>
            <div className="flex h-28 flex-col items-center justify-end">
              {average !== null && (
                <>
                  <span className="text-xs font-semibold tabular-nums text-stone-900 sm:text-sm">
                    {average.toLocaleString()}
                  </span>
                  <span
                    className={`mt-1 w-3/5 max-w-9 rounded-t ${
                      column >= FIRST_WEEKEND_COLUMN ? 'bg-caramel' : 'bg-stone-400'
                    }`}
                    style={{ height: `${(Math.max(0, average) / highestAverage) * 80}%` }}
                  />
                </>
              )}
            </div>
            <div className="border-t border-stone-300 pt-1 text-sm text-stone-500">{weekdays[column]}</div>
          </div>
        ))}
      </div>
    </MonthCard>
  );
}
