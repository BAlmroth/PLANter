import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env";

// One shared Supabase client for the whole frontend
export const supabase = createClient(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY,
);

// A separate client that keeps its session in memory only. Logging in with it does not
// touch the session of the shared client above (used by moveGuestToAccount).
export function createSideClient() {
  return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "planter-side-login",
    },
  });
}
