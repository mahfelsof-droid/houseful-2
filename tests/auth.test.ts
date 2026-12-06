import { describe, it, expect, vi, beforeEach } from "vitest";
import { openDb, type DB } from "@/server/db/client";
import { seed } from "@/server/seed/seed";

let mockCookie: string | undefined;
let mockDb: DB;

const redirectError = (url: string) => Object.assign(new Error(`NEXT_REDIRECT:${url}`), { digest: `NEXT_REDIRECT;replace;${url};307;` });

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return { ...actual, cache: <T extends (...args: never[]) => unknown>(fn: T) => fn };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "hf_uid" && mockCookie ? { name, value: mockCookie } : undefined),
    set: vi.fn(),
    delete: vi.fn(),
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw redirectError(url);
  },
}));

vi.mock("@/server/db/client", async () => {
  const actual = await vi.importActual<typeof import("@/server/db/client")>("@/server/db/client");
  return { ...actual, getDb: () => mockDb };
});

describe("server auth helpers", () => {
  beforeEach(() => {
    mockCookie = undefined;
    ({ db: mockDb } = openDb(":memory:"));
    seed(mockDb);
  });

  it("throws AuthError from requireUserId when unauthenticated (for actions)", async () => {
    const { requireUserId, AuthError } = await import("@/server/auth");
    await expect(requireUserId()).rejects.toThrow(AuthError);
  });

  it("redirects cleanly from requirePageUserId when unauthenticated or not onboarded", async () => {
    const { requirePageUserId } = await import("@/server/auth");
    await expect(requirePageUserId()).rejects.toThrow("NEXT_REDIRECT:/welcome");

    const { createDemoStudent } = await import("@/server/services/profiles");
    mockCookie = createDemoStudent(mockDb);
    await expect(requirePageUserId()).rejects.toThrow("NEXT_REDIRECT:/onboarding");

    mockCookie = "u_sofia";
    await expect(requirePageUserId()).resolves.toBe("u_sofia");
  });
});
