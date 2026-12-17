import { adminClient, errorResponse, HttpError, must, mustList, requireUser } from "@/lib/supabase/server";
import { SCREENSHOT_BUCKET } from "@/lib/supabase/config";
import { VERSION_SELECT, rowToVersion, type ShotRef } from "@/lib/supabase/mapping";
import { finalizeTrade } from "@/lib/derive";
import type { Trade } from "@/lib/types";

// Saves a trade for the signed-in user. The client sends the trader's inputs;
// every derived field (grade, R, P&L, risk, completeness, rule checks,
// compliance) is recalculated here, so a client can't set them directly.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ownedAccount(userId: string, accountId: string) {
  if (!UUID.test(accountId)) throw new HttpError(400, "Invalid account");
  const acc = must(await adminClient().from("accounts").select("id, starting_balance").eq("id", accountId).eq("user_id", userId).maybeSingle());
  if (!acc) throw new HttpError(403, "Account not found");
  return acc;
}

async function existingTrade(id: string) {
  return must(await adminClient().from("trades").select("id, seq, account_id, accounts!inner(user_id)").eq("id", id).maybeSingle()) as
    | { id: string; seq: number; account_id: string; accounts: { user_id: string } }
    | null;
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = (await req.json()) as { trade: Trade; screenshots: ShotRef[]; isNew: boolean };
    const input = body.trade;
    if (!input || !UUID.test(input.id)) throw new HttpError(400, "Invalid trade");
    const db = adminClient();

    const account = await ownedAccount(user.id, input.accountId);
    const existing = await existingTrade(input.id);
    if (existing && existing.accounts.user_id !== user.id) throw new HttpError(403, "Trade not found");

    if (!UUID.test(input.versionId)) throw new HttpError(400, "Invalid blueprint version");
    const vRow = must(await db.from("strategy_versions").select(`${VERSION_SELECT}, strategies!strategy_versions_strategy_id_fkey!inner(owner_id)`).eq("id", input.versionId).maybeSingle());
    if (!vRow || vRow.strategies.owner_id !== user.id) throw new HttpError(403, "Blueprint version not found");
    const version = rowToVersion(vRow);

    // Screenshots must live in this user's folder for this trade.
    const prefix = `${user.id}/${input.id}/`;
    const shots = (body.screenshots ?? []).slice(0, 8);
    for (const s of shots) {
      if (!UUID.test(s.id) || !s.storagePath.startsWith(prefix) || !s.thumbPath.startsWith(prefix) || /\.\./.test(s.storagePath + s.thumbPath))
        throw new HttpError(400, "Invalid screenshot path");
      if (!["before", "after", "extra"].includes(s.slot)) throw new HttpError(400, "Invalid screenshot slot");
    }

    // Same-day trades on this account feed the daily and per-session rule checks.
    const sameDay = mustList(
      await db.from("trades").select("id, seq, account_id, date, entry_at_utc, entry_type, session, pnl").eq("account_id", account.id).eq("date", input.date).neq("id", input.id),
    );
    const others = sameDay.map((r) => ({
      id: r.id, seq: r.seq, accountId: r.account_id, date: r.date, entryAtUtc: new Date(r.entry_at_utc).toISOString(),
      entryType: r.entry_type, session: r.session, pnl: r.pnl === null ? undefined : String(r.pnl),
    })) as Trade[];

    let seq: number;
    if (existing) seq = existing.seq;
    else {
      const last = must(await db.from("trades").select("seq").eq("account_id", account.id).order("seq", { ascending: false }).limit(1).maybeSingle());
      seq = (last?.seq ?? 0) + 1;
    }

    const presence = { before: shots.some((s) => s.slot === "before"), after: shots.some((s) => s.slot === "after") };
    const trade = finalizeTrade({ ...input, accountId: account.id }, version, others, presence, Number(account.starting_balance), seq);

    const before = mustList(await db.from("screenshots").select("id, storage_path, thumb_path").eq("trade_id", input.id));
    must(await db.rpc("upsert_trade", { p: { ...trade, userId: user.id, screenshots: shots.map((s, i) => ({ ...s, sort: i })) } }));

    const kept = new Set(shots.map((s) => s.id));
    const dropped = before.filter((s) => !kept.has(s.id)).flatMap((s) => [s.storage_path, s.thumb_path]);
    if (dropped.length) await db.storage.from(SCREENSHOT_BUCKET).remove(dropped);

    return Response.json({ trade });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Deleting a trade deletes its images. */
export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!UUID.test(id)) throw new HttpError(400, "Invalid trade");
    const existing = await existingTrade(id);
    if (!existing || existing.accounts.user_id !== user.id) throw new HttpError(404, "Trade not found");
    const db = adminClient();
    const shots = mustList(await db.from("screenshots").select("storage_path, thumb_path").eq("trade_id", id));
    must(await db.from("trades").delete().eq("id", id));
    const paths = shots.flatMap((s) => [s.storage_path, s.thumb_path]);
    if (paths.length) await db.storage.from(SCREENSHOT_BUCKET).remove(paths);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
