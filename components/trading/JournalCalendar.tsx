"use client";

import Link from "next/link";
import { useState } from "react";
import { ScreenshotThumbs, useLightbox } from "@/components/ui/ImageLightbox";

export type CalendarTrade = {
  id: string;
  time: string; // HH:MM New York
  symbol: string | null;
  direction: "LONG" | "SHORT";
  account: string | null;
  outcome: string | null;
  pnl: number;
  shots: string[]; // image URLs
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Week"];

const money = (v: number) =>
  `${v > 0 ? "+" : v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
const tone = (v: number) => (v > 0 ? "text-emerald-400" : v < 0 ? "text-red-400" : "text-neutral-400");

function DayCell({
  day,
  trades,
  isToday,
  onOpen,
}: {
  day: number;
  trades: CalendarTrade[];
  isToday: boolean;
  onOpen: () => void;
}) {
  const shots = trades.flatMap((t) => t.shots);
  const { open, lightbox } = useLightbox(shots);
  const pnl = trades.reduce((s, t) => s + t.pnl, 0);
  const border = !trades.length
    ? "border-neutral-800 bg-neutral-900/40"
    : pnl > 0
      ? "border-emerald-500/30 bg-emerald-500/10"
      : pnl < 0
        ? "border-red-500/30 bg-red-500/10"
        : "border-neutral-700 bg-neutral-800/40";

  return (
    <div className={`flex min-h-32 flex-col rounded-lg border p-2 ${border} ${isToday ? "ring-1 ring-violet-500" : ""}`}>
      <div className="flex items-start justify-between gap-1">
        <span className="text-xs text-neutral-500">{day}</span>
        {trades.length > 0 && (
          <button type="button" onClick={onOpen} className="text-right hover:opacity-80" title="Show the day's trades">
            <span className={`block font-mono text-sm font-semibold ${tone(pnl)}`}>{money(pnl)}</span>
            <span className="block text-[11px] text-neutral-500">
              {trades.length} trade{trades.length === 1 ? "" : "s"}
            </span>
          </button>
        )}
      </div>
      {shots.length > 0 && (
        <button type="button" onClick={() => open(0)} className="relative mt-auto block cursor-zoom-in pt-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={shots[0]}
            alt=""
            loading="lazy"
            className="aspect-video w-full rounded border border-neutral-800 object-cover transition hover:border-neutral-500"
          />
          {shots.length > 1 && (
            <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 text-[11px] text-neutral-200">
              +{shots.length - 1}
            </span>
          )}
        </button>
      )}
      {trades.length > 0 && shots.length === 0 && (
        <button type="button" onClick={onOpen} className="mt-auto pt-2 text-left text-[11px] text-neutral-600 hover:text-neutral-400">
          no screenshot
        </button>
      )}
      {lightbox}
    </div>
  );
}

function DayPanel({ date, trades, onClose }: { date: string; trades: CalendarTrade[]; onClose: () => void }) {
  const pnl = trades.reduce((s, t) => s + t.pnl, 0);
  const label = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4" onClick={onClose}>
      <div
        className="my-8 w-full max-w-4xl space-y-4 rounded-xl border border-neutral-800 bg-neutral-950 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{label}</h2>
            <p className={`font-mono ${tone(pnl)}`}>
              {money(pnl)} · {trades.length} trade{trades.length === 1 ? "" : "s"}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-neutral-400 hover:text-neutral-50">
            Close
          </button>
        </div>
        {trades.map((t) => (
          <div key={t.id} className="space-y-2 rounded-lg border border-neutral-800 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <span className="text-neutral-400">{t.time} NY</span> · <span className="font-medium">{t.symbol ?? "—"}</span>{" "}
                <span className={t.direction === "LONG" ? "text-emerald-400" : "text-red-400"}>
                  {t.direction === "LONG" ? "Long" : "Short"}
                </span>
                {t.account && <span className="text-neutral-500"> · {t.account}</span>}
              </span>
              <span className="flex items-center gap-3">
                <span className={`font-mono font-medium ${tone(t.pnl)}`}>{money(t.pnl)}</span>
                <Link href={`/dashboard/trading/journal/${t.id}/edit`} className="text-neutral-400 hover:text-neutral-50">
                  Edit
                </Link>
              </span>
            </div>
            {t.shots.length > 0 ? (
              <ScreenshotThumbs srcs={t.shots} className="grid grid-cols-2 gap-2 md:grid-cols-3" />
            ) : (
              <p className="text-xs text-neutral-600">No screenshot - add one on Edit.</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Month grid (Monday first) with each day's P&L, its first screenshot and a weekly total column.
export function JournalCalendar({
  year,
  month,
  days,
  today,
}: {
  year: number;
  month: number; // 1-12
  days: Record<string, CalendarTrade[]>;
  today: string;
}) {
  const [openDate, setOpenDate] = useState<string | null>(null);
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leading = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(leading).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const dateOf = (d: number) => `${prefix}-${String(d).padStart(2, "0")}`;

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-900/30 p-3">
      <div className="grid min-w-[52rem] grid-cols-[repeat(7,minmax(0,1fr))_6rem] gap-2">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 pb-1 text-xs uppercase tracking-wider text-neutral-500">
            {d}
          </div>
        ))}
        {weeks.map((week, w) => {
          const weekTrades = week.flatMap((d) => (d ? days[dateOf(d)] ?? [] : []));
          const weekPnl = weekTrades.reduce((s, t) => s + t.pnl, 0);
          return [
            ...week.map((d, i) =>
              d === null ? (
                <div key={`b${w}-${i}`} />
              ) : (
                <DayCell
                  key={dateOf(d)}
                  day={d}
                  trades={days[dateOf(d)] ?? []}
                  isToday={dateOf(d) === today}
                  onOpen={() => setOpenDate(dateOf(d))}
                />
              ),
            ),
            <div key={`w${w}`} className="flex flex-col justify-center rounded-lg border border-neutral-800 bg-neutral-900/60 p-2 text-right">
              {weekTrades.length > 0 ? (
                <>
                  <span className={`font-mono text-sm font-semibold ${tone(weekPnl)}`}>{money(weekPnl)}</span>
                  <span className="text-[11px] text-neutral-500">{weekTrades.length} trades</span>
                </>
              ) : (
                <span className="text-xs text-neutral-600">—</span>
              )}
            </div>,
          ];
        })}
      </div>
      {openDate && <DayPanel date={openDate} trades={days[openDate] ?? []} onClose={() => setOpenDate(null)} />}
    </div>
  );
}
