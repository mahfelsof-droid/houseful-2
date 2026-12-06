/**
 * DEVELOPMENT-ONLY identity.
 *
 * The current user is read from the `hf_uid` cookie set by the demo entry
 * screen or the persona switcher. This is NOT authentication: anyone can pick
 * any demo persona. Replace `getSessionUserId` with a real auth provider
 * (e.g. university SSO) before any production use. All authorization checks
 * in services take the resolved user id, so they keep working unchanged.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { users, profiles } from "./db/schema";

export const SESSION_COOKIE = "hf_uid";

export const getSessionUserId = cache(async (): Promise<string | null> => {
  const jar = await cookies();
  const uid = jar.get(SESSION_COOKIE)?.value ?? null;
  if (!uid) return null;
  const db = getDb();
  const u = db.select({ id: users.id }).from(users).where(eq(users.id, uid)).get();
  return u?.id ?? null;
});

export class AuthError extends Error {
  constructor(message = "Please choose a demo persona first.") {
    super(message);
    this.name = "AuthError";
  }
}

/** For Server Actions and API endpoints: throws AuthError when unauthenticated. */
export async function requireUserId(): Promise<string> {
  const id = await getSessionUserId();
  if (!id) throw new AuthError();
  return id;
}

export const getViewer = cache(async () => {
  const id = await getSessionUserId();
  if (!id) return null;
  const db = getDb();
  const p = db.select().from(profiles).where(eq(profiles.userId, id)).get();
  return p ? { id, profile: p } : null;
});

/**
 * For Server Components under `(app)`: redirects cleanly instead of throwing
 * AuthError while the parent layout and page render in parallel.
 */
export async function requirePageViewer() {
  const viewer = await getViewer();
  if (!viewer) redirect("/welcome");
  if (!viewer.profile.onboardedAt) redirect("/onboarding");
  return viewer;
}

export async function requirePageUserId(): Promise<string> {
  const viewer = await requirePageViewer();
  return viewer.id;
}

export async function setSessionUser(userId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, userId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
