"use client";

import { useEffect, useState } from "react";

// Full-screen screenshot viewer. Opens fitted to the screen; click the image (or press Z) to
// switch to full size and scroll around it. Arrow keys / buttons step through the set, Esc closes.
export function ImageLightbox({
  srcs,
  index,
  onIndexChange,
  onClose,
}: {
  srcs: string[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const [fullSize, setFullSize] = useState(false);
  const count = srcs.length;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && count > 1) onIndexChange((index + 1) % count);
      else if (e.key === "ArrowLeft" && count > 1) onIndexChange((index - 1 + count) % count);
      else if (e.key === "z" || e.key === "Z") setFullSize((v) => !v);
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [index, count, onClose, onIndexChange]);

  const button =
    "rounded-lg border border-neutral-700 bg-neutral-900/90 px-3 py-1.5 text-sm text-neutral-200 hover:bg-neutral-800";

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/95" onClick={onClose}>
      <div className="flex items-center justify-between gap-3 p-3" onClick={(e) => e.stopPropagation()}>
        <span className="text-sm text-neutral-400">
          {count > 1 ? `${index + 1} / ${count} · ` : ""}
          {fullSize ? "Full size, scroll to move around" : "Click the image to zoom"}
        </span>
        <div className="flex items-center gap-2">
          {count > 1 && (
            <>
              <button type="button" className={button} onClick={() => onIndexChange((index - 1 + count) % count)}>
                ←
              </button>
              <button type="button" className={button} onClick={() => onIndexChange((index + 1) % count)}>
                →
              </button>
            </>
          )}
          <button type="button" className={button} onClick={() => setFullSize((v) => !v)}>
            {fullSize ? "Fit to screen" : "Full size"}
          </button>
          <a href={srcs[index]} target="_blank" rel="noreferrer" className={button}>
            Open
          </a>
          <button type="button" className={button} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div
        className={`min-h-0 flex-1 ${fullSize ? "overflow-auto" : "flex items-center justify-center overflow-hidden p-3 pt-0"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={srcs[index]}
          alt=""
          onClick={(e) => {
            e.stopPropagation();
            setFullSize((v) => !v);
          }}
          className={
            fullSize
              ? "max-w-none cursor-zoom-out"
              : "max-h-full max-w-full cursor-zoom-in rounded-lg object-contain"
          }
        />
      </div>
    </div>
  );
}

// Lightbox state for a set of images: `open(i)` shows image i; render `lightbox` somewhere.
export function useLightbox(srcs: string[]) {
  const [index, setIndex] = useState<number | null>(null);
  const lightbox =
    index === null || srcs.length === 0 ? null : (
      <ImageLightbox
        key={index}
        srcs={srcs}
        index={Math.min(index, srcs.length - 1)}
        onIndexChange={setIndex}
        onClose={() => setIndex(null)}
      />
    );
  return { open: setIndex, lightbox };
}

// A grid of clickable screenshot thumbnails (usable from Server Components).
export function ScreenshotThumbs({ srcs, className }: { srcs: string[]; className?: string }) {
  const { open, lightbox } = useLightbox(srcs);
  return (
    <>
      <div className={className ?? "grid grid-cols-2 gap-3 md:grid-cols-4"}>
        {srcs.map((src, i) => (
          <button key={src} type="button" onClick={() => open(i)} className="block cursor-zoom-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              className="aspect-video w-full rounded-lg border border-neutral-800 object-cover transition hover:border-neutral-500"
            />
          </button>
        ))}
      </div>
      {lightbox}
    </>
  );
}
