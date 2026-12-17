"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Account, Settings, StrategyVersion, Trade } from "./types";
import * as db from "./db";
import { seedBlueprint } from "./seed";
import { todayIst } from "./time";

interface AppState {
  ready: boolean;
  settings?: Settings;
  account?: Account;
  versions: Map<string, StrategyVersion>;
  current?: StrategyVersion;
  trades: Trade[];
  ackedToday: boolean;
  refresh: () => Promise<void>;
  setTheme: (t: "dark" | "light") => Promise<void>;
  acknowledge: () => Promise<void>;
  createAccount: (a: Omit<Account, "id" | "createdAt">) => Promise<void>;
  saveVersion: (v: StrategyVersion) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>();
  const [account, setAccount] = useState<Account>();
  const [versions, setVersions] = useState<Map<string, StrategyVersion>>(new Map());
  const [trades, setTrades] = useState<Trade[]>([]);
  const [ackedToday, setAcked] = useState(false);

  const refresh = useCallback(async () => {
    const [s, vs, accs, ts, ack] = await Promise.all([
      db.getSettings(),
      db.listVersions(),
      db.listAccounts(),
      db.listTrades(),
      db.getAck(todayIst()),
    ]);
    setSettings(s);
    setVersions(new Map(vs.map((v) => [v.id, v])));
    setAccount(accs[0]);
    setTrades(ts);
    setAcked(!!ack);
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const theme = settings?.theme ?? "dark";
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      if (!settings) return;
      const next = { ...settings, ...patch };
      await db.putSettings(next);
      setSettings(next);
    },
    [settings],
  );

  const value = useMemo<AppState>(
    () => ({
      ready,
      settings,
      account,
      versions,
      current: settings ? versions.get(settings.currentVersionId) : undefined,
      trades,
      ackedToday,
      refresh,
      updateSettings,
      setTheme: (t) => updateSettings({ theme: t }),
      acknowledge: async () => {
        if (!settings) return;
        await db.putAck({ date: todayIst(), acknowledgedAt: new Date().toISOString(), versionId: settings.currentVersionId });
        setAcked(true);
      },
      createAccount: async (a) => {
        const acc: Account = { ...a, id: db.uid("acc-"), createdAt: new Date().toISOString() };
        const seed = seedBlueprint(todayIst());
        await db.putVersion(seed);
        await db.putAccount(acc);
        await db.putSettings({ currentVersionId: seed.id, nextSeq: 1, theme: settings?.theme ?? "dark", challengeTarget: 20 });
        await refresh();
      },
      saveVersion: async (v) => {
        await db.putVersion(v);
        await updateSettings({ currentVersionId: v.id });
        await refresh();
      },
    }),
    [ready, settings, account, versions, trades, ackedToday, refresh, updateSettings],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
