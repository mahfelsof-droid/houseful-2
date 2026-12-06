import Link from "next/link";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { discoverSpaces, type DiscoveryFilters } from "@/server/services/spaces";
import { getOwnProfile } from "@/server/services/profiles";
import { SpaceCard, OpenPlaceCard } from "@/components/space-card";
import { EmptyState, Input, LinkButton } from "@/components/ui";
import { Pagination } from "@/components/pagination";
import { formatDate, money, cx } from "@/lib/format";
import { isIsoDate, todayIso } from "@/domain/dates";
import { SearchX, Search, ChevronDown, Check, Sparkles, X } from "lucide-react";
import { CityMap, type MapPoint } from "@/components/client/city-map";
import { LANDMARKS } from "@data/geo";
import { commuteFor } from "@/lib/transit";

export const metadata = { title: "Discover" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const uid = await requirePageUserId();
  const db = getDb();
  const me = getOwnProfile(db, uid);

  // With no query, start from the student's own budget and dates.
  const pristine = Object.keys(sp).filter((k) => k !== "welcome" && k !== "view" && k !== "page").length === 0;
  const fromProfile = pristine && !!(me.budgetMaxChf || me.arrivalDate);
  const justOnboarded = one(sp.welcome) === "1";
  const view = one(sp.view) === "places" ? "places" : one(sp.view) === "map" ? "map" : "spaces";
  const pageNum = Math.max(1, Number(one(sp.page)) || 1);
  const state: Record<string, string> = {
    q: one(sp.q),
    area: one(sp.area),
    moveIn: pristine ? (me.arrivalDate ?? "") : one(sp.moveIn),
    moveOut: pristine ? (me.departureDate ?? "") : one(sp.moveOut),
    minRent: one(sp.minRent),
    maxRent: pristine ? (me.budgetMaxChf ? String(me.budgetMaxChf) : "") : one(sp.maxRent),
    minPlaces: one(sp.minPlaces),
    furnished: one(sp.furnished),
    smokeFree: one(sp.smokeFree),
    guests: one(sp.guests),
    pets: one(sp.pets),
    sort: one(sp.sort),
    view: view === "spaces" ? "" : view,
    page: pageNum > 1 ? String(pageNum) : "",
  };
  /** Build a URL from the current state with some keys changed (resets page unless explicitly passed). */
  const href = (patch: Record<string, string | null>) => {
    const next = { ...state, ...("page" in patch ? {} : { page: "" }), ...patch };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
    return qs ? `/?${qs}` : "/?all=1";
  };

  const PAGE_SIZE = 12;
  const filters: DiscoveryFilters = {
    q: state.q || null,
    area: state.area || null,
    minRent: Number(state.minRent) || null,
    maxRent: Number(state.maxRent) || null,
    stay: isIsoDate(state.moveIn) ? { start: state.moveIn, end: isIsoDate(state.moveOut) && state.moveOut >= state.moveIn ? state.moveOut : null } : null,
    minPlaces: Number(state.minPlaces) || null,
    furnishedOnly: state.furnished === "1",
    smokeFree: state.smokeFree === "1",
    guestsWelcome: state.guests === "1",
    petsAllowed: state.pets === "1",
    sort: (["match", "rent", "available", "commute"].includes(state.sort) ? state.sort : "match") as DiscoveryFilters["sort"],
    page: pageNum,
    pageSize: PAGE_SIZE,
    paginate: view !== "places",
  };
  const result = discoverSpaces(db, uid, filters);
  const hasHabits = Object.values(me.preferences).filter(Boolean).length >= 4;

  // Open places feed: one entry per free place, like open matches.
  const allPlaces =
    view === "places"
      ? result.cards
          .flatMap((c) => c.places.map((p) => ({ card: c, place: p })))
          .sort((a, b) =>
            filters.sort === "commute"
              ? (commuteFor(a.card.slug)?.minutes ?? 999) - (commuteFor(b.card.slug)?.minutes ?? 999)
              : filters.sort === "rent"
                ? a.place.rentChf - b.place.rentChf
                : filters.sort === "available"
                  ? (a.place.availableFrom ?? "") < (b.place.availableFrom ?? "")
                    ? -1
                    : 1
                  : (b.card.household?.kind === "score" ? b.card.household.score : -1) - (a.card.household?.kind === "score" ? a.card.household.score : -1),
          )
      : result.cards.flatMap((c) => c.places.map((p) => ({ card: c, place: p })));
  const placesTotalPages = Math.max(1, Math.ceil(allPlaces.length / PAGE_SIZE));
  const placesPage = Math.min(pageNum, placesTotalPages);
  const places = view === "places" ? allPlaces.slice((placesPage - 1) * PAGE_SIZE, placesPage * PAGE_SIZE) : allPlaces;
  const placesCountTotal = view === "places" ? allPlaces.length : result.cards.reduce((s, c) => s + c.places.length, 0);

  // Move-in month strip: the next 9 months
  const today = todayIso();
  const months = Array.from({ length: 9 }, (_, i) => {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + i);
    const iso = d.toISOString().slice(0, 10);
    return { iso, label: MONTHS[d.getUTCMonth()], year: d.getUTCFullYear() };
  });
  const activeMonth = state.moveIn ? state.moveIn.slice(0, 7) : "";

  const budgets = [600, 700, 800, 1000];
  const sorts = [
    ["match", "Best household fit"],
    ["rent", "Lowest rent"],
    ["available", "Earliest move-in"],
    ["commute", "Shortest trip to HSG"],
  ] as const;
  const activeSort = sorts.find(([k]) => k === (state.sort === "commute" ? "commute" : (filters.sort ?? "match")))!;

  return (
    <div>
      <header className="mb-6">
        <p className="text-sm font-bold text-ink-3">Hi {me.firstName} 👋</p>
        <h1 className="display mt-1 text-[32px] leading-[1.1] sm:text-[44px]">
          Find a room <span className="text-clay">and your people.</span>
        </h1>
      </header>

      {justOnboarded && (
        <div role="status" className="mb-5 flex items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white">
          <Sparkles aria-hidden className="size-4 text-butter" />
          <span>
            <strong>Welcome, {me.firstName}!</strong> Your profile is saved — these Spaces match your dates and budget.
          </span>
        </div>
      )}

      {/* Search + view switch */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <form method="get" role="search" className="relative w-full md:max-w-md">
          <label htmlFor="q" className="sr-only">
            Search Spaces
          </label>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-3" />
          <Input id="q" name="q" defaultValue={state.q} placeholder="Search area, street, postcode…" className="h-12 rounded-full pl-11 shadow-[var(--shadow-card)]" />
          {Object.entries(state)
            .filter(([k, v]) => k !== "q" && k !== "page" && v)
            .map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
        </form>
        <nav aria-label="View" className="inline-flex self-start rounded-full bg-card p-1 shadow-[var(--shadow-card)] ring-1 ring-line">
          {[
            ["spaces", "Spaces", result.totalMatched],
            ["places", "Open places", placesCountTotal],
            ["map", "Map", result.allMapPoints.length],
          ].map(([k, label, n]) => (
            <Link
              key={k as string}
              href={href({ view: k === "spaces" ? null : (k as string) })}
              aria-current={view === k ? "page" : undefined}
              className={cx("flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-colors", view === k ? "bg-ink text-white" : "text-ink-2 hover:text-ink")}
            >
              {label}
              <span className={cx("rounded-full px-1.5 text-xs tabular-nums", view === k ? "bg-white/20" : "bg-paper-2")}>{n}</span>
            </Link>
          ))}
        </nav>
      </div>

      {/* Move-in month strip */}
      <div className="mt-5">
        <p className="mb-2 text-xs font-bold tracking-wide text-ink-3 uppercase">Move in</p>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0" aria-label="Move-in month">
          <li>
            <Link
              href={href({ moveIn: null, moveOut: null })}
              aria-current={!activeMonth ? "true" : undefined}
              className={cx("flex h-14 min-w-16 flex-col items-center justify-center rounded-2xl px-3 text-sm font-bold ring-1 transition-colors", !activeMonth ? "bg-ink text-white ring-ink" : "bg-card text-ink ring-line hover:ring-ink-3")}
            >
              Any
              <span className={cx("text-[11px] font-medium", !activeMonth ? "text-white/70" : "text-ink-3")}>date</span>
            </Link>
          </li>
          {months.map((m) => {
            const active = activeMonth === m.iso.slice(0, 7);
            return (
              <li key={m.iso}>
                <Link
                  href={href({ moveIn: active ? state.moveIn : m.iso })}
                  aria-current={active ? "true" : undefined}
                  className={cx("flex h-14 min-w-16 flex-col items-center justify-center rounded-2xl px-3 text-sm font-bold ring-1 transition-colors", active ? "bg-ink text-white ring-ink" : "bg-card text-ink ring-line hover:ring-ink-3")}
                >
                  {m.label}
                  <span className={cx("text-[11px] font-medium", active ? "text-white/70" : "text-ink-3")}>{m.year}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Filter chips */}
      <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Filters">
        <details className="group relative">
          <summary className={cx(chip(!!state.maxRent), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            {state.maxRent ? `Up to ${money(Number(state.maxRent))}` : "Budget"}
            <ChevronDown aria-hidden className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute z-20 mt-2 w-56 rounded-2xl bg-card p-2 shadow-[var(--shadow-lift)] ring-1 ring-line">
            {budgets.map((b) => (
              <Link key={b} href={href({ maxRent: String(b) })} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium hover:bg-paper">
                Up to {money(b)}
                {Number(state.maxRent) === b && <Check aria-hidden className="size-4 text-clay" />}
              </Link>
            ))}
            <Link href={href({ maxRent: null })} className="block rounded-xl px-3 py-2 text-sm font-medium text-ink-2 hover:bg-paper">
              Any budget
            </Link>
          </div>
        </details>
        <ToggleChip on={state.minPlaces === "2"} href={href({ minPlaces: state.minPlaces === "2" ? null : "2" })}>
          2+ open places
        </ToggleChip>
        <ToggleChip on={state.furnished === "1"} href={href({ furnished: state.furnished === "1" ? null : "1" })}>
          Furnished
        </ToggleChip>
        <ToggleChip on={state.smokeFree === "1"} href={href({ smokeFree: state.smokeFree === "1" ? null : "1" })}>
          Smoke-free
        </ToggleChip>
        <ToggleChip on={state.guests === "1"} href={href({ guests: state.guests === "1" ? null : "1" })}>
          Guests welcome
        </ToggleChip>
        <ToggleChip on={state.pets === "1"} href={href({ pets: state.pets === "1" ? null : "1" })}>
          Pets allowed
        </ToggleChip>
        <details className="group relative">
          <summary className={cx(chip(!!state.area), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            {state.area ? state.area : "Area"}
            <ChevronDown aria-hidden className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute z-20 mt-2 max-h-64 w-56 overflow-y-auto rounded-2xl bg-card p-2 shadow-[var(--shadow-lift)] ring-1 ring-line">
            {result.availableAreas.map((a) => (
              <Link key={a} href={href({ area: a })} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium hover:bg-paper">
                {a}
                {state.area === a && <Check aria-hidden className="size-4 text-clay" />}
              </Link>
            ))}
            <Link href={href({ area: null })} className="block rounded-xl px-3 py-2 text-sm font-medium text-ink-2 hover:bg-paper">
              All areas
            </Link>
          </div>
        </details>
        <details className="group relative ml-auto">
          <summary className={cx(chip(false), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <span className="text-ink-3">Sort:</span> {activeSort[1]}
            <ChevronDown aria-hidden className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute right-0 z-20 mt-2 w-56 rounded-2xl bg-card p-2 shadow-[var(--shadow-lift)] ring-1 ring-line">
            {sorts.map(([k, l]) => (
              <Link key={k} href={href({ sort: k === "match" ? null : k })} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium hover:bg-paper">
                {l}
                {activeSort[0] === k && <Check aria-hidden className="size-4 text-clay" />}
              </Link>
            ))}
          </div>
        </details>
      </div>

      {/* Status line */}
      <div className="mt-5 mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2" aria-live="polite">
        <h2 id="results-heading" className="font-bold text-ink">
          {view === "places" ? `${allPlaces.length} open places` : `${result.totalMatched} of ${result.totalPublished} Spaces${view === "map" ? " on the map" : ""}`}
        </h2>
        {filters.stay && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-clay-50 px-3 py-1 text-xs font-bold text-clay-600">
            {formatDate(filters.stay.start)} – {filters.stay.end ? formatDate(filters.stay.end) : "open-ended"}
            <Link href={href({ moveIn: null, moveOut: null })} aria-label="Clear dates" className="rounded-full hover:text-ink">
              <X className="size-3.5" />
            </Link>
          </span>
        )}
        {fromProfile && (
          <span className="text-xs">
            Using your profile&apos;s dates and budget ·{" "}
            <Link href="/?all=1" className="font-bold text-clay underline-offset-2 hover:underline">
              Show everything
            </Link>
          </span>
        )}
        {!pristine && Object.entries(state).some(([k, v]) => v && k !== "view" && k !== "sort" && k !== "page") && (
          <Link href={view === "spaces" ? "/?all=1" : `/?all=1&view=${view}`} className="text-xs font-bold text-ink-3 hover:text-ink">
            Clear all
          </Link>
        )}
      </div>

      {!hasHabits && (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl bg-butter-50 p-4 text-sm ring-1 ring-butter/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong>See how you&apos;d fit.</strong> Answer at least 4 of the 7 household questions and every Space shows a fit score.
          </p>
          <LinkButton href="/profile#habits" size="sm">
            Add your habits
          </LinkButton>
        </div>
      )}

      {(view === "places" ? places.length : result.cards.length) === 0 ? (
        <EmptyState
          icon={<SearchX className="size-8" />}
          title="Nothing matches these filters"
          action={
            <LinkButton href="/?all=1" variant="secondary">
              Clear filters
            </LinkButton>
          }
        >
          Try another month, a higher budget or fewer house-rule filters.
        </EmptyState>
      ) : view === "map" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="lg:order-2">
            <CityMap
              className="h-[58vh] lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)]"
              label="Map of Spaces in St.Gallen with the HSG campus and main station"
              landmarks={[
                { id: "hsg", ...LANDMARKS.hsg, icon: "university" },
                { id: "station", ...LANDMARKS.station, icon: "station" },
              ]}
              points={result.allMapPoints.map(
                (c): MapPoint => ({
                  id: c.id,
                  name: c.name,
                  label: money(c.minRent),
                  lat: c.geo.lat,
                  lng: c.geo.lng,
                  precision: c.geo.precision,
                  href: `/spaces/${c.slug}`,
                  photo: c.photo,
                  sub: `${c.area}${commuteFor(c.slug) ? ` · ${commuteFor(c.slug)!.minutes} min to HSG` : ""}`,
                }),
              )}
            />
            <p className="mt-2 text-xs text-ink-3">
              Black pins sit on the flat&apos;s street (never the house number); dashed pins and circles mark an approximate area. Map data © OpenStreetMap contributors · tiles by OpenFreeMap.
            </p>
          </div>
          <div className="lg:order-1">
            <ul aria-labelledby="results-heading" className="grid gap-x-5 gap-y-8 sm:grid-cols-2">
              {result.cards.map((c) => (
                <li key={c.id}>
                  <SpaceCard card={c} />
                </li>
              ))}
            </ul>
            <Pagination page={result.page} totalPages={result.totalPages} totalItems={result.totalMatched} itemLabel="Spaces" hrefForPage={(p) => href({ page: p > 1 ? String(p) : null })} />
          </div>
        </div>
      ) : view === "places" ? (
        <>
          <ul aria-labelledby="results-heading" className="grid gap-3 lg:grid-cols-2">
            {places.map(({ card, place }, i) => (
              <li key={place.periodId} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}>
                <OpenPlaceCard card={card} place={place} />
              </li>
            ))}
          </ul>
          <Pagination page={placesPage} totalPages={placesTotalPages} totalItems={allPlaces.length} itemLabel="open places" hrefForPage={(p) => href({ page: p > 1 ? String(p) : null })} />
        </>
      ) : (
        <>
          <ul aria-labelledby="results-heading" className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {result.cards.map((c, i) => (
              <li key={c.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}>
                <SpaceCard card={c} />
              </li>
            ))}
          </ul>
          <Pagination page={result.page} totalPages={result.totalPages} totalItems={result.totalMatched} itemLabel="Spaces" hrefForPage={(p) => href({ page: p > 1 ? String(p) : null })} />
        </>
      )}
      <p className="mt-8 text-center text-xs text-ink-3">
        Residents shown as of {formatDate(result.refDate)} · Eligibility filters and household fit are calculated separately · All people are fictional
      </p>
    </div>
  );
}

function chip(on: boolean) {
  return cx(
    "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold ring-1 transition-colors",
    on ? "bg-ink text-white ring-ink" : "bg-card text-ink ring-line hover:ring-ink-3",
  );
}

function ToggleChip({ on, href, children }: { on: boolean; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={on ? "true" : undefined} className={chip(on)}>
      {on && <Check aria-hidden className="size-3.5" />}
      {children}
    </Link>
  );
}
