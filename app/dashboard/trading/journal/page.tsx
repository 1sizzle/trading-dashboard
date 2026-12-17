import Link from "next/link";
import { db } from "@/lib/core/db";
import { JournalStats } from "@/components/trading/JournalStats";
import { JournalTable } from "@/components/trading/JournalTable";
import { JournalCalendar, type CalendarTrade } from "@/components/trading/JournalCalendar";
import { getNewYorkDateValue, getNewYorkDayRangeUtc, getTodayNewYorkDateValue } from "@/lib/trading/calc";
import { MissedSetupForm } from "@/components/trading/MissedSetupForm";
import { MissedSetupTable } from "@/components/trading/MissedSetupTable";
import { computeJournalStats } from "@/lib/trading/journal-stats";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/Field";

export const dynamic = "force-dynamic";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parseMonth(value: string | undefined): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) return { year: Number(match[1]), month: Number(match[2]) };
  const [year, month] = getTodayNewYorkDateValue().split("-").map(Number);
  return { year, month };
}

const monthValue = (m: { year: number; month: number }) => `${m.year}-${String(m.month).padStart(2, "0")}`;
const shiftMonth = (m: { year: number; month: number }, delta: number) => {
  const i = m.year * 12 + (m.month - 1) + delta;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
};
const nyTime = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }).format(d);

async function calendarDays(m: { year: number; month: number }) {
  const start = getNewYorkDayRangeUtc(`${monthValue(m)}-01`).start;
  const end = getNewYorkDayRangeUtc(`${monthValue(shiftMonth(m, 1))}-01`).start;
  const trades = await db.trade.findMany({
    where: { entryTime: { gte: start, lt: end } },
    orderBy: { entryTime: "asc" },
    include: { account: { select: { name: true } }, screenshots: { select: { id: true }, orderBy: { createdAt: "asc" } } },
  });
  const days: Record<string, CalendarTrade[]> = {};
  for (const t of trades) {
    (days[getNewYorkDateValue(t.entryTime)] ??= []).push({
      id: t.id,
      time: nyTime(t.entryTime),
      symbol: t.symbol,
      direction: t.direction,
      account: t.account?.name ?? t.accountName,
      outcome: t.outcome,
      pnl: Number(t.pnl),
      shots: t.screenshots.map((s) => `/api/screenshots/${s.id}`),
    });
  }
  return days;
}

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    imported?: string;
    skipped?: string;
    unknownSymbols?: string;
    parseErrors?: string;
    importError?: string;
    importErrorMessage?: string;
    screenshotsSkipped?: string;
    month?: string;
  }>;
}) {
  const params = await searchParams;
  const tab: "trades" | "calendar" | "potential" =
    params.tab === "potential" ? "potential" : params.tab === "calendar" ? "calendar" : "trades";
  const calMonth = parseMonth(params.month);
  const days = tab === "calendar" ? await calendarDays(calMonth) : {};
  const monthPnl = Object.values(days).flat().reduce((sum, t) => sum + t.pnl, 0);

  const [trades, missedSetups] = await Promise.all([
    tab === "trades"
      ? db.trade.findMany({
          orderBy: { entryTime: "desc" },
          include: { tags: { include: { tag: true } }, account: { select: { name: true } } },
        })
      : Promise.resolve([]),
    tab === "potential" ? db.missedSetup.findMany({ orderBy: { seenAt: "desc" } }) : Promise.resolve([]),
  ]);

  const stats = computeJournalStats(
    trades.map((trade) => ({
      outcome: trade.outcome,
      rMultiple: trade.rMultiple !== null ? Number(trade.rMultiple) : null,
    })),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Journal</h1>
          <p className="mt-1 text-neutral-400">Every trade, every confluence, in one place.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/dashboard/trading/journal/import" className={secondaryButtonClass}>
            Import trades
          </Link>
          <Link href="/dashboard/trading/journal/new" className={primaryButtonClass}>
            + Add Trade
          </Link>
        </div>
      </div>

      {params.imported !== undefined && (
        <div className="rounded-lg border border-emerald-800 bg-emerald-950/40 px-4 py-2 text-sm text-emerald-300">
          Imported {params.imported} trade{params.imported === "1" ? "" : "s"}
          {params.skipped && Number(params.skipped) > 0
            ? `, skipped ${params.skipped} already-imported duplicate${params.skipped === "1" ? "" : "s"}`
            : ""}
          .{" "}
          {params.unknownSymbols && (
            <>
              Unrecognized symbol(s) used $1/point: {params.unknownSymbols}. Add them to{" "}
              <code>lib/trading/contracts.ts</code> if correct.{" "}
            </>
          )}
          {params.parseErrors && <>{params.parseErrors} row(s) couldn&apos;t be parsed and were skipped.</>}
        </div>
      )}

      {params.importError === "no_file" && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-2 text-sm text-red-300">
          Please choose a CSV file to import.
        </div>
      )}

      {params.importError === "bad_format" && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-2 text-sm text-red-300">
          {params.importErrorMessage ?? "Couldn't parse that file."}
        </div>
      )}

      {params.screenshotsSkipped && (
        <div className="rounded-lg border border-amber-800 bg-amber-950/40 px-4 py-2 text-sm text-amber-300">
          {params.screenshotsSkipped} screenshot{params.screenshotsSkipped === "1" ? "" : "s"}{" "}
          skipped — not an image, or over the 8MB limit.
        </div>
      )}

      <div className="flex gap-2 border-b border-neutral-800">
        <Link
          href="/dashboard/trading/journal"
          className={`px-4 py-2 text-sm font-medium ${
            tab === "trades"
              ? "border-b-2 border-violet-500 text-neutral-50"
              : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          Trades
        </Link>
        <Link
          href="/dashboard/trading/journal?tab=calendar"
          className={`px-4 py-2 text-sm font-medium ${
            tab === "calendar"
              ? "border-b-2 border-violet-500 text-neutral-50"
              : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          Calendar
        </Link>
        <Link
          href="/dashboard/trading/journal?tab=potential"
          className={`px-4 py-2 text-sm font-medium ${
            tab === "potential"
              ? "border-b-2 border-violet-500 text-neutral-50"
              : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          Potential setups
        </Link>
      </div>

      {tab === "trades" && (
        <>
          <JournalStats stats={stats} />
          <JournalTable trades={trades} />
        </>
      )}

      {tab === "calendar" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/dashboard/trading/journal?tab=calendar&month=${monthValue(shiftMonth(calMonth, -1))}`} className={secondaryButtonClass}>
              ← Prev
            </Link>
            <span className="min-w-36 text-center text-lg">
              {MONTH_NAMES[calMonth.month - 1]} {calMonth.year}
            </span>
            <Link href={`/dashboard/trading/journal?tab=calendar&month=${monthValue(shiftMonth(calMonth, 1))}`} className={secondaryButtonClass}>
              Next →
            </Link>
            <span className={`ml-auto font-mono text-lg font-semibold ${monthPnl > 0 ? "text-emerald-400" : monthPnl < 0 ? "text-red-400" : "text-neutral-400"}`}>
              Month {monthPnl >= 0 ? "+" : "-"}${Math.abs(monthPnl).toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
          <JournalCalendar year={calMonth.year} month={calMonth.month} days={days} today={getTodayNewYorkDateValue()} />
          <p className="text-xs text-neutral-500">
            Days are New York dates. Click a day&apos;s P&amp;L for its trades, or the picture to enlarge it.
          </p>
        </div>
      )}

      {tab === "potential" && (
        <div className="space-y-4">
          <MissedSetupForm />
          <MissedSetupTable missedSetups={missedSetups} />
        </div>
      )}
    </div>
  );
}
