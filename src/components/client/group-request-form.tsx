"use client";

import { useState, useTransition } from "react";
import { createGroupRequestAction } from "@/app/actions";
import { Avatar, Badge, Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { Plus, Trash2, Users } from "lucide-react";

export interface GroupPlaceOption {
  periodId: string;
  roomId: string;
  roomName: string;
  rentChf: number;
  start: string;
  end: string | null;
  minStayMonths: number | null;
}

export interface GroupCoApplicantOption {
  id: string;
  displayName: string;
  firstName: string;
  photoUrl: string | null;
  subject: string;
  arrivalDate?: string | null;
  departureDate?: string | null;
}

interface SlotDraft {
  userId: string;
  periodId: string;
  startDate: string;
  endDate: string;
}

export function GroupRequestForm({
  spaceId,
  viewer,
  places,
  coApplicants,
  defaultIntro,
  today,
}: {
  spaceId: string;
  viewer: { id: string; displayName: string; photoUrl: string | null; subject: string; arrivalDate: string | null; departureDate: string | null };
  places: GroupPlaceOption[];
  coApplicants: GroupCoApplicantOption[];
  defaultIntro: string;
  today: string;
}) {
  const defaultDates = (p: GroupPlaceOption, prefStart?: string | null, prefEnd?: string | null) => {
    const minStart = p.start < today ? today : p.start;
    const lo = prefStart && prefStart > minStart && (!p.end || prefStart <= p.end) ? prefStart : minStart;
    let hi = prefEnd ?? p.end ?? "";
    if (p.end && hi && hi > p.end) hi = p.end;
    if (hi && hi < lo) hi = p.end ?? "";
    return { startDate: lo, endDate: hi };
  };

  const firstPlace = places[0];
  const secondPlace = places[1];
  const firstFriend = coApplicants[0];

  const [slots, setSlots] = useState<SlotDraft[]>(() => [
    { userId: viewer.id, periodId: firstPlace.periodId, ...defaultDates(firstPlace, viewer.arrivalDate, viewer.departureDate) },
    { userId: firstFriend?.id ?? "", periodId: secondPlace.periodId, ...defaultDates(secondPlace) },
  ]);
  const [intro, setIntro] = useState(defaultIntro);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const maxSlots = Math.min(4, places.length, coApplicants.length + 1);
  const placeById = new Map(places.map((p) => [p.periodId, p]));

  function updateSlot(index: number, patch: Partial<SlotDraft>) {
    setError(null);
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        const next = { ...s, ...patch };
        if (patch.periodId && patch.periodId !== s.periodId) {
          const p = placeById.get(patch.periodId);
          if (p) Object.assign(next, defaultDates(p));
        }
        return next;
      }),
    );
  }

  function addSlot() {
    const usedPeriods = new Set(slots.map((s) => s.periodId));
    const usedUsers = new Set(slots.map((s) => s.userId));
    const nextPlace = places.find((p) => !usedPeriods.has(p.periodId)) ?? places[0];
    const nextUser = coApplicants.find((c) => !usedUsers.has(c.id))?.id ?? "";
    setSlots((prev) => [...prev, { userId: nextUser, periodId: nextPlace.periodId, ...defaultDates(nextPlace) }]);
  }

  function removeSlot(index: number) {
    if (slots.length <= 2 || index === 0) return;
    setSlots((prev) => prev.filter((_, i) => i !== index));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createGroupRequestAction({
        spaceId,
        members: slots.map((s) => ({
          userId: s.userId,
          periodId: s.periodId,
          startDate: s.startDate,
          endDate: s.endDate || null,
        })),
        intro,
        householdQuestion: question || null,
      });
      if (r?.error) setError(r.error);
    });
  }

  if (coApplicants.length === 0) {
    return (
      <Notice tone="warn" title="No eligible co-applicants available">
        Every other demo student is already living in or requesting this Space. Switch personas or reset demo data to try group requests.
      </Notice>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Users aria-hidden className="size-4 text-clay" /> Group members & places ({slots.length})
          </h2>
          {slots.length < maxSlots && (
            <Button type="button" variant="secondary" size="sm" onClick={addSlot}>
              <Plus aria-hidden className="size-4" /> Add friend
            </Button>
          )}
        </div>

        {slots.map((slot, i) => {
          const p = placeById.get(slot.periodId) ?? places[0];
          const minStart = p.start < today ? today : p.start;
          return (
            <div key={i} className="space-y-3 rounded-2xl bg-paper p-4 ring-1 ring-line">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wider text-ink-3 uppercase">{i === 0 ? "Member 1 · You (group lead)" : `Member ${i + 1}`}</span>
                {i > 0 && slots.length > 2 && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => removeSlot(i)}>
                    <Trash2 aria-hidden className="size-3.5" /> Remove
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {i === 0 ? (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-ink-2">Applicant</p>
                    <div className="flex items-center gap-2.5 rounded-xl bg-card px-3 py-2 ring-1 ring-line">
                      <Avatar id={viewer.id} name={viewer.displayName} photoUrl={viewer.photoUrl} size={32} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{viewer.displayName}</p>
                        <p className="truncate text-xs text-ink-3">{viewer.subject}</p>
                      </div>
                      <Badge tone="clay" className="ml-auto">Lead</Badge>
                    </div>
                  </div>
                ) : (
                  <Field id={`member-${i}`} label="Co-applicant" labelClassName="text-xs font-semibold text-ink-2">
                    <Select id={`member-${i}`} value={slot.userId} onChange={(e) => updateSlot(i, { userId: e.target.value })} required>
                      <option value="">Select a student…</option>
                      {coApplicants.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.displayName} · {c.subject}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}

                <Field id={`place-${i}`} label="Open place" labelClassName="text-xs font-semibold text-ink-2">
                  <Select id={`place-${i}`} value={slot.periodId} onChange={(e) => updateSlot(i, { periodId: e.target.value })} required>
                    {places.map((opt) => (
                      <option key={opt.periodId} value={opt.periodId}>
                        {opt.roomName} · {money(opt.rentChf)}/mo ({formatDate(opt.start)} – {opt.end ? formatDate(opt.end) : "open-ended"})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`start-${i}`} label="Move in" labelClassName="text-xs font-semibold text-ink-2">
                  <Input
                    id={`start-${i}`}
                    type="date"
                    required
                    min={minStart}
                    max={p.end ?? undefined}
                    value={slot.startDate}
                    onChange={(e) => updateSlot(i, { startDate: e.target.value })}
                  />
                </Field>
                <Field id={`end-${i}`} label={`Move out ${p.end ? "" : "(optional)"}`} labelClassName="text-xs font-semibold text-ink-2">
                  <Input
                    id={`end-${i}`}
                    type="date"
                    required={!!p.end}
                    min={p.start}
                    max={p.end ?? undefined}
                    value={slot.endDate}
                    onChange={(e) => updateSlot(i, { endDate: e.target.value })}
                  />
                </Field>
              </div>
              {p.minStayMonths && <p className="text-xs text-ink-3">Minimum stay for {p.roomName}: {p.minStayMonths} months.</p>}
            </div>
          );
        })}
      </div>

      <Field id="group-intro" label="Introduce your group" hint="Explain how you know each other and why you'd fit this household together.">
        <Textarea id="group-intro" rows={5} required minLength={20} maxLength={1000} value={intro} onChange={(e) => setIntro(e.target.value)} className="resize-y" />
      </Field>

      <Field
        id="group-question"
        label={
          <>
            A question for the household <span className="font-normal text-ink-3">(optional)</span>
          </>
        }
      >
        <Input id="group-question" maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Are both rooms quiet enough for thesis writing?" />
      </Field>

      <Notice>
        A group request is evaluated together: acceptance, withdrawal, and final confirmation apply to all selected rooms atomically, while each person completes their own demo paperwork.
      </Notice>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <Button type="submit" variant="clay" size="lg" loading={pending} className="w-full sm:w-auto">
        Send group request ({slots.length} places)
      </Button>
    </form>
  );
}
