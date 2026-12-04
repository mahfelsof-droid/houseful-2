import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { getViewer } from "@/server/auth";
import { users, profiles, spaces, applications } from "@/server/db/schema";
import { unreadTotal } from "@/server/services/messaging";
import { basketCount } from "@/server/services/shop";
import { Logo } from "@/components/logo";
import { Avatar } from "@/components/ui";
import { DesktopNav, MobileTabBar, type NavItem } from "@/components/client/nav-links";
import { PersonaSwitcher, type PersonaOption } from "@/components/client/persona-switcher";
import { Toaster } from "@/components/client/toaster";
import { PackageOpen } from "lucide-react";

export const dynamic = "force-dynamic";

function personaOptions(): PersonaOption[] {
  const db = getDb();
  const hosts = new Set(db.select({ id: spaces.hostUserId }).from(spaces).all().map((r) => r.id));
  const applicants = new Set(db.select({ id: applications.applicantId }).from(applications).all().map((r) => r.id));
  const rows = db
    .select({ id: users.id, kind: users.kind, first: profiles.firstName, last: profiles.lastName, status: profiles.studentStatus })
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .all();
  const opts: PersonaOption[] = [];
  const roleFor: Record<string, string> = { u_sofia: "incoming exchange student", u_lea: "main tenant, Rosenberg Five", u_noah: "outgoing, subletting his room" };
  for (const r of rows) {
    const name = `${r.first} ${r.last.charAt(0)}.`;
    if (r.kind === "demo_persona") opts.push({ id: r.id, name, role: roleFor[r.id] ?? "demo persona", group: "Demo personas" });
    else if (r.kind === "demo_new") opts.push({ id: r.id, name: r.first === "New" ? "New student" : name, role: "created in this demo", group: "Your demo accounts" });
    else if (hosts.has(r.id)) opts.push({ id: r.id, name, role: "main tenant", group: "Main tenants (fictional)" });
    else if (applicants.has(r.id)) opts.push({ id: r.id, name, role: "applicant", group: "Applicants (fictional)" });
    else opts.push({ id: r.id, name, role: "resident (can write reviews)", group: "Residents (fictional)" });
  }
  const order = ["Demo personas", "Your demo accounts", "Main tenants (fictional)", "Residents (fictional)", "Applicants (fictional)"];
  opts.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.name.localeCompare(b.name));
  return opts;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/welcome");
  if (!viewer.profile.onboardedAt) redirect("/onboarding");
  const db = getDb();
  const isHost = !!db.select({ id: spaces.id }).from(spaces).where(eq(spaces.hostUserId, viewer.id)).get();
  const unread = unreadTotal(db, viewer.id);
  const basket = basketCount(db, viewer.id);
  const p = viewer.profile;

  const desktop: NavItem[] = [
    { key: "discover", href: "/", label: "Discover" },
    { key: "saved", href: "/saved", label: "Saved" },
    { key: "requests", href: "/requests", label: "Requests" },
    { key: "messages", href: "/messages", label: "Messages", badge: unread },
    ...(isHost ? [{ key: "host" as const, href: "/host", label: "Host" }] : []),
  ];
  const mobile: NavItem[] = [
    { key: "discover", href: "/", label: "Discover" },
    isHost ? { key: "host", href: "/host", label: "Host" } : { key: "saved", href: "/saved", label: "Saved" },
    { key: "requests", href: "/requests", label: "Requests" },
    { key: "messages", href: "/messages", label: "Messages", badge: unread },
    { key: "profile", href: "/profile", label: "Me" },
  ];

  return (
    <div className="min-h-dvh pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Houseful — Discover" className="rounded-lg">
            <Logo />
          </Link>
          <DesktopNav items={desktop} />
          <div className="flex items-center gap-1.5">
            <Link
              href="/arrival"
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-2 hover:bg-paper-2 hover:text-ink"
            >
              <PackageOpen aria-hidden className="size-4" />
              <span className="hidden sm:inline">Arrival</span>
              {basket > 0 && (
                <span className="rounded-full bg-pine px-1.5 text-[11px] leading-5 font-bold text-white tabular-nums">
                  {basket}
                  <span className="sr-only"> items in basket</span>
                </span>
              )}
            </Link>
            <Link href="/profile" className="flex items-center gap-2 rounded-full p-1 pr-1 hover:bg-paper-2 md:pr-3" aria-label={`Your profile (${p.firstName})`}>
              <Avatar id={viewer.id} name={`${p.firstName} ${p.lastName}`} photoUrl={p.photoUrl} size={32} />
              <span className="hidden text-sm font-semibold md:inline">{p.firstName}</span>
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8">
        {children}
      </main>
      <footer className="mx-auto mt-16 max-w-7xl px-4 text-xs text-ink-3 sm:px-6">
        <div className="flex flex-col gap-2 border-t border-line pt-5 sm:flex-row sm:justify-between">
          <p>Houseful demo for St.Gallen · Residents are fictional · Paperwork and payments are simulated.</p>
          <p className="flex gap-4">
            <Link className="underline-offset-2 hover:underline" href="/about">
              Data & methodology
            </Link>
          </p>
        </div>
      </footer>
      <MobileTabBar items={mobile} />
      <Toaster />
      <PersonaSwitcher current={{ id: viewer.id, name: p.firstName }} options={personaOptions()} />
    </div>
  );
}
