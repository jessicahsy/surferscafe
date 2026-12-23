import { useState, type PointerEvent } from 'react';
import type { Period } from '../periods';
import { money } from './LogSummary';

/** Rounds up to a clean number whose half is clean too. */
function axisTop(highest: number) {
  if (highest <= 0) return 100;
  const unit = 10 ** Math.floor(Math.log10(highest));
  return [1, 2, 4, 6, 8, 10].map(step => step * unit).find(top => top >= highest)!;
}

/** Bars rather than a line, because a line would suggest sales on days without any. */
export function RevenueChart({ periods }: { periods: Period[] }) {
  const [active, setActive] = useState<number | null>(null);

  const top = axisTop(Math.max(...periods.map(period => period.total?.revenue ?? 0)));
  const center = (index: number) => ((index + 0.5) / periods.length) * 100;
  const activePeriod = active === null ? null : periods[active];

  // Read from the pointer's position, so a finger can also slide across narrow bars.
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * periods.length);
    setActive(Math.min(periods.length - 1, Math.max(0, index)));
  };

  return (
    <div className="flex gap-2 pt-10">
      <div className="relative h-48 w-12 shrink-0 text-right text-xs tabular-nums text-stone-500">
        {[top, top / 2, 0].map(value => (
          <span
            key={value}
            className="absolute right-0 translate-y-1/2"
            style={{ bottom: `${(value / top) * 100}%` }}
          >
            {money(value)}
          </span>
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <div
          className="relative h-48 touch-pan-y"
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={event => event.pointerType === 'mouse' && setActive(null)}
        >
          {[0, 50, 100].map(bottom => (
            <div
              key={bottom}
              className={`absolute inset-x-0 border-t ${bottom === 0 ? 'border-stone-300' : 'border-stone-100'}`}
              style={{ bottom: `${bottom}%` }}
            />
          ))}

          <div className="absolute inset-0 flex">
            {periods.map((period, index) => (
              <button
                key={period.key}
                type="button"
                aria-label={`${period.title} ${period.total ? money(period.total.revenue) : '無紀錄'}`}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className="flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none"
              >
                <span
                  className={`w-full max-w-6 rounded-t bg-sky-700 transition-opacity ${
                    active === null || active === index ? '' : 'opacity-40'
                  }`}
                  style={{ height: `${(Math.max(0, period.total?.revenue ?? 0) / top) * 100}%` }}
                />
              </button>
            ))}
          </div>

          {activePeriod && (
            <div
              className="pointer-events-none absolute -top-10 whitespace-nowrap rounded-xl bg-stone-900 px-3 py-1.5 text-sm text-white"
              // Shifted by its own width in proportion, so it never leaves the chart.
              style={{ left: `${center(active!)}%`, transform: `translateX(-${center(active!)}%)` }}
            >
              {activePeriod.title}{' '}
              <span className="font-semibold tabular-nums">
                {activePeriod.total ? money(activePeriod.total.revenue) : '無紀錄'}
              </span>
            </div>
          )}
        </div>

        <div aria-hidden className="relative mt-2 h-4 text-xs text-stone-500">
          {periods.map((period, index) => (
            <span
              key={period.key}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${center(index)}%` }}
            >
              {period.axisLabel}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
