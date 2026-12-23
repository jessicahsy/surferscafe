import { useState, type PointerEvent } from 'react';

export type Bar = {
  key: string;
  title: string;
  /** Empty where a label would crowd its neighbours. */
  axisLabel: string;
  /** Null when nothing was logged. */
  value: number | null;
  /** The year before, drawn in gray beside it. Left out where there is nothing to compare. */
  previous?: number | null;
  /** Splits the bar into colours, from the bottom up. They add up to its value. */
  parts?: { color: string; value: number }[];
};

type Props = {
  bars: Bar[];
  /** The key of the bar that stays marked after it is tapped. */
  selected?: string | null;
  onSelect?: (key: string) => void;
  /** For bars without parts. */
  color?: string;
  /** How a value is written above the chart. */
  format?: (value: number) => string;
  /** How a value is written beside the gridlines, if shorter. */
  axisFormat?: (value: number) => string;
};

export const money = (value: number) => `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString()}`;

/** A clean gap between gridlines, giving two or three above zero. */
export function axisStep(highest: number) {
  if (highest <= 0) return 100;
  const unit = 10 ** Math.floor(Math.log10(highest / 2));
  return [1, 2, 2.5, 5, 10].map(step => step * unit).find(step => step * 3 >= highest)!;
}

/** Bars rather than a line, because a line would suggest sales on days without any. */
export function BarChart({ bars, selected = null, onSelect, color, format = money, axisFormat = format }: Props) {
  const amount = (value: number | null) => (value === null ? '無紀錄' : format(value));
  const describe = ({ value, previous }: Bar) =>
    previous === undefined ? amount(value) : `${amount(value)}（去年 ${amount(previous)}）`;

  const [pointed, setPointed] = useState<number | null>(null);
  const selectedIndex = bars.findIndex(bar => bar.key === selected);
  const active = pointed ?? (selectedIndex >= 0 ? selectedIndex : null);

  const values = bars.flatMap(bar => [bar.value ?? 0, bar.previous ?? 0]);
  const compares = bars.some(bar => bar.previous !== undefined);
  const step = Math.max(1, axisStep(Math.max(...values.map(Math.abs))));
  const top = Math.max(1, Math.ceil(Math.max(...values) / step)) * step;
  const bottom = Math.min(0, Math.floor(Math.min(...values) / step)) * step;
  const ticks = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step);
  /** Heights and positions, as a percentage of the plot. */
  const size = (value: number) => (Math.abs(value) / (top - bottom)) * 100;
  const position = (value: number) => ((value - bottom) / (top - bottom)) * 100;

  const column = (value: number, className: string, background?: string) => (
    <span
      className={`absolute max-w-6 ${value < 0 ? 'rounded-b-sm' : 'rounded-t-sm'} ${className}`}
      style={{ bottom: `${position(Math.min(0, value))}%`, height: `${size(value)}%`, background }}
    />
  );

  const stack = (value: number, parts: NonNullable<Bar['parts']>) => (
    <span
      className="absolute inset-x-px mx-auto flex max-w-6 flex-col-reverse gap-px overflow-hidden rounded-t-sm"
      style={{ bottom: `${position(0)}%`, height: `${size(value)}%` }}
    >
      {parts.map(part => (
        <span key={part.color} style={{ flex: `${part.value} 1 0`, background: part.color }} />
      ))}
    </span>
  );

  const center = (index: number) => ((index + 0.5) / bars.length) * 100;
  const activeBar = active === null ? null : bars[active];

  // Read from the pointer's position, so a finger can also slide across narrow bars.
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * bars.length);
    setPointed(Math.min(bars.length - 1, Math.max(0, index)));
  };

  return (
    <div className="flex gap-2 pt-10">
      <div className="relative h-48 w-12 shrink-0 text-right text-xs tabular-nums text-stone-500">
        {ticks.map(value => (
          <span
            key={value}
            className="absolute right-0 translate-y-1/2"
            style={{ bottom: `${position(value)}%` }}
          >
            {axisFormat(value)}
          </span>
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <div
          className="relative h-48 touch-pan-y"
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={event => event.pointerType === 'mouse' && setPointed(null)}
        >
          {ticks.map(value => (
            <div
              key={value}
              className={`absolute inset-x-0 border-t ${value === 0 ? 'border-stone-300' : 'border-stone-100'}`}
              style={{ bottom: `${position(value)}%` }}
            />
          ))}

          <div className="absolute inset-0 flex">
            {bars.map((bar, index) => (
              <button
                key={bar.key}
                type="button"
                aria-label={`${bar.title} ${describe(bar)}`}
                onFocus={() => setPointed(index)}
                onBlur={() => setPointed(null)}
                onClick={() => onSelect?.(bar.key)}
                className={`relative h-full min-w-0 flex-1 outline-none transition-opacity ${
                  active === null || active === index ? '' : 'opacity-40'
                }`}
              >
                {compares && column(bar.previous ?? 0, 'left-[12%] right-1/2 mr-px ml-auto bg-stone-400')}
                {bar.parts
                  ? stack(bar.value ?? 0, bar.parts)
                  : column(
                      bar.value ?? 0,
                      compares ? 'left-1/2 right-[12%] ml-px bg-sky-700' : 'inset-x-px mx-auto bg-sky-700',
                      color
                    )}
              </button>
            ))}
          </div>

          {activeBar && (
            <div
              className="pointer-events-none absolute -top-10 whitespace-nowrap rounded-xl bg-stone-900 px-3 py-1.5 text-sm text-white"
              // Shifted by its own width in proportion, so it never leaves the chart.
              style={{ left: `${center(active!)}%`, transform: `translateX(-${center(active!)}%)` }}
            >
              {activeBar.title}{' '}
              <span className="font-semibold tabular-nums">
                {describe(activeBar)}
              </span>
            </div>
          )}
        </div>

        <div aria-hidden className="relative mt-2 h-4 text-xs text-stone-500">
          {bars.map((bar, index) => (
            <span
              key={bar.key}
              className="absolute -translate-x-1/2 whitespace-pre text-center"
              style={{ left: `${center(index)}%` }}
            >
              {bar.axisLabel}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
