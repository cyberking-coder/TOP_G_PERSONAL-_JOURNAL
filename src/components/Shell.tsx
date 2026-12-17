"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import { useApp } from "@/lib/store";
import { RulesGate } from "./RulesGate";

const NAV = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/journal", label: "Journal", icon: "☰" },
  { href: "/trades/new", label: "Add trade", icon: "+" },
  { href: "/plan", label: "Plan", icon: "◎" },
  { href: "/blueprint", label: "Blueprint", icon: "⚙" },
];

export function Shell({ children }: { children: ReactNode }) {
  const { ready, account, ackedToday, settings, setTheme, current, user, mode, loadError, refresh, signOut } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [gateDismissed, setGateDismissed] = useState(false);
  const onSetup = path === "/setup";
  const onLogin = path === "/login";
  const onPrint = path.startsWith("/trades/print");
  const signedOut = mode === "supabase" && !user;

  useEffect(() => {
    if (!ready || loadError) return;
    if (signedOut && !onLogin) router.replace("/login");
    else if (!signedOut && !account && !onSetup) router.replace("/setup");
  }, [ready, loadError, signedOut, account, onSetup, onLogin, router]);

  if (onLogin && ready) return <>{children}</>;
  if (ready && loadError) {
    return (
      <div className="grid min-h-screen place-items-center p-4 text-center text-sm">
        <div className="flex max-w-md flex-col gap-3">
          <p className="text-loss">Couldn&apos;t load your journal: {loadError}</p>
          <div className="flex justify-center gap-2">
            <button className="underline" onClick={() => refresh()}>Try again</button>
            {mode === "supabase" && <button className="underline" onClick={() => signOut()}>Sign out</button>}
          </div>
        </div>
      </div>
    );
  }
  if (!ready || signedOut || (!account && !onSetup)) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted">Loading TOPG Journal…</div>;
  }
  if (onSetup || onPrint) return <>{children}</>;

  const showGate = !ackedToday && !gateDismissed && path !== "/blueprint";

  return (
    <div className="min-h-screen md:pl-56">
      <aside className="no-print fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line bg-panel p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-sm font-black text-accent-ink">TG</span>
          <span className="font-bold tracking-tight">
            TOPG <span className="text-accent">Journal</span>
          </span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={path === n.href ? "page" : undefined}
              className={clsx(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition",
                path === n.href ? "bg-accent/15 font-semibold text-accent" : "text-muted hover:bg-panel-2 hover:text-ink",
              )}
            >
              <span aria-hidden className="w-4 text-center">{n.icon}</span>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-2 text-xs text-muted">
          <div>
            {account?.name} · {current?.strategyName} v{current?.version}
          </div>
          {mode === "supabase" && (
            <div className="truncate" title={user ?? ""}>
              {user} · <button className="underline hover:text-ink" onClick={() => signOut()}>Sign out</button>
            </div>
          )}
          <div className="flex gap-2">
            <button className="underline hover:text-ink" onClick={() => setTheme(settings?.theme === "dark" ? "light" : "dark")}>
              {settings?.theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
            <Link href="/settings" className="underline hover:text-ink">
              Data &amp; settings
            </Link>
          </div>
        </div>
      </aside>

      <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-line bg-panel/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/" className="font-bold">
          TOPG <span className="text-accent">Journal</span>
        </Link>
        <div className="flex items-center gap-3 text-xs text-muted">
          <button onClick={() => setTheme(settings?.theme === "dark" ? "light" : "dark")} aria-label="Toggle theme">
            {settings?.theme === "dark" ? "☀" : "☾"}
          </button>
          <Link href="/settings" aria-label="Settings">⋯</Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 pb-24 pt-4 sm:px-6 md:pb-10">
        {!ackedToday && gateDismissed && (
          <button onClick={() => setGateDismissed(false)} className="mb-3 w-full rounded-lg border border-warn/40 bg-warn/10 p-2 text-sm text-warn">
            Read today&apos;s rules to unlock Add Trade
          </button>
        )}
        {children}
      </main>

      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={path === n.href ? "page" : undefined}
            className={clsx("flex flex-col items-center gap-0.5 py-2 text-[10px]", path === n.href ? "text-accent" : "text-muted")}
          >
            <span aria-hidden className={clsx("text-base leading-none", n.href === "/trades/new" && "grid h-7 w-7 place-items-center rounded-full bg-accent text-accent-ink")}>
              {n.icon}
            </span>
            {n.label}
          </Link>
        ))}
      </nav>

      <RulesGate open={showGate} onDone={() => setGateDismissed(true)} />
    </div>
  );
}
