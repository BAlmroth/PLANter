import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "./authContext";
import { AuthLayout } from "./AuthLayout";
import { moveGuestToAccount } from "./moveGuestToAccount";
import styles from "./AuthForm.module.css";

// A guest who already has an account logs in here, and their projects move to it
export function ConnectAccount() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Logged in to an account: either it just worked, or the user was never a guest
  if (!user?.is_anonymous) return <Navigate to="/" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      setError(await moveGuestToAccount(email, password));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Log in and save">
      <form className={styles.form} onSubmit={handleSubmit}>
        <p>Your guest projects are added to your account, next to the ones you already have.</p>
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
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <button type="submit" className={styles.submit} disabled={submitting}>
          {submitting ? "Please wait…" : "Log in and save"}
        </button>
      </form>
      {/* A reset link logs the browser in to the account, which would replace the guest */}
      <p className={styles.footer}>
        Forgot your password? Reset it in a private window, so you stay a guest here.
        <br />
        <Link to="/save-account">Back</Link>
      </p>
    </AuthLayout>
  );
}
