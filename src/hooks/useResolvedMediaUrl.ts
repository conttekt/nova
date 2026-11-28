import { useEffect, useState } from 'react';
import {
  getMediaBlobUrl,
  isLiveSessionBlobUrl,
  parseIndexedDbMediaRef,
} from '@/src/lib/storage/mediaStore';

/**
 * Resolves a message/avatar/status media URL across page reloads.
 * - `nova-idb://<id>` references are loaded from IndexedDB into a live `blob:` URL.
 * - Stale `blob:` URLs restored from `localStorage` after reload are rehydrated via `mediaId`.
 */
export function useResolvedMediaUrl(
  mediaId?: string,
  rawUrl?: string
): string | undefined {
  const idFromRef = parseIndexedDbMediaRef(rawUrl);
  const targetId = idFromRef || mediaId;

  const needsIdbLookup = Boolean(
    targetId &&
      (Boolean(idFromRef) ||
        !rawUrl ||
        (rawUrl.startsWith('blob:') && !isLiveSessionBlobUrl(rawUrl)))
  );

  const [resolved, setResolved] = useState<string | undefined>(() => {
    if (needsIdbLookup) return undefined;
    return rawUrl;
  });

  useEffect(() => {
    let active = true;
    if (!needsIdbLookup || !targetId) {
      setResolved(rawUrl);
      return () => {
        active = false;
      };
    }

    void getMediaBlobUrl(targetId).then((url) => {
      if (!active) return;
      if (url) {
        setResolved(url);
      } else if (rawUrl && !rawUrl.startsWith('nova-idb://')) {
        setResolved(rawUrl);
      } else {
        setResolved(undefined);
      }
    });

    return () => {
      active = false;
    };
  }, [needsIdbLookup, targetId, rawUrl]);

  return resolved;
}
