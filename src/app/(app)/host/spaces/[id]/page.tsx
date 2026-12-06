import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getHostSpace } from "@/server/services/host";
import { DomainError } from "@/server/services/errors";
import { saveRoomAction, addPeriodAction, closePeriodAction, endMembershipAction } from "@/app/actions";
import { ActionForm, ActionButton, SubmitButton } from "@/components/client/action-form";
import { SpaceForm } from "@/components/client/space-form";
import { Badge, Card, Field, Input, LinkButton, Notice, PageHeader, SectionTitle, Select } from "@/components/ui";
import { addDays, todayIso } from "@/domain/dates";
import { formatDate, money, cx, FURNISHED } from "@/lib/format";
import { ArrowLeft, Plus } from "lucide-react";

export const metadata = { title: "Manage Space" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function ManageSpacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { id } = await params;
  const { created } = await searchParams;
  const uid = await requirePageUserId();
  let data;
  try {
    data = getHostSpace(getDb(), uid, id);
  } catch (e) {
    if (e instanceof DomainError) {
      if (e.code === "forbidden")
        return (
          <Notice tone="danger" title="Not your Space">
            Only the main tenant can manage this Space.
          </Notice>
        );
      notFound();
    }
    throw e;
  }
  const { space, rooms, provenance } = data;
  const today = todayIso();
  const windowEnd = addDays(today, 365);
  const span = (Date.parse(windowEnd) - Date.parse(today)) / 864e5;
  const pos = (d: string) => Math.max(0, Math.min(100, ((Date.parse(d) - Date.parse(today)) / 864e5 / span) * 100));
  const bar = (start: string, end: string | null) => {
    const l = pos(start < today ? today : start);
    const r = pos(end ?? windowEnd);
    return { left: `${l}%`, width: `${Math.max(0.8, r - l)}%` };
  };
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + i);
    return d.toISOString().slice(0, 10);
  }).filter((d) => d >= today && d <= windowEnd);

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/host" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Host
      </Link>
      {created && (
        <Notice className="mb-5" title="Space created">
          Your own room was added with you as main tenant. Add the rooms you want to fill and open places with dates.
        </Notice>
      )}
      <PageHeader
        eyebrow="Manage"
        title={space.name}
        actions={
          <LinkButton href={`/spaces/${space.slug}`} variant="secondary">
            View listing
          </LinkButton>
        }
      >
        {space.area} · {space.postcode} {space.city}
        {provenance?.kind === "sourced_public_listing" && <span className="block text-xs text-ink-3">Based on a {provenance.platform} listing; you&apos;re managing the fictional demo household.</span>}
      </PageHeader>

      <section aria-labelledby="occ-h" className="mb-10">
        <SectionTitle id="occ-h">Rooms & occupancy</SectionTitle>
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded bg-pine" /> Occupied (confirmed)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded border border-dashed border-clay bg-clay-50" /> Open place
          </span>
          <span>Next 12 months from {formatDate(today)}</span>
        </div>
        <ul className="space-y-4">
          {rooms.map(({ room, periods, occupancy, activeRequests }) => (
            <li key={room.id}>
              <Card className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">{room.name}</h3>
                    <p className="text-sm text-ink-2">
                      {money(room.rentChf)} / month · deposit {room.depositChf != null ? money(room.depositChf) : "not set"} · {room.sizeM2 ? `${room.sizeM2} m² · ` : ""}
                      {FURNISHED[room.furnished]}
                    </p>
                    <p className="text-xs text-ink-3">
                      Rent source: {room.rentSource === "advertised" ? "as advertised" : room.rentSource === "illustrative" ? "illustrative" : "set by you"}
                      {room.rentNote ? ` (${room.rentNote})` : ""}
                    </p>
                  </div>
                  {activeRequests > 0 && <Badge tone="clay">{activeRequests} active request{activeRequests === 1 ? "" : "s"}</Badge>}
                </div>

                <div>
                  <div className="relative h-8 overflow-hidden rounded-lg bg-paper ring-1 ring-line" role="img" aria-label={`Occupancy timeline for ${room.name}`}>
                    {periods
                      .filter((p) => p.status === "open")
                      .map((p) => (
                        <span key={p.id} className="absolute inset-y-1 rounded-md border border-dashed border-clay bg-clay-50" style={bar(p.startDate, p.endDate)} />
                      ))}
                    {occupancy
                      .filter((m) => !m.endDate || m.endDate >= today)
                      .map((m) => (
                        <span key={m.id} className="absolute inset-y-1 flex items-center overflow-hidden rounded-md bg-pine px-2 text-[11px] font-semibold whitespace-nowrap text-white" style={bar(m.startDate, m.endDate)}>
                          {m.name}
                        </span>
                      ))}
                  </div>
                  <div className="relative mt-1 h-4 text-[10px] text-ink-3" aria-hidden>
                    {ticks.map((t) => (
                      <span key={t} className="absolute -translate-x-1/2" style={{ left: `${pos(t)}%` }}>
                        {MONTHS[Number(t.slice(5, 7)) - 1]}
                      </span>
                    ))}
                  </div>
                </div>

                {occupancy.length > 0 && (
                  <ul className="space-y-2 text-sm text-ink-2">
                    {occupancy.map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2">
                        <span>
                          <span className="font-medium text-ink">{m.name}</span> · {m.role.replace("_", " ")} · {formatDate(m.startDate)} – {m.endDate ? formatDate(m.endDate) : "open-ended"}
                        </span>
                        {m.role !== "main_tenant" && (
                          <details className="text-right">
                            <summary className="cursor-pointer text-xs font-semibold text-danger hover:underline">End membership</summary>
                            <ActionForm action={endMembershipAction.bind(null, m.id)} className="mt-2 flex flex-wrap items-end justify-end gap-2" showSuccess>
                              <Field id={`em-${m.id}`} label="End date" labelClassName="text-[11px] font-semibold text-ink-2">
                                <Input id={`em-${m.id}`} type="date" name="endDate" min={m.startDate} defaultValue={today >= m.startDate ? today : m.startDate} className="h-8 px-2 py-1 text-xs" />
                              </Field>
                              <SubmitButton variant="danger" size="sm">Confirm end</SubmitButton>
                            </ActionForm>
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <div>
                  <p className="mb-2 text-sm font-semibold">Places</p>
                  {periods.length === 0 ? (
                    <p className="text-sm text-ink-3">Not offered.</p>
                  ) : (
                    <ul className="space-y-2">
                      {periods.map((p) => (
                        <li key={p.id} className={cx("flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm", p.status === "open" ? "bg-clay-50/60" : "bg-paper text-ink-3")}>
                          <span>
                            <span className="font-medium">
                              {formatDate(p.startDate)} – {p.endDate ? formatDate(p.endDate) : "open-ended"}
                            </span>{" "}
                            · {p.kind === "sublet" ? "sublet" : "open-ended"}
                            {p.minStayMonths ? ` · min. ${p.minStayMonths} months` : ""} · {p.status}
                          </span>
                          {p.status === "open" && (
                            <ActionButton action={closePeriodAction.bind(null, p.id)} size="sm" variant="ghost" confirm="Close this place? It will no longer be shown to students.">
                              Close place
                            </ActionButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <details className="rounded-xl ring-1 ring-line">
                    <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-pine">Open a new place</summary>
                    <ActionForm action={addPeriodAction} className="space-y-3 px-4 pb-4" showSuccess>
                      <input type="hidden" name="roomId" value={room.id} />
                      <div className="grid grid-cols-2 gap-2">
                        <Field id={`ps-${room.id}`} label="From" labelClassName="text-xs font-semibold text-ink-2">
                          <Input id={`ps-${room.id}`} type="date" name="startDate" required min={today} />
                        </Field>
                        <Field id={`pe-${room.id}`} label="Until (optional)" labelClassName="text-xs font-semibold text-ink-2">
                          <Input id={`pe-${room.id}`} type="date" name="endDate" min={today} />
                        </Field>
                        <Field id={`pk-${room.id}`} label="Type" labelClassName="text-xs font-semibold text-ink-2">
                          <Select id={`pk-${room.id}`} name="kind">
                            <option value="sublet">Sublet</option>
                            <option value="permanent">Open-ended</option>
                          </Select>
                        </Field>
                        <Field id={`pm-${room.id}`} label="Min. stay (months)" labelClassName="text-xs font-semibold text-ink-2">
                          <Input id={`pm-${room.id}`} type="number" name="minStayMonths" min={1} max={36} />
                        </Field>
                      </div>
                      <SubmitButton size="sm">Open place</SubmitButton>
                    </ActionForm>
                  </details>
                  <details className="rounded-xl ring-1 ring-line">
                    <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-pine">Edit room & rent</summary>
                    <RoomFields spaceId={space.id} room={room} />
                  </details>
                </div>
              </Card>
            </li>
          ))}
        </ul>
        <details className="mt-4 rounded-2xl bg-card ring-1 ring-line">
          <summary className="flex cursor-pointer items-center gap-2 px-5 py-3.5 text-sm font-semibold text-pine">
            <Plus aria-hidden className="size-4" /> Add a room
          </summary>
          <RoomFields spaceId={space.id} room={null} />
        </details>
      </section>

      <section aria-labelledby="details-h">
        <SectionTitle id="details-h">Household details & rules</SectionTitle>
        <Card>
          <SpaceForm
            spaceId={space.id}
            initial={{
              name: space.name,
              tagline: space.tagline,
              description: space.description,
              street: space.street,
              postcode: space.postcode,
              area: space.area,
              flatSizeM2: space.flatSizeM2,
              furnished: space.furnished,
              kitchenEquipped: space.kitchenEquipped,
              rules: space.rules,
              routines: space.routines,
              amenities: space.amenities,
              neighbourhood: space.neighbourhood,
            }}
          />
        </Card>
      </section>
    </div>
  );
}

function RoomFields({ spaceId, room }: { spaceId: string; room: { id: string; name: string; sizeM2: number | null; rentChf: number; depositChf: number | null; furnished: string; amenities: string[]; description: string } | null }) {
  const k = room?.id ?? "new";
  return (
    <ActionForm action={saveRoomAction} className="space-y-3 px-4 pb-4" showSuccess resetOnSuccess={!room}>
      <input type="hidden" name="spaceId" value={spaceId} />
      {room && <input type="hidden" name="roomId" value={room.id} />}
      <div className="grid grid-cols-2 gap-2">
        <Field id={`rn-${k}`} label="Room name" labelClassName="text-xs font-semibold text-ink-2" className="col-span-2">
          <Input id={`rn-${k}`} name="name" required defaultValue={room?.name} />
        </Field>
        <Field id={`rr-${k}`} label="Rent / month (CHF)" labelClassName="text-xs font-semibold text-ink-2">
          <Input id={`rr-${k}`} name="rentChf" type="number" required min={100} defaultValue={room?.rentChf} />
        </Field>
        <Field id={`rd-${k}`} label="Deposit (CHF)" labelClassName="text-xs font-semibold text-ink-2">
          <Input id={`rd-${k}`} name="depositChf" type="number" min={0} defaultValue={room?.depositChf ?? ""} />
        </Field>
        <Field id={`rs-${k}`} label="Size (m²)" labelClassName="text-xs font-semibold text-ink-2">
          <Input id={`rs-${k}`} name="sizeM2" type="number" min={4} defaultValue={room?.sizeM2 ?? ""} />
        </Field>
        <Field id={`rf-${k}`} label="Furnishing" labelClassName="text-xs font-semibold text-ink-2">
          <Select id={`rf-${k}`} name="furnished" defaultValue={room?.furnished ?? "furnished"}>
            <option value="furnished">Furnished</option>
            <option value="partly">Partly furnished</option>
            <option value="unfurnished">Unfurnished</option>
            <option value="unknown">Not stated</option>
          </Select>
        </Field>
        <Field id={`ra-${k}`} label="Amenities (comma-separated)" labelClassName="text-xs font-semibold text-ink-2" className="col-span-2">
          <Input id={`ra-${k}`} name="amenities" defaultValue={room?.amenities.join(", ")} />
        </Field>
        <Field id={`rds-${k}`} label="Description" labelClassName="text-xs font-semibold text-ink-2" className="col-span-2">
          <Input id={`rds-${k}`} name="description" defaultValue={room?.description} />
        </Field>
      </div>
      <SubmitButton size="sm">{room ? "Save room" : "Add room"}</SubmitButton>
    </ActionForm>
  );
}
