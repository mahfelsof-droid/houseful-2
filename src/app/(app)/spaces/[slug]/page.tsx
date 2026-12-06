import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { getSessionUserId, requirePageUserId } from "@/server/auth";
import { getSpaceDetail, type SpaceDetail, type PlaceView } from "@/server/services/spaces";
import { DomainError } from "@/server/services/errors";
import { Roster, FillMeter } from "@/components/roster";
import { HouseholdExplanation, FitPill } from "@/components/compatibility";
import { SaveButton } from "@/components/client/save-button";
import { Gallery as PhotoGallery } from "@/components/client/gallery";
import { CityMap } from "@/components/client/city-map";
import { spaceReviews, canReviewSpace, myReview, personRatings } from "@/server/services/reviews";
import { ReviewSummaryBlock, ReviewList, RatingChip } from "@/components/reviews";
import { ReviewForm } from "@/components/client/review-form";
import { spaceReviewAction } from "@/app/actions";
import { LANDMARKS, SPACE_GEO } from "@data/geo";
import { ProvenanceBadge } from "@/components/space-card";
import { Avatar, Badge, Button, Card, Dl, Input, LinkButton, Notice, SectionTitle, buttonClass } from "@/components/ui";
import { FURNISHED, formatDate, money, cx } from "@/lib/format";
import { STATUS_LABEL } from "@/domain/applications";
import type { PairResult } from "@/domain/matching";
import { GraduationCap, TrainFront, Bus, Footprints, ExternalLink as LinkOut } from "lucide-react";
import { commuteFor, lineLabel, liveTimetableUrl, TRANSIT_META } from "@/lib/transit";
import { ArrowLeft, ArrowRight, ExternalLink, Cigarette, Moon, PawPrint, Users, Check, MapPin, CalendarDays } from "lucide-react";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> };

async function load(slug: string, date?: string) {
  const uid = await requirePageUserId();
  try {
    return { uid, d: getSpaceDetail(getDb(), uid, slug, date) };
  } catch (e) {
    if (e instanceof DomainError && e.code === "not_found") notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const uid = await getSessionUserId();
  if (!uid) return { title: "Space" };
  try {
    const d = getSpaceDetail(getDb(), uid, slug);
    return { title: d.space.name };
  } catch {
    return { title: "Space" };
  }
}

const SMOKING = { no: "No smoking indoors", balcony: "Smoking on the balcony only", yes: "Smoking allowed indoors", unknown: "Smoking rule not stated" };
const GUESTS = { yes: "Overnight guests welcome", ask: "Overnight guests — ask first", no: "No overnight guests", unknown: "Guest rule not stated" };
const PETS = { yes: "Pets allowed", no: "No pets", unknown: "Pet rule not stated" };
const AVAIL_STATUS = {
  unknown: "Current availability unknown",
  stated_future: "Advertised dates are in the future",
  stated_date_passed: "Advertised date has passed — likely no longer available",
  marked_rented: "Marked as rented",
};

export default async function SpacePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { date } = await searchParams;
  const { uid, d } = await load(slug, date);
  const s = d.space;
  const individual = new Map<string, PairResult>((d.household?.kind ? d.household.individual : []).map((i) => [i.id, i.result]));
  const canRequest = d.viewerRelation === null && !d.activeApplication;
  const openPlaces = d.places;
  const taken = d.roster.filter((r) => r.kind === "resident").length;
  const openOnRoster = d.roster.filter((r) => r.kind === "open").length;
  const address = [s.street, `${s.postcode} ${s.city}`].filter(Boolean).join(", ");
  const db = getDb();
  const rs = spaceReviews(db, s.id);
  const canReview = canReviewSpace(db, uid, s.id);
  const mine = canReview ? myReview(db, uid, { kind: "space", spaceId: s.id }) : null;
  const ratings = personRatings(db, d.residents.map((r) => r.userId));

  return (
    <article className="pb-24 lg:pb-0">
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> All Spaces
      </Link>

      <PhotoGallery photos={d.space.photos} title={s.name} />
      <PhotoNote d={d} />

      <header className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-2">
            <ProvenanceBadge kind={d.provenance?.kind ?? null} platform={d.provenance?.platform ?? null} />
            <Badge tone="neutral">{FURNISHED[s.furnished]}</Badge>
            {d.viewerRelation === "host" && <Badge tone="pine">You are the main tenant</Badge>}
            {d.viewerRelation === "member" && <Badge tone="pine">Your household</Badge>}
          </div>
          <h1 className="display text-[34px] leading-tight sm:text-5xl">{s.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden className="size-4" /> {s.area} · {address}
            </span>
            {rs.average != null && (
              <a href="#reviews" className="hover:underline">
                <RatingChip average={rs.average} count={rs.count} />
              </a>
            )}
          </p>
          <p className="mt-3 max-w-2xl text-lg text-ink-2">{s.tagline}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <SaveButton spaceId={s.id} saved={d.saved} name={s.name} variant="full" />
        </div>
      </header>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10">
          {/* Roster — the signature section */}
          <section aria-labelledby="roster-h">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="roster-h" className="display text-2xl font-medium sm:text-3xl">
                  The household
                </h2>
                <FillMeter className="mt-2" taken={taken} total={d.rooms.length} open={openOnRoster} />
              </div>
              <form method="get" className="flex items-end gap-2">
                <div>
                  <label htmlFor="date" className="text-xs font-semibold text-ink-2">
                    Show household on
                  </label>
                  <Input id="date" type="date" name="date" defaultValue={d.date} className="h-10 py-1.5 text-sm" />
                </div>
                <Button type="submit" variant="secondary">Update</Button>
              </form>
            </div>
            <Roster slots={d.roster} slug={s.slug} individual={individual} viewerId={uid} canRequest={canRequest} date={d.date} ratings={ratings} />
            {d.provenance?.residentsFictional && (
              <p className="mt-3 text-xs text-ink-3">
                {d.provenance.kind === "sourced_public_listing"
                  ? "Residents shown are fictional demo profiles. They are not the actual occupants of the advertised flat."
                  : "Residents are fictional demo profiles."}
              </p>
            )}
          </section>

          <section aria-labelledby="about-h">
            <SectionTitle id="about-h">About the household</SectionTitle>
            <p className="max-w-2xl leading-relaxed text-ink-2">{s.description}</p>
            {s.routines.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2 text-sm font-semibold">Shared routines</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {s.routines.map((r) => (
                    <li key={r} className="flex gap-2 rounded-xl bg-card px-3.5 py-2.5 text-sm ring-1 ring-line">
                      <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-pine" /> {r}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section id="places" aria-labelledby="places-h">
            <SectionTitle id="places-h" aside={<span className="text-sm text-ink-3">{openPlaces.length} open</span>}>
              Available places
            </SectionTitle>
            {openPlaces.length === 0 ? (
              <p className="text-ink-2">No places are open right now.</p>
            ) : (
              <ul className="space-y-3">
                {openPlaces.map((p, i) => (
                  <PlaceRow key={p.periodId} p={p} slug={s.slug} canRequest={canRequest} photo={s.photos[(i % 2 === 0 ? 1 : 4) % s.photos.length]?.src} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="fit-h">
            <SectionTitle id="fit-h">How you&apos;d fit</SectionTitle>
            {d.household ? (
              <>
                <HouseholdExplanation result={d.household} />
                <p className="mt-3 text-xs text-ink-3">
                  Compares the seven household habits only — never budget, nationality or other personal traits. Residents as of {formatDate(d.date)}.{" "}
                  <Link href="/about#matching" className="underline underline-offset-2">
                    How matching works
                  </Link>
                </p>
              </>
            ) : (
              <p className="text-ink-2">You&apos;re part of this household, so there&apos;s nothing to compare.</p>
            )}
          </section>

          <section id="reviews" aria-labelledby="reviews-h" className="space-y-4">
            <SectionTitle id="reviews-h">Reviews</SectionTitle>
            {rs.count > 0 ? (
              <>
                <div className="rounded-3xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-6">
                  <ReviewSummaryBlock s={rs} kind="space" />
                </div>
                <ReviewList s={rs} kind="space" />
              </>
            ) : (
              <p className="rounded-2xl bg-card px-4 py-3 text-sm text-ink-2 ring-1 ring-line">
                No reviews yet. Only people who have lived here can review a Space
                {d.provenance?.kind === "sourced_public_listing" ? " — and we don't invent reviews for flats based on real listings." : "."}
              </p>
            )}
            {canReview && (
              <div className="rounded-3xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-6">
                <h3 className="mb-4 font-bold">{mine ? "Your review" : "You live here — how is it?"}</h3>
                <ReviewForm action={spaceReviewAction.bind(null, s.id)} kind="space" initial={mine} subjectName={s.name} />
              </div>
            )}
          </section>

          <section aria-labelledby="rules-h">
            <SectionTitle id="rules-h">House rules</SectionTitle>
            <ul className="grid gap-2 sm:grid-cols-2">
              <Rule icon={<Cigarette className="size-4" />} text={SMOKING[s.rules.smokingIndoors]} unknown={s.rules.smokingIndoors === "unknown"} />
              <Rule icon={<Users className="size-4" />} text={GUESTS[s.rules.overnightGuests]} unknown={s.rules.overnightGuests === "unknown"} />
              <Rule icon={<PawPrint className="size-4" />} text={PETS[s.rules.pets]} unknown={s.rules.pets === "unknown"} />
              <Rule icon={<Moon className="size-4" />} text={s.rules.quietHours ? `Quiet hours ${s.rules.quietHours}` : "Quiet hours not stated"} unknown={!s.rules.quietHours} />
              {s.rules.other.map((o) => (
                <Rule key={o} icon={<Check className="size-4" />} text={o} />
              ))}
            </ul>
            {s.amenities.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {s.amenities.map((a) => (
                  <Badge key={a} tone="outline">
                    {a}
                  </Badge>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="hood-h">
            <SectionTitle id="hood-h">Where it is</SectionTitle>
            {s.lat != null && s.lng != null ? (
              <>
                <CityMap
                  className="h-[360px] sm:h-[420px]"
                  label={`Map showing ${s.name}, the HSG campus and St.Gallen main station`}
                  focusId={s.id}
                  showDistances
                  landmarks={[
                    { id: "hsg", ...LANDMARKS.hsg, icon: "university" },
                    { id: "station", ...LANDMARKS.station, icon: "station" },
                  ]}
                  points={[
                    {
                      id: s.id,
                      name: s.name,
                      label: openPlaces.length ? money(Math.min(...openPlaces.map((p) => p.rentChf))) : s.name,
                      lat: s.lat,
                      lng: s.lng,
                      precision: s.locationPrecision === "street_estimate" ? "street" : "area",
                      href: `/spaces/${s.slug}`,
                    },
                  ]}
                />
                <CommutePanel slug={s.slug} stationKm={d.stationKm} />
                <p className="mt-2 text-xs text-ink-3">
                  {SPACE_GEO[s.slug]?.basis ?? "Approximate location"}. Map distances are straight lines; the bus time above comes from the timetable. Map data © OpenStreetMap contributors · tiles by OpenFreeMap.
                </p>
              </>
            ) : (
              <p className="text-sm text-ink-3">No location on the map for this Space.</p>
            )}
            <p className="mt-4 max-w-2xl text-ink-2">{s.neighbourhood}</p>
          </section>

          <Provenance d={d} />
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="space-y-5">
            <div>
              <p className="text-sm text-ink-3">{openPlaces.length > 1 ? "Rooms from" : "Room"}</p>
              <p className="display text-3xl font-medium tabular-nums">
                {money(openPlaces.length ? Math.min(...openPlaces.map((p) => p.rentChf)) : null)}
                <span className="text-base font-normal text-ink-3"> / month</span>
              </p>
              {openPlaces[0] && (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
                  <CalendarDays aria-hidden className="size-4" /> From {formatDate(openPlaces[0].availableFrom)}
                </p>
              )}
            </div>
            {d.household && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2.5">
                <span className="text-sm font-medium">Your fit</span>
                <FitPill result={d.household} />
              </div>
            )}
            {d.activeApplication ? (
              <div className="space-y-2">
                <p className="text-sm text-ink-2">
                  Your request: <span className="font-semibold text-ink">{STATUS_LABEL[d.activeApplication.status]}</span>
                </p>
                <LinkButton href={d.activeApplication.groupId ? `/requests/group/${d.activeApplication.groupId}` : `/requests/${d.activeApplication.id}`} size="lg" className="w-full">
                  View your request
                </LinkButton>
              </div>
            ) : d.viewerRelation === "host" ? (
              <LinkButton href={`/host/spaces/${s.id}`} size="lg" className="w-full">
                Manage this Space
              </LinkButton>
            ) : d.viewerRelation === "member" ? (
              <LinkButton href="/messages" size="lg" variant="secondary" className="w-full">
                Open household chat
              </LinkButton>
            ) : openPlaces.length === 1 ? (
              <LinkButton href={`/spaces/${s.slug}/request/${openPlaces[0].periodId}?date=${d.date}`} size="lg" variant="clay" className="w-full">
                Request to join <ArrowRight aria-hidden className="size-4" />
              </LinkButton>
            ) : openPlaces.length > 1 ? (
              <div className="space-y-2">
                <a href="#places" className={buttonClass("clay", "lg", "w-full")}>
                  Request to join <ArrowRight aria-hidden className="size-4" />
                </a>
                <LinkButton href={`/spaces/${s.slug}/request/group`} variant="secondary" className="w-full">
                  <Users aria-hidden className="size-4" /> Apply with friends (2+ places)
                </LinkButton>
              </div>
            ) : (
              <p className="text-sm text-ink-3">No open places to request.</p>
            )}
            <p className="text-xs text-ink-3">Requesting is free. It starts a conversation with the main tenant; it doesn&apos;t add you to the household.</p>
            <div className="flex items-center gap-3 border-t border-line pt-4">
              <Avatar id={d.host.id} name={d.host.displayName} photoUrl={d.host.photoUrl} size={44} />
              <div className="min-w-0 text-sm">
                <p className="font-semibold">
                  <Link href={`/people/${d.host.id}`} className="hover:underline">
                    {d.host.displayName}
                  </Link>
                </p>
                <p className="text-ink-3">Main tenant · {d.host.subject}</p>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile sticky action bar, like a "Join match" bar */}
      {d.viewerRelation === null && openPlaces.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-black tabular-nums">
                {money(Math.min(...openPlaces.map((p) => p.rentChf)))} <span className="text-sm font-medium text-ink-3">/ month</span>
              </p>
              <p className="text-xs text-ink-2">{openPlaces.length} open place{openPlaces.length === 1 ? "" : "s"} · from {formatDate(openPlaces[0].availableFrom)}</p>
            </div>
            {d.activeApplication ? (
              <LinkButton href={d.activeApplication.groupId ? `/requests/group/${d.activeApplication.groupId}` : `/requests/${d.activeApplication.id}`}>View request</LinkButton>
            ) : openPlaces.length === 1 ? (
              <LinkButton href={`/spaces/${s.slug}/request/${openPlaces[0].periodId}?date=${d.date}`} variant="clay">
                Request to join
              </LinkButton>
            ) : (
              <a href="#places" className={buttonClass("clay")}>
                Choose a place
              </a>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function CommutePanel({ slug, stationKm }: { slug: string; stationKm: number | null }) {
  const c = commuteFor(slug);
  if (!c) return null;
  const b = c.bus;
  return (
    <div className="mt-3 rounded-3xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-ink-3 uppercase">
            <GraduationCap aria-hidden className="size-4" /> Getting to HSG
          </p>
          <p className="mt-1 text-3xl font-black tabular-nums">
            {c.approximate ? "≈ " : ""}
            {c.minutes} min
            <span className="ml-2 text-base font-bold text-ink-2">{c.mode === "bus" ? "by bus" : "on foot"}</span>
          </p>
        </div>
        {b && (
          <a href={liveTimetableUrl(b.fromStop, b.toStop)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
            Live departures <LinkOut aria-hidden className="size-3.5" />
          </a>
        )}
      </div>
      {b && (
        <ol className="mt-4 flex flex-wrap items-center gap-2 text-sm" aria-label="Bus route">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1.5">
            <Footprints aria-hidden className="size-4" /> {b.walkToStopMin} min walk to <strong>{b.fromStop.replace("St. Gallen, ", "")}</strong>
          </li>
          {b.lines.map((l) => (
            <li key={l} className="inline-flex items-center gap-1.5 rounded-full bg-clay px-3 py-1.5 font-bold text-white">
              <Bus aria-hidden className="size-4" /> {lineLabel(l)}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1.5">
            {b.rideMin} min to <strong>{b.toStop.replace("St. Gallen, ", "")}</strong>
          </li>
        </ol>
      )}
      <ul className="mt-4 grid gap-2 text-sm text-ink-2 sm:grid-cols-2">
        <li className="flex items-center gap-2">
          <Footprints aria-hidden className="size-4 text-ink-3" /> Walking all the way: about {c.walkOnlyMin} min
        </li>
        {stationKm != null && (
          <li className="flex items-center gap-2">
            <TrainFront aria-hidden className="size-4 text-ink-3" /> Main station ≈ {stationKm} km away (straight line)
          </li>
        )}
      </ul>
      <p className="mt-3 text-xs text-ink-3">
        Fastest connection in the official Swiss timetable for a weekday morning ({TRANSIT_META.timetableFor}, via transport.opendata.ch), plus an estimated walk to the stop
        {c.approximate ? " from the approximate area centre" : " from the street centre"}. Times vary by hour and season — check live departures.
      </p>
    </div>
  );
}

function PhotoNote({ d }: { d: SpaceDetail }) {
  const real = d.space.photos.some((p) => p.kind === "photo");
  return (
    <p className="mt-2 text-xs text-ink-3">
      {real
        ? "Example photos — not this property. Interiors are freely licensed stock photos, street views show St.Gallen. Open any photo for its credit and licence."
        : "Illustrations created for this demo — not photos of this property."}
    </p>
  );
}

function Rule({ icon, text, unknown }: { icon: React.ReactNode; text: string; unknown?: boolean }) {
  return (
    <li className={cx("flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm ring-1", unknown ? "bg-paper text-ink-3 ring-line" : "bg-card ring-line")}>
      <span aria-hidden className={unknown ? "text-ink-3" : "text-pine"}>
        {icon}
      </span>
      {text}
    </li>
  );
}

function PlaceRow({ p, slug, canRequest, photo }: { p: PlaceView; slug: string; canRequest: boolean; photo?: string }) {
  const dateSrc = { advertised: "Dates as advertised", demo: "Demo dates", host_entered: "Dates set by the main tenant" }[p.datesSource];
  const rentSrc = { advertised: "Rent as advertised", illustrative: "Illustrative rent", host_entered: "Rent set by the main tenant" }[p.rentSource];
  return (
    <li className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-line sm:flex-row sm:items-center sm:p-5">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="Example bedroom photo (not this room)" className="aspect-[4/3] w-full rounded-2xl object-cover sm:w-44" loading="lazy" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold">{p.roomName}</h3>
          <Badge tone={p.kind === "sublet" ? "clay" : "pine"}>{p.kind === "sublet" ? "Sublet" : "Open-ended"}</Badge>
          {p.onHold && <Badge tone="warn">Accepted request pending</Badge>}
        </div>
        <Dl
          items={[
            ["Rent", <span key="r">{money(p.rentChf)} / month <span className="font-normal text-ink-3">· {rentSrc}{p.rentNote ? `, ${p.rentNote}` : ""}</span></span>],
            ["Dates", <span key="d">{p.free.map((f) => `${formatDate(f.start)} – ${f.end ? formatDate(f.end) : "open-ended"}`).join("; ")} <span className="font-normal text-ink-3">· {dateSrc}</span></span>],
            ["Deposit", p.depositChf != null ? money(p.depositChf) : <span key="dp" className="font-normal text-ink-3">Not stated — agree in conversation</span>],
            ["Room", [p.sizeM2 ? `${p.sizeM2} m²` : null, FURNISHED[p.furnished]].filter(Boolean).join(" · ")],
            ...(p.minStayMonths ? ([["Min. stay", `${p.minStayMonths} months`]] as [string, string][]) : []),
          ]}
        />
        {p.amenities.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-1">
            {p.amenities.map((a) => (
              <li key={a}>
                <Badge tone="outline">{a}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
      {canRequest && (
        <LinkButton href={`/spaces/${slug}/request/${p.periodId}`} variant="clay" className="shrink-0">
          Request this place
        </LinkButton>
      )}
    </li>
  );
}

function Provenance({ d }: { d: SpaceDetail }) {
  const p = d.provenance;
  if (!p) return null;
  return (
    <section aria-labelledby="prov-h">
      <SectionTitle id="prov-h">Listing provenance</SectionTitle>
      {p.kind === "sourced_public_listing" ? (
        <Card className="space-y-4">
          <Dl
            items={[
              ["Source", p.platform],
              [
                "Original",
                <a key="u" href={p.url!} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all text-pine underline underline-offset-2">
                  {p.urlKind === "listing" ? "View the public listing" : p.urlKind === "index_page" ? "View the index page it appeared on" : "View the search page it appeared on"}
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                </a>,
              ],
              ["Retrieved", formatDate(p.retrievedAt)],
              ["Advertised rent", p.advertisedRentText],
              ["Advertised availability", p.advertisedAvailability ?? "Not stated"],
              ["Status", AVAIL_STATUS[p.availabilityStatus ?? "unknown"]],
              ["Furnished (stated)", p.furnishedStated ?? "Not stated"],
              ["Location (stated)", p.locationStated],
            ]}
          />
          <p className="text-sm text-ink-2">
            <span className="font-semibold text-ink">Summary (our words): </span>
            {p.summary}
          </p>
          {p.notes && <p className="text-sm text-ink-2">{p.notes}</p>}
          <Notice tone="demo" title="What is and isn't real here">
            Property facts above come from a public listing. Residents, extra rooms, house rules and routines are illustrative demo content. Photos are licensed examples and St.Gallen street views, not this flat. Houseful has not
            contacted the advertiser. {p.retrievalMethod}
          </Notice>
        </Card>
      ) : p.kind === "synthetic_demo" ? (
        <Notice tone="demo" title="Fictional demo listing">
          {p.notes}
        </Notice>
      ) : (
        <Notice title="Created in-app">This Space was created by its main tenant inside this demo.</Notice>
      )}
    </section>
  );
}
