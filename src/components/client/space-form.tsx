"use client";

import { useState, useTransition } from "react";
import { saveSpaceAction } from "@/app/actions";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

export interface SpaceFormValues {
  name: string;
  tagline: string;
  description: string;
  street: string | null;
  postcode: string;
  area: string;
  flatSizeM2: number | null;
  furnished: "furnished" | "partly" | "unfurnished" | "unknown";
  kitchenEquipped: boolean | null;
  rules: { smokingIndoors: "no" | "balcony" | "yes" | "unknown"; overnightGuests: "yes" | "ask" | "no" | "unknown"; pets: "yes" | "no" | "unknown"; quietHours: string | null; other: string[] };
  routines: string[];
  amenities: string[];
  neighbourhood: string;
}

export const EMPTY_SPACE: SpaceFormValues = {
  name: "",
  tagline: "",
  description: "",
  street: "",
  postcode: "9000",
  area: "",
  flatSizeM2: null,
  furnished: "furnished",
  kitchenEquipped: true,
  rules: { smokingIndoors: "no", overnightGuests: "ask", pets: "no", quietHours: "22:00–07:00", other: [] },
  routines: [],
  amenities: [],
  neighbourhood: "",
};

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

export function SpaceForm({ spaceId, initial }: { spaceId: string | null; initial: SpaceFormValues }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof SpaceFormValues>(k: K, val: SpaceFormValues[K]) => {
    setOk(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const setRule = <K extends keyof SpaceFormValues["rules"]>(k: K, val: SpaceFormValues["rules"][K]) => set("rules", { ...v.rules, [k]: val });

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        setErr(null);
        start(async () => {
          const r = await saveSpaceAction(spaceId, { ...v, street: v.street || null });
          if (r?.error) setErr(r.error);
          else setOk(true);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Household name">
          <Input id="name" required minLength={3} maxLength={60} value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. The Rosenberg Five" />
        </Field>
        <Field id="tagline" label="One-line tagline">
          <Input id="tagline" required maxLength={120} value={v.tagline} onChange={(e) => set("tagline", e.target.value)} />
        </Field>
      </div>
      <Field id="description" label="About the household" hint="Who lives here, what a normal week looks like.">
        <Textarea id="description" rows={4} required minLength={20} maxLength={1500} value={v.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="street" label="Street (no house number)" hint="Shown publicly.">
          <Input id="street" value={v.street ?? ""} onChange={(e) => set("street", e.target.value)} />
        </Field>
        <Field id="postcode" label="Postcode">
          <Input id="postcode" inputMode="numeric" pattern="\d{4}" required value={v.postcode} onChange={(e) => set("postcode", e.target.value)} />
        </Field>
        <Field id="area" label="Neighbourhood">
          <Input id="area" required value={v.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. Rosenberg" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="size" label="Flat size (m²)">
          <Input id="size" type="number" min={10} value={v.flatSizeM2 ?? ""} onChange={(e) => set("flatSizeM2", e.target.value ? Number(e.target.value) : null)} />
        </Field>
        <Field id="furnished" label="Furnishing">
          <Select id="furnished" value={v.furnished} onChange={(e) => set("furnished", e.target.value as SpaceFormValues["furnished"])}>
            <option value="furnished">Furnished</option>
            <option value="partly">Partly furnished</option>
            <option value="unfurnished">Unfurnished</option>
          </Select>
        </Field>
        <Field id="kitchen" label="Kitchen equipped?">
          <Select id="kitchen" value={v.kitchenEquipped == null ? "" : v.kitchenEquipped ? "1" : "0"} onChange={(e) => set("kitchenEquipped", e.target.value === "" ? null : e.target.value === "1")}>
            <option value="1">Yes</option>
            <option value="0">No — needs a flat kit</option>
            <option value="">Not sure</option>
          </Select>
        </Field>
      </div>
      <fieldset className="rounded-2xl bg-paper p-4 ring-1 ring-line">
        <legend className="px-1 text-sm font-semibold">House rules</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="smoking" label="Smoking">
            <Select id="smoking" value={v.rules.smokingIndoors} onChange={(e) => setRule("smokingIndoors", e.target.value as "no")}>
              <option value="no">No smoking indoors</option>
              <option value="balcony">Balcony only</option>
              <option value="yes">Allowed indoors</option>
            </Select>
          </Field>
          <Field id="guests" label="Overnight guests">
            <Select id="guests" value={v.rules.overnightGuests} onChange={(e) => setRule("overnightGuests", e.target.value as "yes")}>
              <option value="yes">Welcome</option>
              <option value="ask">Ask first</option>
              <option value="no">Not allowed</option>
            </Select>
          </Field>
          <Field id="pets" label="Pets">
            <Select id="pets" value={v.rules.pets} onChange={(e) => setRule("pets", e.target.value as "yes")}>
              <option value="no">No pets</option>
              <option value="yes">Pets allowed</option>
            </Select>
          </Field>
          <Field id="quiet" label="Quiet hours">
            <Input id="quiet" value={v.rules.quietHours ?? ""} onChange={(e) => setRule("quietHours", e.target.value || null)} placeholder="22:00–07:00" />
          </Field>
        </div>
        <Field id="other" label="Other rules (one per line)">
          <Textarea id="other" rows={2} className="mt-0" value={v.rules.other.join("\n")} onChange={(e) => setRule("other", lines(e.target.value))} />
        </Field>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="routines" label="Shared routines (one per line)">
          <Textarea id="routines" rows={3} value={v.routines.join("\n")} onChange={(e) => set("routines", lines(e.target.value))} />
        </Field>
        <Field id="amenities" label="Amenities (one per line)">
          <Textarea id="amenities" rows={3} value={v.amenities.join("\n")} onChange={(e) => set("amenities", lines(e.target.value))} />
        </Field>
      </div>
      <Field id="hood" label="Neighbourhood notes" hint="Shops, transport, what's nearby. Please don't invent travel times.">
        <Textarea id="hood" rows={2} value={v.neighbourhood} onChange={(e) => set("neighbourhood", e.target.value)} />
      </Field>
      {err && (
        <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger">
          {err}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" loading={pending}>
          {spaceId ? "Save changes" : "Create Space"}
        </Button>
        {ok && (
          <p role="status" className="text-sm font-semibold text-pine">
            Saved ✓
          </p>
        )}
      </div>
    </form>
  );
}
