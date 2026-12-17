import { supabaseEnabled } from "./supabase/config";
import { localRepo } from "./repo/local";
import { supabaseRepo } from "./repo/supabase";
import type { Repo } from "./repo/types";

/** The active data store: Supabase when configured, otherwise this browser's IndexedDB. */
export const repo: Repo = supabaseEnabled ? supabaseRepo : localRepo;
