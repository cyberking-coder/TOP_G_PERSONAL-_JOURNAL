"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { blankTrade, PLAN_KEY } from "@/lib/factory";
import { TradeForm } from "@/components/TradeForm";
import { Card } from "@/components/ui";
import type { Trade } from "@/lib/types";



function NewTrade() {
  const { current, account, settings, ackedToday } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const type = params.get("type");

  const initial = useMemo(() => {
    if (!current || !account || !settings) return undefined;
    const t = blankTrade(current, account.id, settings.nextSeq);
    if (type === "missed") { t.entryType = "missed"; t.status = "closed"; }
    if (params.get("plan") === "1") {
      try {
        const plan = JSON.parse(sessionStorage.getItem(PLAN_KEY) ?? "null") as Partial<Trade> | null;
        if (plan) Object.assign(t, plan, { id: t.id, seq: t.seq, versionId: current.id, accountId: account.id });
      } catch {}
    }
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, account?.id]);

  if (!ackedToday) {
    return (
      <Card title="Add Trade is locked">
        <p className="text-sm text-muted">Read today&apos;s rules first. Use the banner above to open them.</p>
      </Card>
    );
  }
  if (!initial) return null;
  return (
    <TradeForm
      initial={initial}
      initialShots={[]}
      isNew
      mode="trade"
      onCancel={() => router.back()}
      onSaved={(id) => {
        sessionStorage.removeItem(PLAN_KEY);
        router.push(`/journal?id=${id}&new=1`);
      }}
    />
  );
}

export default function Page() {
  return <Suspense><NewTrade /></Suspense>;
}
