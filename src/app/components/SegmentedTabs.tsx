import { TabPill } from '../transitions';

type Props = {
  options: string[];
  active: string;
  onChange: (option: string) => void;
};

export function SegmentedTabs({ options, active, onChange }: Props) {
  return (
    <div className="relative isolate flex gap-1 rounded-2xl bg-stone-100 p-1">
      {options.map(option => (
        <button
          key={option}
          type="button"
          data-tab={option}
          aria-pressed={option === active}
          onClick={() => onChange(option)}
          className={`min-w-16 flex-1 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            option === active ? 'text-white' : 'text-stone-700 hover:bg-stone-200'
          }`}
        >
          <span className="relative z-10">{option}</span>
        </button>
      ))}
      <TabPill active={active} className="rounded-xl" />
    </div>
  );
}
