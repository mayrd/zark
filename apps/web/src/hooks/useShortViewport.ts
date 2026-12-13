import { useEffect, useState } from 'react';

const SHORT_VIEWPORT_QUERY = '(max-height: 760px)';

/**
 * Reactive viewport-height helper that detects short desktop/TV viewports
 * (such as 720p living-room screens) so Center Screen chrome stays compact
 * and preserves generous vertical felt playing space.
 */
export function useShortViewport(): boolean {
  const [isShort, setIsShort] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia(SHORT_VIEWPORT_QUERY).matches;
    }
    return window.innerHeight <= 760;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      if (typeof window.matchMedia === 'function') {
        setIsShort(window.matchMedia(SHORT_VIEWPORT_QUERY).matches);
      } else {
        setIsShort(window.innerHeight <= 760);
      }
    };
    sync();
    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia(SHORT_VIEWPORT_QUERY);
      mql.addEventListener('change', sync);
      window.addEventListener('resize', sync);
      return () => {
        mql.removeEventListener('change', sync);
        window.removeEventListener('resize', sync);
      };
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  return isShort;
}
