"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X, Grid2x2 } from "lucide-react";
import type { Photo } from "@/server/db/schema";
import { cx } from "@/lib/format";

/** Photo mosaic (desktop), swipe carousel (mobile) and full-screen viewer. */
export function Gallery({ photos, title }: { photos: Photo[]; title: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [slide, setSlide] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  const show = (i: number) => {
    setIndex(i);
    setOpen(true);
  };
  const go = useCallback((d: number) => setIndex((i) => (i + d + photos.length) % photos.length), [photos.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  if (photos.length === 0) return null;
  const current = photos[index];

  return (
    <>
      {/* Mobile: swipe carousel */}
      <div className="relative -mx-4 sm:hidden">
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            setSlide(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {photos.map((p, i) => (
            <button key={p.src} type="button" onClick={() => show(i)} className="relative aspect-[4/3] w-full shrink-0 snap-center" aria-label={`Open photo ${i + 1} of ${photos.length}: ${p.caption ?? p.alt}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={p.alt} className="size-full object-cover" loading={i === 0 ? "eager" : "lazy"} />
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-ink/75 px-2.5 py-1 text-xs font-bold text-white tabular-nums">
          {slide + 1} / {photos.length}
        </span>
      </div>

      {/* Desktop: mosaic */}
      <div className="relative hidden h-[440px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-3xl sm:grid lg:h-[480px]">
        {photos.slice(0, 5).map((p, i) => (
          <button
            key={p.src}
            type="button"
            onClick={() => show(i)}
            className={cx("group relative overflow-hidden bg-paper-2", i === 0 && "col-span-2 row-span-2")}
            aria-label={`Open photo ${i + 1} of ${photos.length}: ${p.caption ?? p.alt}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={p.alt} className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading={i === 0 ? "eager" : "lazy"} />
            <span className="absolute inset-0 bg-ink/0 transition-colors group-hover:bg-ink/10" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => show(0)}
          className="absolute right-4 bottom-4 inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-bold shadow-[var(--shadow-lift)] hover:bg-paper"
        >
          <Grid2x2 aria-hidden className="size-4" /> Show all {photos.length} photos
        </button>
      </div>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/90" />
          <Dialog.Content className="fixed inset-0 z-50 flex flex-col text-white outline-none" aria-describedby={undefined}>
            <div className="flex items-center justify-between px-4 py-3 sm:px-6">
              <Dialog.Title className="text-sm font-bold">
                {title} · <span className="tabular-nums">{index + 1} / {photos.length}</span>
              </Dialog.Title>
              <Dialog.Close className="rounded-full p-2 hover:bg-white/10" aria-label="Close photos">
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.src} alt={current.alt} className="max-h-full max-w-full rounded-lg object-contain" />
              <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 rounded-full bg-white/10 p-3 hover:bg-white/20 sm:left-4">
                <ChevronLeft className="size-5" />
              </button>
              <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 rounded-full bg-white/10 p-3 hover:bg-white/20 sm:right-4">
                <ChevronRight className="size-5" />
              </button>
            </div>
            <div className="px-4 py-4 text-center sm:px-6">
              <p className="text-sm font-bold">{current.caption ?? current.alt}</p>
              <p className="mt-1 text-xs text-white/70">
                {current.kind === "photo" ? "Example photo, not this property · " : "Illustration · "}
                {current.credit} ·{" "}
                {current.licenseUrl ? (
                  <a href={current.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    {current.license}
                  </a>
                ) : (
                  current.license
                )}
                {current.sourceUrl && (
                  <>
                    {" "}
                    ·{" "}
                    <a href={current.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      source
                    </a>
                  </>
                )}
              </p>
              <div className="mt-3 flex justify-center gap-1.5 overflow-x-auto">
                {photos.map((p, i) => (
                  <button key={p.src} type="button" onClick={() => setIndex(i)} aria-label={`Photo ${i + 1}`} aria-current={i === index} className={cx("h-12 w-16 shrink-0 overflow-hidden rounded-md ring-2", i === index ? "ring-white" : "opacity-60 ring-transparent hover:opacity-100")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src} alt="" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
