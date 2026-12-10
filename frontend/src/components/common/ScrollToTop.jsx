import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export function resetScrollToTop() {
  if (typeof window === 'undefined') return;
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  } catch {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  }
  if (typeof document !== 'undefined') {
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }
}

export default function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    if (hash) {
      const targetId = hash.slice(1);
      const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)')?.matches;
      const scrollBehavior = reduceMotion ? 'auto' : 'smooth';

      const scrollToTarget = () => {
        const el = document.getElementById(targetId);
        if (!el) return false;
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
        }
        return true;
      };

      if (scrollToTarget()) return undefined;

      let attempts = 0;
      const timerId = window.setInterval(() => {
        attempts += 1;
        if (scrollToTarget()) {
          window.clearInterval(timerId);
        } else if (attempts >= 10) {
          window.clearInterval(timerId);
          resetScrollToTop();
        }
      }, 60);

      return () => window.clearInterval(timerId);
    }

    resetScrollToTop();
    return undefined;
  }, [pathname, search, hash, key]);

  return null;
}
