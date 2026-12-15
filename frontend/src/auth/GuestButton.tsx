import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import styles from "./AuthForm.module.css";

// Starts a guest session: Supabase creates a real user (with an id and a token) but no email.
// The rest of the app works as usual, because every check uses that user id.
export function GuestButton() {
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function startAsGuest() {
    setError(null);
    setStarting(true);
    try {
      // On success AuthProvider updates `user`, and AuthForm redirects to the projects
      const { error } = await supabase.auth.signInAnonymously();
      if (error) setError(error.message);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className={styles.guest}>
      <button type="button" className={styles.guestButton} onClick={startAsGuest} disabled={starting}>
        {starting ? "Please wait…" : "Try without an account"}
      </button>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
