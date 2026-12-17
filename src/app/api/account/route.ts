import { adminClient, errorResponse, requireUser } from "@/lib/supabase/server";
import { SCREENSHOT_BUCKET } from "@/lib/supabase/config";

// Full account deletion (PRD: "full account deletion on request").
// Removes every screenshot in the user's storage folder, then the auth user;
// all journal rows cascade from it.

async function listAll(prefix: string): Promise<string[]> {
  const storage = adminClient().storage.from(SCREENSHOT_BUCKET);
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.list(prefix, { limit: 1000, offset });
    if (error) throw new Error(error.message);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) out.push(...(await listAll(path))); // a folder
      else out.push(path);
    }
    if (data.length < 1000) break;
  }
  return out;
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    const db = adminClient();
    const files = await listAll(user.id);
    for (let i = 0; i < files.length; i += 500) {
      const { error } = await db.storage.from(SCREENSHOT_BUCKET).remove(files.slice(i, i + 500));
      if (error) throw new Error(error.message);
    }
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw new Error(error.message);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
