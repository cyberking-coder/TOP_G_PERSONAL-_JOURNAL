"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { supabase } from "@/lib/supabase/browser";
import { Button, Card, Field, Segmented } from "@/components/ui";

export default function LoginPage() {
  const { user, mode } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    if (mode === "local" || user) router.replace("/");
  }, [user, mode, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(undefined);
    const auth = supabase().auth;
    if (tab === "signin") {
      const { error } = await auth.signInWithPassword({ email, password });
      if (error) setMsg({ ok: false, text: error.message });
    } else {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) setMsg({ ok: false, text: error.message });
      else if (!data.session) setMsg({ ok: true, text: "Check your email to confirm your address, then sign in." });
    }
    setBusy(false);
  };

  const google = async () => {
    const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setMsg({ ok: false, text: error.message });
  };

  const forgot = async () => {
    if (!email) return setMsg({ ok: false, text: "Enter your email first." });
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/settings` });
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Password reset email sent." });
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-4">
      <div className="text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-accent text-lg font-black text-accent-ink">TG</div>
        <h1 className="text-2xl font-bold">TOPG <span className="text-accent">Journal</span></h1>
        <p className="mt-2 text-sm text-muted">Sign in to your journal.</p>
      </div>
      <Card>
        <div className="flex flex-col gap-4">
          <Button type="button" onClick={google}>Continue with Google</Button>
          <div className="flex items-center gap-2 text-xs text-muted"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
          <Segmented label="Sign in or create account" value={tab} onChange={setTab} options={[{ value: "signin", label: "Sign in" }, { value: "signup", label: "Create account" }]} />
          <form className="flex flex-col gap-3" onSubmit={submit}>
            <Field label="Email" required>{(id) => <input id={id} type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
            <Field label="Password" required hint={tab === "signup" ? "At least 8 characters" : undefined}>
              {(id) => <input id={id} type="password" autoComplete={tab === "signin" ? "current-password" : "new-password"} minLength={tab === "signup" ? 8 : undefined} className="field" value={password} onChange={(e) => setPassword(e.target.value)} required />}
            </Field>
            <Button variant="primary" type="submit" disabled={busy}>{tab === "signin" ? "Sign in" : "Create account"}</Button>
            {tab === "signin" && <button type="button" onClick={forgot} className="text-xs text-muted underline hover:text-ink">Forgot password?</button>}
          </form>
          {msg && <p role="status" className={msg.ok ? "text-sm text-profit" : "text-sm text-loss"}>{msg.text}</p>}
        </div>
      </Card>
    </div>
  );
}
