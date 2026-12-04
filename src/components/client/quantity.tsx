"use client";

import { useOptimistic, useTransition, useState } from "react";
import { Minus, Plus, ShoppingBasket } from "lucide-react";
import { setBasketItemAction } from "@/app/actions";
import { buttonClass } from "@/components/ui";

export function QuantityControl({ productId, name, quantity, max = 5 }: { productId: string; name: string; quantity: number; max?: number }) {
  const [q, setQ] = useOptimistic(quantity);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const update = (n: number) =>
    start(async () => {
      setErr(null);
      setQ(n);
      const r = await setBasketItemAction(productId, n);
      if (r?.error) setErr(r.error);
    });
  if (q === 0) {
    return (
      <div>
        <button type="button" disabled={pending} onClick={() => update(1)} className={buttonClass("secondary", "sm")}>
          <ShoppingBasket aria-hidden className="size-4" /> Add to basket
        </button>
        {err && <p role="alert" className="mt-1 text-xs text-danger">{err}</p>}
      </div>
    );
  }
  return (
    <div>
      <div className="inline-flex items-center rounded-full bg-card ring-1 ring-line-2" role="group" aria-label={`Quantity of ${name}`}>
        <button type="button" disabled={pending} onClick={() => update(q - 1)} className="flex size-8 items-center justify-center rounded-full hover:bg-paper-2" aria-label={`Remove one ${name}`}>
          <Minus aria-hidden className="size-4" />
        </button>
        <span className="w-7 text-center text-sm font-semibold tabular-nums" aria-live="polite">
          {q}
        </span>
        <button type="button" disabled={pending || q >= max} onClick={() => update(q + 1)} className="flex size-8 items-center justify-center rounded-full hover:bg-paper-2 disabled:opacity-40" aria-label={`Add one ${name}`}>
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-danger">{err}</p>}
    </div>
  );
}
