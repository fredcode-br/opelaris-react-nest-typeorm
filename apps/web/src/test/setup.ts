import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

/** Simula `prefers-color-scheme` e breakpoints. Ajuste com `setMatchMedia(...)` nos testes. */
let mediaMatches: (query: string) => boolean = () => false;

export function setMatchMedia(matcher: (query: string) => boolean): void {
  mediaMatches = matcher;
}

beforeEach(() => {
  mediaMatches = () => false;
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: mediaMatches(query),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  // Radix usa ResizeObserver (popover, select, tooltip); o jsdom não implementa.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.className = '';
  vi.unstubAllGlobals();
});
