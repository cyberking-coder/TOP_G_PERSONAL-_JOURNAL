"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { TradeDetail } from "@/components/TradeDetail";
import { Button } from "@/components/ui";

/** Single-trade page laid out for the browser's "Save as PDF". */
function PrintInner() {
  const id = useSearchParams().get("id");
  const { trades, versions } = useApp();
  const t = trades.find((x) => x.id === id);
  useEffect(() => {
    if (!t) return;
    const timer = setTimeout(() => window.print(), 800); // let screenshots load
    return () => clearTimeout(timer);
  }, [t]);
  if (!t) return <p className="p-6 text-sm text-muted">Trade not found.</p>;
  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print flex justify-end gap-2 p-4">
        <Button variant="primary" onClick={() => window.print()}>Save as PDF</Button>
      </div>
      <TradeDetail trade={t} version={versions.get(t.versionId)!} printMode />
      <p className="p-4 text-center text-[10px] text-muted">TOPG Journal · exported {new Date().toLocaleString()}</p>
    </div>
  );
}

export default function Page() {
  return <Suspense><PrintInner /></Suspense>;
}
