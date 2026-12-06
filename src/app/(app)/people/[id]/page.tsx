import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getPublicProfile, getPersonHistory, loadPreferences } from "@/server/services/profiles";
import { DomainError } from "@/server/services/errors";
import { PERSON_REVIEW_TAGS } from "@/server/db/schema";
import { personReviews, sharedHome, myReview } from "@/server/services/reviews";
import { ReviewSummaryBlock, ReviewList, RatingChip } from "@/components/reviews";
import { ReviewForm } from "@/components/client/review-form";
import { personReviewAction } from "@/app/actions";
import { compatibility, scoreLabel } from "@/domain/matching";
import { DIMENSIONS } from "@/domain/preferences";
import { HabitMeters } from "@/components/compatibility";
import { Avatar, Badge, Card, LinkButton, Notice, VerificationBadge } from "@/components/ui";
import { STUDENT_STATUS, STUDY_LEVEL, cx, formatDate } from "@/lib/format";
import { interestEmoji } from "@/lib/interests";
import { ArrowLeft, GraduationCap, Languages, Home, MapPin, Pencil, Users } from "lucide-react";

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const uid = await requirePageUserId();
  const db = getDb();
  let person;
  try {
    person = getPublicProfile(db, id);
  } catch (e) {
    if (e instanceof DomainError) notFound();
    throw e;
  }
  const isMe = id === uid;
  const myPrefs = loadPreferences(db, [uid]).get(uid) ?? {};
  const pair = isMe ? null : compatibility(myPrefs, person.preferences);
  const { stays, flatmates } = getPersonHistory(db, id);
  const homes = stays.filter((s) => s.phase !== "past").filter((h, i, a) => a.findIndex((x) => x.slug === h.slug) === i);
  const pastHomes = stays.filter((s) => s.phase === "past");
  const rs = personReviews(db, id);
  const canReview = !isMe && !!sharedHome(db, uid, id);
  const mine = canReview ? myReview(db, uid, { kind: "person", subjectUserId: id }) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={homes[0] ? `/spaces/${homes[0].slug}` : "/"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {homes[0] ? homes[0].name : "Discover"}
      </Link>

      {/* Header card */}
      <section className="overflow-hidden rounded-3xl bg-card shadow-[var(--shadow-card)] ring-1 ring-line">
        <div className="h-28 bg-[linear-gradient(120deg,#dce4ff_0%,#e7f5f1_55%,#fff8e1_100%)] sm:h-36" aria-hidden />
        <div className="px-5 pb-6 sm:px-8">
          <div className="-mt-14 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end sm:justify-between">
            <Avatar id={person.id} name={person.displayName} photoUrl={person.photoUrl} size={112} className="ring-[5px] ring-card" />
            <div className="flex gap-2 sm:pb-1">
              {isMe ? (
                <LinkButton href="/profile" variant="secondary">
                  <Pencil aria-hidden className="size-4" /> Edit profile
                </LinkButton>
              ) : null}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="display text-3xl">{person.displayName}</h1>
            {person.isFictional && <Badge tone="butter">Fictional demo profile</Badge>}
            {isMe && <Badge tone="clay">This is how others see you</Badge>}
            {rs.average != null && <RatingChip average={rs.average} count={rs.count} className="rounded-full bg-paper px-2.5 py-1" />}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-2">
            <li className="flex items-center gap-1.5">
              <GraduationCap aria-hidden className="size-4" />
              {person.subject} · {STUDY_LEVEL[person.studyLevel]}
            </li>
            <li className="flex items-center gap-1.5">
              <MapPin aria-hidden className="size-4" />
              {STUDENT_STATUS[person.studentStatus]}
              {person.homeUniversity ? ` · ${person.homeUniversity}` : ""}
            </li>
            {person.languages.length > 0 && (
              <li className="flex items-center gap-1.5">
                <Languages aria-hidden className="size-4" />
                {person.languages.join(", ")}
              </li>
            )}
            <li className="flex items-center gap-1.5">
              <VerificationBadge verification={person.verification} />
            </li>
          </ul>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {person.intro && (
            <Card>
              <h2 className="text-sm font-bold text-ink-3 uppercase">About {person.firstName}</h2>
              <p className="mt-2 text-lg leading-relaxed">{person.intro}</p>
            </Card>
          )}
          <Card>
            <h2 className="text-sm font-bold text-ink-3 uppercase">Interests</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {person.interests.length ? (
                person.interests.map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1.5 text-sm font-bold ring-1 ring-line">
                    <span aria-hidden>{interestEmoji(t)}</span> {t}
                  </li>
                ))
              ) : (
                <li className="text-sm text-ink-3">None added yet</li>
              )}
            </ul>
          </Card>
          <Card>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink-3 uppercase">At home</h2>
              {!isMe && (
                <p className="flex items-center gap-3 text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded-full bg-ink" /> {person.firstName}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded-full bg-clay" /> You
                  </span>
                </p>
              )}
            </div>
            <HabitMeters a={person.preferences} aLabel={isMe ? "You" : person.firstName} b={isMe ? undefined : myPrefs} bLabel="You" />
          </Card>
          <section aria-labelledby="reviews-h" className="space-y-4">
            <h2 id="reviews-h" className="display text-2xl">
              Reviews from flatmates
            </h2>
            {rs.count > 0 ? (
              <>
                <Card>
                  <ReviewSummaryBlock s={rs} kind="person" />
                </Card>
                <ReviewList s={rs} kind="person" />
              </>
            ) : (
              <p className="text-sm text-ink-2">No reviews yet. Only people who have lived with {isMe ? "you" : person.firstName} can leave one.</p>
            )}
            {canReview && (
              <Card>
                <h3 className="mb-4 font-bold">{mine ? "Your review" : `You lived with ${person.firstName} — leave a review`}</h3>
                <ReviewForm action={personReviewAction.bind(null, id)} kind="person" tags={PERSON_REVIEW_TAGS} initial={mine} subjectName={person.firstName} />
              </Card>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          {pair && (
            <Card className="text-center">
              {pair.kind === "score" ? (
                <>
                  <p className="text-xs font-bold text-ink-3 uppercase">Match with you</p>
                  <p className={cx("mt-1 text-5xl font-black tabular-nums", pair.score >= 70 ? "text-pine" : "text-ink")}>{pair.score}%</p>
                  <p className="text-sm font-bold">{scoreLabel(pair.score)}</p>
                  <p className="mt-2 text-xs text-ink-3">
                    Based on {pair.answered} shared habits · confidence {pair.confidence}
                  </p>
                  {pair.overlaps.length > 0 && (
                    <p className="mt-3 text-left text-sm">
                      <span className="font-bold text-pine">Same answer: </span>
                      {pair.overlaps.map((k) => DIMENSIONS[k].label).join(", ")}
                    </p>
                  )}
                  {pair.differences.length > 0 && (
                    <p className="mt-1 text-left text-sm">
                      <span className="font-bold text-clay">Talk about: </span>
                      {pair.differences.map((k) => DIMENSIONS[k].label).join(", ")}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs font-bold text-ink-3 uppercase">Match with you</p>
                  <p className="mt-2 text-sm text-ink-2">Not enough shared answers yet for a fair score.</p>
                </>
              )}
            </Card>
          )}
          {homes.length > 0 && (
            <Card>
              <p className="text-xs font-bold text-ink-3 uppercase">Lives at</p>
              <ul className="mt-3 space-y-3">
                {homes.map((h) => (
                  <li key={h.slug}>
                    <Link href={`/spaces/${h.slug}`} className="group flex items-center gap-3">
                      {h.photo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={h.photo} alt="" className="size-14 rounded-xl object-cover" />
                      )}
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 font-bold group-hover:underline">
                          <Home aria-hidden className="size-3.5" /> {h.name}
                        </span>
                        <span className="block text-xs text-ink-3">
                          {h.area} · {h.role === "main_tenant" ? "Main tenant" : h.role === "subtenant" ? "Subtenant" : "Resident"}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {(pastHomes.length > 0 || flatmates.length > 0) && (
            <Card className="space-y-4">
              {pastHomes.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-ink-3 uppercase">Past households</p>
                  <ul className="mt-2 space-y-2 text-sm">
                    {pastHomes.map((h) => (
                      <li key={`${h.spaceId}-${h.startDate}`}>
                        <Link href={`/spaces/${h.slug}`} className="font-semibold hover:underline">
                          {h.name}
                        </Link>
                        <p className="text-xs text-ink-3">
                          {formatDate(h.startDate)} – {h.endDate ? formatDate(h.endDate) : "present"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {flatmates.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-ink-3 uppercase">
                    <Users aria-hidden className="size-3.5" /> Flatmates lived with
                  </p>
                  <ul className="mt-2.5 space-y-2.5">
                    {flatmates.map((f) => (
                      <li key={f.profile.id}>
                        <Link href={`/people/${f.profile.id}`} className="group flex items-center gap-2.5">
                          <Avatar id={f.profile.id} name={f.profile.displayName} photoUrl={f.profile.photoUrl} size={32} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold group-hover:underline">{f.profile.displayName}</span>
                            <span className="block truncate text-xs text-ink-3">
                              {f.spaceName} · {f.monthsTogether > 0 ? `${f.monthsTogether} mo` : formatDate(f.overlapStart)}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}
          {person.isFictional && <Notice tone="demo">This person is fictional. Any resemblance to real students is unintended.</Notice>}
        </aside>
      </div>
    </div>
  );
}
