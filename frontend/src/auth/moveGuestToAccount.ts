import { ApiError, apiRequest } from "../lib/api";
import { createSideClient, supabase } from "../lib/supabaseClient";

// Moves the guest's projects to an account that already exists, then logs in to that account.
// Returns an error message, or null on success.
// The order matters: the browser stays logged in as the guest until the projects are moved,
// so a wrong password or a lost connection never costs the guest their work.
export async function moveGuestToAccount(email: string, password: string): Promise<string | null> {
  const { data: guest } = await supabase.auth.getSession();
  if (!guest.session) return "Your guest session has ended.";

  // 1. Log in on the side, without replacing the guest session
  const { data: account, error: loginError } = await createSideClient().auth.signInWithPassword({ email, password });
  if (loginError) return loginError.message;

  // 2. Move the projects. The request is made as the account, and the guest's token proves who the guest is.
  try {
    await apiRequest("/api/projects/claim-guest", {
      method: "POST",
      headers: { Authorization: `Bearer ${account.session.access_token}` },
      body: JSON.stringify({ guestToken: guest.session.access_token }),
    });
  } catch (err) {
    return err instanceof ApiError ? err.message : "Could not move your projects. Try again.";
  }

  // 3. Switch the browser to the account. AuthProvider updates `user`.
  const { error: switchError } = await supabase.auth.setSession(account.session);
  return switchError ? "Your projects are now in your account, but you could not be logged in. Log out and log in again." : null;
}
