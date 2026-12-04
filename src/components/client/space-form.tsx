"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { saveSpaceAction } from "@/app/actions";
import { buttonClass } from "@/components/ui";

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
        <F id="name" label="Household name">
          <input id="name" className="field" required minLength={3} maxLength={60} value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. The Rosenberg Five" />
        </F>
        <F id="tagline" label="One-line tagline">
          <input id="tagline" className="field" required maxLength={120} value={v.tagline} onChange={(e) => set("tagline", e.target.value)} />
        </F>
      </div>
      <F id="description" label="About the household" hint="Who lives here, what a normal week looks like.">
        <textarea id="description" rows={4} className="field" required minLength={20} maxLength={1500} value={v.description} onChange={(e) => set("description", e.target.value)} />
      </F>
      <div className="grid gap-4 sm:grid-cols-3">
        <F id="street" label="Street (no house number)" hint="Shown publicly.">
          <input id="street" className="field" value={v.street ?? ""} onChange={(e) => set("street", e.target.value)} />
        </F>
        <F id="postcode" label="Postcode">
          <input id="postcode" className="field" inputMode="numeric" pattern="\d{4}" required value={v.postcode} onChange={(e) => set("postcode", e.target.value)} />
        </F>
        <F id="area" label="Neighbourhood">
          <input id="area" className="field" required value={v.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. Rosenberg" />
        </F>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <F id="size" label="Flat size (m²)">
          <input id="size" type="number" className="field" min={10} value={v.flatSizeM2 ?? ""} onChange={(e) => set("flatSizeM2", e.target.value ? Number(e.target.value) : null)} />
        </F>
        <F id="furnished" label="Furnishing">
          <select id="furnished" className="field" value={v.furnished} onChange={(e) => set("furnished", e.target.value as SpaceFormValues["furnished"])}>
            <option value="furnished">Furnished</option>
            <option value="partly">Partly furnished</option>
            <option value="unfurnished">Unfurnished</option>
          </select>
        </F>
        <F id="kitchen" label="Kitchen equipped?">
          <select id="kitchen" className="field" value={v.kitchenEquipped == null ? "" : v.kitchenEquipped ? "1" : "0"} onChange={(e) => set("kitchenEquipped", e.target.value === "" ? null : e.target.value === "1")}>
            <option value="1">Yes</option>
            <option value="0">No — needs a flat kit</option>
            <option value="">Not sure</option>
          </select>
        </F>
      </div>
      <fieldset className="rounded-2xl bg-paper p-4 ring-1 ring-line">
        <legend className="px-1 text-sm font-semibold">House rules</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <F id="smoking" label="Smoking">
            <select id="smoking" className="field" value={v.rules.smokingIndoors} onChange={(e) => setRule("smokingIndoors", e.target.value as "no")}>
              <option value="no">No smoking indoors</option>
              <option value="balcony">Balcony only</option>
              <option value="yes">Allowed indoors</option>
            </select>
          </F>
          <F id="guests" label="Overnight guests">
            <select id="guests" className="field" value={v.rules.overnightGuests} onChange={(e) => setRule("overnightGuests", e.target.value as "yes")}>
              <option value="yes">Welcome</option>
              <option value="ask">Ask first</option>
              <option value="no">Not allowed</option>
            </select>
          </F>
          <F id="pets" label="Pets">
            <select id="pets" className="field" value={v.rules.pets} onChange={(e) => setRule("pets", e.target.value as "yes")}>
              <option value="no">No pets</option>
              <option value="yes">Pets allowed</option>
            </select>
          </F>
          <F id="quiet" label="Quiet hours">
            <input id="quiet" className="field" value={v.rules.quietHours ?? ""} onChange={(e) => setRule("quietHours", e.target.value || null)} placeholder="22:00–07:00" />
          </F>
        </div>
        <F id="other" label="Other rules (one per line)">
          <textarea id="other" rows={2} className="field mt-0" value={v.rules.other.join("\n")} onChange={(e) => setRule("other", lines(e.target.value))} />
        </F>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <F id="routines" label="Shared routines (one per line)">
          <textarea id="routines" rows={3} className="field" value={v.routines.join("\n")} onChange={(e) => set("routines", lines(e.target.value))} />
        </F>
        <F id="amenities" label="Amenities (one per line)">
          <textarea id="amenities" rows={3} className="field" value={v.amenities.join("\n")} onChange={(e) => set("amenities", lines(e.target.value))} />
        </F>
      </div>
      <F id="hood" label="Neighbourhood notes" hint="Shops, transport, what's nearby. Please don't invent travel times.">
        <textarea id="hood" rows={2} className="field" value={v.neighbourhood} onChange={(e) => set("neighbourhood", e.target.value)} />
      </F>
      {err && (
        <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger">
          {err}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary", "lg")}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {spaceId ? "Save changes" : "Create Space"}
        </button>
        {ok && (
          <p role="status" className="text-sm font-semibold text-pine">
            Saved ✓
          </p>
        )}
      </div>
    </form>
  );
}

function F({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
