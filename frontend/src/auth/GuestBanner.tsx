import { Link } from "react-router-dom";
import { useAuth } from "./authContext";
import styles from "./GuestBanner.module.css";

// Shown on every page while the user is a guest
export function GuestBanner() {
  const { user } = useAuth();
  if (!user?.is_anonymous) return null;

  return (
    <p className={styles.banner}>
      You are trying PLANter as a guest. You can only reach your projects from this browser.{" "}
      <Link to="/save-account">Save your work</Link>
    </p>
  );
}
