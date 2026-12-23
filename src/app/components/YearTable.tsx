type Props = {
  years: string[];
  /** Takes a month as yyyy-MM. Null when nothing was logged. */
  valueOf: (month: string) => number | null;
};

const months = Array.from({ length: 12 }, (_, index) => index + 1);

/** Months down and years across, with totals, like the summary in the Google Sheet. */
export function YearTable({ years, valueOf }: Props) {
  const value = (year: string, month: number) => valueOf(`${year}-${String(month).padStart(2, '0')}`);
  const sum = (values: (number | null)[]) =>
    values.some(entry => entry !== null)
      ? values.reduce<number>((total, entry) => total + (entry ?? 0), 0)
      : null;

  const rows = [
    ...months.map(month => ({
      label: `${month}月`,
      values: years.map(year => value(year, month)),
    })),
    { label: '合計', values: years.map(year => sum(months.map(month => value(year, month)))) },
  ];

  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full whitespace-nowrap text-right text-[10px] tabular-nums text-stone-900 sm:text-sm">
        <thead>
          <tr className="border-b border-stone-300 text-stone-500">
            <th />
            {[...years, '合計'].map(heading => (
              <th key={heading} className="py-2 pl-1 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, values }) => (
            <tr
              key={label}
              className="border-b border-stone-100 last:border-b-0 last:border-t last:border-t-stone-300 last:font-semibold"
            >
              <th className="py-2 text-left font-medium text-stone-500">{label}</th>
              {[...values, sum(values)].map((entry, column) => (
                <td
                  key={years[column] ?? 'total'}
                  className={`py-2 pl-1 ${column === years.length ? 'font-semibold' : ''} ${
                    entry !== null && entry < 0 ? 'text-rose-700' : ''
                  }`}
                >
                  {entry?.toLocaleString()}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
