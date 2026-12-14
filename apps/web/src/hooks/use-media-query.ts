import { useSyncExternalStore } from 'react';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Abaixo de 768 px (breakpoint `md` do Tailwind). */
export function useIsMobile(): boolean {
  return useMediaQuery('(max-width: 767.98px)');
}
