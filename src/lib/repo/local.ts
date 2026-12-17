import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Account, DailyAck, Screenshot, Settings, StrategyVersion, Trade } from "../types";
import { finalizeTrade } from "../derive";
import { blobToDataUrl, dataUrlToBlob, type BackupFile, type Repo } from "./types";

// Local mode: everything lives in this browser's IndexedDB.

interface TopgDB extends DBSchema {
  settings: { key: string; value: Settings };
  versions: { key: string; value: StrategyVersion };
  accounts: { key: string; value: Account };
  trades: { key: string; value: Trade; indexes: { by_date: string } };
  screenshots: { key: string; value: Screenshot; indexes: { by_trade: string } };
  acks: { key: string; value: DailyAck };
}

const STORES = ["settings", "versions", "accounts", "trades", "screenshots", "acks"] as const;
let dbPromise: Promise<IDBPDatabase<TopgDB>> | null = null;

function getDb() {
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

async function getSettings() {
  return (await getDb()).get("settings", "settings");
}

async function putSettings(patch: Partial<Settings>) {
  const db = await getDb();
  const cur = await db.get("settings", "settings");
  if (cur) await db.put("settings", { ...cur, ...patch }, "settings");
}

async function replaceScreenshots(tradeId: string, shots: Screenshot[]) {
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

export const localRepo: Repo = {
  mode: "local",

  async load(today) {
    const db = await getDb();
    const [settings, versions, accounts, trades, ack] = await Promise.all([
      db.get("settings", "settings"),
      db.getAll("versions"),
      db.getAll("accounts"),
      db.getAll("trades"),
      db.get("acks", today),
    ]);
    return { settings, versions, account: accounts[0], trades, ackedToday: !!ack };
  },

  async createAccount(a, seed, theme) {
    const db = await getDb();
    await db.put("versions", seed);
    await db.put("accounts", { ...a, id: `acc-${crypto.randomUUID()}`, createdAt: new Date().toISOString() });
    await db.put("settings", { currentVersionId: seed.id, nextSeq: 1, theme, challengeTarget: 20 }, "settings");
  },

  async createVersion(v) {
    await (await getDb()).put("versions", v);
    await putSettings({ currentVersionId: v.id });
  },

  async updateSettings(patch) {
    await putSettings(patch);
  },

  async acknowledge(date, versionId) {
    await (await getDb()).put("acks", { date, acknowledgedAt: new Date().toISOString(), versionId });
  },

  async getTrade(id) {
    return (await getDb()).get("trades", id);
  },

  async listScreenshots(tradeId) {
    const shots = await (await getDb()).getAllFromIndex("screenshots", "by_trade", tradeId);
    return shots.sort((a, b) => a.sort - b.sort);
  },

  async listBeforeThumbs() {
    const all = await (await getDb()).getAll("screenshots");
    return new Map(all.filter((s) => s.slot === "before").map((s) => [s.tradeId, s.thumb]));
  },

  async saveTrade(input, shots, isNew) {
    const db = await getDb();
    const settings = (await getSettings())!;
    const version = (await db.get("versions", input.versionId))!;
    const account = await db.get("accounts", input.accountId);
    const others = (await db.getAll("trades")).filter((x) => x.id !== input.id);
    const seq = isNew ? settings.nextSeq : input.seq;
    const presence = { before: shots.some((s) => s.slot === "before"), after: shots.some((s) => s.slot === "after") };
    const trade = finalizeTrade(input, version, others, presence, account?.startingBalance ?? 0, seq);
    await db.put("trades", trade);
    await replaceScreenshots(trade.id, shots.map((s, i) => ({ ...s, tradeId: trade.id, sort: i })));
    if (isNew) await putSettings({ nextSeq: seq + 1 });
    return trade;
  },

  /** Deleting a trade deletes its images. */
  async deleteTrade(id) {
    const db = await getDb();
    const tx = db.transaction(["trades", "screenshots"], "readwrite");
    const shots = await tx.objectStore("screenshots").index("by_trade").getAllKeys(id);
    await Promise.all([...shots.map((k) => tx.objectStore("screenshots").delete(k)), tx.objectStore("trades").delete(id)]);
    await tx.done;
  },

  async exportBackup() {
    const db = await getDb();
    const shots = await db.getAll("screenshots");
    const data: BackupFile = {
      format: "topg-journal-backup",
      exportedAt: new Date().toISOString(),
      settings: await db.get("settings", "settings"),
      versions: await db.getAll("versions"),
      accounts: await db.getAll("accounts"),
      trades: await db.getAll("trades"),
      acks: await db.getAll("acks"),
      screenshots: await Promise.all(
        shots.map(async ({ storagePath: _s, thumbPath: _t, ...s }) => ({ ...s, image: await blobToDataUrl(s.image), thumb: await blobToDataUrl(s.thumb) })),
      ),
    };
    return JSON.stringify(data);
  },

  async importBackup(json) {
    const data = JSON.parse(json) as BackupFile;
    if (data.format !== "topg-journal-backup") throw new Error("Not a TOPG Journal backup file");
    const shots: Screenshot[] = await Promise.all(
      data.screenshots.map(async (s) => ({ ...s, image: await dataUrlToBlob(s.image), thumb: await dataUrlToBlob(s.thumb) })),
    );
    const db = await getDb();
    const tx = db.transaction(STORES, "readwrite");
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
    if (data.settings) await tx.objectStore("settings").put(data.settings, "settings");
    for (const v of data.versions) await tx.objectStore("versions").put(v);
    for (const a of data.accounts) await tx.objectStore("accounts").put(a);
    for (const t of data.trades) await tx.objectStore("trades").put(t);
    for (const a of data.acks) await tx.objectStore("acks").put(a);
    for (const s of shots) await tx.objectStore("screenshots").put(s);
    await tx.done;
  },

  async wipeAll() {
    const db = await getDb();
    const tx = db.transaction(STORES, "readwrite");
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
    await tx.done;
  },
};

/** True if this browser holds a local journal (used to offer copying it to the cloud). */
export async function hasLocalJournal(): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  const db = await getDb();
  return (await db.count("trades")) > 0 || (await db.count("accounts")) > 0;
}
