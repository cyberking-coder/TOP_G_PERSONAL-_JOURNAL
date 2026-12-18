"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import type { ExtraLabel, Screenshot, ScreenshotSlot } from "@/lib/types";
import { fetchTradingView, isTradingViewLink, processImage } from "@/lib/images";
import { EXTRA_LABELS } from "@/lib/seed";
import { Button, useBlobUrl } from "./ui";

export type DraftShot = Omit<Screenshot, "tradeId">;
const MAX_EXTRAS = 6;

function ShotPreview({ shot, onChange, onRemove }: { shot: DraftShot; onChange: (s: DraftShot) => void; onRemove: () => void }) {
  const url = useBlobUrl(shot.thumb);
  return (
    <div className="flex flex-col gap-1.5">
      {url && <img src={url} alt={`${shot.slot} screenshot`} className="aspect-video w-full rounded-lg border border-line object-cover" />}
      {shot.slot === "extra" && (
        <select
          aria-label="Screenshot label"
          className="field !min-h-8 !py-1 text-xs"
          value={shot.label ?? "Other"}
          onChange={(e) => onChange({ ...shot, label: e.target.value as ExtraLabel })}
        >
          {EXTRA_LABELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      )}
      <input
        aria-label="Caption"
        placeholder="Caption"
        className="field !min-h-8 !py-1 text-xs"
        value={shot.caption ?? ""}
        onChange={(e) => onChange({ ...shot, caption: e.target.value })}
      />
      <Button size="sm" variant="danger" type="button" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

/** One drop target. Accepts drag/drop, paste while focused, file picker (camera roll on phones) and a TradingView link. */
function DropZone({ title, required, onFile, busy, error }: { title: string; required?: boolean; onFile: (b: Blob) => void; busy: boolean; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [link, setLink] = useState("");
  const fetchLink = () => {
    if (!isTradingViewLink(link)) return;
    fetchTradingView(link).then(onFile, (err) => alert(err.message));
    setLink("");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div
        tabIndex={0}
        role="button"
        aria-label={`${title}: drop, paste or choose an image`}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
        onPaste={(e) => {
          const f = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"))?.getAsFile();
          if (f) {
            e.preventDefault();
            e.stopPropagation();
            onFile(f);
          }
        }}
        className={clsx(
          "grid aspect-video cursor-pointer place-items-center rounded-lg border-2 border-dashed p-3 text-center text-xs transition",
          over ? "border-accent bg-accent/10" : "border-line text-muted hover:border-accent",
        )}
      >
        {busy ? (
          "Processing…"
        ) : (
          <span>
            <strong className="block text-sm text-ink">
              {title}
              {required && <span className="text-loss"> *</span>}
            </strong>
            Drop, paste (Ctrl/Cmd+V) or tap to choose
          </span>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <div className="flex gap-1">
        <input
          aria-label={`${title}: TradingView snapshot link`}
          placeholder="tradingview.com/x/…"
          className="field !min-h-8 !py-1 text-xs"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              fetchLink();
            }
          }}
        />
        <Button size="sm" type="button" disabled={!isTradingViewLink(link)} onClick={fetchLink}>
          Fetch
        </Button>
      </div>
      {error && <p className="text-xs text-loss">{error}</p>}
    </div>
  );
}

export function ScreenshotManager({ shots, onChange, afterRequired }: { shots: DraftShot[]; onChange: (s: DraftShot[]) => void; afterRequired: boolean }) {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<{ slot: string; msg: string }>();
  const shotsRef = useRef(shots);
  shotsRef.current = shots;

  const add = async (slot: ScreenshotSlot, blob: Blob) => {
    setError(undefined);
    setBusy(slot);
    try {
      const { image, thumb } = await processImage(blob);
      const cur = shotsRef.current;
      const base = slot === "extra" ? cur : cur.filter((s) => s.slot !== slot);
      onChange([...base, { id: crypto.randomUUID(), slot, label: slot === "extra" ? "Other" : undefined, image, thumb, sort: cur.length }]);
    } catch (e) {
      setError({ slot, msg: (e as Error).message });
    } finally {
      setBusy(undefined);
    }
  };

  // Page-level paste: fills Before, then After, then an extra, unless typing in a field.
  useEffect(() => {
    const h = (e: ClipboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const f = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"))?.getAsFile();
      if (!f) return;
      e.preventDefault();
      const cur = shotsRef.current;
      const slot: ScreenshotSlot = !cur.some((s) => s.slot === "before") ? "before" : !cur.some((s) => s.slot === "after") ? "after" : "extra";
      add(slot, f);
    };
    window.addEventListener("paste", h);
    return () => window.removeEventListener("paste", h);
  }, []);

  const update = (s: DraftShot) => onChange(shots.map((x) => (x.id === s.id ? s : x)));
  const remove = (id: string) => onChange(shots.filter((x) => x.id !== id));
  const before = shots.find((s) => s.slot === "before");
  const after = shots.find((s) => s.slot === "after");
  const extras = shots.filter((s) => s.slot === "extra");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h4 className="mb-1.5 text-xs font-semibold text-muted">Before: the setup at entry</h4>
          {before ? (
            <ShotPreview shot={before} onChange={update} onRemove={() => remove(before.id)} />
          ) : (
            <DropZone title="Before" required onFile={(f) => add("before", f)} busy={busy === "before"} error={error?.slot === "before" ? error.msg : undefined} />
          )}
        </div>
        <div>
          <h4 className="mb-1.5 text-xs font-semibold text-muted">After: the outcome after exit</h4>
          {after ? (
            <ShotPreview shot={after} onChange={update} onRemove={() => remove(after.id)} />
          ) : (
            <DropZone title="After" required={afterRequired} onFile={(f) => add("after", f)} busy={busy === "after"} error={error?.slot === "after" ? error.msg : undefined} />
          )}
        </div>
      </div>
      <div>
        <h4 className="mb-1.5 text-xs font-semibold text-muted">
          Extras ({extras.length}/{MAX_EXTRAS}): HTF, MTA, LTF confirmation, Entry TF, Management, Other
        </h4>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {extras.map((s) => (
            <ShotPreview key={s.id} shot={s} onChange={update} onRemove={() => remove(s.id)} />
          ))}
          {extras.length < MAX_EXTRAS && (
            <DropZone title="Add extra" onFile={(f) => add("extra", f)} busy={busy === "extra"} error={error?.slot === "extra" ? error.msg : undefined} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Side-by-side Before/After with an overlay slider, full-screen, and zoom/pan. */
export function BeforeAfterViewer({ before, after }: { before?: Screenshot | DraftShot; after?: Screenshot | DraftShot }) {
  const bUrl = useBlobUrl(before?.image);
  const aUrl = useBlobUrl(after?.image);
  const [mode, setMode] = useState<"side" | "overlay">("side");
  const [split, setSplit] = useState(50);
  const [full, setFull] = useState<string>();

  if (!before && !after) return <p className="text-sm text-muted">No screenshots yet.</p>;

  return (
    <div className="flex flex-col gap-2">
      <div className="no-print flex gap-1">
        <Button size="sm" variant={mode === "side" ? "primary" : "outline"} onClick={() => setMode("side")}>
          Side by side
        </Button>
        <Button size="sm" variant={mode === "overlay" ? "primary" : "outline"} onClick={() => setMode("overlay")} disabled={!bUrl || !aUrl}>
          Overlay slider
        </Button>
      </div>
      {mode === "side" || !bUrl || !aUrl ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { s: before, u: bUrl, label: "Before" },
            { s: after, u: aUrl, label: "After" },
          ].map(({ s, u, label }) => (
            <figure key={label} className="flex flex-col gap-1">
              <figcaption className="text-xs font-semibold text-muted">
                {label}
                {s?.caption ? ` · ${s.caption}` : ""}
              </figcaption>
              {u ? (
                <button onClick={() => setFull(u)} className="overflow-hidden rounded-lg border border-line" aria-label={`Open ${label} full screen`}>
                              <img src={u} alt={`${label} chart`} className="w-full" />
                </button>
              ) : (
                <div className="grid aspect-video place-items-center rounded-lg border border-dashed border-line text-xs text-muted">Missing</div>
              )}
            </figure>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="relative overflow-hidden rounded-lg border border-line">
                  <img src={aUrl} alt="After chart" className="w-full" />
            <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
                      <img src={bUrl} alt="Before chart" className="w-full" />
            </div>
            <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${split}%` }} />
            <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 text-[10px] text-white">Before</span>
            <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 text-[10px] text-white">After</span>
          </div>
          <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label="Before/After overlay position" className="accent-[var(--accent)]" />
        </div>
      )}
      {full && <FullScreen url={full} onClose={() => setFull(undefined)} />}
    </div>
  );
}

function FullScreen({ url, onClose }: { url: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95" role="dialog" aria-label="Screenshot full screen">
      <div className="flex items-center justify-end gap-2 p-2">
        <Button size="sm" onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>−</Button>
        <span className="w-12 text-center text-xs text-white">{Math.round(zoom * 100)}%</span>
        <Button size="sm" onClick={() => setZoom((z) => Math.min(5, z + 0.5))}>+</Button>
        <Button size="sm" onClick={() => { setZoom(1); setPos({ x: 0, y: 0 }); }}>Reset</Button>
        <Button size="sm" variant="primary" onClick={onClose}>Close</Button>
      </div>
      <div
        className="flex-1 cursor-grab touch-none overflow-hidden"
        onWheel={(e) => setZoom((z) => Math.min(5, Math.max(1, z - e.deltaY * 0.002)))}
        onPointerDown={(e) => { drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => drag.current && setPos({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })}
        onPointerUp={() => (drag.current = null)}
      >
          <img
          src={url}
          alt="Screenshot"
          draggable={false}
          className="mx-auto max-h-full max-w-full select-none"
          style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${zoom})`, transformOrigin: "center" }}
        />
      </div>
    </div>
  );
}
