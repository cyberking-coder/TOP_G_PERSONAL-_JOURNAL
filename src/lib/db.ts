import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Account, DailyAck, Screenshot, Settings, StrategyVersion, Trade } from "./types";

// Local-first persistence (IndexedDB). Every read/write in the app goes
// through this module, so moving to Supabase means re-implementing it.

interface TopgDB extends DBSchema {
  settings: { key: string; value: Settings };
  versions: { key: string; value: StrategyVersion };
  accounts: { key: string; value: Account };
  trades: { key: string; value: Trade; indexes: { by_date: string } };
  screenshots: { key: string; value: Screenshot; indexes: { by_trade: string } };
  acks: { key: string; value: DailyAck };
}

let dbPromise: Promise<IDBPDatabase<TopgDB>> | null = null;

export function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<TopgDB>("topg-journal", 1, {
      upgrade(db) {
        db.createObjectStore("settings");
        db.createObjectStore("versions", { keyPath: "id" });
        db.createObjectStore("accounts", { keyPath: "id" });
        db.createObjectStore("trades", { keyPath: "id" }).createIndex("by_date", "date");
        db.createObjectStore("screenshots", { keyPath: "id" }).createIndex("by_trade", "tradeId");
        db.createObjectStore("acks", { keyPath: "date" });
      },
    });
  }
  return dbPromise;
}

export const uid = (prefix = "") => `${prefix}${crypto.randomUUID()}`;

export async function getSettings() {
  return (await getDb()).get("settings", "settings");
}
export async function putSettings(s: Settings) {
  await (await getDb()).put("settings", s, "settings");
}

export async function listVersions() {
  return (await getDb()).getAll("versions");
}
export async function putVersion(v: StrategyVersion) {
  await (await getDb()).put("versions", v);
}

export async function listAccounts() {
  return (await getDb()).getAll("accounts");
}
export async function putAccount(a: Account) {
  await (await getDb()).put("accounts", a);
}

export async function listTrades() {
  return (await getDb()).getAll("trades");
}
export async function getTrade(id: string) {
  return (await getDb()).get("trades", id);
}
export async function putTrade(t: Trade) {
  await (await getDb()).put("trades", t);
}

/** Deleting a trade deletes its images. */
export async function deleteTrade(id: string) {
  const db = await getDb();
  const tx = db.transaction(["trades", "screenshots"], "readwrite");
  const shots = await tx.objectStore("screenshots").index("by_trade").getAllKeys(id);
  await Promise.all([...shots.map((k) => tx.objectStore("screenshots").delete(k)), tx.objectStore("trades").delete(id)]);
  await tx.done;
}

export async function listScreenshots(tradeId: string) {
  const shots = await (await getDb()).getAllFromIndex("screenshots", "by_trade", tradeId);
  return shots.sort((a, b) => a.sort - b.sort);
}

/** Thumbnails of every trade's Before image, for the journal list. */
export async function listBeforeThumbs(): Promise<Map<string, Blob>> {
  const all = await (await getDb()).getAll("screenshots");
  return new Map(all.filter((s) => s.slot === "before").map((s) => [s.tradeId, s.thumb]));
}

export async function listShotPresence(): Promise<Map<string, { before: boolean; after: boolean }>> {
  const all = await (await getDb()).getAll("screenshots");
  const m = new Map<string, { before: boolean; after: boolean }>();
  for (const s of all) {
    const p = m.get(s.tradeId) ?? { before: false, after: false };
    if (s.slot === "before") p.before = true;
    if (s.slot === "after") p.after = true;
    m.set(s.tradeId, p);
  }
  return m;
}

export async function replaceScreenshots(tradeId: string, shots: Screenshot[]) {
  const db = await getDb();
  const tx = db.transaction("screenshots", "readwrite");
  const existing = await tx.store.index("by_trade").getAllKeys(tradeId);
  const keep = new Set(shots.map((s) => s.id));
  await Promise.all([
    ...existing.filter((k) => !keep.has(k)).map((k) => tx.store.delete(k)),
    ...shots.map((s) => tx.store.put({ ...s, tradeId })),
  ]);
  await tx.done;
}

export async function getAck(date: string) {
  return (await getDb()).get("acks", date);
}
export async function putAck(a: DailyAck) {
  await (await getDb()).put("acks", a);
}

// ---- Backup (JSON, images as data URLs) --------------------------------------

async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}
async function dataUrlToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob();
}

export async function exportBackup(): Promise<string> {
  const db = await getDb();
  const shots = await db.getAll("screenshots");
  const data = {
    format: "topg-journal-backup",
    exportedAt: new Date().toISOString(),
    settings: await db.get("settings", "settings"),
    versions: await db.getAll("versions"),
    accounts: await db.getAll("accounts"),
    trades: await db.getAll("trades"),
    acks: await db.getAll("acks"),
    screenshots: await Promise.all(
      shots.map(async (s) => ({ ...s, image: await blobToDataUrl(s.image), thumb: await blobToDataUrl(s.thumb) })),
    ),
  };
  return JSON.stringify(data);
}

export async function importBackup(json: string) {
  const data = JSON.parse(json);
  if (data.format !== "topg-journal-backup") throw new Error("Not a TOPG Journal backup file");
  const shots: Screenshot[] = await Promise.all(
    data.screenshots.map(async (s: Screenshot & { image: string; thumb: string }) => ({
      ...s,
      image: await dataUrlToBlob(s.image),
      thumb: await dataUrlToBlob(s.thumb),
    })),
  );
  const db = await getDb();
  const stores = ["settings", "versions", "accounts", "trades", "screenshots", "acks"] as const;
  const tx = db.transaction(stores, "readwrite");
  await Promise.all(stores.map((s) => tx.objectStore(s).clear()));
  await tx.objectStore("settings").put(data.settings, "settings");
  for (const v of data.versions) await tx.objectStore("versions").put(v);
  for (const a of data.accounts) await tx.objectStore("accounts").put(a);
  for (const t of data.trades) await tx.objectStore("trades").put(t);
  for (const a of data.acks) await tx.objectStore("acks").put(a);
  for (const s of shots) await tx.objectStore("screenshots").put(s);
  await tx.done;
}

export async function wipeAll() {
  const db = await getDb();
  const stores = ["settings", "versions", "accounts", "trades", "screenshots", "acks"] as const;
  const tx = db.transaction(stores, "readwrite");
  await Promise.all(stores.map((s) => tx.objectStore(s).clear()));
  await tx.done;
}
