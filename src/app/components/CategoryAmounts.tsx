import { Eye, EyeOff } from 'lucide-react';
import { money } from './BarChart';
import { expenseCategories, type ExpenseCategory } from '../expenseCategories';

type Amounts = Map<ExpenseCategory, number>;

const totalOf = (amounts: Amounts, without: ExpenseCategory[] = []) =>
  [...amounts].reduce((sum, [category, amount]) => (without.includes(category) ? sum : sum + amount), 0);

function percent(amount: number, total: number) {
  const share = (amount / total) * 100;
  return share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
}

const Swatch = ({ color }: { color: string }) => (
  <span className="h-3.5 w-3.5 shrink-0 rounded-sm" style={{ background: color }} />
);

type BarProps = {
  amounts: Amounts;
  /** The category whose expenses are listed, or null for all of them. */
  selected: ExpenseCategory | null;
  onSelect: (category: ExpenseCategory | null) => void;
};

/** One month's spending as a single bar split by category, with each amount below it. */
export function CategoryBar({ amounts, selected, onSelect }: BarProps) {
  const total = totalOf(amounts);
  const spent = expenseCategories.filter(category => amounts.has(category));
  const toggle = (category: ExpenseCategory) => onSelect(category === selected ? null : category);
  const isFaded = (category: ExpenseCategory) => selected !== null && selected !== category;

  return (
    <>
      <div aria-hidden className="flex h-8 gap-0.5 overflow-hidden rounded-lg">
        {spent.map(category => (
          <span
            key={category.name}
            onClick={() => toggle(category)}
            className={`min-w-0.5 cursor-pointer transition-opacity ${isFaded(category) ? 'opacity-30' : ''}`}
            style={{ flex: `${amounts.get(category)} 1 0`, background: category.color }}
          />
        ))}
      </div>
      <ul className="mt-4 space-y-1">
        {spent.map(category => (
          <li key={category.name}>
            <button
              type="button"
              aria-pressed={category === selected}
              onClick={() => toggle(category)}
              className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-stone-100 ${
                category === selected ? 'bg-stone-100' : ''
              } ${isFaded(category) ? 'text-stone-500' : 'text-stone-900'}`}
            >
              <Swatch color={category.color} />
              <span className="flex-1">{category.name}</span>
              <span className="font-semibold tabular-nums">{money(amounts.get(category)!)}</span>
              <span className="w-11 text-right text-sm tabular-nums text-stone-500">
                {percent(amounts.get(category)!, total)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

type TogglesProps = {
  amounts: Amounts;
  /** Categories taken out of the bars. */
  hidden: ExpenseCategory[];
  onToggle: (category: ExpenseCategory) => void;
};

/** The legend of the yearly bars. Tapping a category takes it out, so one large purchase cannot dwarf the rest. */
export function CategoryToggles({ amounts, hidden, onToggle }: TogglesProps) {
  const total = totalOf(amounts, hidden);

  return (
    <ul>
      {expenseCategories
        .filter(category => amounts.has(category))
        .map(category => {
          const shown = !hidden.includes(category);
          const Icon = shown ? Eye : EyeOff;
          return (
            <li key={category.name}>
              <button
                type="button"
                aria-pressed={shown}
                onClick={() => onToggle(category)}
                className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-stone-50 ${
                  shown ? 'text-stone-900' : 'text-stone-500'
                }`}
              >
                <Swatch color={shown ? category.color : '#e7e5e4'} />
                <span className={`flex-1 ${shown ? '' : 'line-through'}`}>{category.name}</span>
                <span className="font-semibold tabular-nums">{money(amounts.get(category)!)}</span>
                <span className="w-11 text-right text-sm tabular-nums text-stone-500">
                  {shown && percent(amounts.get(category)!, total)}
                </span>
                <Icon className="h-4 w-4 shrink-0 text-stone-400" />
              </button>
            </li>
          );
        })}
    </ul>
  );
}
