import type { ResolvedSeasonalEvent, SeasonalEventConfig } from './types';

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30 (India Standard Time, no DST)
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Time-sensitive seasonal celebrations for VastraDesk's public landing page.
 *
 * Add future occasions (Sankranti, Republic Day, Ugadi, Independence Day, Diwali, etc.)
 * as new entries here using either `annualWindow` (fixed-date holidays) or `fixedWindow`
 * (lunar-calendar festivals whose dates shift each year).
 *
 * Test any registered event outside its date window via `/?previewEvent=<id>`.
 */
export const SEASONAL_EVENTS: readonly SeasonalEventConfig[] = [
  {
    id: 'new-year',
    name: 'New Year Celebration',
    greeting: 'Happy New Year {year}',
    message: 'Wishing you a fresh & thriving year ahead from VastraDesk',
    mobileMessage: 'Wishing you a fresh year ahead',
    effect: 'confetti',
    annualWindow: {
      startMonth: 1,
      startDay: 1,
      durationDays: 7, // Active Jan 1 00:00 IST -> Jan 7 23:59:59 IST (auto-disappears Jan 8)
    },
    theme: {
      ribbonClassName:
        'bg-gradient-to-r from-[#161B2E] via-[#312E81] to-[#161B2E] text-white border-b border-indigo-400/20',
      accentTextClassName: 'text-amber-300',
      confettiColors: [
        '#4F46E5', // VastraDesk indigo
        '#818CF8', // Soft indigo
        '#FACC15', // VastraDesk logo gold
        '#F59E0B', // Warm amber gold
        '#10B981', // Fresh emerald
        '#F8FAFC', // Crisp white
      ],
    },
  },
];

function getIstYear(nowMs: number): number {
  return new Date(nowMs + IST_OFFSET_MS).getUTCFullYear();
}

function resolveWindowMatch(
  event: SeasonalEventConfig,
  nowMs: number,
): { year: number; endsAtMs: number } | null {
  if (event.fixedWindow) {
    const startMs = Date.parse(event.fixedWindow.startsAt);
    const endMs = Date.parse(event.fixedWindow.endsAt);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && nowMs >= startMs && nowMs < endMs) {
      return { year: getIstYear(nowMs), endsAtMs: endMs };
    }
    return null;
  }

  if (event.annualWindow) {
    const { startMonth, startDay, durationDays } = event.annualWindow;
    const istYear = getIstYear(nowMs);
    // Check both current and previous IST year so windows crossing Dec 31 -> Jan work seamlessly
    for (const candidateYear of [istYear, istYear - 1]) {
      const startMs = Date.UTC(candidateYear, startMonth - 1, startDay, 0, 0, 0) - IST_OFFSET_MS;
      const endMs = startMs + durationDays * DAY_MS;
      if (nowMs >= startMs && nowMs < endMs) {
        return { year: getIstYear(nowMs), endsAtMs: endMs };
      }
    }
  }

  return null;
}

function formatCopy(template: string, year: number): string {
  return template.replace(/\{year\}/g, String(year));
}

function buildResolvedEvent(
  event: SeasonalEventConfig,
  year: number,
  endsAtMs: number | null,
  isPreview: boolean,
): ResolvedSeasonalEvent {
  return {
    id: event.id,
    instanceKey: `${event.id}-${year}`,
    name: event.name,
    greeting: formatCopy(event.greeting, year),
    message: formatCopy(event.message, year),
    mobileMessage: formatCopy(event.mobileMessage || event.message, year),
    effect: event.effect,
    theme: event.theme,
    endsAtMs,
    isPreview,
  };
}

export function getActiveSeasonalEvent(
  now: Date = new Date(),
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): ResolvedSeasonalEvent | null {
  const nowMs = now.getTime();
  const istYear = getIstYear(nowMs);

  // Safe query-param preview override (`?previewEvent=new-year`) for testing any time of year
  if (search) {
    try {
      const previewId = new URLSearchParams(search).get('previewEvent')?.trim().toLowerCase();
      if (previewId) {
        const previewTarget = SEASONAL_EVENTS.find((ev) => ev.id.toLowerCase() === previewId);
        if (previewTarget) {
          return buildResolvedEvent(previewTarget, istYear, null, true);
        }
      }
    } catch {
      // ignore malformed query strings
    }
  }

  for (const event of SEASONAL_EVENTS) {
    const match = resolveWindowMatch(event, nowMs);
    if (match) {
      return buildResolvedEvent(event, match.year, match.endsAtMs, false);
    }
  }

  return null;
}
