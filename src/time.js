// Time math for any IANA timezone, without libraries.

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY = 86_400_000;
const fmtCache = new Map();

function dtf(tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** Wall-clock parts of an instant in a timezone. */
export function parts(ms, tz) {
  const o = {};
  for (const p of dtf(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WD.indexOf(o.weekday) };
}

/** Returns the canonical tz name, or null if invalid. Case-insensitive. */
let zoneList;
export function canonicalTz(input) {
  const tz = String(input || '').trim();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    return null;
  }
  // Keep the modern name the user typed (ICU may "canonicalize" to legacy ones like Asia/Calcutta),
  // but fix its casing.
  zoneList ??= (Intl.supportedValuesOf?.('timeZone') ?? []).concat('UTC', 'Asia/Kolkata', 'Europe/Kyiv', 'Asia/Kathmandu');
  const lower = tz.toLowerCase();
  return zoneList.find((z) => z.toLowerCase() === lower)
    ?? tz.split('/').map((p) => p.replace(/(^|[_-])([a-z])/g, (_, s, c) => s + c.toUpperCase())).join('/');
}

function offset(ms, tz) {
  const p = parts(ms, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** Instant (ms) of a local wall-clock time in tz. Handles overflow (d=32 etc). */
export function zoned(y, m, d, tz, h = 0, mi = 0) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const first = guess - offset(guess, tz);
  return guess - offset(first, tz);
}

/** 'YYYY-MM-DD' of the local date, optionally shifted by whole days. */
export function localDate(ms, tz, shiftDays = 0) {
  const p = parts(ms, tz);
  return new Date(Date.UTC(p.y, p.m - 1, p.d + shiftDays)).toISOString().slice(0, 10);
}

/** Everything the UI needs about "where are we in the year" for this user. */
export function snapshot(ms, tz) {
  const p = parts(ms, tz);
  const year = p.y;
  const yStart = zoned(year, 1, 1, tz);
  const yEnd = zoned(year + 1, 1, 1, tz);
  const dStart = zoned(p.y, p.m, p.d, tz);
  const dEnd = zoned(p.y, p.m, p.d + 1, tz);

  const daysInYear = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY);
  const doy = Math.round((Date.UTC(year, p.m - 1, p.d) - Date.UTC(year, 0, 1)) / DAY) + 1;
  const daysLeft = daysInYear - doy; // full days after today

  // Weekends = Saturdays still ahead (today counts if it's Saturday). Mondays strictly ahead.
  let weekends = 0, mondays = 0;
  for (let n = doy; n <= daysInYear; n++) {
    const wd = new Date(Date.UTC(year, 0, n)).getUTCDay();
    if (wd === 6) weekends++;
    if (wd === 1 && n > doy) mondays++;
  }

  const left = Math.max(0, yEnd - ms);
  return {
    year, tz, now: ms, hour: p.h, minute: p.mi, weekday: WD[p.wd], month: p.m,
    pct: Math.min(100, Math.max(0, ((ms - yStart) / (yEnd - yStart)) * 100)),
    yearEnd: yEnd,
    doy, daysInYear, daysLeft, weekends, mondays,
    weeksLeft: Math.floor(daysLeft / 7),
    hoursLeft: Math.floor(left / 3_600_000),
    dayPct: ((ms - dStart) / (dEnd - dStart)) * 100,
    dayLeftMs: dEnd - ms,
    date: localDate(ms, tz),
  };
}

export function fmtDur(ms) {
  const t = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(t / 60), m = t % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}
