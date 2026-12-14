import { useCallback, useState } from 'react';

/** Estado simples salvo no localStorage (preferências de interface, nunca dados financeiros). */
export function usePersistentState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initialValue : (JSON.parse(stored) as T);
    } catch {
      return initialValue;
    }
  });

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Armazenamento indisponível: a preferência vale só para esta visita.
      }
    },
    [key],
  );

  return [value, update] as const;
}
