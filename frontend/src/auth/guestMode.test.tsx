// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "./authContext";
import { GuestBanner } from "./GuestBanner";
import { GuestButton } from "./GuestButton";
import { LogoutButton } from "./LogoutButton";
import { ResetPassword } from "./ResetPassword";
import { SaveAccount } from "./SaveAccount";

// Fake Supabase: the tests never talk to the real one
const auth = vi.hoisted(() => ({ signInAnonymously: vi.fn(), signOut: vi.fn(), updateUser: vi.fn() }));
vi.mock("../lib/supabaseClient", () => ({ supabase: { auth } }));

// Tells React that this is a test environment, so act() works without warnings
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const guest = { id: "u1", is_anonymous: true } as User;
const member = { id: "u1", is_anonymous: false } as User;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.resetAllMocks();
  // Makes sure the dialog can open, also if jsdom has no showModal
  HTMLDialogElement.prototype.showModal = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(user: User | null, children: ReactNode) {
  act(() =>
    root.render(
      <MemoryRouter>
        <AuthContext value={{ user, loading: false }}>{children}</AuthContext>
      </MemoryRouter>,
    ),
  );
}

async function click(text: string, parent: ParentNode = container) {
  const button = [...parent.querySelectorAll("button")].find((b) => b.textContent === text)!;
  await act(async () => button.click());
}

async function submitEmail(email: string) {
  const input = container.querySelector<HTMLInputElement>('input[type="email"]')!;
  // React listens for "input" events, and the value has to be set the way the browser sets it
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(input, email);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => container.querySelector("form")!.requestSubmit());
}

describe("GuestButton", () => {
  it("shows the error when guests are turned off in Supabase", async () => {
    auth.signInAnonymously.mockResolvedValue({ error: { message: "Anonymous sign-ins are disabled" } });
    render(null, <GuestButton />);
    await click("Try without an account");
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Anonymous sign-ins are disabled");
  });
});

describe("GuestBanner", () => {
  it("is shown to guests only", () => {
    render(guest, <GuestBanner />);
    expect(container.querySelector('a[href="/save-account"]')).not.toBeNull();
    render(member, <GuestBanner />);
    expect(container.textContent).toBe("");
  });
});

describe("LogoutButton", () => {
  it("logs a user with an account out directly", async () => {
    render(member, <LogoutButton />);
    await click("Log out");
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it("warns a guest first, and Cancel keeps them logged in", async () => {
    render(guest, <LogoutButton />);
    await click("Log out");
    const dialog = container.querySelector("dialog")!;
    expect(dialog.textContent).toContain("You will lose your projects");
    await click("Cancel", dialog);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("logs a guest out after they confirm", async () => {
    render(guest, <LogoutButton />);
    await click("Log out");
    await click("Log out", container.querySelector("dialog")!);
    expect(auth.signOut).toHaveBeenCalledOnce();
  });
});

describe("SaveAccount", () => {
  it("adds the email to the guest, with a link back to the password page", async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    render(guest, <SaveAccount />);
    await submitEmail("new@example.com");
    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: "new@example.com" },
      { emailRedirectTo: `${window.location.origin}/reset-password` },
    );
    expect(container.querySelector('[role="status"]')?.textContent).toContain("new@example.com");
  });

  it("explains it when the email already has an account", async () => {
    auth.updateUser.mockResolvedValue({ error: { code: "email_exists", message: "x" } });
    render(guest, <SaveAccount />);
    await submitEmail("old@example.com");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("already has an account");
  });
});

describe("ResetPassword", () => {
  it("asks a guest with an unconfirmed email to request a new link", () => {
    render(guest, <ResetPassword />);
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector('a[href="/save-account"]')).not.toBeNull();
  });

  it("still lets everyone else choose a password", () => {
    render(member, <ResetPassword />);
    expect(container.querySelector('input[type="password"]')).not.toBeNull();
  });
});
