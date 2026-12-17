"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { repo } from "@/lib/db";
import { TradeForm } from "@/components/TradeForm";
import type { DraftShot } from "@/components/Screenshots";
import type { Trade } from "@/lib/types";
import { Empty } from "@/components/ui";

function EditTrade() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [data, setData] = useState<{ trade?: Trade; shots: DraftShot[] }>();

  useEffect(() => {
    Promise.all([repo.getTrade(id), repo.listScreenshots(id)]).then(([trade, shots]) => setData({ trade, shots }));
  }, [id]);

  if (!data) return null;
  if (!data.trade) return <Empty>Trade not found.</Empty>;
  return (
    <TradeForm
      initial={data.trade}
      initialShots={data.shots}
      isNew={false}
      onCancel={() => router.back()}
      onSaved={(tid) => router.push(`/journal?open=${tid}`)}
    />
  );
}

export default function Page() {
  return <Suspense><EditTrade /></Suspense>;
}
