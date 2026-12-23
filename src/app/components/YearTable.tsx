import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cardClass } from './MonthCard';

type Props = {
  title: string;
  years: string[];
  /** Takes a month as yyyy-MM. Null when nothing was logged. */
  valueOf: (month: string) => number | null;
  /** The colour behind the largest month, as red, green and blue. Smaller months are lighter. */
  tint: string;
};

const LOSS_TINT = '225 29 72';

const months = Array.from({ length: 12 }, (_, index) => index + 1);

/** The table behind a button, because it is long and rarely needed. */
export function YearTable({ title, ...table }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <section className={cardClass}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
        className="flex w-full items-center justify-between text-left text-lg font-semibold text-stone-900"
      >
        {title}
        <ChevronDown className={`h-5 w-5 text-stone-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <Table {...table} />}
    </section>
  );
}

/** Months down and years across, with totals, like the summary in the Google Sheet. */
function Table({ years, valueOf, tint }: Omit<Props, 'title'>) {
  const value = (year: string, month: number) => valueOf(`${year}-${String(month).padStart(2, '0')}`);
  const sum = (values: (number | null)[]) =>
    values.some(entry => entry !== null)
      ? values.reduce<number>((total, entry) => total + (entry ?? 0), 0)
      : null;

  const highest = Math.max(
    1,
    ...years.flatMap(year => months.map(month => value(year, month) ?? 0))
  );
  const background = (entry: number | null) => {
    if (!entry) return undefined;
    return entry < 0 ? `rgb(${LOSS_TINT} / 0.2)` : `rgb(${tint} / ${(entry / highest) * 0.5})`;
  };

  const rows = [
    ...months.map(month => ({
      label: `${month}月`,
      tinted: true,
      values: years.map(year => value(year, month)),
    })),
    { label: '合計', tinted: false, values: years.map(year => sum(months.map(month => value(year, month)))) },
  ];

  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full border-separate border-spacing-px sm:border-spacing-0.5 whitespace-nowrap text-right text-[10px] tabular-nums text-stone-900 sm:text-sm">
        <thead>
          <tr className="text-stone-500">
            <th />
            {[...years, '合計'].map(heading => (
              <th key={heading} className="px-0.5 py-2 font-medium sm:px-2">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, tinted, values }) => (
            <tr
              key={label}
              className="last:font-semibold"
            >
              <th className="py-2 text-left font-medium text-stone-500">{label}</th>
              {[...values, sum(values)].map((entry, column) => (
                <td
                  key={years[column] ?? 'total'}
                  style={{ background: tinted && column < years.length ? background(entry) : undefined }}
                  className={`rounded-md px-0.5 py-2 sm:px-2 ${column === years.length ? 'font-semibold' : ''} ${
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
