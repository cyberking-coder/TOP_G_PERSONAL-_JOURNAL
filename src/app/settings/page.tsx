"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import { hasLocalJournal, localRepo } from "@/lib/repo/local";
import { supabase } from "@/lib/supabase/browser";
import { download, tradesToCsv } from "@/lib/csv";
import { todayIst } from "@/lib/time";
import { Button, Card, Field } from "@/components/ui";

export default function SettingsPage() {
  const { account, trades, versions, settings, setTheme, refresh, mode, user, signOut } = useApp();
  const router = useRouter();
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [localAvailable, setLocalAvailable] = useState(false);
  const [password, setPassword] = useState("");
  const cloud = mode === "supabase";

  useEffect(() => {
    if (cloud) hasLocalJournal().then(setLocalAvailable).catch(() => {});
  }, [cloud]);

  const runImport = async (json: string) => {
    setBusy(true);
    try {
      await repo.importBackup(json, setMsg);
      await refresh();
      setMsg(cloud ? "Import complete: the backup's blueprint versions and trades were added to your cloud journal." : "Backup restored.");
    } catch (err) {
      setMsg(`Import failed: ${(err as Error).message}`);
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-3xl font-bold tracking-tight">Data &amp; settings</h1>
      <Card title="Account">
        <dl className="grid grid-cols-2 gap-1 text-sm">
          {cloud && <><dt className="text-muted">Signed in as</dt><dd className="truncate">{user}</dd></>}
          <dt className="text-muted">Storage</dt><dd>{cloud ? "Cloud (Supabase)" : "This browser only"}</dd>
          <dt className="text-muted">Trading account</dt><dd>{account?.name}</dd>
          <dt className="text-muted">Type</dt><dd className="capitalize">{account?.type}</dd>
          <dt className="text-muted">Starting balance</dt><dd>{account?.currency} {account?.startingBalance.toLocaleString()}</dd>
          <dt className="text-muted">Trades</dt><dd>{trades.length}</dd>
        </dl>
        {cloud && <Button className="mt-3" size="sm" onClick={() => signOut()}>Sign out</Button>}
      </Card>

      {cloud && (
        <Card title="Password">
          <form className="flex items-end gap-2" onSubmit={async (e) => {
            e.preventDefault();
            const { error } = await supabase().auth.updateUser({ password });
            setMsg(error ? `Password not changed: ${error.message}` : "Password changed.");
            setPassword("");
          }}>
            <div className="flex-1"><Field label="New password">{(id) => <input id={id} type="password" autoComplete="new-password" minLength={8} className="field" value={password} onChange={(e) => setPassword(e.target.value)} required />}</Field></div>
            <Button type="submit">Change</Button>
          </form>
        </Card>
      )}

      <Card title="Appearance">
        <Button onClick={() => setTheme(settings?.theme === "dark" ? "light" : "dark")}>Switch to {settings?.theme === "dark" ? "light" : "dark"} mode</Button>
      </Card>

      {cloud && localAvailable && (
        <Card title="Journal found in this browser">
          <p className="mb-3 text-sm text-muted">This browser still holds a journal from local mode. Copy its blueprint versions, trades and screenshots into your cloud journal. The local copy is left as it is.</p>
          <Button variant="primary" disabled={busy} onClick={async () => {
            if (!confirm("Copy the journal stored in this browser into your cloud account?")) return;
            await runImport(await localRepo.exportBackup());
          }}>Copy to cloud</Button>
        </Card>
      )}

      <Card title="Export and backup">
        <p className="mb-3 text-sm text-muted">
          {cloud
            ? "Your journal is stored in the cloud. Download a full backup (including screenshots) any time, or import a backup file to add its trades to this journal."
            : "Your journal lives in this browser. Download a full backup regularly, including screenshots, and restore it on any device."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download(`topg-trades-${todayIst()}.csv`, tradesToCsv(trades, versions))}>Export trades CSV</Button>
          <Button variant="primary" disabled={busy} onClick={async () => {
            setBusy(true);
            setMsg("Preparing backup…");
            try {
              download(`topg-backup-${todayIst()}.json`, await repo.exportBackup(), "application/json");
              setMsg(undefined);
            } catch (err) {
              setMsg(`Backup failed: ${(err as Error).message}`);
            }
            setBusy(false);
          }}>Download full backup</Button>
          <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-line bg-panel-2 px-4 text-sm font-medium hover:border-accent">
            {cloud ? "Import backup…" : "Restore backup…"}
            <input type="file" accept="application/json" hidden disabled={busy} onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (!confirm(cloud ? "Add this backup's blueprint versions and trades to your cloud journal?" : "Restoring replaces everything in this browser with the backup. Continue?")) return;
              await runImport(await f.text());
            }} />
          </label>
        </div>
        {msg && <p role="status" className="mt-2 text-sm text-accent">{msg}</p>}
      </Card>

      <Card title={cloud ? "Delete account" : "Delete all data"}>
        <p className="mb-3 text-sm text-muted">
          {cloud
            ? "Permanently deletes your sign-in, trading account, blueprint versions, trades and screenshots from the cloud."
            : "Permanently deletes the account, blueprint versions, trades and screenshots from this browser."}
        </p>
        <Button variant="danger" disabled={busy} onClick={async () => {
          if (!confirm(cloud ? "Delete your TOPG Journal account and ALL its data? This can't be undone." : "Delete ALL journal data from this browser? This can't be undone.")) return;
          try {
            await repo.wipeAll();
            await refresh();
            router.replace(cloud ? "/login" : "/setup");
          } catch (err) {
            setMsg(`Delete failed: ${(err as Error).message}`);
          }
        }}>{cloud ? "Delete my account" : "Delete everything"}</Button>
      </Card>
    </div>
  );
}
