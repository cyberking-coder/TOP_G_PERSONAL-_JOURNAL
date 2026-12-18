"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Account, Settings, StrategyVersion, Trade } from "./types";
import { repo } from "./db";
import type { NewAccount } from "./repo/types";
import { seedBlueprint } from "./seed";
import { todayIst } from "./time";
import { supabaseEnabled } from "./supabase/config";
import { supabase } from "./supabase/browser";

interface AppState {
  ready: boolean;
  mode: "local" | "supabase";
  /** Supabase mode: the signed-in user's email, or null when signed out. Local mode: always "local". */
  user: string | null;
  loadError?: string;
  settings?: Settings;
  account?: Account;
  versions: Map<string, StrategyVersion>;
  current?: StrategyVersion;
  trades: Trade[];
  ackedToday: boolean;
  refresh: () => Promise<void>;
  setTheme: (t: "dark" | "light") => Promise<void>;
  acknowledge: () => Promise<void>;
  createAccount: (a: NewAccount) => Promise<void>;
  saveVersion: (v: StrategyVersion) => Promise<void>;
  updateSettings: (patch: Partial<Pick<Settings, "theme" | "challengeTarget">>) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
const THEME_KEY = "topg-theme";

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<string | null>(supabaseEnabled ? null : "local");
  const [loadError, setLoadError] = useState<string>();
  const [settings, setSettings] = useState<Settings>();
  const [account, setAccount] = useState<Account>();
  const [versions, setVersions] = useState<Map<string, StrategyVersion>>(new Map());
  const [trades, setTrades] = useState<Trade[]>([]);
  const [ackedToday, setAcked] = useState(false);
  const [theme, setThemeState] = useState<"dark" | "light">("dark");

  const clear = () => {
    setSettings(undefined);
    setAccount(undefined);
    setVersions(new Map());
    setTrades([]);
    setAcked(false);
  };

  const refresh = useCallback(async () => {
    try {
      const snap = await repo.load(todayIst());
      setSettings(snap.settings);
      setVersions(new Map(snap.versions.map((v) => [v.id, v])));
      setAccount(snap.account);
      setTrades(snap.trades);
      setAcked(snap.ackedToday);
      if (snap.settings?.theme) setThemeState(snap.settings.theme);
      setLoadError(undefined);
    } catch (e) {
      setLoadError((e as Error).message);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") setThemeState(saved);
    if (!supabaseEnabled) {
      refresh();
      return;
    }
    const sb = supabase();
    // Supabase re-emits SIGNED_IN when the tab regains focus or the token is
    // recovered. Reload the journal only when the signed-in user actually
    // changes, so a focus change never wipes unsaved edits on a page.
    let loadedFor: string | null = null;
    const loadFor = (id: string | null) => {
      if (id === loadedFor) return;
      loadedFor = id;
      if (id) refresh();
    };
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user.email ?? null);
      if (data.session) loadFor(data.session.user.id);
      else setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      setUser(session?.user.email ?? null);
      if (event === "SIGNED_IN" && session) loadFor(session.user.id);
      if (event === "SIGNED_OUT") {
        loadedFor = null;
        clear();
        setReady(true);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [refresh]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const updateSettings = useCallback(
    async (patch: Partial<Pick<Settings, "theme" | "challengeTarget">>) => {
      if (patch.theme) setThemeState(patch.theme);
      if (!settings) return;
      setSettings({ ...settings, ...patch });
      await repo.updateSettings(patch);
    },
    [settings],
  );

  const value = useMemo<AppState>(
    () => ({
      ready,
      mode: repo.mode,
      user,
      loadError,
      settings: settings ? { ...settings, theme } : undefined,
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
        await repo.acknowledge(todayIst(), settings.currentVersionId);
        setAcked(true);
      },
      createAccount: async (a) => {
        await repo.createAccount(a, seedBlueprint(todayIst()), theme);
        await refresh();
      },
      saveVersion: async (v) => {
        await repo.createVersion(v);
        await refresh();
      },
      signOut: async () => {
        if (supabaseEnabled) await supabase().auth.signOut();
      },
    }),
    [ready, user, loadError, settings, theme, account, versions, trades, ackedToday, refresh, updateSettings],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
