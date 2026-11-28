/**
 * IndexedDB storage for binary media blobs & encrypted envelopes in demo mode.
 * Keeps large files out of localStorage while persisting media across reloads.
 * Falls back cleanly to an in-memory Map in Node/Vitest or private browsing.
 */
const DB_NAME = 'nova_media_v1';
const STORE_NAME = 'blobs';
export const NOVA_IDB_SCHEME = 'nova-idb://';

interface StoredMediaEntry {
  id: string;
  blob: Blob;
  mimeType: string;
  name: string;
  createdAt: string;
}

const memoryFallback = new Map<string, StoredMediaEntry>();
const objectUrlCache = new Map<string, string>();
const liveSessionUrls = new Set<string>();

export function makeIndexedDbMediaRef(id: string): string {
  return `${NOVA_IDB_SCHEME}${id}`;
}

export function parseIndexedDbMediaRef(url?: string): string | null {
  if (!url || !url.startsWith(NOVA_IDB_SCHEME)) return null;
  const id = url.slice(NOVA_IDB_SCHEME.length).trim();
  return id || null;
}

export function isLiveSessionBlobUrl(url?: string): boolean {
  return Boolean(url && liveSessionUrls.has(url));
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaBlob(
  id: string,
  blob: Blob,
  name: string
): Promise<string> {
  const entry: StoredMediaEntry = {
    id,
    blob,
    mimeType: blob.type || 'application/octet-stream',
    name,
    createdAt: new Date().toISOString(),
  };
  memoryFallback.set(id, entry);

  const db = await openMediaDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const existing = objectUrlCache.get(id);
    if (existing) {
      liveSessionUrls.delete(existing);
      URL.revokeObjectURL(existing);
    }
    const url = URL.createObjectURL(blob);
    objectUrlCache.set(id, url);
    liveSessionUrls.add(url);
    return url;
  }
  return '';
}

export async function getMediaBlobUrl(id: string): Promise<string | null> {
  const cached = objectUrlCache.get(id);
  if (cached) return cached;

  const mem = memoryFallback.get(id);
  if (mem && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(mem.blob);
    objectUrlCache.set(id, url);
    liveSessionUrls.add(url);
    return url;
  }

  const db = await openMediaDb();
  if (!db) return null;

  const entry = await new Promise<StoredMediaEntry | undefined>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result as StoredMediaEntry | undefined);
    req.onerror = () => resolve(undefined);
  });

  if (entry?.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    memoryFallback.set(id, entry);
    const url = URL.createObjectURL(entry.blob);
    objectUrlCache.set(id, url);
    liveSessionUrls.add(url);
    return url;
  }
  return null;
}

export async function deleteMediaBlob(id: string): Promise<void> {
  memoryFallback.delete(id);
  const existing = objectUrlCache.get(id);
  if (existing && typeof URL !== 'undefined') {
    liveSessionUrls.delete(existing);
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(id);
  }
  const db = await openMediaDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
}
