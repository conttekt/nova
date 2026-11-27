import { useSyncExternalStore } from 'react';
import { novaService } from '@/src/lib/services';
import type { NovaDatabase } from '@/src/lib/services/mockDb';

let cachedSnapshot = novaService.snapshot();

export function useNovaDb(): NovaDatabase {
  return useSyncExternalStore(
    (listener) =>
      novaService.subscribe(() => {
        cachedSnapshot = { ...novaService.snapshot() };
        listener();
      }),
    () => cachedSnapshot,
    () => cachedSnapshot
  );
}
