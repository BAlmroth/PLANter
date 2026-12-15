import { beforeEach, describe, expect, it, vi } from "vitest";
import { moveGuestToAccount } from "./moveGuestToAccount";

// Fake Supabase: `shared` is the browser's session (the guest), `side` is the separate login
const { shared, side } = vi.hoisted(() => ({
  shared: { getSession: vi.fn(), setSession: vi.fn() },
  side: { signInWithPassword: vi.fn() },
}));
vi.mock("../lib/supabaseClient", () => ({
  supabase: { auth: shared },
  createSideClient: () => ({ auth: side }),
}));
vi.mock("../config/env", () => ({ env: { VITE_API_URL: "http://api.test" } }));

const account = { access_token: "account-token", refresh_token: "r" };
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  shared.getSession.mockResolvedValue({ data: { session: { access_token: "guest-token" } } });
  shared.setSession.mockResolvedValue({ error: null });
  side.signInWithPassword.mockResolvedValue({ data: { session: account }, error: null });
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ moved: 1 }), { status: 200 }));
});

describe("moveGuestToAccount", () => {
  it("moves the projects as the account, and then switches to it", async () => {
    expect(await moveGuestToAccount("a@example.com", "secret")).toBeNull();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/api/projects/claim-guest");
    expect(options.headers.Authorization).toBe("Bearer account-token");
    expect(JSON.parse(options.body)).toEqual({ guestToken: "guest-token" });
    expect(shared.setSession).toHaveBeenCalledWith(account);
    // The order: moved first, switched after
    expect(fetchMock.mock.invocationCallOrder[0]).toBeLessThan(shared.setSession.mock.invocationCallOrder[0]);
  });

  it("stays a guest and moves nothing when the password is wrong", async () => {
    side.signInWithPassword.mockResolvedValue({ data: { session: null }, error: { message: "Invalid login credentials" } });
    expect(await moveGuestToAccount("a@example.com", "wrong")).toBe("Invalid login credentials");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(shared.setSession).not.toHaveBeenCalled();
  });

  it("stays a guest when the projects could not be moved", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await moveGuestToAccount("a@example.com", "secret")).toContain("Could not reach the server");
    expect(shared.setSession).not.toHaveBeenCalled();
  });
});
