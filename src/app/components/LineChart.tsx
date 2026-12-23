import { useState, type PointerEvent } from 'react';
import { axisStep } from './BarChart';

export type Line = {
  name: string;
  color: string;
  /** One for each point from the left. May stop early. */
  values: number[];
};

type Props = {
  title: string;
  /** The first is drawn on top. */
  lines: Line[];
  /** One for each point, empty where a label would crowd its neighbours. */
  labels: string[];
  /** The point whose values show until another one is pointed at. */
  initial: number;
  /** Names a point above the chart. */
  nameOf: (index: number) => string;
  /** The value of a line at a point past its end, if it has one. */
  valueAfterEnd?: (line: Line) => number | undefined;
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
};

export function LineChart({
  title,
  lines: given,
  labels,
  initial,
  nameOf,
  valueAfterEnd,
  format,
  axisFormat = format,
}: Props) {
  const [pointed, setPointed] = useState<number | null>(null);
  const shown = pointed ?? initial;
  const lines = given.map(line => ({ ...line, value: line.values[shown] ?? valueAfterEnd?.(line) }));

  const highest = Math.max(...lines.flatMap(({ values }) => values));
  const step = Math.max(1, axisStep(highest));
  const top = Math.max(1, Math.ceil(highest / step)) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);

  const last = Math.max(1, labels.length - 1);
  /** Both as a percentage of the plot. */
  const x = (index: number) => (index / last) * 100;
  const y = (value: number) => (value / top) * 100;

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const picked = Math.round(((event.clientX - box.left) / box.width) * last);
    setPointed(Math.min(last, Math.max(0, picked)));
  };

  return (
    <div>
      <h3 className="text-lg font-semibold text-stone-900">{title}</h3>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-700">
        <span className="text-stone-500">{nameOf(shown)}</span>
        {lines.map(({ name, color, value }) => (
          <span key={name} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: color }} />
            {name}
            <span className="font-semibold tabular-nums text-stone-900">
              {value === undefined ? '—' : format(value)}
            </span>
          </span>
        ))}
      </div>

      <div className="mt-5 flex gap-2">
        <div className="relative h-44 w-12 shrink-0 text-right text-xs tabular-nums text-stone-500">
          {ticks.map(value => (
            <span
              key={value}
              className="absolute right-0 translate-y-1/2"
              style={{ bottom: `${y(value)}%` }}
            >
              {axisFormat(value)}
            </span>
          ))}
        </div>

        {/* Room for the dots and the last label at the right edge. */}
        <div className="min-w-0 flex-1 px-2">
          <div
            className="relative h-44 touch-pan-y"
            onPointerDown={pick}
            onPointerMove={pick}
            onPointerLeave={event => event.pointerType === 'mouse' && setPointed(null)}
          >
            {ticks.map(value => (
              <div
                key={value}
                className={`absolute inset-x-0 border-t ${value === 0 ? 'border-stone-300' : 'border-stone-100'}`}
                style={{ bottom: `${y(value)}%` }}
              />
            ))}
            {pointed !== null && (
              <div className="absolute inset-y-0 border-l border-stone-300" style={{ left: `${x(shown)}%` }} />
            )}
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              {/* The first line is drawn last, on top. */}
              {[...lines].reverse().map(({ name, color, values }) => (
                <polyline
                  key={name}
                  points={values.map((value, index) => `${x(index)},${100 - y(value)}`).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            {[...lines].reverse().map(
              ({ name, color, value }) =>
                value !== undefined && (
                  <span
                    key={name}
                    className="absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white"
                    style={{ left: `${x(shown)}%`, bottom: `${y(value)}%`, background: color }}
                  />
                )
            )}
          </div>
          <div aria-hidden className="relative mt-2 h-4 text-xs text-stone-500">
            {labels.map(
              (label, index) =>
                label && (
                  <span key={label} className="absolute -translate-x-1/2" style={{ left: `${x(index)}%` }}>
                    {label}
                  </span>
                )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
