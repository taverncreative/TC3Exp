/**
 * TC3 — Print Cutoff Calculator
 *
 * Calculates the next working-day cutoff at 09:30 UK time (Europe/London).
 *
 * Rules:
 * - If now is before today's 09:30 UK and today is a weekday → today 09:30
 * - If now is after today's 09:30 UK or today is a weekend → next weekday 09:30
 * - No bank holidays in V1 — weekdays only
 */

const CUTOFF_HOUR = 9;
const CUTOFF_MINUTE = 30;
const TZ = 'Europe/London';

/**
 * Returns the next print cutoff as an ISO string.
 */
export function calculatePrintCutoff(now: Date = new Date()): string {
  // Get current UK day-of-week and hour/minute
  const ukParts = getUKParts(now);

  // Is right now before today's 09:30 on a weekday?
  const isBeforeCutoffToday =
    ukParts.weekday >= 1 &&
    ukParts.weekday <= 5 &&
    (ukParts.hour < CUTOFF_HOUR ||
      (ukParts.hour === CUTOFF_HOUR && ukParts.minute < CUTOFF_MINUTE));

  if (isBeforeCutoffToday) {
    // Cutoff is today at 09:30 UK
    return buildUKTimestamp(ukParts.year, ukParts.month, ukParts.day, CUTOFF_HOUR, CUTOFF_MINUTE);
  }

  // Otherwise advance to next weekday
  let d = ukParts.day + 1;
  let m = ukParts.month;
  let y = ukParts.year;
  let wd = (ukParts.weekday + 1) % 7;

  // Advance past weekends (and handle month/year rollover)
  for (let i = 0; i < 7; i++) {
    if (wd >= 1 && wd <= 5) break;
    d++;
    wd = (wd + 1) % 7;
  }

  // Handle month overflow by using Date arithmetic
  const probe = new Date(y, m - 1, d);
  y = probe.getFullYear();
  m = probe.getMonth() + 1;
  d = probe.getDate();

  return buildUKTimestamp(y, m, d, CUTOFF_HOUR, CUTOFF_MINUTE);
}

/**
 * Checks whether an order is locked (past its cutoff).
 * Null cutoff = always editable (backwards compat).
 */
export function isOrderLocked(printCutoffAt: string | null): boolean {
  if (!printCutoffAt) return false;
  return new Date() >= new Date(printCutoffAt);
}

/**
 * Returns a human-readable cutoff string for display.
 */
export function formatCutoff(printCutoffAt: string): string {
  const d = new Date(printCutoffAt);
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TZ,
  });
}

// =============================================================================
// HELPERS
// =============================================================================

interface UKParts {
  year: number;
  month: number; // 1-based
  day: number;
  weekday: number; // 0=Sun, 1=Mon...6=Sat
  hour: number;
  minute: number;
}

function getUKParts(date: Date): UKParts {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = Object.fromEntries(
    fmt.formatToParts(date).map((p) => [p.type, p.value])
  );

  const weekdayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };

  return {
    year: parseInt(parts.year),
    month: parseInt(parts.month),
    day: parseInt(parts.day),
    weekday: weekdayMap[parts.weekday] ?? 0,
    hour: parseInt(parts.hour),
    minute: parseInt(parts.minute),
  };
}

/**
 * Builds an ISO timestamp for a specific UK date/time.
 * Uses a probe approach to determine the UTC offset.
 */
function buildUKTimestamp(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): string {
  // Create a UTC guess
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));

  // Check what UK hour that UTC instant corresponds to
  const ukPartsAtGuess = getUKParts(utcGuess);
  const hourDiff = ukPartsAtGuess.hour - utcGuess.getUTCHours();

  // Adjust: if UK is ahead of UTC (BST), subtract the offset
  const corrected = new Date(
    Date.UTC(year, month - 1, day, hour - hourDiff, minute, 0)
  );

  return corrected.toISOString();
}
