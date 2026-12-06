import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getPaperwork } from "@/server/services/applications";
import { DomainError } from "@/server/services/errors";
import {
  requestConsentAction,
  simulateConsentAction,
  attachDocAction,
  signAction,
  confirmMoveInAction,
  toggleTaskAction,
  startPaperworkAction,
  updateAgreementTermsAction,
} from "@/app/actions";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/action-form";
import { StatusBadge } from "@/components/status";
import { Badge, Button, Card, DemoTag, Dl, Field, Input, LinkButton, Notice, SectionTitle, Textarea } from "@/components/ui";
import { formatDate, formatTimestamp, money, cx } from "@/lib/format";
import { ArrowLeft, Check, Circle, FileText, PenLine, ShieldCheck, Home, PackageOpen, Square, SquareCheck } from "lucide-react";

export const metadata = { title: "Paperwork" };

export default async function PaperworkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const uid = await requirePageUserId();
  let pw;
  try {
    pw = getPaperwork(getDb(), uid, id);
  } catch (e) {
    if (e instanceof DomainError) notFound();
    throw e;
  }
  const { role, app, space } = pw;
  const back = (
    <Link href={app.groupId ? `/requests/group/${app.groupId}` : `/requests/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
      <ArrowLeft aria-hidden className="size-4" /> {app.groupId ? "Group request" : "Request"}
    </Link>
  );

  if (!pw.agreement) {
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <Card>
          <SectionTitle>Paperwork hasn&apos;t started</SectionTitle>
          <p className="mb-4 text-sm text-ink-2">Paperwork begins after the main tenant accepts the request.</p>
          {app.status === "accepted" && <ActionButton action={startPaperworkAction.bind(null, id)}>Start paperwork</ActionButton>}
        </Card>
      </div>
    );
  }

  const { agreement: ag, consent, documents, tasks, blockers, names, room } = pw as Required<typeof pw> & { names: { subtenant: string; mainTenant: string } };
  const isHost = role === "host";
  const confirmed = app.status === "confirmed";
  const docsDone = documents.every((d) => d.status === "sample_attached");
  const steps = [
    { label: "Accepted by main tenant", done: true },
    { label: "Landlord consent (simulated)", done: consent.status === "granted", warn: consent.status === "refused" },
    { label: "Required documents", done: docsDone },
    { label: `${names.subtenant.split(" ")[0]} signed`, done: !!ag.subtenantSignedAt },
    { label: `${names.mainTenant.split(" ")[0]} signed`, done: !!ag.mainTenantSignedAt },
    { label: "Membership confirmed", done: confirmed },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      {back}
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Sublet paperwork · {space.name}</p>
          <h1 className="display text-3xl font-medium sm:text-4xl">Agreement & move-in</h1>
        </div>
        <StatusBadge status={app.status} />
      </header>

      <Notice tone="demo" title="Demo paperwork — not legally valid" className="mb-6">
        Documents are labelled samples, signatures are typed names, and the landlord&apos;s consent is simulated — no landlord or authority is contacted and nothing is verified. Legal notes here
        (e.g. Art. 262 CO on subletting, the 14-day registration duty) come from the product brief and need verification before any real use.
      </Notice>

      <ol className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Paperwork steps">
        {steps.map((s) => (
          <li key={s.label} className={cx("flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold ring-1 ring-inset", s.done ? "bg-pine-50 text-pine ring-pine-100" : s.warn ? "bg-danger-50 text-danger ring-danger/20" : "bg-card text-ink-3 ring-line")}>
            {s.done ? <Check aria-hidden className="size-4 shrink-0" /> : <Circle aria-hidden className="size-4 shrink-0" />}
            <span>{s.label}</span>
            <span className="sr-only">{s.done ? "(done)" : "(open)"}</span>
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <SectionTitle aside={<DemoTag>Sample agreement</DemoTag>}>Sublet agreement details</SectionTitle>
          <div className="grid gap-6 md:grid-cols-2">
            <Dl
              items={[
                ["Main tenant (sublessor)", names.mainTenant],
                ["Subtenant", names.subtenant],
                ["Space", space.name],
                ["Address", [space.street, `${space.postcode} ${space.city}`].filter(Boolean).join(", ")],
                ["Room", room.name],
              ]}
            />
            <Dl
              items={[
                ["Monthly rent", `${money(ag.rentChf)}${ag.utilitiesIncluded ? ", utilities included" : ", utilities extra"}`],
                ["Deposit", `${money(ag.depositChf)} (proposed)`],
                ["Start", formatDate(ag.startDate)],
                ["End", ag.endDate ? formatDate(ag.endDate) : "Open-ended"],
                ["Notice", ag.noticeTerms],
              ]}
            />
          </div>
          <p className="mt-4 text-xs text-ink-3">The consent request would share these terms with the landlord: names, rent, dates and return date.</p>
          {isHost && !confirmed && (
            <details className="mt-4 rounded-xl border border-line bg-paper p-4">
              <summary className="cursor-pointer text-sm font-semibold text-pine">Edit agreement terms</summary>
              <p className="mt-2 text-xs text-ink-2">
                Changing terms clears any existing signatures. Changing rent or dates also resets landlord consent so the landlord reviews the updated terms.
              </p>
              <ActionForm action={updateAgreementTermsAction.bind(null, id)} className="mt-4 space-y-4" showSuccess successToast="Agreement terms updated">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field id="ag-rent" label="Monthly rent (CHF)" labelClassName="text-xs font-semibold text-ink-2">
                    <Input id="ag-rent" name="rentChf" type="number" required min={100} max={5000} defaultValue={ag.rentChf} />
                  </Field>
                  <Field id="ag-deposit" label="Deposit (CHF)" labelClassName="text-xs font-semibold text-ink-2">
                    <Input id="ag-deposit" name="depositChf" type="number" required min={0} max={15000} defaultValue={ag.depositChf} />
                  </Field>
                  <Field id="ag-start" label="Start date" labelClassName="text-xs font-semibold text-ink-2">
                    <Input id="ag-start" name="startDate" type="date" required defaultValue={ag.startDate} />
                  </Field>
                  <Field id="ag-end" label="End date (optional)" labelClassName="text-xs font-semibold text-ink-2">
                    <Input id="ag-end" name="endDate" type="date" defaultValue={ag.endDate ?? ""} />
                  </Field>
                </div>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                  <input type="checkbox" name="utilitiesIncluded" defaultChecked={ag.utilitiesIncluded} className="accent-pine" />
                  Utilities included in monthly rent
                </label>
                <Field id="ag-notice" label="Notice & termination wording" labelClassName="text-xs font-semibold text-ink-2">
                  <Textarea id="ag-notice" name="noticeTerms" rows={2} required minLength={5} maxLength={400} defaultValue={ag.noticeTerms} />
                </Field>
                <SubmitButton size="sm">Save updated terms</SubmitButton>
              </ActionForm>
            </details>
          )}
        </Card>

        <Card>
          <SectionTitle aside={<ConsentBadge status={consent.status} />}>Landlord consent</SectionTitle>
          <p className="text-sm text-ink-2">
            Per the brief, Swiss law lets a tenant sublet with the landlord&apos;s consent, which may be refused only on limited grounds (Art. 262 CO). <em>Research input — verify before production.</em>
          </p>
          <p className="mt-3 text-sm">
            <span className="text-ink-3">Recipient:</span> <span className="font-medium">{consent.landlordLabel}</span>
            {consent.requestedAt && <span className="text-ink-3"> · requested {formatTimestamp(consent.requestedAt)}</span>}
          </p>
          {isHost && !confirmed && (
            <div className="mt-4 space-y-3">
              {(consent.status === "not_requested" || consent.status === "refused") && (
                <ActionButton action={requestConsentAction.bind(null, id)} variant="secondary">
                  <ShieldCheck aria-hidden className="size-4" /> {consent.status === "refused" ? "Send a new consent request (simulated)" : "Prepare consent request (simulated)"}
                </ActionButton>
              )}
              {consent.status === "requested" && (
                <div className="rounded-xl border border-dashed border-butter bg-butter-50/60 p-3">
                  <p className="mb-2 text-xs font-bold tracking-wider text-[#6b4a00] uppercase">Dev simulation · stands in for the landlord</p>
                  <div className="flex flex-wrap gap-2">
                    <ActionButton action={simulateConsentAction.bind(null, id, "granted")} size="sm">
                      Simulate: consent granted
                    </ActionButton>
                    <ActionButton action={simulateConsentAction.bind(null, id, "refused")} size="sm" variant="danger">
                      Simulate: refused
                    </ActionButton>
                  </div>
                </div>
              )}
            </div>
          )}
          {!isHost && consent.status !== "granted" && <p className="mt-4 text-sm text-ink-3">The main tenant requests consent. You&apos;ll see the (simulated) answer here.</p>}
        </Card>

        <Card>
          <SectionTitle aside={<Badge tone={docsDone ? "pine" : "neutral"}>{documents.filter((d) => d.status !== "missing").length}/{documents.length}</Badge>}>Required documents</SectionTitle>
          <ul className="space-y-2">
            {documents.map((d) => {
              const mine = (d.owner === "subtenant" && !isHost) || (d.owner === "main_tenant" && isHost);
              return (
                <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl bg-paper px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText aria-hidden className={cx("size-4 shrink-0", d.status === "missing" ? "text-ink-3" : "text-pine")} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{d.label}</p>
                      <p className="text-xs text-ink-3">
                        From the {d.owner === "subtenant" ? "subtenant" : "main tenant"} · {d.status === "missing" ? "missing" : "sample file attached (not verified)"}
                      </p>
                    </div>
                  </div>
                  {d.status === "missing" && mine && !confirmed && (
                    <ActionButton action={attachDocAction.bind(null, d.id)} size="sm" variant="secondary" successToast="Sample document attached">
                      Attach sample
                    </ActionButton>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-ink-3">No real files are uploaded in this demo. Documents commonly requested in Switzerland vary — check with the main tenant.</p>
        </Card>

        <Card className="lg:col-span-2">
          <SectionTitle aside={<DemoTag>Typed-name signature</DemoTag>}>Signatures</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            <SignatureBlock title="Subtenant" name={names.subtenant} signedAt={ag.subtenantSignedAt} signedName={ag.subtenantSignedName} canSign={!isHost && !confirmed} appId={id} />
            <SignatureBlock title="Main tenant" name={names.mainTenant} signedAt={ag.mainTenantSignedAt} signedName={ag.mainTenantSignedName} canSign={isHost && !confirmed} appId={id} />
          </div>
          <p className="mt-3 text-xs text-ink-3">A typed name is recorded with a timestamp. It is not a qualified electronic signature and has no legal effect.</p>
        </Card>

        <Card className={cx("lg:col-span-2", confirmed && "bg-pine-50/60")}>
          <SectionTitle>Membership</SectionTitle>
          {confirmed ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-sm font-medium text-pine">
                <Home aria-hidden className="size-5" /> {names.subtenant.split(" ")[0]} is a confirmed member of {space.name} from {formatDate(app.startDate)}.
              </p>
              {!isHost && (
                <LinkButton href="/arrival">
                  <PackageOpen aria-hidden className="size-4" /> Arrival add-ons
                </LinkButton>
              )}
            </div>
          ) : (
            <>
              {blockers.length > 0 ? (
                <ul className="mb-4 space-y-1 text-sm text-ink-2">
                  {blockers.map((b) => (
                    <li key={b} className="flex gap-2">
                      <Circle aria-hidden className="mt-1 size-3 shrink-0 text-ink-3" /> {b}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-4 text-sm text-pine">Everything is in place. The main tenant can confirm the move-in.</p>
              )}
              {isHost ? (
                app.groupId ? (
                  <div className="space-y-2">
                    <p className="text-sm text-ink-2">Group requests confirm all member rooms together once every member completes paperwork.</p>
                    <LinkButton href={`/requests/group/${app.groupId}`} variant="secondary">
                      Go to group confirmation
                    </LinkButton>
                  </div>
                ) : blockers.length === 0 ? (
                  <ActionButton action={confirmMoveInAction.bind(null, id)} size="lg" successToast="Move-in confirmed — welcome to the household!">
                    Confirm move-in & membership
                  </ActionButton>
                ) : (
                  <Button type="button" disabled aria-disabled size="lg" variant="secondary" className="cursor-not-allowed bg-paper-2 text-ink-3 ring-0">
                    Confirm move-in — complete the steps above first
                  </Button>
                )
              ) : (
                <p className="text-sm text-ink-3">Only the main tenant confirms membership. Confirming checks again that nobody else occupies the room for these dates.</p>
              )}
            </>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <SectionTitle aside={<span className="text-sm text-ink-3">{tasks.filter((t) => t.done).length}/{tasks.length} done</span>}>Move-in checklist</SectionTitle>
          <ul className="divide-y divide-line">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-start gap-3 py-3">
                {!isHost ? (
                  <ActionButton action={toggleTaskAction.bind(null, t.id)} variant="ghost" size="sm" className="-ml-2">
                    {t.done ? <SquareCheck aria-hidden className="size-5 text-pine" /> : <Square aria-hidden className="size-5" />}
                    <span className="sr-only">{t.done ? `Mark "${t.label}" as not done` : `Mark "${t.label}" as done`}</span>
                  </ActionButton>
                ) : t.done ? (
                  <SquareCheck aria-label="Done" className="mt-1.5 size-5 text-pine" />
                ) : (
                  <Square aria-label="Open" className="mt-1.5 size-5 text-ink-3" />
                )}
                <div className="min-w-0 flex-1 pt-1">
                  <p className={cx("text-sm font-semibold", t.done && "text-ink-3 line-through")}>{t.label}</p>
                  <p className="text-sm text-ink-2">{t.detail}</p>
                </div>
                {t.dueDate && <span className="shrink-0 pt-1 text-xs text-ink-3">by {formatDate(t.dueDate)}</span>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function ConsentBadge({ status }: { status: "not_requested" | "requested" | "granted" | "refused" }) {
  const map = {
    not_requested: ["neutral", "Not requested"],
    requested: ["butter", "Awaiting (simulated)"],
    granted: ["pine", "Granted (simulated)"],
    refused: ["danger", "Refused (simulated)"],
  } as const;
  return <Badge tone={map[status][0]}>{map[status][1]}</Badge>;
}

function SignatureBlock({ title, name, signedAt, signedName, canSign, appId }: { title: string; name: string; signedAt: string | null; signedName: string | null; canSign: boolean; appId: string }) {
  return (
    <div className="rounded-xl bg-paper p-4">
      <p className="eyebrow">{title}</p>
      <p className="mt-1 font-semibold">{name}</p>
      {signedAt ? (
        <div className="mt-3">
          <p className="display text-2xl text-pine italic">{signedName}</p>
          <p className="text-xs text-ink-3">Signed {formatTimestamp(signedAt, true)} · demo signature</p>
        </div>
      ) : canSign ? (
        <ActionForm action={signAction.bind(null, appId)} className="mt-3 space-y-2" successToast="Signed (demo signature)">
          <label htmlFor={`sig-${title}`} className="text-xs font-semibold text-ink-2">
            Type your full name to sign: <span className="text-ink">{name}</span>
          </label>
          <div className="flex gap-2">
            <Input id={`sig-${title}`} name="typedName" autoComplete="off" />
            <SubmitButton>
              <PenLine aria-hidden className="size-4" /> Sign
            </SubmitButton>
          </div>
        </ActionForm>
      ) : (
        <p className="mt-3 text-sm text-ink-3">Not signed yet.</p>
      )}
    </div>
  );
}
