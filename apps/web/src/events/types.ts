export type SeasonalEffectType = 'confetti' | 'none';

export interface AnnualDateWindow {
  /** 1-indexed calendar month in IST (1 = January, 12 = December) */
  startMonth: number;
  /** 1-indexed day of month in IST (1..31) */
  startDay: number;
  /** Number of full IST days the event stays active (e.g., 7 = 1 week inclusive) */
  durationDays: number;
}

export interface FixedDateWindow {
  /** ISO-8601 timestamp with timezone offset (e.g., '2027-10-29T00:00:00+05:30') */
  startsAt: string;
  /** Exclusive ISO-8601 end timestamp (e.g., '2027-11-05T00:00:00+05:30') */
  endsAt: string;
}

export interface SeasonalEventTheme {
  ribbonClassName: string;
  accentTextClassName: string;
  confettiColors: readonly string[];
}

export interface SeasonalEventConfig {
  id: string;
  name: string;
  /** Supports `{year}` placeholder resolved in IST */
  greeting: string;
  /** Short message displayed beside the greeting on wider screens */
  message: string;
  /** Compact fallback message for narrow mobile screens */
  mobileMessage?: string;
  effect: SeasonalEffectType;
  theme: SeasonalEventTheme;
  /** Either an annual recurring IST window or a fixed date range */
  annualWindow?: AnnualDateWindow;
  fixedWindow?: FixedDateWindow;
}

export interface ResolvedSeasonalEvent {
  id: string;
  /** Unique key per year/occurrence (e.g., 'new-year-2027') for session storage */
  instanceKey: string;
  name: string;
  greeting: string;
  message: string;
  mobileMessage: string;
  effect: SeasonalEffectType;
  theme: SeasonalEventTheme;
  /** Exclusive end timestamp in UTC epoch milliseconds (null when previewed out of window) */
  endsAtMs: number | null;
  isPreview: boolean;
}
