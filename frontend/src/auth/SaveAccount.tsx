import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "./authContext";
import { AuthLayout } from "./AuthLayout";
import styles from "./AuthForm.module.css";

// A guest adds an email to become a permanent user. The user id stays the same,
// so the projects need no change. Supabase requires a confirmed email before a password
// can be set, so the link in the email opens /reset-password, where the password is chosen.
export function SaveAccount() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Already has an account
  if (!user?.is_anonymous) return <Navigate to="/" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser(
        { email },
        { emailRedirectTo: `${window.location.origin}/reset-password` },
      );
      if (error?.code === "email_exists") {
        setError("This email already has an account. Log in to it below to keep your projects.");
      } else if (error) setError(error.message);
      else setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Save your work">
      {sent ? (
        <p role="status">
          We sent a link to {email}. Open it to confirm your email and choose a
          password. Your work is not saved to an account until you have done that.
        </p>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit}>
          <p>Create an account to keep your projects. First, confirm your email.</p>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <button type="submit" className={styles.submit} disabled={submitting}>
            {submitting ? "Please wait…" : "Send confirmation link"}
          </button>
        </form>
      )}
      <p className={styles.footer}>
        Already have an account? <Link to="/connect-account">Log in and save</Link>
        <br />
        <Link to="/">Back to your projects</Link>
      </p>
    </AuthLayout>
  );
}
