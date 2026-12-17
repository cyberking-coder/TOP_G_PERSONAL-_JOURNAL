import type { Account, Screenshot, Settings, StrategyVersion, Trade } from "../types";

export interface Snapshot {
  settings?: Settings;
  account?: Account;
  versions: StrategyVersion[];
  trades: Trade[];
  ackedToday: boolean;
}

export type NewAccount = Omit<Account, "id" | "createdAt">;

/** Every read and write the app makes. Implemented by local (IndexedDB) and Supabase. */
export interface Repo {
  mode: "local" | "supabase";
  load(today: string): Promise<Snapshot>;
  createAccount(a: NewAccount, seed: StrategyVersion, theme: Settings["theme"]): Promise<void>;
  /** Stores `v` as a new blueprint version and makes it current. */
  createVersion(v: StrategyVersion): Promise<void>;
  updateSettings(patch: Partial<Pick<Settings, "theme" | "challengeTarget">>): Promise<void>;
  acknowledge(date: string, versionId: string): Promise<void>;

  getTrade(id: string): Promise<Trade | undefined>;
  listScreenshots(tradeId: string): Promise<Screenshot[]>;
  listBeforeThumbs(): Promise<Map<string, Blob>>;
  /** Recalculates derived fields (on the server in Supabase mode) and stores the trade and its screenshots. */
  saveTrade(input: Trade, shots: Omit<Screenshot, "tradeId">[], isNew: boolean): Promise<Trade>;
  deleteTrade(id: string): Promise<void>;

  exportBackup(): Promise<string>;
  /** Local: replaces everything. Supabase: adds the backup's blueprint versions and trades to the cloud journal. */
  importBackup(json: string, onProgress?: (msg: string) => void): Promise<void>;
  wipeAll(): Promise<void>;
}

export interface BackupFile {
  format: "topg-journal-backup";
  exportedAt: string;
  settings?: Settings;
  versions: StrategyVersion[];
  accounts: Account[];
  trades: Trade[];
  acks: { date: string; acknowledgedAt: string; versionId: string }[];
  screenshots: (Omit<Screenshot, "image" | "thumb"> & { image: string; thumb: string })[];
}

export async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}

export async function dataUrlToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob();
}
