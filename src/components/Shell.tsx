"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  BarChart3, BookOpen, Briefcase, NotebookPen, CalendarCheck, ChevronDown, ChevronRight, Clock, Flame, Layers, LayoutGrid, LogOut, Moon, Plus, Search, Settings as SettingsIcon, ShieldCheck, Sun,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { streaks } from "@/lib/analytics";
import { RulesGate } from "./RulesGate";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/trades", label: "Trades", icon: Briefcase },
  { href: "/journal", label: "Journal", icon: NotebookPen },
  { href: "/analytics", label: "Analysis", icon: BarChart3 },
  { href: "/plan", label: "Daily Plan", icon: CalendarCheck },
  { href: "/blueprint", label: "Blueprint", icon: Layers },
  { href: "/playbook", label: "Playbook", icon: BookOpen },
];
const MOBILE_NAV = [NAV[0], NAV[1], { href: "/trades/new", label: "Add", icon: Plus }, NAV[2], NAV[3]];

const TITLES: [string, string][] = [
  ["/journal", "Journal"],
  ["/analytics", "Analysis"],
  ["/trades/new", "Add Trade"],
  ["/trades/edit", "Edit Trade"],
  ["/trades", "Trades"],
  ["/plan", "Daily Plan"],
  ["/blueprint", "Blueprint"],
  ["/playbook", "Playbook"],
  ["/settings", "Settings"],
];
const titleFor = (path: string) => TITLES.find(([p]) => path.startsWith(p))?.[1] ?? "Dashboard";

function useIstClock() {
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!now) return { time: "", date: "" };
  const tz = { timeZone: "Asia/Kolkata" } as const;
  return {
    time: now.toLocaleTimeString("en-US", { ...tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }),
    date: now.toLocaleDateString("en-US", { ...tz, weekday: "short", month: "short", day: "numeric" }),
  };
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#2f80ff] to-[#0b4fd6] text-[13px] font-extrabold tracking-tight text-white shadow-[0_6px_20px_-6px_#0b6bff]">
        TG
      </span>
      <span className="text-[22px] font-bold tracking-tight">
        TOPG<span className="text-accent">Journal</span>
      </span>
    </Link>
  );
}

function IconBtn({ children, onClick, label, className }: { children: ReactNode; onClick?: () => void; label: string; className?: string }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={clsx("grid h-11 w-11 place-items-center rounded-xl border border-line bg-panel transition hover:border-faint [&>svg]:h-5 [&>svg]:w-5", className)}>
      {children}
    </button>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { ready, account, ackedToday, settings, setTheme, current, user, mode, loadError, refresh, signOut, trades } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [gateDismissed, setGateDismissed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const clock = useIstClock();
  const onSetup = path === "/setup";
  const onLogin = path === "/login";
  const onPrint = path.startsWith("/trades/print");
  const signedOut = mode === "supabase" && !user;

  useEffect(() => {
    if (!ready || loadError) return;
    if (signedOut && !onLogin) router.replace("/login");
    else if (!signedOut && !account && !onSetup) router.replace("/setup");
  }, [ready, loadError, signedOut, account, onSetup, onLogin, router]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => setMenuOpen(false), [path]);

  if (onLogin && ready) return <>{children}</>;
  if (ready && loadError) {
    return (
      <div className="grid min-h-screen place-items-center p-4 text-center text-sm">
        <div className="surface flex max-w-md flex-col gap-3 p-6">
          <p className="text-loss">Couldn&apos;t load your journal: {loadError}</p>
          <div className="flex justify-center gap-3">
            <button className="text-accent underline" onClick={() => refresh()}>Try again</button>
            {mode === "supabase" && <button className="text-muted underline" onClick={() => signOut()}>Sign out</button>}
          </div>
        </div>
      </div>
    );
  }
  if (!ready || signedOut || (!account && !onSetup)) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex flex-col items-center gap-4 text-sm text-muted">
          <Logo />
          <span>Loading your journal…</span>
        </div>
      </div>
    );
  }
  if (onSetup || onPrint) return <>{children}</>;

  const showGate = !ackedToday && !gateDismissed && path !== "/blueprint" && path !== "/playbook";
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const initial = (account?.name || user || "T").trim().charAt(0).toUpperCase();
  const dark = settings?.theme !== "light";
  const streak = streaks(trades).currentClean;
  const search = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/trades?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="min-h-screen lg:pl-[300px]">
      {/* Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[300px] flex-col border-r border-line bg-sidebar lg:flex">
        <div className="flex h-[88px] items-center gap-2 px-7">
          <Logo />
          <span className="rounded-md bg-gradient-to-r from-[#ff8a00] to-[#ffb300] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-black">v{current?.version}</span>
        </div>

        <div className="scroll-thin flex flex-1 flex-col overflow-y-auto px-4 pb-4">
          <Link href="/settings" className="mt-2 flex items-center gap-3 rounded-2xl border border-line bg-panel px-3 py-3 transition hover:border-faint">
            <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#6c7cff] to-[#4a54e1] text-lg font-semibold text-white">
              {initial}
              <i className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel bg-accent" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-[15px] font-semibold">{account?.name}</span>
                <span className="rounded-md border border-line bg-panel-2 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">{account?.type}</span>
              </span>
              <span className="block truncate text-xs text-muted">{mode === "supabase" ? user : "Profile"}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted" />
          </Link>

          <div className="mb-2 mt-7 flex items-center gap-3 px-2">
            <span className="text-[11px] font-semibold tracking-[0.18em] text-muted">MENU</span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <nav className="flex flex-col gap-1.5" aria-label="Main">
            {NAV.map((n) => {
              const on = isActive(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={clsx(
                    "flex h-[52px] items-center gap-3.5 rounded-xl px-3.5 text-[15px] transition",
                    on ? "bg-accent/15 font-semibold text-ink" : "text-ink/80 hover:bg-panel-2 hover:text-ink",
                  )}
                >
                  <n.icon className={clsx("h-[22px] w-[22px]", on ? "text-accent" : "text-muted")} strokeWidth={1.6} />
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto pt-6">
            <div className="rounded-2xl border border-line bg-panel p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[13px] font-semibold">{ackedToday ? "Rules acknowledged" : "Today's rules"}</span>
                <ShieldCheck className={clsx("h-4 w-4", ackedToday ? "text-accent" : "text-warn")} />
              </div>
              {ackedToday ? (
                <p className="text-xs text-muted">{current?.strategyName} v{current?.version} · stay disciplined today.</p>
              ) : (
                <button onClick={() => setGateDismissed(false)} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[13px] font-semibold text-white hover:brightness-110">
                  Read today&apos;s rules <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
            <Link href="/settings" className={clsx("mt-3 flex h-11 items-center gap-3.5 rounded-xl px-3.5 text-[15px] transition hover:bg-panel-2", isActive("/settings") ? "text-ink" : "text-ink/80")}>
              <SettingsIcon className="h-5 w-5 text-muted" strokeWidth={1.6} /> Settings
            </Link>
            {mode === "supabase" && (
              <button onClick={() => signOut()} className="flex h-11 w-full items-center gap-3.5 rounded-xl px-3.5 text-[15px] text-ink/80 transition hover:bg-panel-2">
                <LogOut className="h-5 w-5 text-muted" strokeWidth={1.6} /> Sign out
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Top bar */}
      <header className="no-print sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="flex h-[72px] items-center gap-3 px-4 sm:px-6 lg:h-[88px] lg:px-8">
          <div className="min-w-0">
            <div className="truncate text-xl font-bold leading-tight sm:text-2xl">{titleFor(path)}</div>
            <div className="text-xs text-muted sm:text-[13px]">{clock.date}</div>
          </div>

          <form onSubmit={search} className="mx-auto hidden w-full max-w-[600px] md:block">
            <label className="flex h-12 items-center gap-3 rounded-2xl border border-line bg-panel px-4 focus-within:border-accent">
              <Search className="h-5 w-5 text-muted" />
              <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." aria-label="Search trades" className="h-full flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
              <kbd className="rounded-md border border-line bg-panel-2 px-2 py-0.5 font-sans text-[11px] text-muted">Ctrl+K</kbd>
            </label>
          </form>

          <div className="ml-auto flex items-center gap-2 md:ml-0 md:gap-2.5">
            <IconBtn label={dark ? "Light mode" : "Dark mode"} onClick={() => setTheme(dark ? "light" : "dark")} className="text-[#8b7dff]">
              {dark ? <Moon /> : <Sun />}
            </IconBtn>
            <button aria-label="Add trade" title="Add trade" onClick={() => router.push("/trades/new")} className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-white shadow-[0_6px_20px_-6px_#0b6bff] hover:brightness-110">
              <Plus className="h-6 w-6" />
            </button>
            <div className="hidden h-11 items-center gap-2 rounded-xl border border-line bg-panel px-3.5 text-[15px] tabular-nums xl:flex" title="India Standard Time">
              <Clock className="h-5 w-5 text-muted" /> {clock.time}
            </div>
            <div className="hidden h-11 items-center gap-1.5 rounded-xl border border-line bg-panel px-3.5 text-[15px] font-semibold sm:flex" title="Clean trades in a row">
              <Flame className="h-5 w-5 text-muted" /> {streak}
            </div>
            <div className="relative">
              <button onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-label="Account menu" className="flex h-11 items-center gap-2 rounded-xl border border-line bg-panel pl-1.5 pr-2.5 hover:border-faint">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[#6c7cff] to-[#4a54e1] font-semibold text-white">{initial}</span>
                <ChevronDown className="h-4 w-4 text-muted" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 z-40 w-56 rounded-2xl border border-line bg-panel p-1.5 shadow-2xl">
                  <div className="px-3 py-2 text-xs text-muted">{mode === "supabase" ? user : account?.name}</div>
                  {[...NAV.slice(3), { href: "/settings", label: "Settings", icon: SettingsIcon }].map((n) => (
                    <Link key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-panel-2">
                      <n.icon className="h-4 w-4 text-muted" /> {n.label}
                    </Link>
                  ))}
                  {mode === "supabase" && (
                    <button onClick={() => signOut()} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-loss hover:bg-panel-2">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-3 pb-28 pt-5 sm:px-6 lg:px-12 lg:pb-12 lg:pt-8">
        {!ackedToday && gateDismissed && (
          <button onClick={() => setGateDismissed(false)} className="mb-4 flex w-full items-center justify-between gap-2 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
            <span>Read today&apos;s rules to unlock Add Trade</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {MOBILE_NAV.map((n) => {
          const on = n.href === "/trades/new" ? false : isActive(n.href);
          const add = n.href === "/trades/new";
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={clsx("flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium", on ? "text-accent" : "text-muted")}>
              {add ? (
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-[0_6px_20px_-6px_#0b6bff]"><Plus className="h-5 w-5" /></span>
              ) : (
                <n.icon className="h-5 w-5" strokeWidth={1.7} />
              )}
              {!add && n.label}
            </Link>
          );
        })}
      </nav>

      <RulesGate open={showGate} onDone={() => setGateDismissed(true)} />
    </div>
  );
}
