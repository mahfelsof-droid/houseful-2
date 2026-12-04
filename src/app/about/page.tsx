import Link from "next/link";
import { SOURCED_LISTINGS, EXCLUDED_LISTINGS, RETRIEVAL_METHOD } from "@data/sourced-listings";
import { DEFAULT_MATCHING_CONFIG } from "@/domain/matching";
import { DIMENSIONS, DIMENSION_KEYS } from "@/domain/preferences";
import { Logo } from "@/components/logo";
import { Badge, Card, DemoTag } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { ExternalLink } from "lucide-react";

export const metadata = { title: "Data & methodology" };

const STATUS = { unknown: "Unknown", stated_future: "Future dates stated", stated_date_passed: "Stated date passed", marked_rented: "Marked rented" };

export default function AboutPage() {
  const c = DEFAULT_MATCHING_CONFIG;
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" aria-label="Houseful home">
          <Logo />
        </Link>
        <DemoTag>Demo build</DemoTag>
      </header>
      <main id="main" className="mx-auto max-w-4xl space-y-12 px-4 pb-20 sm:px-6">
        <div>
          <p className="eyebrow mb-2">Transparency</p>
          <h1 className="display text-4xl font-medium">Data & methodology</h1>
          <p className="mt-3 text-lg text-ink-2">What in this demo is real, what is illustrative, and how household fit is calculated.</p>
        </div>

        <section aria-labelledby="real-h" className="space-y-4">
          <h2 id="real-h" className="display text-2xl font-medium">
            What&apos;s real and what isn&apos;t
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              ["Property facts of sourced Spaces", "Rent, size, dates and amenities as stated in public listings found via web search on 22 Nov 2026. Missing facts are shown as “not stated”."],
              ["People", "All residents, applicants and hosts are fictional. Residents shown in a sourced Space are not that flat's occupants."],
              ["Photos", "Interiors are CC0 example photos (StockSnap via Openverse); street views are real St.Gallen photos from Wikimedia Commons (CC BY / CC BY-SA, credited on each Space). None show the listed flats — listing photos were not reused because reuse permission is unknown."],
              ["Extra rooms, rules, routines", "Illustrative in sourced Spaces, and labelled per room (“Illustrative rent”, “Demo dates”)."],
              ["Paperwork", "Sample agreement, typed-name signatures and simulated landlord consent. Not legally valid; nothing is verified."],
              ["Orders & messages", "Saved in the demo database. Nothing is charged, delivered, e-mailed or sent to real people."],
            ].map(([t, d]) => (
              <li key={t} className="rounded-2xl bg-card p-4 ring-1 ring-line">
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-sm text-ink-2">{d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="matching-h" id="matching" className="space-y-4">
          <h2 id="matching-h" className="display text-2xl font-medium">
            How household fit works
          </h2>
          <p className="text-ink-2">
            Fit compares only the seven household habits. Eligibility — budget, dates, furnishing and house rules — is filtered separately, so a Space can be a great fit and still out of budget, or
            the other way round. No sensitive traits (nationality, gender, religion, ethnicity…) are collected, so they can&apos;t influence ranking.
          </p>
          <Card>
            <table className="w-full text-sm">
              <caption className="sr-only">Matching weights</caption>
              <thead>
                <tr className="text-left text-xs text-ink-3">
                  <th scope="col" className="pb-2">Habit</th>
                  <th scope="col" className="pb-2">Weight</th>
                  <th scope="col" className="pb-2">Scale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {DIMENSION_KEYS.map((k) => (
                  <tr key={k}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium">{DIMENSIONS[k].label}</th>
                    <td className="py-2 pr-3 tabular-nums">{c.weights[k]}</td>
                    <td className="py-2 text-ink-2">{DIMENSIONS[k].options.join(" → ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
            <li>Two concrete answers: similarity = 1 − distance ÷ (number of options − 1).</li>
            <li>
              <strong>Flexible</strong> never counts as disagreement: similarity 1, but at {c.flexibleWeightFactor * 100}% of the habit&apos;s weight, because it tells us less than a real match.
            </li>
            <li>
              <strong>Unanswered</strong> habits are left out entirely — they neither raise nor lower the score.
            </li>
            <li>
              A score is shown only when at least {c.minAnsweredDimensions} of 7 habits are answered by both people; otherwise you see &ldquo;Not enough information&rdquo;.
            </li>
            <li>“Strong overlap” = identical concrete answers. “Worth discussing” = answers two or more steps apart (similarity ≤ {c.differenceThreshold}).</li>
            <li>
              <strong>Household fit</strong> = average of your individual scores with each current resident (on the selected date), weighted by how many habits each comparison rests on. The
              lowest individual match is always shown next to it.
            </li>
            <li>The function is deterministic and lives in one module (src/domain/matching.ts) with configurable weights.</li>
          </ul>
        </section>

        <section aria-labelledby="dist-h" className="space-y-3">
          <h2 id="dist-h" className="display text-2xl font-medium">
            Distances and bus times
          </h2>
          <p className="text-ink-2">
            We don&apos;t show bus or walking times. Maps use MapLibre with free OpenFreeMap tiles and OpenStreetMap data (© OpenStreetMap contributors, ODbL). Flats with a published street sit
            on that street&apos;s centre — never a house number; where only a postcode is known, or the household is fictional, the map shows an approximate area. Distances to the HSG campus and the
            main station are straight lines. Bus times come from the official Swiss timetable (transport.opendata.ch): the fastest connection from the nearest stop to the university stops on a weekday
            morning, plus an estimated walk to the stop. They are a typical trip, not a live forecast.
          </p>
        </section>

        <section aria-labelledby="rev-h" className="space-y-3">
          <h2 id="rev-h" className="display text-2xl font-medium">
            Reviews
          </h2>
          <p className="text-ink-2">
            Only people who have lived together can review each other, and only residents who have lived in a Space can review it. Seeded reviews are fictional samples written for fictional people and
            labelled as such. Spaces based on real listings have no seeded reviews, because invented reviews about real addresses would be misleading.
          </p>
        </section>

        <section aria-labelledby="src-h" className="space-y-4">
          <h2 id="src-h" className="display text-2xl font-medium">
            Sourced listings ({SOURCED_LISTINGS.length})
          </h2>
          <p className="text-sm text-ink-2">{RETRIEVAL_METHOD} Summaries are our own words. No contact details were collected.</p>
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-paper text-left text-xs text-ink-3">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Source</th>
                  <th scope="col" className="px-4 py-2.5">Location</th>
                  <th scope="col" className="px-4 py-2.5">Rent</th>
                  <th scope="col" className="px-4 py-2.5">Availability</th>
                  <th scope="col" className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {SOURCED_LISTINGS.map((l) => (
                  <tr key={l.key}>
                    <td className="px-4 py-2.5">
                      <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium text-pine hover:underline">
                        {l.platform} <ExternalLink aria-hidden className="size-3" />
                      </a>
                      {l.urlKind !== "listing" && <span className="block text-xs text-ink-3">{l.urlKind === "index_page" ? "index page" : "search page"}</span>}
                    </td>
                    <td className="px-4 py-2.5">{[l.street, l.postcode].filter(Boolean).join(", ")}</td>
                    <td className="px-4 py-2.5 tabular-nums">{money(l.rentChf)}</td>
                    <td className="px-4 py-2.5 text-ink-2">{l.advertisedAvailability ?? "Not stated"}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={l.availabilityStatus === "stated_future" ? "pine" : l.availabilityStatus === "stated_date_passed" ? "warn" : "neutral"}>{STATUS[l.availabilityStatus]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-3">Retrieved {formatDate("2026-11-22")}. Current availability is unknown for all of them; Houseful has not contacted any advertiser.</p>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-pine">Seen but not used ({EXCLUDED_LISTINGS.length})</summary>
            <ul className="mt-2 space-y-1 text-ink-2">
              {EXCLUDED_LISTINGS.map((e) => (
                <li key={e.url} className="break-all">
                  {e.url} — {e.reason}
                </li>
              ))}
            </ul>
          </details>
        </section>

        <section aria-labelledby="legal-h" className="space-y-3">
          <h2 id="legal-h" className="display text-2xl font-medium">
            Legal and administrative notes
          </h2>
          <p className="text-ink-2">
            Statements about subletting consent (Art. 262 CO), the 14-day residence registration (sGS 453.1) and market figures come from the product brief. They are treated as research inputs and
            must be verified with qualified sources before production use.
          </p>
        </section>
      </main>
    </div>
  );
}
