"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, BookOpen, Check, Cloud, CloudUpload, Database, Download, FileJson, FileSpreadsheet, HardDrive, KeyRound, Layers, LogOut, Moon, Palette, Sun, Target, Trash2, Upload,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import { hasLocalJournal, localRepo } from "@/lib/repo/local";
import { supabase } from "@/lib/supabase/browser";
import { download, tradesToCsv } from "@/lib/csv";
import { todayIst } from "@/lib/time";
import { Button, Field, SectionLabel, Tag } from "@/components/ui";

function Panel({ id, icon, title, sub, children, className, tone }: { id?: string; icon: ReactNode; title: string; sub?: string; children: ReactNode; className?: string; tone?: "danger" }) {
  return (
    <section id={id} className={clsx("surface scroll-mt-32 p-5 sm:p-6", tone === "danger" && "!border-loss/30", className)}>
      <SectionLabel icon={icon}>{title}</SectionLabel>
      {sub && <p className="-mt-1 mb-4 text-xs text-muted">{sub}</p>}
      {!sub && <div className="mb-4" />}
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-3 text-sm last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium">{children}</dd>
    </div>
  );
}

function ActionTile({ icon, title, sub, children }: { icon: ReactNode; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-panel-2/60 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
        <div>
          <div className="font-semibold">{title}</div>
          <p className="text-xs text-muted">{sub}</p>
        </div>
      </div>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const { account, trades, versions, current, settings, setTheme, updateSettings, refresh, mode, user, signOut } = useApp();
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "err" | "info" }>();
  const [busy, setBusy] = useState(false);
  const [localAvailable, setLocalAvailable] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const cloud = mode === "supabase";
  const theme = settings?.theme ?? "dark";
  const initial = (account?.name || user || "T").trim().charAt(0).toUpperCase();
  const confirmWord = "DELETE";

  useEffect(() => {
    if (cloud) hasLocalJournal().then(setLocalAvailable).catch(() => {});
  }, [cloud]);

  const runImport = async (json: string) => {
    setBusy(true);
    try {
      await repo.importBackup(json, (text) => setMsg({ text, tone: "info" }));
      await refresh();
      setMsg({ text: cloud ? "Import complete: the backup's blueprint versions and trades were added to your cloud journal." : "Backup restored.", tone: "ok" });
    } catch (err) {
      setMsg({ text: `Import failed: ${(err as Error).message}`, tone: "err" });
    }
    setBusy(false);
  };

  const closed = trades.filter((t) => t.status === "closed" && t.entryType === "executed").length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <div className="mt-3 flex items-start gap-2 text-[15px] text-muted">
            <i className={clsx("mt-[7px] h-2 w-2 shrink-0 rounded-full", cloud ? "bg-accent" : "bg-warn")} />
            <span>{cloud ? "Synced to the cloud" : "Stored in this browser only"} · {trades.length} trade{trades.length === 1 ? "" : "s"} · {current?.strategyName} v{current?.version}</span>
          </div>
        </div>
        {cloud && <Button onClick={() => signOut()}><LogOut />Sign out</Button>}
      </div>

      {msg && (
        <div role="status" className={clsx("rounded-2xl border p-4 text-sm",
          msg.tone === "err" ? "border-loss/30 bg-loss/10 text-loss" : msg.tone === "ok" ? "border-accent/30 bg-accent/10 text-accent" : "border-line bg-panel-2 text-ink")}>
          {msg.text}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Profile */}
          <section className="surface overflow-hidden">
            <div className="flex items-center gap-4 border-b border-line bg-gradient-to-br from-accent/15 to-transparent p-5 sm:p-6">
              <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#6c7cff] to-[#4a54e1] text-2xl font-semibold text-white">
                {initial}
                <i className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-[3px] border-panel bg-accent" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-lg font-bold">{account?.name}</span>
                  <Tag tone="accent" className="uppercase">{account?.type}</Tag>
                </div>
                <div className="truncate text-sm text-muted">{cloud ? user : "Local journal"}</div>
              </div>
            </div>
            <dl className="px-5 sm:px-6">
              <Row label="Storage">
                <span className="inline-flex items-center gap-1.5">{cloud ? <Cloud className="h-4 w-4 text-accent" /> : <HardDrive className="h-4 w-4 text-warn" />}{cloud ? "Cloud (Supabase)" : "This browser only"}</span>
              </Row>
              <Row label="Starting balance">{account?.currency} {account?.startingBalance.toLocaleString()}</Row>
              <Row label="Trades logged">{trades.length} <span className="text-muted">({closed} closed)</span></Row>
              <Row label="Blueprint versions">{versions.size}</Row>
            </dl>
          </section>

          {/* Appearance */}
          <Panel icon={<Palette />} title="Appearance" sub="Saved to your profile.">
            <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3">
              {(["dark", "light"] as const).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => setTheme(t)}
                  className={clsx("relative flex flex-col gap-3 rounded-2xl border p-3 text-left transition", theme === t ? "border-accent bg-accent/10" : "border-line bg-panel-2/60 hover:border-faint")}>
                  <span aria-hidden className={clsx("flex h-16 flex-col gap-1.5 overflow-hidden rounded-xl border p-2", t === "dark" ? "border-[#1d1d21] bg-black" : "border-[#e3e5ea] bg-[#f5f6f8]")}>
                    <i className={clsx("h-2 w-1/2 rounded", t === "dark" ? "bg-[#1b1b1e]" : "bg-white")} />
                    <i className="h-2 w-3/4 rounded bg-[#0b6bff]" />
                    <i className={clsx("h-2 w-2/3 rounded", t === "dark" ? "bg-[#141416]" : "bg-white")} />
                  </span>
                  <span className="flex items-center gap-2 text-sm font-semibold">{t === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}{t === "dark" ? "Dark" : "Light"}</span>
                  {theme === t && <Check className="absolute right-3 top-3 h-4 w-4 text-accent" />}
                </button>
              ))}
            </div>
          </Panel>

          {/* Goals */}
          <Panel icon={<Target />} title="Discipline challenge" sub="How many clean trades in a row you're aiming for. Shown on the dashboard.">
            <Field label="Target (clean trades)">
              {(id) => <input id={id} type="number" min={1} className="field" value={settings?.challengeTarget ?? 20} onChange={(e) => updateSettings({ challengeTarget: Math.max(1, Number(e.target.value) || 1) })} />}
            </Field>
          </Panel>

          {cloud && (
            <Panel icon={<KeyRound />} title="Password" sub="At least 8 characters. If you sign in with Google, this adds a password as well.">
              <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={async (e) => {
                e.preventDefault();
                const { error } = await supabase().auth.updateUser({ password });
                setMsg(error ? { text: `Password not changed: ${error.message}`, tone: "err" } : { text: "Password changed.", tone: "ok" });
                setPassword("");
              }}>
                <div className="flex-1"><Field label="New password">{(id) => <input id={id} type="password" autoComplete="new-password" minLength={8} className="field" value={password} onChange={(e) => setPassword(e.target.value)} required />}</Field></div>
                <Button type="submit" variant="primary">Update</Button>
              </form>
            </Panel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {/* Strategy */}
          <Panel icon={<Layers />} title="Strategy" sub="Your rules and the course notes they come from.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href="/blueprint" className="flex items-center gap-3 rounded-2xl border border-line bg-panel-2/60 p-4 transition hover:border-accent">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent"><Layers className="h-5 w-5" /></span>
                <span><span className="block font-semibold">Blueprint</span><span className="block text-xs leading-snug text-muted">{current?.strategyName} v{current?.version} · {current?.rules.length} rules · {current?.entryModels.length} models</span></span>
              </Link>
              <Link href="/playbook" className="flex items-center gap-3 rounded-2xl border border-line bg-panel-2/60 p-4 transition hover:border-accent">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent"><BookOpen className="h-5 w-5" /></span>
                <span><span className="block font-semibold">Playbook</span><span className="block text-xs leading-snug text-muted">Structure, CHOCH levels, TJL, MTF, news, psychology</span></span>
              </Link>
            </div>
          </Panel>

          {/* Data */}
          <Panel icon={<Database />} title="Data & backup"
            sub={cloud
              ? "Your journal is stored in the cloud. Download a full backup (including screenshots) any time, or import a backup file to add its trades here."
              : "Your journal lives in this browser. Download a full backup regularly, including screenshots, and restore it on any device."}>
            <div className="grid gap-3 md:grid-cols-3">
              <ActionTile icon={<FileSpreadsheet />} title="Trades CSV" sub="Every trade with P&L, rules and grades, for Excel or Sheets.">
                <Button className="w-full" onClick={() => download(`topg-trades-${todayIst()}.csv`, tradesToCsv(trades, versions))}><Download />Export CSV</Button>
              </ActionTile>
              <ActionTile icon={<FileJson />} title="Full backup" sub="Blueprint versions, trades and screenshots in one file.">
                <Button variant="primary" className="w-full" disabled={busy} onClick={async () => {
                  setBusy(true);
                  setMsg({ text: "Preparing backup…", tone: "info" });
                  try {
                    download(`topg-backup-${todayIst()}.json`, await repo.exportBackup(), "application/json");
                    setMsg(undefined);
                  } catch (err) {
                    setMsg({ text: `Backup failed: ${(err as Error).message}`, tone: "err" });
                  }
                  setBusy(false);
                }}><Download />Download backup</Button>
              </ActionTile>
              <ActionTile icon={<Upload />} title={cloud ? "Import backup" : "Restore backup"} sub={cloud ? "Adds a backup's versions and trades to this journal." : "Replaces everything in this browser with the backup."}>
                <label className={clsx("inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-panel text-sm font-medium transition hover:border-faint", busy && "pointer-events-none opacity-40")}>
                  <Upload className="h-4 w-4" />{cloud ? "Import file…" : "Restore file…"}
                  <input type="file" accept="application/json" hidden disabled={busy} onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (!confirm(cloud ? "Add this backup's blueprint versions and trades to your cloud journal?" : "Restoring replaces everything in this browser with the backup. Continue?")) return;
                    await runImport(await f.text());
                  }} />
                </label>
              </ActionTile>
            </div>
          </Panel>

          {cloud && localAvailable && (
            <Panel icon={<CloudUpload />} title="Journal found in this browser" sub="This browser still holds a journal from local mode. Copy its blueprint versions, trades and screenshots into your cloud journal. The local copy is left as it is.">
              <Button variant="primary" disabled={busy} onClick={async () => {
                if (!confirm("Copy the journal stored in this browser into your cloud account?")) return;
                await runImport(await localRepo.exportBackup());
              }}><CloudUpload />Copy to cloud</Button>
            </Panel>
          )}

          {/* Danger zone */}
          <Panel tone="danger" icon={<AlertTriangle />} title="Danger zone"
            sub={cloud
              ? "Permanently deletes your sign-in, trading account, blueprint versions, trades and screenshots from the cloud. Download a backup first."
              : "Permanently deletes the account, blueprint versions, trades and screenshots from this browser. Download a backup first."}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Field label={`Type ${confirmWord} to confirm`}>
                  {(id) => <input id={id} className="field" autoComplete="off" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />}
                </Field>
              </div>
              <Button variant="danger" disabled={busy || confirmText !== confirmWord} onClick={async () => {
                try {
                  await repo.wipeAll();
                  await refresh();
                  router.replace(cloud ? "/login" : "/setup");
                } catch (err) {
                  setMsg({ text: `Delete failed: ${(err as Error).message}`, tone: "err" });
                }
              }}><Trash2 />{cloud ? "Delete my account" : "Delete everything"}</Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
