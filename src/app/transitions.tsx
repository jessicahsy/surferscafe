import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Fades a page in as it opens. The old page is gone at once, so a tap never waits.
 * While it runs, anything `fixed` inside is placed by the page and not by the screen.
 */
export const enterClass =
  'motion-safe:animate-in fade-in-0 slide-in-from-bottom-2 animation-duration-200 ease-out';

type Box = { x: number; y: number; width: number; height: number };

/**
 * The dark highlight that slides to the active tab. Put it after the tabs, in a `relative isolate`
 * parent. Every tab needs `data-tab`, holding its name, and `relative z-10` on its label.
 */
export function TabPill({ active, className = '' }: { active: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    const tabs = [...(ref.current?.parentElement?.querySelectorAll<HTMLElement>('[data-tab]') ?? [])];
    const tab = tabs.find(({ dataset }) => dataset.tab === active);

    const measure = () =>
      setBox(
        tab
          ? { x: tab.offsetLeft, y: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight }
          : null
      );
    measure();

    // A badge that comes or goes moves the tabs after it.
    const observer = new ResizeObserver(measure);
    tabs.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [active]);

  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute left-0 top-0">
      {box && (
        <span
          className={`absolute left-0 top-0 bg-stone-900 ease-out motion-safe:transition-[transform,width,height] motion-safe:duration-200 ${className}`}
          style={{
            transform: `translate(${box.x}px, ${box.y}px)`,
            width: box.width,
            height: box.height,
          }}
        />
      )}
    </span>
  );
}
