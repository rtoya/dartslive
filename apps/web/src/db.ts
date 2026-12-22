import type { GameRecord } from '@darts/game-engine';

/** 戦績の保存（IndexedDB）。バックエンドレスなのでブラウザ内に閉じる。 */
const DB = 'darts-platform';
const STORE = 'records';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecord(record: GameRecord): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('戦績の保存に失敗', e);
  }
}

export async function loadRecords(): Promise<GameRecord[]> {
  try {
    const db = await open();
    return await new Promise<GameRecord[]>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result as GameRecord[]).sort((a, b) => b.finishedAt - a.finishedAt));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
