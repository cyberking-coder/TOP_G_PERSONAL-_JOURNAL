import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

// Server-only Supabase access with the service role key. Never import this from
// client components: the key bypasses row-level security, so every route checks
// ownership itself before reading or writing.

let admin: SupabaseClient | null = null;

export function adminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !key) throw new HttpError(500, "Server is missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  if (!admin) admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** The signed-in user from the request's bearer token. */
export async function requireUser(req: Request): Promise<User> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Not signed in");
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Session expired. Sign in again.");
  return data.user;
}

export function errorResponse(e: unknown) {
  const status = e instanceof HttpError ? e.status : 500;
  let message = e instanceof Error ? e.message : "Unexpected error";
  if (/entry_model_key|entry_models/.test(message) && /foreign key/i.test(message))
    message = "Your database can't store entry-model combinations yet. Run supabase/migrations/0004_model_combos.sql in the Supabase SQL editor, then save again.";
  if (status >= 500) console.error(e);
  return Response.json({ error: message }, { status });
}

export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new HttpError(500, res.error.message);
  return res.data;
}

/** For list queries: throws on error, never returns null. */
export function mustList<T>(res: { data: T[] | null; error: { message: string } | null }): T[] {
  return must(res) ?? [];
}
