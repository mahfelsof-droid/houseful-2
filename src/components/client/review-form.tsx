"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { ActionForm, SubmitButton } from "./action-form";
import type { ActionState } from "@/app/actions";
import { cx } from "@/lib/format";

function StarPicker({ name, label, initial = 0, size = 28 }: { name: string; label: string; initial?: number; size?: number }) {
  const [value, setValue] = useState(initial);
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div>
      <p className="mb-1 text-sm font-bold" id={`${name}-label`}>
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={`${name}-label`} className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${i} star${i === 1 ? "" : "s"}`}
            onClick={() => setValue(i)}
            onMouseEnter={() => setHover(i)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowUp") setValue(Math.min(5, (value || 0) + 1));
              if (e.key === "ArrowLeft" || e.key === "ArrowDown") setValue(Math.max(1, (value || 2) - 1));
            }}
            className="rounded-md p-0.5"
          >
            <Star style={{ width: size, height: size }} className={i <= shown ? "text-[#f5a524]" : "text-line-2"} fill="currentColor" strokeWidth={0} />
          </button>
        ))}
      </div>
      <input type="hidden" name={name} value={value || ""} />
    </div>
  );
}

export function ReviewForm({
  action,
  kind,
  tags = [],
  initial,
  subjectName,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  kind: "person" | "space";
  tags?: readonly string[];
  initial?: { rating: number; body: string; tags: string[]; aspects: { household: number; condition: number; value: number } | null } | null;
  subjectName: string;
}) {
  const [chosen, setChosen] = useState<string[]>(initial?.tags ?? []);
  return (
    <ActionForm action={action} className="space-y-4" successToast={initial ? "Review updated" : "Thanks — your review is published"}>
      <StarPicker name="rating" label="Overall" initial={initial?.rating} />
      {kind === "space" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StarPicker name="household" label="Household" initial={initial?.aspects?.household} size={20} />
          <StarPicker name="condition" label="Condition" initial={initial?.aspects?.condition} size={20} />
          <StarPicker name="value" label="Value for money" initial={initial?.aspects?.value} size={20} />
        </div>
      )}
      {kind === "person" && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">What stood out? (up to 4)</legend>
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => {
              const on = chosen.includes(t);
              return (
                <label key={t} className={cx("cursor-pointer rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-inset has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-clay", on ? "bg-ink text-white ring-ink" : "bg-card ring-line-2 hover:ring-ink-3")}>
                  <input
                    type="checkbox"
                    name="tags"
                    value={t}
                    checked={on}
                    className="sr-only"
                    onChange={() => setChosen((c) => (on ? c.filter((x) => x !== t) : c.length < 4 ? [...c, t] : c))}
                  />
                  {t}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <div>
        <label htmlFor={`review-body-${kind}`} className="field-label">
          Your review of {subjectName}
        </label>
        <textarea id={`review-body-${kind}`} name="body" rows={4} minLength={20} maxLength={800} required defaultValue={initial?.body} className="field resize-y" placeholder={kind === "person" ? "What was it like living together?" : "What's it like living here?"} />
      </div>
      <SubmitButton>{initial ? "Update review" : "Publish review"}</SubmitButton>
    </ActionForm>
  );
}
