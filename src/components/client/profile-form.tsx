"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Check, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { saveProfileAction } from "@/app/actions";
import { DIMENSIONS, DIMENSION_KEYS, type DimensionKey, type PreferenceAnswer } from "@/domain/preferences";
import { buttonClass, Avatar } from "@/components/ui";
import { cx } from "@/lib/format";

export interface ProfileFormValues {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  university: string;
  homeUniversity: string | null;
  subject: string;
  studyLevel: "bachelor" | "master" | "phd" | "exchange_semester";
  studentStatus: "regular" | "exchange_incoming" | "outgoing";
  arrivalDate: string | null;
  departureDate: string | null;
  budgetMaxChf: number | null;
  intro: string;
  interests: string[];
  languages: string[];
  preferences: Partial<Record<DimensionKey, PreferenceAnswer | null>>;
}

const INTEREST_SUGGESTIONS = [
  "Hiking", "Skiing", "Cooking", "Baking", "Running", "Cycling", "Football", "Bouldering", "Yoga", "Board games",
  "Film", "Jazz", "Music", "Photography", "Reading", "Languages", "Start-ups", "Volunteering", "Theatre", "Coffee",
];

const STEPS = ["About you", "Your stay", "Introduction", "Household habits"] as const;

export function ProfileForm({ initial, mode }: { initial: ProfileFormValues; mode: "onboarding" | "edit" }) {
  const [v, setV] = useState<ProfileFormValues>(initial);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [customInterest, setCustomInterest] = useState("");
  const [habitIdx, setHabitIdx] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const set = <K extends keyof ProfileFormValues>(k: K, val: ProfileFormValues[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return setError("Please choose a JPG, PNG or WebP image.");
    const bmp = await createImageBitmap(file);
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const s = Math.min(bmp.width, bmp.height);
    ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
    set("photoUrl", canvas.toDataURL("image/jpeg", 0.85));
  }

  function validateStep(i: number): string | null {
    if (i === 0) {
      if (!v.firstName.trim() || !v.lastName.trim() || v.firstName === "New") return "Add your first and last name.";
      if (v.subject.trim().length < 2) return "Add your subject.";
    }
    if (i === 1 && v.arrivalDate && v.departureDate && v.departureDate < v.arrivalDate) return "Departure must be after arrival.";
    return null;
  }

  function submit() {
    for (let i = 0; i < STEPS.length; i++) {
      const e = validateStep(i);
      if (e) {
        if (mode === "onboarding") setStep(i);
        return setError(e);
      }
    }
    setError(null);
    start(async () => {
      const r = await saveProfileAction(
        {
          ...v,
          budgetMaxChf: v.budgetMaxChf || null,
          homeUniversity: v.studentStatus === "exchange_incoming" ? v.homeUniversity : null,
        },
        mode === "onboarding" ? "/?welcome=1" : null,
      );
      if (r?.error) setError(r.error);
      else setSaved(true);
    });
  }

  function go(delta: number) {
    if (delta > 0) {
      const e = validateStep(step);
      if (e) return setError(e);
    }
    setError(null);
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + delta)));
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  const answered = DIMENSION_KEYS.filter((k) => v.preferences[k]).length;
  const show = (i: number) => mode === "edit" || step === i;

  const sections = [
    // 0 — About you
    <fieldset key="about" className="space-y-5">
      <legend className="sr-only">About you</legend>
      <div className="flex items-center gap-4">
        <Avatar id={v.id} name={`${v.firstName} ${v.lastName}`} photoUrl={v.photoUrl} size={72} />
        <div className="flex flex-wrap gap-2">
          <label className={buttonClass("secondary", "sm", "cursor-pointer focus-within:outline-2 focus-within:outline-pine")}>
            <Camera aria-hidden className="size-4" /> {v.photoUrl ? "Change photo" : "Add photo"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
          </label>
          {v.photoUrl && (
            <button type="button" className={buttonClass("ghost", "sm")} onClick={() => set("photoUrl", null)}>
              Remove
            </button>
          )}
          <p className="w-full text-xs text-ink-3">Optional. Resized to 256 px and stored in the demo database.</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="firstName" label="First name">
          <input id="firstName" className="field" value={v.firstName === "New" ? "" : v.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="given-name" required />
        </Field>
        <Field id="lastName" label="Last name" hint="Others see only your initial.">
          <input id="lastName" className="field" value={v.lastName === "Student" && v.firstName === "New" ? "" : v.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="family-name" required />
        </Field>
      </div>
      <Field id="university" label="University">
        <input id="university" className="field" value={v.university} onChange={(e) => set("university", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="subject" label="Subject / programme">
          <input id="subject" className="field" value={v.subject} placeholder="e.g. International Affairs" onChange={(e) => set("subject", e.target.value)} required />
        </Field>
        <Field id="studyLevel" label="Study level">
          <select id="studyLevel" className="field" value={v.studyLevel} onChange={(e) => set("studyLevel", e.target.value as ProfileFormValues["studyLevel"])}>
            <option value="bachelor">Bachelor</option>
            <option value="master">Master</option>
            <option value="phd">PhD</option>
            <option value="exchange_semester">Exchange semester</option>
          </select>
        </Field>
      </div>
    </fieldset>,

    // 1 — Your stay
    <fieldset key="stay" className="space-y-5">
      <legend className="sr-only">Your stay</legend>
      <div>
        <p className="field-label" id="status-l">
          I am…
        </p>
        <div role="radiogroup" aria-labelledby="status-l" className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ["regular", "A regular HSG student"],
              ["exchange_incoming", "An incoming exchange student"],
              ["outgoing", "Leaving on exchange"],
            ] as const
          ).map(([val, label]) => (
            <label key={val} className={cx("flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-3 text-sm font-medium ring-1 ring-inset", v.studentStatus === val ? "bg-pine-50 text-pine ring-pine" : "bg-card ring-line-2 hover:ring-ink-3")}>
              <input type="radio" name="studentStatus" value={val} checked={v.studentStatus === val} onChange={() => set("studentStatus", val)} className="accent-pine" />
              {label}
            </label>
          ))}
        </div>
      </div>
      {v.studentStatus === "exchange_incoming" && (
        <Field id="homeUniversity" label="Home university">
          <input id="homeUniversity" className="field" value={v.homeUniversity ?? ""} onChange={(e) => set("homeUniversity", e.target.value)} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="arrivalDate" label={v.studentStatus === "outgoing" ? "Room needed again from" : "Arrival / move-in"} hint="Private. Hosts see the dates you request.">
          <input id="arrivalDate" type="date" className="field" value={v.arrivalDate ?? ""} onChange={(e) => set("arrivalDate", e.target.value || null)} />
        </Field>
        <Field id="departureDate" label="Departure / move-out" hint="Leave empty if open-ended.">
          <input id="departureDate" type="date" className="field" value={v.departureDate ?? ""} onChange={(e) => set("departureDate", e.target.value || null)} />
        </Field>
      </div>
      <Field id="budget" label="Max. monthly rent (CHF)" hint="Private. Used to pre-filter Spaces for you.">
        <input id="budget" type="number" inputMode="numeric" min={200} max={5000} step={10} className="field sm:max-w-48" value={v.budgetMaxChf ?? ""} onChange={(e) => set("budgetMaxChf", e.target.value ? Number(e.target.value) : null)} />
      </Field>
    </fieldset>,

    // 2 — Introduction
    <fieldset key="intro" className="space-y-5">
      <legend className="sr-only">Introduction</legend>
      <Field id="intro" label="Short introduction" hint={`${v.intro.length}/600 · What would future flatmates like to know?`}>
        <textarea id="intro" rows={4} maxLength={600} className="field resize-y" value={v.intro} onChange={(e) => set("intro", e.target.value)} placeholder="Where you're from, what you study, what a good week at home looks like…" />
      </Field>
      <div>
        <p className="field-label" id="interests-l">
          Interests <span className="font-normal text-ink-3">({v.interests.length}/12)</span>
        </p>
        <ul aria-labelledby="interests-l" className="flex flex-wrap gap-2">
          {[...new Set([...INTEREST_SUGGESTIONS, ...v.interests])].map((tag) => {
            const on = v.interests.includes(tag);
            return (
              <li key={tag}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("interests", on ? v.interests.filter((t) => t !== tag) : v.interests.length < 12 ? [...v.interests, tag] : v.interests)}
                  className={cx("inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition-colors", on ? "bg-pine text-white ring-pine" : "bg-card text-ink-2 ring-line-2 hover:ring-ink-3")}
                >
                  {on && <Check aria-hidden className="size-3.5" />}
                  {tag}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex gap-2">
          <label htmlFor="customInterest" className="sr-only">
            Add your own interest
          </label>
          <input id="customInterest" className="field h-9 max-w-56 py-1 text-sm" placeholder="Add your own" value={customInterest} onChange={(e) => setCustomInterest(e.target.value)} onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const t = customInterest.trim();
              if (t && !v.interests.includes(t) && v.interests.length < 12) set("interests", [...v.interests, t.slice(0, 30)]);
              setCustomInterest("");
            }
          }} />
          <button type="button" className={buttonClass("secondary", "sm", "h-9")} onClick={() => {
            const t = customInterest.trim();
            if (t && !v.interests.includes(t) && v.interests.length < 12) set("interests", [...v.interests, t.slice(0, 30)]);
            setCustomInterest("");
          }}>
            Add
          </button>
        </div>
      </div>
      <Field id="languages" label="Languages" hint="Comma-separated, e.g. English, German">
        <input id="languages" className="field" value={v.languages.join(", ")} onChange={(e) => set("languages", e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8))} />
      </Field>
    </fieldset>,

    // 3 — Habits
    mode === "onboarding" ? (
      <HabitCards
        key="habit-cards"
        index={habitIdx}
        setIndex={setHabitIdx}
        prefs={v.preferences}
        onAnswer={(k, a) => set("preferences", { ...v.preferences, [k]: a })}
      />
    ) : (
    <div key="habits" id="habits" className="space-y-4">
      <p className="text-sm text-ink-2">
        Seven quick questions about everyday life at home. Choose <strong>Flexible</strong> when you genuinely don&apos;t mind — it never counts as a disagreement. Unanswered questions are left out
        of matching (we don&apos;t guess). Answer at least 4 to see scores. <span className="font-semibold text-ink">{answered}/7 answered.</span>
      </p>
      {DIMENSION_KEYS.map((k) => {
        const def = DIMENSIONS[k];
        const cur = v.preferences[k];
        const setAns = (a: PreferenceAnswer | null) => set("preferences", { ...v.preferences, [k]: a });
        return (
          <fieldset key={k} className="rounded-2xl bg-paper p-4 ring-1 ring-line">
            <legend className="sr-only">{def.label}</legend>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{def.label}</p>
                <p className="text-sm text-ink-2">{def.question}</p>
              </div>
              {cur && (
                <button type="button" onClick={() => setAns(null)} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-paper-2 hover:text-ink">
                  <X aria-hidden className="size-3" /> Clear<span className="sr-only"> {def.label}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {def.options.map((opt, i) => {
                const on = cur?.kind === "value" && cur.value === i;
                return (
                  <label key={opt} className={cx("cursor-pointer rounded-full px-3.5 py-2 text-sm font-medium ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pine", on ? "bg-pine text-white ring-pine" : "bg-card text-ink-2 ring-line-2 hover:ring-ink-3")}>
                    <input type="radio" name={`pref-${k}`} className="sr-only" checked={on} onChange={() => setAns({ kind: "value", value: i })} />
                    {opt}
                  </label>
                );
              })}
              <label className={cx("cursor-pointer rounded-full px-3.5 py-2 text-sm font-medium ring-1 ring-inset ring-dashed has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pine", cur?.kind === "flexible" ? "bg-butter text-ink ring-butter" : "bg-card text-ink-2 ring-line-2 hover:ring-ink-3")}>
                <input type="radio" name={`pref-${k}`} className="sr-only" checked={cur?.kind === "flexible"} onChange={() => setAns({ kind: "flexible" })} />
                Flexible
              </label>
            </div>
          </fieldset>
        );
      })}
    </div>
    ),
  ];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "onboarding" && step < STEPS.length - 1) go(1);
        else submit();
      }}
      noValidate
    >
      {mode === "onboarding" && (
        <ol className="mb-6 flex gap-2" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <span className={cx("block h-1.5 rounded-full", i <= step ? "bg-pine" : "bg-line-2")} />
              <span className={cx("mt-2 hidden text-xs font-semibold sm:block", i === step ? "text-ink" : "text-ink-3")} aria-current={i === step ? "step" : undefined}>
                {i + 1}. {s}
              </span>
            </li>
          ))}
        </ol>
      )}

      {mode === "onboarding" ? (
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="display mb-5 text-2xl font-medium outline-none">
            {STEPS[step]}
          </h2>
          {sections[step]}
        </div>
      ) : (
        <div className="space-y-10">
          {sections.map((sec, i) => (
            <section key={STEPS[i]} aria-labelledby={`sec-${i}`} className="rounded-2xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line/70 sm:p-6">
              <h2 id={`sec-${i}`} className="display mb-5 text-xl font-medium">
                {STEPS[i]}
              </h2>
              {show(i) && sec}
            </section>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-5 rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <div className={cx("mt-6 flex items-center gap-3", mode === "edit" && "sticky bottom-20 z-10 rounded-2xl bg-card/95 p-3 shadow-[var(--shadow-lift)] ring-1 ring-line backdrop-blur md:bottom-4")}>
        {mode === "onboarding" && step > 0 && (
          <button type="button" onClick={() => go(-1)} className={buttonClass("ghost")}>
            <ChevronLeft aria-hidden className="size-4" /> Back
          </button>
        )}
        <div className="flex-1" />
        {saved && mode === "edit" && (
          <p role="status" className="text-sm font-semibold text-pine">
            Saved ✓
          </p>
        )}
        {mode === "onboarding" && step < STEPS.length - 1 ? (
          <button type="submit" className={buttonClass("primary", "lg")}>
            Continue <ChevronRight aria-hidden className="size-4" />
          </button>
        ) : (
          <button type="submit" disabled={pending} className={buttonClass("primary", "lg")}>
            {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            {mode === "onboarding" ? "Finish and discover Spaces" : "Save profile"}
          </button>
        )}
      </div>
    </form>
  );
}

function HabitCards({
  index,
  setIndex,
  prefs,
  onAnswer,
}: {
  index: number;
  setIndex: (i: number) => void;
  prefs: ProfileFormValues["preferences"];
  onAnswer: (k: DimensionKey, a: PreferenceAnswer | null) => void;
}) {
  const k = DIMENSION_KEYS[index];
  const def = DIMENSIONS[k];
  const cur = prefs[k];
  const answered = DIMENSION_KEYS.filter((d) => prefs[d]).length;
  const choose = (a: PreferenceAnswer) => {
    onAnswer(k, a);
    if (index < DIMENSION_KEYS.length - 1) setTimeout(() => setIndex(index + 1), 180);
  };
  const tile = (on: boolean) =>
    cx(
      "w-full rounded-2xl px-4 py-3.5 text-left text-[15px] font-bold ring-1 ring-inset transition-all",
      on ? "bg-ink text-white ring-ink" : "bg-card text-ink ring-line-2 hover:ring-ink-3 hover:-translate-y-px",
    );
  return (
    <div id="habits">
      <div className="mb-4 flex items-center justify-between text-sm">
        <span className="font-bold text-ink-3">
          Question {index + 1} of {DIMENSION_KEYS.length}
        </span>
        <span className="text-ink-3">{answered}/7 answered · 4 needed for scores</span>
      </div>
      <div className="mb-5 flex gap-1" aria-hidden>
        {DIMENSION_KEYS.map((d, i) => (
          <button
            key={d}
            type="button"
            tabIndex={-1}
            onClick={() => setIndex(i)}
            className={cx("h-1.5 flex-1 rounded-full", i === index ? "bg-clay" : prefs[d] ? "bg-ink" : "bg-line-2")}
          />
        ))}
      </div>
      <div key={k} className="animate-rise rounded-3xl bg-paper p-5 sm:p-6">
        <p className="text-xs font-bold tracking-wide text-clay uppercase">{def.label}</p>
        <p className="display mt-1 text-2xl">{def.question}</p>
        <div role="radiogroup" aria-label={def.label} className="mt-5 grid gap-2">
          {def.options.map((opt, i) => {
            const on = cur?.kind === "value" && cur.value === i;
            return (
              <button key={opt} type="button" role="radio" aria-checked={on} onClick={() => choose({ kind: "value", value: i })} className={tile(on)}>
                {opt}
              </button>
            );
          })}
          <button type="button" role="radio" aria-checked={cur?.kind === "flexible"} onClick={() => choose({ kind: "flexible" })} className={cx(tile(cur?.kind === "flexible"), cur?.kind !== "flexible" && "border-2 border-dashed border-line-2 ring-0")}>
            Flexible — I genuinely don&apos;t mind
          </button>
        </div>
        <p className="mt-4 text-xs text-ink-3">Flexible never counts as a disagreement. Skipped questions are left out of matching.</p>
      </div>
      <div className="mt-4 flex justify-between">
        <button type="button" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} className={buttonClass("ghost", "sm")}>
          <ChevronLeft aria-hidden className="size-4" /> Previous question
        </button>
        {index < DIMENSION_KEYS.length - 1 && (
          <button type="button" onClick={() => { onAnswer(k, cur ?? null); setIndex(index + 1); }} className={buttonClass("ghost", "sm")}>
            {cur ? "Next" : "Skip"} <ChevronRight aria-hidden className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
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
