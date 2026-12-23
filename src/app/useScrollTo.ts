import { useEffect, useRef, useState } from 'react';

/** Leaves room for the page header, and for the banner in test mode. */
export const scrollTargetClass =
  'scroll-mt-[calc(9rem+var(--test-banner-height,0px))] md:scroll-mt-[calc(6rem+var(--test-banner-height,0px))]';

/** Scrolls to the element holding the ref, once the change made along with it is on screen. */
export function useScrollTo<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [requests, setRequests] = useState(0);

  useEffect(() => {
    if (requests > 0) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [requests]);

  return [ref, () => setRequests(count => count + 1)] as const;
}
