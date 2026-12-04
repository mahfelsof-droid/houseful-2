import { enterAs, startFresh } from "@/app/actions";
import { getViewer } from "@/server/auth";
import { Logo } from "@/components/logo";
import { Avatar, buttonClass, DemoTag } from "@/components/ui";
import { Plus, ArrowRight, GraduationCap, KeyRound, Plane, UserPlus } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Welcome" };
export const dynamic = "force-dynamic";

const PERSONAS = [
  {
    id: "u_sofia",
    name: "Sofia Marín",
    icon: GraduationCap,
    role: "Incoming exchange student",
    blurb: "Arrives 1 Feb 2027 for one semester. Budget CHF 750. Looking for a calm flat with Sunday dinners.",
    cta: "Find a room as Sofia",
  },
  {
    id: "u_lea",
    name: "Lea Meier",
    icon: KeyRound,
    role: "Main tenant",
    blurb: "Holds the lease of the Rosenberg Five and has two places to fill from February. Two requests are waiting.",
    cta: "Review requests as Lea",
    to: "/host",
  },
  {
    id: "u_noah",
    name: "Noah Frei",
    icon: Plane,
    role: "Leaving on exchange",
    blurb: "Off to Singapore from February to July and subletting his room while his flatmates stay.",
    cta: "Sublet as Noah",
    to: "/host",
  },
];

export default async function Welcome({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const viewer = await getViewer();
  const { reset } = await searchParams;
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <DemoTag>Demo build</DemoTag>
      </header>
      <main id="main" className="mx-auto grid max-w-6xl gap-10 px-4 pt-4 pb-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-14 lg:pt-10">
        <div>
          {reset && (
            <p role="status" className="mb-4 rounded-xl bg-pine-50 px-4 py-2.5 text-sm font-medium text-pine">
              Demo data was reset to the original seed.
            </p>
          )}
          <p className="eyebrow mb-3">Student housing · St.Gallen</p>
          <h1 className="display text-[40px] leading-[1.05] font-medium sm:text-6xl">
            Meet the household <span className="text-clay">before</span> the room.
          </h1>
          <p className="mt-4 max-w-lg text-lg text-ink-2">
            Each shared flat shows who already lives there and the places still open. Request a place, talk to the household, sign the papers and arrive to a ready room.
          </p>

          <div className="mt-8 rounded-2xl bg-butter-50 p-4 text-sm text-[#5a4000] ring-1 ring-butter/50">
            <p className="font-semibold">This is a demo — no account, e-mail or credentials needed.</p>
            <p className="mt-1">
              Pick a persona below. Residents are fictional; some flats are based on real public listings, clearly labelled. Nobody real is contacted, and paperwork and orders are
              simulated.
            </p>
          </div>

          {viewer && (
            <form action={enterAs.bind(null, viewer.id, "/")} className="mt-5">
              <button className={buttonClass("primary", "lg")}>
                Continue as {viewer.profile.firstName} <ArrowRight aria-hidden className="size-4" />
              </button>
            </form>
          )}
        </div>

        <div aria-hidden className="hidden lg:block">
          <div className="rounded-[28px] bg-card p-6 shadow-[var(--shadow-lift)] ring-1 ring-line/70">
            <p className="eyebrow">A flat fills like an open match</p>
            <p className="display mt-1 text-2xl font-medium">The Rosenberg Five</p>
            <div className="mt-1 flex items-center gap-2 text-sm text-ink-2">
              <span className="flex gap-1">
                {[1, 1, 1, 0, 0].map((t, i) => (
                  <span key={i} className={`h-1.5 w-4 rounded-full ${t ? "bg-pine" : "bg-clay/70"}`} />
                ))}
              </span>
              3 of 5 taken · 2 open
            </div>
            <div className="mt-5 grid grid-cols-5 gap-2.5">
              {[
                ["u_lea", "Lea", "Main tenant"],
                ["u_marco", "Marco", "Football"],
                ["u_aiko", "Aiko", "Exchange"],
              ].map(([id, n, t]) => (
                <div key={id} className="flex flex-col items-center rounded-2xl bg-paper p-3 text-center">
                  <Avatar id={id} name={n} size={48} />
                  <span className="mt-2 text-sm font-semibold">{n}</span>
                  <span className="text-[11px] text-ink-3">{t}</span>
                </div>
              ))}
              {["720", "680"].map((r) => (
                <div key={r} className="flex flex-col items-center rounded-2xl border-[1.5px] border-dashed border-clay/60 bg-clay-50/60 p-3 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full border-2 border-dashed border-clay">
                    <Plus className="size-5 text-clay" />
                  </span>
                  <span className="mt-2 text-sm font-semibold text-clay-600">Open</span>
                  <span className="text-[11px] text-ink-3">CHF {r}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <section aria-labelledby="personas-h" className="lg:col-span-2">
          <h2 id="personas-h" className="mb-4 text-sm font-semibold text-ink-2">
            Choose how to explore
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PERSONAS.map((p) => (
              <li key={p.id} className="flex flex-col rounded-2xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line/70">
                <div className="flex items-center gap-3">
                  <Avatar id={p.id} name={p.name} size={44} />
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="flex items-center gap-1 text-xs text-ink-3">
                      <p.icon aria-hidden className="size-3.5" /> {p.role}
                    </p>
                  </div>
                </div>
                <p className="mt-3 flex-1 text-sm text-ink-2">{p.blurb}</p>
                <form action={enterAs.bind(null, p.id, p.to ?? "/")} className="mt-4">
                  <button className={buttonClass(p.id === "u_sofia" ? "primary" : "secondary", "md", "w-full")}>{p.cta}</button>
                </form>
              </li>
            ))}
            <li className="flex flex-col rounded-2xl border-[1.5px] border-dashed border-line-2 p-5">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-paper-2">
                  <UserPlus aria-hidden className="size-5 text-ink-2" />
                </span>
                <div>
                  <p className="font-semibold">Start fresh</p>
                  <p className="text-xs text-ink-3">New demo student</p>
                </div>
              </div>
              <p className="mt-3 flex-1 text-sm text-ink-2">Go through onboarding yourself: profile, stay, introduction and the seven household questions.</p>
              <form action={startFresh} className="mt-4">
                <button className={buttonClass("secondary", "md", "w-full")}>Create a demo profile</button>
              </form>
            </li>
          </ul>
          <p className="mt-6 text-xs text-ink-3">
            The persona you pick is stored in a cookie for this browser. It is a development convenience, not a login.{" "}
            <Link href="/about" className="underline underline-offset-2">
              About the data
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
