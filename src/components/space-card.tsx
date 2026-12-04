import Link from "next/link";
import type { SpaceCard as Card, PlaceView } from "@/server/services/spaces";
import { SaveButton } from "@/components/client/save-button";
import { FitPill } from "@/components/compatibility";
import { Avatar, Badge } from "@/components/ui";
import { RatingChip } from "@/components/reviews";
import { cx, formatDate, money, FURNISHED } from "@/lib/format";
import { CalendarDays, MapPin, Plus, ArrowRight, Bus, Footprints } from "lucide-react";
import { commuteFor } from "@/lib/transit";

export function ProvenanceBadge({ kind, platform, className }: { kind: Card["provenanceKind"]; platform: string | null; className?: string }) {
  if (kind === "sourced_public_listing") return <Badge tone="outline" className={cx("bg-card/95 backdrop-blur", className)}>Based on a {platform} listing</Badge>;
  if (kind === "synthetic_demo") return <Badge tone="butter" className={className}>Fictional demo listing</Badge>;
  return <Badge tone="pine" className={className}>Created in-app</Badge>;
}

const todayIso = () => new Date().toISOString().slice(0, 10);
function fromLabel(p: PlaceView | undefined) {
  if (!p?.availableFrom) return null;
  return p.availableFrom <= todayIso() ? "Available now" : `From ${formatDate(p.availableFrom)}`;
}

/** Seats: residents' faces followed by open places, like players and open slots in a match. */
export function Seats({ residents, open, size = 32, highlightOpen }: { residents: Card["residents"]; open: number; size?: number; highlightOpen?: number }) {
  return (
    <div className="flex items-center">
      <ul className="flex -space-x-2" aria-label={`${residents.length} resident${residents.length === 1 ? "" : "s"}`}>
        {residents.slice(0, 5).map((r) => (
          <li key={r.userId}>
            <Avatar id={r.userId} name={r.name} photoUrl={r.photoUrl} size={size} ring />
            <span className="sr-only">{r.name}</span>
          </li>
        ))}
      </ul>
      {open > 0 && (
        <ul className={cx("flex -space-x-2", residents.length > 0 && "ml-1")} aria-label={`${open} open place${open === 1 ? "" : "s"}`}>
          {Array.from({ length: Math.min(open, 4) }).map((_, i) => (
            <li
              key={i}
              style={{ width: size, height: size }}
              className={cx(
                "flex items-center justify-center rounded-full border-2 border-dashed ring-[3px] ring-card",
                highlightOpen === i ? "border-clay bg-clay text-white" : "border-clay/60 bg-clay-50 text-clay",
              )}
            >
              <Plus aria-hidden className="size-3.5" strokeWidth={3} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SpaceCard({ card, showFit = true }: { card: Card; showFit?: boolean }) {
  const first = card.places[0];
  const open = Math.min(card.allPlacesCount, Math.max(0, card.totalRooms - card.takenOnRefDate));
  return (
    <article className="group relative">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-paper-2">
        {card.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.photo.src} alt={card.photo.alt} className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/55 to-transparent" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <ProvenanceBadge kind={card.provenanceKind} platform={card.platform} />
        </div>
        <div className="absolute top-2.5 right-2.5 z-10">
          <SaveButton spaceId={card.id} saved={card.saved} name={card.name} />
        </div>
        <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2">
          <div>
            <Seats residents={card.residents} open={open} size={34} />
            <p className="mt-1.5 text-xs font-bold text-white drop-shadow">
              {card.takenOnRefDate} of {card.totalRooms} taken{open > 0 && ` · ${open} open`}
            </p>
          </div>
          {showFit && <FitPill result={card.household} className="shadow-sm" />}
        </div>
        <span className="absolute top-12 left-3 rounded-md bg-ink/70 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
          {card.photo?.kind === "photo" ? "Example photo" : "Illustration"}
        </span>
      </div>
      <div className="mt-3 flex items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="truncate text-[17px] font-bold">
            <Link href={`/spaces/${card.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
              {card.name}
            </Link>
          </h3>
          <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-ink-2">
            <MapPin aria-hidden className="size-3.5 shrink-0" />
            {card.area}
          </p>
          <CommuteLine slug={card.slug} />
          {card.rating && (
            <p className="mt-0.5">
              <RatingChip average={card.rating.average} count={card.rating.count} />
            </p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-ink-2">
            <span className="inline-flex items-center gap-1">
              <CalendarDays aria-hidden className="size-3.5" />
              {fromLabel(first)}
            </span>
            {first?.fit === "full" && <span className="font-bold text-pine">· Fits your dates</span>}
            {first?.fit === "partial" && <span className="font-bold text-warn">· Partly fits</span>}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-black tabular-nums">{money(card.minRent)}</p>
          <p className="text-xs text-ink-3">{card.places.length > 1 ? "from / month" : "/ month"}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 px-1">
        {card.viewerRelation === "applicant" && <Badge tone="clay">You requested</Badge>}
        {card.viewerRelation === "host" && <Badge tone="pine">You host this</Badge>}
        {card.viewerRelation === "member" && <Badge tone="pine">Your household</Badge>}
        {card.availabilityStatus === "stated_date_passed" && <Badge tone="warn">Source date passed</Badge>}
        {card.furnished === "furnished" && <Badge tone="neutral">{FURNISHED[card.furnished]}</Badge>}
      </div>
    </article>
  );
}

export function CommuteLine({ slug, className }: { slug: string; className?: string }) {
  const c = commuteFor(slug);
  if (!c) return null;
  const Icon = c.mode === "bus" ? Bus : Footprints;
  return (
    <p className={cx("mt-0.5 flex items-center gap-1 text-sm font-bold text-ink", className)}>
      <Icon aria-hidden className="size-3.5 text-clay" />
      {c.approximate ? "≈ " : ""}
      {c.minutes} min to HSG {c.mode === "bus" ? `by ${c.bus!.lines.map((l) => l.replace(/^B/, "bus ")).join(" + ")}` : "on foot"}
    </p>
  );
}

/** "Open match" card: one free place with the household around it. */
export function OpenPlaceCard({ card, place }: { card: Card; place: PlaceView }) {
  const open = Math.min(card.allPlacesCount, Math.max(1, card.totalRooms - card.takenOnRefDate));
  return (
    <article className="relative flex gap-4 rounded-3xl bg-card p-3 shadow-[var(--shadow-card)] ring-1 ring-line transition-shadow hover:shadow-[var(--shadow-lift)] sm:p-4">
      <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-paper-2 sm:size-28">
        {card.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.photo.src} alt="" className="size-full object-cover" loading="lazy" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-clay">
              {fromLabel(place)}
              {place.end ? ` → ${formatDate(place.end)}` : " · open-ended"}
            </p>
            <h3 className="truncate font-bold">
              <Link href={`/spaces/${card.slug}/request/${place.periodId}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                {place.roomName} · {card.name}
              </Link>
            </h3>
            <p className="truncate text-sm text-ink-2">
              {card.area}
              {place.sizeM2 ? ` · ${place.sizeM2} m²` : ""} · {place.kind === "sublet" ? "Sublet" : "Open-ended"}
            </p>
            <CommuteLine slug={card.slug} className="text-xs" />
          </div>
          <p className="shrink-0 text-right text-lg font-black tabular-nums">
            {money(place.rentChf)}
            <span className="block text-xs font-medium text-ink-3">/ month</span>
          </p>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <div className="flex items-center gap-2">
            <Seats residents={card.residents} open={open} size={30} highlightOpen={0} />
          </div>
          <div className="flex items-center gap-2">
            <FitPill result={card.household} className="hidden sm:inline-flex" />
            <span className="relative z-10 inline-flex items-center gap-1 rounded-full bg-clay px-3.5 py-1.5 text-sm font-bold text-white" aria-hidden>
              Join <ArrowRight className="size-3.5" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
