import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";

const { ACCOUNT, OTHER, GUEST, users, fakeJwt } = vi.hoisted(() => {
  // Looks like a real token (header.payload.signature), because Zod checks the format
  const fakeJwt = (name: string) => {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${part({ alg: "HS256", typ: "JWT" })}.${part({ name })}.c2lnbmF0dXJl`;
  };
  const ACCOUNT = { id: "00000000-0000-4000-8000-0000000000c1", token: fakeJwt("account") };
  const OTHER = { id: "00000000-0000-4000-8000-0000000000c2", token: fakeJwt("other") };
  const GUEST = { id: "00000000-0000-4000-8000-0000000000c3", token: fakeJwt("guest") };
  const users: Record<string, { id: string; is_anonymous: boolean }> = {
    [ACCOUNT.token]: { id: ACCOUNT.id, is_anonymous: false },
    [OTHER.token]: { id: OTHER.id, is_anonymous: false },
    [GUEST.token]: { id: GUEST.id, is_anonymous: true },
  };
  return { ACCOUNT, OTHER, GUEST, users, fakeJwt };
});

// Fake Supabase: two normal accounts and one guest
vi.mock("../src/lib/supabase.js", () => ({
  supabase: {
    auth: {
      getUser: async (token: string) =>
        users[token]
          ? { data: { user: users[token] }, error: null }
          : { data: { user: null }, error: new Error("invalid token") },
    },
  },
}));

const URL = "/api/projects/claim-guest";
const bearer = (user: { token: string }) => ({ Authorization: `Bearer ${user.token}` });

async function cleanUp() {
  await prisma.project.deleteMany({ where: { userId: { in: [ACCOUNT.id, OTHER.id, GUEST.id] } } });
}

beforeEach(cleanUp);
afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

function createProject(userId: string, name: string) {
  return prisma.project.create({
    data: { userId, name, template: "web", items: { create: { type: "page", title: "Home" } } },
  });
}

async function ownerOf(projectId: string) {
  return (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).userId;
}

describe("POST /api/projects/claim-guest", () => {
  it("returns 401 without a logged-in account, and moves nothing", async () => {
    const project = await createProject(GUEST.id, "Guest project");
    const res = await request(app).post(URL).send({ guestToken: GUEST.token });
    expect(res.status).toBe(401);
    expect(await ownerOf(project.id)).toBe(GUEST.id);
  });

  it("moves the guest's projects and keeps the account's own and other users' projects", async () => {
    const guestProject = await createProject(GUEST.id, "Guest project");
    const ownProject = await createProject(ACCOUNT.id, "Own project");
    const otherProject = await createProject(OTHER.id, "Other project");

    const res = await request(app).post(URL).set(bearer(ACCOUNT)).send({ guestToken: GUEST.token });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ moved: 1 });
    expect(await ownerOf(guestProject.id)).toBe(ACCOUNT.id);
    expect(await ownerOf(ownProject.id)).toBe(ACCOUNT.id);
    expect(await ownerOf(otherProject.id)).toBe(OTHER.id);

    // The items follow the project: the account can read them, the guest no longer can
    const itemsUrl = `/api/projects/${guestProject.id}/items`;
    expect((await request(app).get(itemsUrl).set(bearer(ACCOUNT))).body).toHaveLength(1);
    expect((await request(app).get(itemsUrl).set(bearer(GUEST))).status).toBe(404);
  });

  it("never moves projects out of a normal account", async () => {
    const project = await createProject(OTHER.id, "Other project");
    const res = await request(app).post(URL).set(bearer(ACCOUNT)).send({ guestToken: OTHER.token });
    expect(res.status).toBe(400);
    expect(await ownerOf(project.id)).toBe(OTHER.id);
  });

  it("does not accept a guest id instead of a token", async () => {
    const project = await createProject(GUEST.id, "Guest project");
    for (const body of [{ guestToken: GUEST.id }, { guestId: GUEST.id }, {}]) {
      const res = await request(app).post(URL).set(bearer(ACCOUNT)).send(body);
      expect(res.status).toBe(400);
    }
    expect(await ownerOf(project.id)).toBe(GUEST.id);
  });

  it("returns 400 for a token Supabase does not accept", async () => {
    const res = await request(app).post(URL).set(bearer(ACCOUNT)).send({ guestToken: fakeJwt("fake") });
    expect(res.status).toBe(400);
  });
});
