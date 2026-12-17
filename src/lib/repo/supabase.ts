"use client";

import type { Screenshot, Settings, Trade } from "../types";
import { todayIst } from "../time";
import { accessToken, supabase } from "../supabase/browser";
import { SCREENSHOT_BUCKET } from "../supabase/config";
import { TRADE_SELECT, VERSION_SELECT, rowToTrade, rowToVersion, shotPaths, type ShotRef } from "../supabase/mapping";
import { blobToDataUrl, dataUrlToBlob, type BackupFile, type Repo } from "./types";

// Cloud mode. Reads go straight to Postgres through RLS; trade writes go
// through /api/trades so the server recalculates every derived field.

const PAGE = 1000;

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** For list queries: throws on error, never returns null. */
function list<T>(res: { data: T[] | null; error: { message: string } | null }): T[] {
  return check(res) ?? [];
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const n = i++;
        out[n] = await fn(items[n]);
      }
    }),
  );
  return out;
}

async function userId(): Promise<string> {
  const { data } = await supabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("You are signed out. Sign in again.");
  return id;
}

async function download(path: string): Promise<Blob> {
  const { data, error } = await supabase().storage.from(SCREENSHOT_BUCKET).download(path);
  if (error || !data) throw new Error(`Could not load screenshot: ${error?.message ?? path}`);
  return data;
}

async function upload(path: string, blob: Blob) {
  const { error } = await supabase().storage.from(SCREENSHOT_BUCKET).upload(path, blob, { contentType: blob.type || "image/webp", upsert: true });
  if (error) throw new Error(`Screenshot upload failed: ${error.message}`);
}

async function api(method: "POST" | "DELETE", path: string, body?: unknown) {
  const res = await fetch(path, {
    method,
    headers: { authorization: `Bearer ${await accessToken()}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

async function allTrades(): Promise<Trade[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = list(await supabase().from("trades").select(TRADE_SELECT).order("seq").range(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows.map(rowToTrade);
}

async function allScreenshotRows(filter?: { slot: string }) {
  const rows: Record<string, string>[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase().from("screenshots").select("*").order("id").range(from, from + PAGE - 1);
    if (filter) q = q.eq("slot", filter.slot);
    const page = list(await q);
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

async function rowToShot(r: Record<string, string>): Promise<Screenshot> {
  const [image, thumb] = await Promise.all([download(r.storage_path), download(r.thumb_path)]);
  return {
    id: r.id, tradeId: r.trade_id, slot: r.slot as Screenshot["slot"], label: (r.label ?? undefined) as Screenshot["label"],
    caption: r.caption ?? undefined, sort: Number(r.sort), image, thumb, storagePath: r.storage_path, thumbPath: r.thumb_path,
  };
}

export const supabaseRepo: Repo = {
  mode: "supabase",

  async load(today) {
    const sb = supabase();
    const [profile, account, strategy, versions, trades, ack] = await Promise.all([
      sb.from("users").select("theme, challenge_target").maybeSingle(),
      sb.from("accounts").select("*").order("created_at").limit(1).maybeSingle(),
      sb.from("strategies").select("current_version_id").maybeSingle(),
      sb.from("strategy_versions").select(VERSION_SELECT),
      allTrades(),
      sb.from("daily_acknowledgements").select("date").eq("date", today).maybeSingle(),
    ]);
    const acc = check(account);
    const prof = check(profile);
    const settings: Settings | undefined =
      acc && check(strategy)
        ? {
            currentVersionId: check(strategy)!.current_version_id,
            nextSeq: trades.reduce((m, t) => Math.max(m, t.seq), 0) + 1,
            theme: prof?.theme ?? "dark",
            challengeTarget: prof?.challenge_target ?? 20,
          }
        : undefined;
    return {
      settings,
      account: acc
        ? { id: acc.id, name: acc.name, type: acc.type, currency: acc.currency, startingBalance: Number(acc.starting_balance), createdAt: acc.created_at }
        : undefined,
      versions: list(versions).map(rowToVersion),
      trades,
      ackedToday: !!check(ack),
    };
  },

  async createAccount(a, seed, theme) {
    check(await supabase().rpc("bootstrap_account", { p_account: a, p_blueprint: seed, p_theme: theme }));
  },

  async createVersion(v) {
    check(await supabase().rpc("create_strategy_version", { p: v }));
  },

  async updateSettings(patch) {
    const row: Record<string, unknown> = {};
    if (patch.theme) row.theme = patch.theme;
    if (patch.challengeTarget) row.challenge_target = patch.challengeTarget;
    check(await supabase().from("users").update(row).eq("id", await userId()));
  },

  async acknowledge(date, versionId) {
    check(await supabase().from("daily_acknowledgements").upsert({ user_id: await userId(), date, version_id: versionId }));
  },

  async getTrade(id) {
    const row = check(await supabase().from("trades").select(TRADE_SELECT).eq("id", id).maybeSingle());
    return row ? rowToTrade(row) : undefined;
  },

  async listScreenshots(tradeId) {
    const rows = list(await supabase().from("screenshots").select("*").eq("trade_id", tradeId).order("sort"));
    return Promise.all(rows.map(rowToShot));
  },

  async listBeforeThumbs() {
    const rows = await allScreenshotRows({ slot: "before" });
    const thumbs = await mapLimit(rows, 8, (r) => download(r.thumb_path).catch(() => undefined));
    return new Map(rows.flatMap((r, i) => (thumbs[i] ? [[r.trade_id, thumbs[i]!] as const] : [])));
  },

  async saveTrade(input, shots, isNew) {
    const uid = await userId();
    const refs: ShotRef[] = await mapLimit(shots, 4, async (s) => {
      const paths = s.storagePath && s.thumbPath ? { storagePath: s.storagePath, thumbPath: s.thumbPath } : shotPaths(uid, input.id, s.id);
      if (!s.storagePath) await Promise.all([upload(paths.storagePath, s.image), upload(paths.thumbPath, s.thumb)]);
      return { id: s.id, slot: s.slot, label: s.label, caption: s.caption, sort: 0, ...paths };
    });
    refs.forEach((r, i) => (r.sort = i));
    const { trade } = await api("POST", "/api/trades", { trade: input, screenshots: refs, isNew });
    return trade as Trade;
  },

  async deleteTrade(id) {
    await api("DELETE", `/api/trades?id=${encodeURIComponent(id)}`);
  },

  async exportBackup() {
    const snap = await supabaseRepo.load(todayIst());
    const rows = await allScreenshotRows();
    const shots = await mapLimit(rows, 6, rowToShot);
    const acks = list(await supabase().from("daily_acknowledgements").select("date, acknowledged_at, version_id"));
    const data: BackupFile = {
      format: "topg-journal-backup",
      exportedAt: new Date().toISOString(),
      settings: snap.settings,
      versions: snap.versions,
      accounts: snap.account ? [snap.account] : [],
      trades: snap.trades,
      acks: acks.map((a) => ({ date: a.date, acknowledgedAt: a.acknowledged_at, versionId: a.version_id })),
      screenshots: await Promise.all(
        shots.map(async ({ storagePath: _s, thumbPath: _t, ...s }) => ({ ...s, image: await blobToDataUrl(s.image), thumb: await blobToDataUrl(s.thumb) })),
      ),
    };
    return JSON.stringify(data);
  },

  async importBackup(json, onProgress = () => {}) {
    const data = JSON.parse(json) as BackupFile;
    if (data.format !== "topg-journal-backup") throw new Error("Not a TOPG Journal backup file");
    const sb = supabase();
    const account = check(await sb.from("accounts").select("id").order("created_at").limit(1).maybeSingle());
    if (!account) throw new Error("Create your cloud account first, then import.");

    // Blueprint versions, oldest first. The server numbers them after the existing ones.
    const versionMap = new Map<string, string>();
    const versions = [...data.versions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const [i, v] of versions.entries()) {
      onProgress(`Blueprint version ${i + 1} of ${versions.length}…`);
      versionMap.set(v.id, check(await sb.rpc("create_strategy_version", { p: v })) as string);
    }
    const current = data.settings && versionMap.get(data.settings.currentVersionId);
    if (current) check(await sb.from("strategies").update({ current_version_id: current }).eq("owner_id", await userId()));

    const shotsByTrade = new Map<string, BackupFile["screenshots"]>();
    for (const s of data.screenshots) shotsByTrade.set(s.tradeId, [...(shotsByTrade.get(s.tradeId) ?? []), s]);
    const trades = [...data.trades].sort((a, b) => a.seq - b.seq);
    for (const [i, t] of trades.entries()) {
      onProgress(`Trade ${i + 1} of ${trades.length}…`);
      // Fresh ids, so importing never collides with trades that already exist (yours or anyone's).
      const shots = await Promise.all(
        (shotsByTrade.get(t.id) ?? []).map(async ({ tradeId: _t, ...s }) => ({
          ...s, id: crypto.randomUUID(), image: await dataUrlToBlob(s.image), thumb: await dataUrlToBlob(s.thumb),
        })),
      );
      await supabaseRepo.saveTrade(
        {
          ...t,
          id: crypto.randomUUID(),
          accountId: account.id,
          versionId: versionMap.get(t.versionId) ?? t.versionId,
          partials: t.partials.map((p) => ({ ...p, id: crypto.randomUUID() })),
        },
        shots,
        true,
      );
    }
    const uid = await userId();
    const acks = data.acks.filter((a) => versionMap.has(a.versionId)).map((a) => ({ user_id: uid, date: a.date, acknowledged_at: a.acknowledgedAt, version_id: versionMap.get(a.versionId) }));
    if (acks.length) check(await sb.from("daily_acknowledgements").upsert(acks));
    onProgress("Import complete.");
  },

  /** Deletes the Supabase account, every row and every screenshot. */
  async wipeAll() {
    await api("DELETE", "/api/account");
    await supabase().auth.signOut();
  },
};
