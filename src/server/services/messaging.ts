import { and, eq, inArray, asc, desc, gt, isNull, or, ne, sql } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import { conversations, conversationParticipants, messages, spaces, applications, applicationGroups, rooms } from "../db/schema";
import { messageSchema } from "../validation";
import { getPublicProfiles, type PublicProfile } from "./profiles";
import { forbidden, invalid, notFound } from "./errors";
import { onHostMessage } from "./applications";
import { onHostGroupMessage } from "./group-applications";
import { isClosed, type ApplicationStatus } from "@/domain/applications";

export interface ConversationSummary {
  id: string;
  kind: "application" | "household";
  title: string;
  subtitle: string;
  spaceSlug: string;
  spacePhoto: string | null;
  applicationId: string | null;
  groupId: string | null;
  applicationStatus: string | null;
  lastMessage: { body: string; createdAt: string; senderName: string | null; kind: string } | null;
  unread: number;
  others: PublicProfile[];
}

function assertParticipant(db: DB, viewerId: string, conversationId: string) {
  const p = db
    .select()
    .from(conversationParticipants)
    .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, viewerId)))
    .get();
  if (!p) throw forbidden("This conversation is private to its participants.");
  return p;
}

export function listConversations(db: DB, viewerId: string): ConversationSummary[] {
  const parts = db.select().from(conversationParticipants).where(eq(conversationParticipants.userId, viewerId)).all();
  if (parts.length === 0) return [];
  const ids = parts.map((p) => p.conversationId);
  const convs = db.select().from(conversations).where(inArray(conversations.id, ids)).all();
  const spaceRows = db.select().from(spaces).where(inArray(spaces.id, [...new Set(convs.map((c) => c.spaceId))])).all();
  const appIds = convs.map((c) => c.applicationId).filter(Boolean) as string[];
  const appRows = appIds.length ? db.select().from(applications).where(inArray(applications.id, appIds)).all() : [];
  const groupIds = convs.map((c) => c.groupId).filter(Boolean) as string[];
  const groupRows = groupIds.length ? db.select().from(applicationGroups).where(inArray(applicationGroups.id, groupIds)).all() : [];
  const roomRows = appRows.length ? db.select().from(rooms).where(inArray(rooms.id, appRows.map((a) => a.roomId))).all() : [];
  const allParts = db.select().from(conversationParticipants).where(inArray(conversationParticipants.conversationId, ids)).all();
  const profs = getPublicProfiles(db, [...new Set(allParts.map((p) => p.userId))]);

  const out = convs.map((c) => {
    const s = spaceRows.find((x) => x.id === c.spaceId)!;
    const me = parts.find((p) => p.conversationId === c.id)!;
    const last = db.select().from(messages).where(eq(messages.conversationId, c.id)).orderBy(desc(messages.createdAt)).limit(1).get();
    const unread = db
      .select({ n: sql<number>`count(*)` })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, c.id),
          or(isNull(messages.senderId), ne(messages.senderId, viewerId)),
          me.lastReadAt ? gt(messages.createdAt, me.lastReadAt) : sql`1=1`,
        ),
      )
      .get()!.n;
    const others = allParts.filter((p) => p.conversationId === c.id && p.userId !== viewerId).map((p) => profs.get(p.userId)!).filter(Boolean);
    const app = appRows.find((a) => a.id === c.applicationId);
    const grp = groupRows.find((g) => g.id === c.groupId);
    const room = app ? roomRows.find((r) => r.id === app.roomId) : undefined;
    return {
      id: c.id,
      kind: c.kind,
      title: c.kind === "household" ? `${s.name} · household` : grp ? `Group: ${others.map((o) => o.firstName).join(", ") || s.name}` : others.map((o) => o.firstName).join(", ") || s.name,
      subtitle: c.kind === "household" ? "Private to current residents" : grp ? `${s.name} · group request` : `${s.name}${room ? ` · ${room.name}` : ""}`,
      spaceSlug: s.slug,
      spacePhoto: s.photos[0]?.src ?? null,
      applicationId: c.applicationId,
      groupId: c.groupId ?? null,
      applicationStatus: grp?.status ?? app?.status ?? null,
      lastMessage: last
        ? { body: last.body, createdAt: last.createdAt, senderName: last.senderId ? profs.get(last.senderId)?.firstName ?? null : null, kind: last.kind }
        : null,
      unread,
      others,
    } satisfies ConversationSummary;
  });
  return out.sort((a, b) => ((b.lastMessage?.createdAt ?? "") > (a.lastMessage?.createdAt ?? "") ? 1 : -1));
}

export function unreadTotal(db: DB, viewerId: string): number {
  return listConversations(db, viewerId).reduce((s, c) => s + c.unread, 0);
}

export function getConversation(db: DB, viewerId: string, conversationId: string, markRead = true) {
  const c = db.select().from(conversations).where(eq(conversations.id, conversationId)).get();
  if (!c) throw notFound("That conversation");
  const me = assertParticipant(db, viewerId, conversationId);
  const msgs = db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(asc(messages.createdAt)).all();
  const parts = db.select().from(conversationParticipants).where(eq(conversationParticipants.conversationId, conversationId)).all();
  const profs = getPublicProfiles(db, [...new Set([...parts.map((p) => p.userId), ...(msgs.map((m) => m.senderId).filter(Boolean) as string[])])]);
  const space = db.select().from(spaces).where(eq(spaces.id, c.spaceId)).get()!;
  const app = c.applicationId ? db.select().from(applications).where(eq(applications.id, c.applicationId)).get() ?? null : null;
  const group = c.groupId ? db.select().from(applicationGroups).where(eq(applicationGroups.id, c.groupId)).get() ?? null : null;
  const room = app ? db.select().from(rooms).where(eq(rooms.id, app.roomId)).get() ?? null : null;
  const lastReadBefore = me.lastReadAt;
  if (markRead) {
    db.update(conversationParticipants)
      .set({ lastReadAt: nowIso() })
      .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, viewerId)))
      .run();
  }
  return {
    conversation: c,
    space,
    application: app,
    group,
    room,
    messages: msgs.map((m) => ({ ...m, sender: m.senderId ? profs.get(m.senderId) ?? null : null })),
    participants: parts.map((p) => profs.get(p.userId)!).filter(Boolean),
    lastReadBefore,
  };
}

export function sendMessage(db: DB, viewerId: string, input: unknown) {
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Write a message first.");
  const { conversationId, body } = parsed.data;
  return db.transaction((tx) => {
    const c = tx.select().from(conversations).where(eq(conversations.id, conversationId)).get();
    if (!c) throw notFound("That conversation");
    assertParticipant(tx as unknown as DB, viewerId, conversationId);
    if (c.groupId) {
      const grp = tx.select({ status: applicationGroups.status }).from(applicationGroups).where(eq(applicationGroups.id, c.groupId)).get();
      if (grp && isClosed(grp.status as ApplicationStatus)) throw invalid("This group request is closed, so the conversation is read-only.");
    } else if (c.applicationId) {
      const app = tx.select({ status: applications.status }).from(applications).where(eq(applications.id, c.applicationId)).get();
      if (app && isClosed(app.status as ApplicationStatus)) throw invalid("This request is closed, so the conversation is read-only.");
    }
    const id = newId("msg");
    const now = nowIso();
    tx.insert(messages).values({ id, conversationId, senderId: viewerId, body, kind: "user", isSample: false, createdAt: now }).run();
    tx.update(conversationParticipants)
      .set({ lastReadAt: now })
      .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, viewerId)))
      .run();
    if (c.groupId) onHostGroupMessage(tx, c.groupId, viewerId);
    else if (c.applicationId) onHostMessage(tx, c.applicationId, viewerId);
    return id;
  });
}
