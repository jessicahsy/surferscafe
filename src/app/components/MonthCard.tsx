import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const cardClass = 'rounded-[28px] border border-stone-200 bg-white p-4 shadow-sm md:p-6';

export const buttonClass =
  'flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-100';

export const pad = (value: number) => String(value).padStart(2, '0');

export const monthTitle = (month: string) => `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

/** Takes a date as yyyy-MM-dd. */
export function dayTitle(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${month}/${day}（${'日一二三四五六'[new Date(year, month - 1, day).getDay()]}）`;
}

/** Takes and gives a month as yyyy-MM. */
export function monthBefore(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  return monthNumber === 1 ? `${year - 1}-12` : `${year}-${pad(monthNumber - 1)}`;
}

/** The months of the given dates, oldest first. */
export const monthsOf = (dates: Iterable<string>) =>
  [...new Set([...dates].map(date => date.slice(0, 7)))].sort();

type Props = {
  label: string;
  /** Oldest first. */
  months: string[];
  month: string;
  total: number;
  onMonthChange: (month: string) => void;
  /** Shown under the total. */
  action?: ReactNode;
  children: ReactNode;
};

/** One month at a time, with its total and buttons to the months around it. */
export function MonthCard({ label, months, month, total, onMonthChange, action, children }: Props) {
  const index = months.indexOf(month);

  return (
    <section className={cardClass}>
      <div className="flex items-center justify-between">
        <ArrowButton
          label="上個月"
          disabled={index === 0}
          onClick={() => onMonthChange(months[index - 1])}
        >
          <ChevronLeft className="h-5 w-5" />
        </ArrowButton>
        <div className="text-center">
          <h3 className="text-sm font-medium text-stone-500">
            {monthTitle(month)}
            {label}
          </h3>
          <p className="mt-1 text-4xl font-semibold tracking-tight text-stone-900">
            ${total.toLocaleString()}
          </p>
          {action}
        </div>
        <ArrowButton
          label="下個月"
          disabled={index === months.length - 1}
          onClick={() => onMonthChange(months[index + 1])}
        >
          <ChevronRight className="h-5 w-5" />
        </ArrowButton>
      </div>
      {children}
    </section>
  );
}

type ArrowButtonProps = {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
};

export function ArrowButton({ label, disabled, onClick, children }: ArrowButtonProps) {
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
