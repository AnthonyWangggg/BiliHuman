import { localBackup, readLocalBackup } from "./backup";
import { defaults } from "./rules";
import type { Faces } from "./avatar";

export type UpgradeCopy = {
  from: string;
  to: string;
  at: number;
  data: ReturnType<typeof localBackup>;
};
const store = "snapshots";
// Keep the last upgrade outside storage.local's quota. One transaction
// replaces the previous snapshot only after the new copy has been validated.
async function transaction(
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("bilihuman-upgrades", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const result = run(tx.objectStore(store));
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function previousCopy() {
  return (await transaction("readonly", (s) => s.get("previous"))) as
    UpgradeCopy | undefined;
}
export async function discardCopy() {
  await transaction("readwrite", (s) => s.delete("previous"));
}
export async function snapshotUpgrade(from: string, to: string) {
  if (from === to) return;
  const keys = { ...defaults, faces: {} as Faces };
  const raw = (await browser.storage.local.get(keys)) as typeof keys;
  const { faces, ...prefs } = raw;
  const data = localBackup(prefs, faces);
  readLocalBackup(JSON.stringify(data));
  const copy: UpgradeCopy = { from, to, at: Date.now(), data };
  await transaction("readwrite", (s) => s.put(copy, "previous"));
}
