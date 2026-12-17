"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import * as db from "@/lib/db";
import { download, tradesToCsv } from "@/lib/csv";
import { todayIst } from "@/lib/time";
import { Button, Card } from "@/components/ui";

export default function SettingsPage() {
  const { account, trades, versions, settings, setTheme, refresh } = useApp();
  const router = useRouter();
  const [msg, setMsg] = useState<string>();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-bold">Data &amp; settings</h1>
      <Card title="Account">
        <dl className="grid grid-cols-2 gap-1 text-sm">
          <dt className="text-muted">Name</dt><dd>{account?.name}</dd>
          <dt className="text-muted">Type</dt><dd className="capitalize">{account?.type}</dd>
          <dt className="text-muted">Starting balance</dt><dd>{account?.currency} {account?.startingBalance.toLocaleString()}</dd>
          <dt className="text-muted">Trades</dt><dd>{trades.length}</dd>
        </dl>
      </Card>
      <Card title="Appearance">
        <Button onClick={() => setTheme(settings?.theme === "dark" ? "light" : "dark")}>Switch to {settings?.theme === "dark" ? "light" : "dark"} mode</Button>
      </Card>
      <Card title="Export and backup">
        <p className="mb-3 text-sm text-muted">Your journal lives in this browser. Download a full backup regularly, including screenshots, and restore it on any device.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download(`topg-trades-${todayIst()}.csv`, tradesToCsv(trades, versions))}>Export trades CSV</Button>
          <Button variant="primary" onClick={async () => download(`topg-backup-${todayIst()}.json`, await db.exportBackup(), "application/json")}>Download full backup</Button>
          <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-line bg-panel-2 px-4 text-sm font-medium hover:border-accent">
            Restore backup…
            <input type="file" accept="application/json" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f || !confirm("Restoring replaces everything in this browser with the backup. Continue?")) return;
              try {
                await db.importBackup(await f.text());
                await refresh();
                setMsg("Backup restored.");
              } catch (err) {
                setMsg(`Restore failed: ${(err as Error).message}`);
              }
            }} />
          </label>
        </div>
        {msg && <p role="status" className="mt-2 text-sm text-accent">{msg}</p>}
      </Card>
      <Card title="Delete all data">
        <p className="mb-3 text-sm text-muted">Permanently deletes the account, blueprint versions, trades and screenshots from this browser.</p>
        <Button variant="danger" onClick={async () => {
          if (!confirm("Delete ALL journal data from this browser? This can't be undone.")) return;
          await db.wipeAll();
          await refresh();
          router.replace("/setup");
        }}>Delete everything</Button>
      </Card>
    </div>
  );
}
