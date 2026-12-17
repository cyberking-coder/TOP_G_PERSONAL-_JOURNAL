"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { Button, Card, Field, Segmented } from "@/components/ui";
import type { AccountType } from "@/lib/types";

export default function SetupPage() {
  const { account, createAccount, mode } = useApp();
  const router = useRouter();
  const [name, setName] = useState("Main account");
  const [balance, setBalance] = useState("10000");
  const [type, setType] = useState<AccountType>("live");
  const [busy, setBusy] = useState(false);
  const creating = useRef(false);

  useEffect(() => {
    if (account && !creating.current) router.replace("/");
  }, [account, router]);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-4">
      <div className="text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-accent text-lg font-black text-accent-ink">TG</div>
        <h1 className="text-2xl font-bold">
          Welcome to TOPG <span className="text-accent">Journal</span>
        </h1>
        <p className="mt-2 text-sm text-muted">Set up your trading account. The TOPG v1.0 blueprint is preloaded, and you can review and edit it next.</p>
      </div>
      <Card>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            creating.current = true;
            await createAccount({ name: name.trim() || "Main account", type, currency: "USD", startingBalance: Number(balance) || 0 });
            router.replace("/blueprint?welcome=1");
          }}
        >
          <Field label="Account name" required>
            {(id) => <input id={id} className="field" value={name} onChange={(e) => setName(e.target.value)} required />}
          </Field>
          <Field label="Starting balance (USD)" required>
            {(id) => <input id={id} className="field" type="number" min="0" step="0.01" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} required />}
          </Field>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Account type</span>
            <Segmented
              label="Account type"
              value={type}
              onChange={setType}
              options={[
                { value: "live", label: "Live" },
                { value: "demo", label: "Demo" },
                { value: "prop", label: "Prop challenge" },
              ]}
            />
          </div>
          <Button variant="primary" type="submit" disabled={busy}>
            Create account
          </Button>
          <p className="text-center text-[11px] text-muted">{mode === "supabase" ? "Your journal is saved to your private cloud account." : "Your journal is stored privately in this browser. Use Data & settings to back it up."}</p>
        </form>
      </Card>
    </div>
  );
}
