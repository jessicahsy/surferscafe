import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { money } from './BarChart';
import { expenseCategories, type ExpenseCategory } from '../expenseCategories';

type Props = {
  amounts: Map<ExpenseCategory, number>;
  /** Categories left out of the pie. */
  hidden: ExpenseCategory[];
  onToggle: (category: ExpenseCategory) => void;
};

const RADIUS = 50;

/** A slice from one share of the circle to another, clockwise from the top. */
function slicePath(from: number, to: number) {
  const point = (share: number) =>
    `${RADIUS * Math.sin(share * 2 * Math.PI)} ${-RADIUS * Math.cos(share * 2 * Math.PI)}`;
  return `M0 0L${point(from)}A${RADIUS} ${RADIUS} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)}Z`;
}

/** Spending by category. Tapping a category leaves it out, so one large purchase cannot hide the rest. */
export function CategoryPie({ amounts, hidden, onToggle }: Props) {
  const [pointed, setPointed] = useState<ExpenseCategory | null>(null);

  const amountOf = (category: ExpenseCategory) => amounts.get(category) ?? 0;
  const isShown = (category: ExpenseCategory) => !hidden.includes(category);
  const total = expenseCategories.filter(isShown).reduce((sum, category) => sum + amountOf(category), 0);

  const percent = (category: ExpenseCategory) => {
    const share = (amountOf(category) / total) * 100;
    return share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
  };

  let end = 0;
  const slices = expenseCategories
    .filter(category => isShown(category) && amountOf(category) > 0)
    .map(category => {
      const start = end;
      end += amountOf(category) / total;
      return { category, start, end };
    });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
      <svg aria-hidden viewBox="-51 -51 102 102" className="w-44 shrink-0 md:w-52">
        {slices.length === 0 && <circle r={RADIUS} className="fill-stone-100" />}
        {slices.map(({ category, start, end }) => {
          const props = {
            fill: category.color,
            opacity: pointed && pointed !== category && isShown(pointed) ? 0.35 : 1,
            onPointerEnter: () => setPointed(category),
            onPointerLeave: () => setPointed(null),
          };
          // An arc that ends where it starts draws nothing.
          return slices.length === 1 ? (
            <circle key={category.name} r={RADIUS} {...props} />
          ) : (
            <path key={category.name} d={slicePath(start, end)} stroke="white" strokeLinejoin="round" {...props} />
          );
        })}
      </svg>

      <ul className="w-full min-w-0 flex-1">
        {expenseCategories.map(category => {
          const shown = isShown(category);
          const Icon = shown ? Eye : EyeOff;
          return (
            <li key={category.name}>
              <button
                type="button"
                aria-pressed={shown}
                onClick={() => onToggle(category)}
                onPointerEnter={event => event.pointerType === 'mouse' && setPointed(category)}
                onPointerLeave={() => setPointed(null)}
                className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-stone-50 ${
                  shown ? 'text-stone-900' : 'text-stone-500'
                } ${pointed === category ? 'bg-stone-50' : ''}`}
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-sm"
                  style={{ background: shown ? category.color : '#e7e5e4' }}
                />
                <span className={`flex-1 ${shown ? '' : 'line-through'}`}>{category.name}</span>
                <span className="font-semibold tabular-nums">{money(amountOf(category))}</span>
                <span className="w-11 text-right text-sm tabular-nums text-stone-500">
                  {shown && total > 0 ? percent(category) : ''}
                </span>
                <Icon className="h-4 w-4 shrink-0 text-stone-400" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
