"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";

type Toast = { id: number; message: string };

/** Fire a toast from any client component. */
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("houseful:toast", { detail: message }));
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t.slice(-2), { id, message: (e as CustomEvent<string>).detail }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
    };
    window.addEventListener("houseful:toast", on);
    return () => window.removeEventListener("houseful:toast", on);
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
      {toasts.map((t) => (
        <p key={t.id} className="animate-rise flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-bold text-white shadow-[var(--shadow-lift)]">
          <CheckCircle2 aria-hidden className="size-4 text-[#7CE0B8]" />
          {t.message}
        </p>
      ))}
    </div>
  );
}
