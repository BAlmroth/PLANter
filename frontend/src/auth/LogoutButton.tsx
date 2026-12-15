import { supabase } from "../lib/supabaseClient";
import { useConfirm } from "../components/useConfirm";
import { useAuth } from "./authContext";

export function LogoutButton() {
  const { user } = useAuth();
  const { confirm, modal } = useConfirm();

  async function logOut() {
    // A guest has no email or password, so there is no way back in after logging out
    if (user?.is_anonymous) {
      const confirmed = await confirm({
        title: "Log out as a guest?",
        message: "You will lose your projects, because a guest cannot log in again. To keep them, choose Save your work first.",
        confirmLabel: "Log out",
      });
      if (!confirmed) return;
    }
    // After signOut, AuthProvider sets user to null and ProtectedRoute redirects to login
    await supabase.auth.signOut();
  }

  return (
    <>
      <button type="button" onClick={logOut}>
        Log out
      </button>
      {modal}
    </>
  );
}
