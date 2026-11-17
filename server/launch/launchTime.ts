/**
 * Reads a launch time out of a post: "launching in 10 mins", "T-30",
 * "stealth launch 18:00 UTC", "Oct 3 at 3pm EST", "tonight", "tomorrow",
 * "live now". Times are resolved against the post's own timestamp.
 */

export interface ParsedLaunchTime {
  /** Epoch ms. */
  at: number;
  /** The words the time came from. */
  text: string;
  confidence: 'exact' | 'approx';
}

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Hours to add to UTC. Daylight-saving names are listed explicitly; bare "ET"/"PT" follow US DST. */
const TZ_OFFSET: Record<string, number> = {
  utc: 0,
  gmt: 0,
  z: 0,
  est: -5,
  edt: -4,
  cst: -6,
  cdt: -5,
  mst: -7,
  mdt: -6,
  pst: -8,
  pdt: -7,
  cet: 1,
  cest: 2,
  bst: 1,
  wat: 1,
  eet: 2,
  eest: 3,
  msk: 3,
  ist: 5.5,
  sgt: 8,
  hkt: 8,
  kst: 9,
  jst: 9,
  aest: 10,
};

/** US daylight saving: second Sunday of March to first Sunday of November. */
function usDst(ms: number): boolean {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return Date.UTC(y, month, 1 + ((7 - first) % 7) + 7 * (n - 1), 7);
  };
  return ms >= nthSunday(2, 2) && ms < nthSunday(10, 1);
}

function tzOffset(name: string, at: number): number {
  const tz = name.toLowerCase();
  if (tz === 'et') return usDst(at) ? -4 : -5;
  if (tz === 'ct') return usDst(at) ? -5 : -6;
  if (tz === 'pt') return usDst(at) ? -7 : -8;
  return TZ_OFFSET[tz] ?? 0;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const TZ_RE = 'utc|gmt|est|edt|et|cst|cdt|ct|mst|mdt|pst|pdt|pt|cet|cest|bst|wat|eet|eest|msk|ist|sgt|hkt|kst|jst|aest|z';

const unitMs = (unit: string) => (/^h/i.test(unit) ? HOUR : /^d/i.test(unit) ? 24 * HOUR : MIN);

export function parseLaunchTime(text: string, postedAt: number): ParsedLaunchTime | null {
  const t = text.replace(/https?:\/\/\S+/g, ' ');

  // "live now", "just launched", "we are live"
  const live = t.match(/\b(live now|now live|just launched|we(?:'re| are) live|is live|launched now|ca is live)\b/i);

  // Countdown: "in 10 mins", "in 2h", "within 30 minutes", "launching in 1 hour"
  const rel = t.match(/\b(?:in|within)\s+(?:~|about\s+|approx\.?\s+)?(\d{1,3}(?:\.\d)?)\s*(m|mins?|minutes?|h|hrs?|hours?|d|days?)\b/i);
  if (rel) return { at: postedAt + Number(rel[1]) * unitMs(rel[2]), text: rel[0].trim(), confidence: 'exact' };

  // "T-30", "T-minus 15 min", "T-2h"
  const tminus = t.match(/\bT\s?-\s?(?:minus\s+)?(\d{1,3})\s*(m|mins?|minutes?|h|hrs?|hours?)?\b/i);
  if (tminus) return { at: postedAt + Number(tminus[1]) * unitMs(tminus[2] ?? 'm'), text: tminus[0].trim(), confidence: 'exact' };

  // Clock time with a time zone: "18:00 UTC", "6pm EST", "6:30 pm ET". Needs ":mm" or am/pm so "100 UTC" isn't a time.
  const clock = t.match(new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?\\s*\\(?\\s*(${TZ_RE})\\b`, 'i'));
  if (clock && (clock[2] || clock[3])) {
    let hour = Number(clock[1]);
    const minute = Number(clock[2] ?? 0);
    const ampm = clock[3]?.toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return null;
    const offset = tzOffset(clock[4], postedAt);

    // Optional date: "Oct 3", "3 Oct", "October 3rd"
    const date =
      t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i) ??
      t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i);
    const posted = new Date(postedAt + offset * HOUR); // the poster's local calendar day
    let year = posted.getUTCFullYear();
    let month = posted.getUTCMonth();
    let day = posted.getUTCDate();
    if (date) {
      const [m, d] = /\d/.test(date[1]) ? [date[2], date[1]] : [date[1], date[2]];
      month = MONTHS.indexOf(m.slice(0, 3).toLowerCase());
      day = Number(d);
    } else if (/\btomorrow\b/i.test(t)) {
      day += 1;
    }
    let at = Date.UTC(year, month, day, hour, minute) - offset * HOUR;
    // No date given and the time already passed: it means the next day.
    if (!date && at < postedAt - 30 * MIN) at += 24 * HOUR;
    // A date that already passed this year means next year.
    if (date && at < postedAt - 24 * HOUR) {
      year += 1;
      at = Date.UTC(year, month, day, hour, minute) - offset * HOUR;
    }
    return { at, text: clock[0].trim() + (date ? ` ${date[0]}` : ''), confidence: 'exact' };
  }

  if (live) return { at: postedAt, text: live[0], confidence: 'exact' };

  // Vague words: give an approximate time so the coin still sorts into the right window.
  if (/\btonight\b/i.test(t)) return { at: postedAt + 6 * HOUR, text: 'tonight', confidence: 'approx' };
  if (/\btomorrow\b/i.test(t)) return { at: postedAt + 24 * HOUR, text: 'tomorrow', confidence: 'approx' };
  if (/\btoday\b/i.test(t)) return { at: postedAt + 4 * HOUR, text: 'today', confidence: 'approx' };
  if (/\bunder an hour\b|\bwithin the hour\b/i.test(t)) return { at: postedAt + 45 * MIN, text: 'under an hour', confidence: 'approx' };
  if (/\b(very soon|shortly|any minute)\b/i.test(t)) return { at: postedAt + 30 * MIN, text: 'very soon', confidence: 'approx' };
  return null;
}
