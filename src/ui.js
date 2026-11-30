// Every message the bot sends lives here. Minimal, monospace bars, one strong line.
import { esc, btn } from './tg.js';
import { fmtDur } from './time.js';

// ── primitives ──────────────────────────────────────────────────────────────

export function bar(pct, width = 14) {
  const filled = Math.min(width, Math.max(0, Math.round((pct / 100) * width)));
  return '▰'.repeat(filled) + '▱'.repeat(width - filled);
}

const n = (x) => Number(x).toLocaleString('en-US');
const tgTime = (ms, format, fallback) =>
  `<tg-time unix="${Math.floor(ms / 1000)}"${format ? ` format="${format}"` : ''}>${esc(fallback)}</tg-time>`;
const quote = (line) => `<blockquote>${esc(line)}</blockquote>`;

export const liveStreak = (u, today, yesterday) =>
  u.last_done === today || u.last_done === yesterday ? u.streak : 0;

// ── kickers: one rotating line of hard math ─────────────────────────────────

const KICK_EN = [
  (s) => `${s.weekends} weekends left. That's all of them.`,
  (s) => `${s.daysLeft} more sunrises in ${s.year}. Count them.`,
  (s) => `${n(s.hoursLeft)} hours. Spend them like money.`,
  (s) => `${s.mondays} Mondays left to "start fresh".`,
  (s) => `${s.weeksLeft} weeks. Not months. Weeks.`,
  (s) => `Every 1% of the year is ~${(s.daysInYear / 100).toFixed(1)} days. Another one just left.`,
];
const KICK_HI = [
  (s) => `Sirf ${s.weekends} weekends bache hain. Bas.`,
  (s) => `${s.daysLeft} din. Utne hi mauke.`,
  (s) => `${n(s.hoursLeft)} ghante bache hain. Paise ki tarah kharch kar.`,
  (s) => `"Kal se pakka" — ye sirf ${s.mondays} baar aur bol paayega.`,
  (s) => `${s.weeksLeft} hafte. Mahine nahi, hafte.`,
  (s) => `Saal ka ${Math.floor(s.pct)}% nikal gaya. Tu kitna aage badha?`,
];
export const kicker = (s, lang, salt = 0) => {
  const list = lang === 'hi' ? KICK_HI : KICK_EN;
  return list[(s.doy + salt) % list.length](s);
};

// ── the main card ───────────────────────────────────────────────────────────

const PROMPT = {
  morning: { en: "What's the one thing you'll finish today?", hi: 'Aaj ka ek kaam kya hai jo khatam karega?' },
  evening: { en: 'Did you ship something today?', hi: 'Aaj kuch ship kiya ya bas din nikal gaya?' },
};

/**
 * @param s     snapshot()
 * @param line  AI / fallback line
 * @param o     { slot: 'morning'|'evening'|'now', lang }
 */
export function progressCard(s, line, { slot = 'now', lang = 'en' } = {}) {
  const ask = PROMPT[slot]?.[lang];
  return [
    `<b>${s.year}</b>  ·  <b>${s.pct.toFixed(2)}%</b> gone`,
    `<code>${bar(s.pct)}</code>`,
    '',
    `<b>${s.daysLeft}</b> days  ·  <b>${s.weekends}</b> weekends  ·  <b>${n(s.hoursLeft)}</b> hours`,
    `<i>${esc(kicker(s, lang, slot === 'evening' ? 3 : 0))}</i>`,
    '',
    `today  <code>${bar(s.dayPct, 10)}</code>  <b>${fmtDur(s.dayLeftMs)}</b> left`,
    '',
    quote(line),
    ask ? `\n<b>${esc(ask)}</b>` : null,
    '',
    `<code>day ${s.doy}/${s.daysInYear}</code>  ·  year ends ${tgTime(s.yearEnd, 'r', '31 Dec, midnight')}`,
  ].filter((l) => l !== null).join('\n');
}

export function progressKeyboard(slot = 'now', doneToday = false, streak = 0) {
  const done = doneToday
    ? btn(`🔥 ${streak}-day streak`, 'streak')
    : null;
  if (slot === 'evening') {
    return [
      doneToday ? [done] : [btn('✓ Shipped today', 'done', 'success'), btn('✗ Not yet', 'notyet', 'danger')],
      [btn('⚡ Focus 25m', 'f:25', 'primary'), btn('↻ Refresh', 'ref')],
    ];
  }
  return [
    [btn('⚡ Focus 25m', 'f:25', 'success'), doneToday ? done : btn('✓ Done today', 'done', 'primary')],
    [btn('↻ Refresh', 'ref'), btn('✦ New line', 'q')],
  ];
}

// ── onboarding ──────────────────────────────────────────────────────────────

export function welcome(s, firstName, tz, settings) {
  const name = firstName ? `, ${esc(firstName)}` : '';
  return [
    `<b>Hey${name}. I'm Ora.</b>`,
    `<i>Time is the one thing you can't earn back.</i>`,
    '',
    `${s.year} is already <b>${s.pct.toFixed(2)}%</b> gone.`,
    `<code>${bar(s.pct)}</code>`,
    `<b>${s.daysLeft}</b> days and <b>${s.weekends}</b> weekends left.`,
    '',
    `Every day at <b>${pad(settings.morning_hour)}:00</b> and <b>${pad(settings.evening_hour)}:00</b> (your time) I'll show you what's left — and push you to use it.`,
    '',
    `<blockquote expandable><b>Commands</b>
/now — where the year stands
/focus 25 — start a focus sprint
/stats — your streak &amp; focus time
/quote — one line to get you moving
/timezone — set your clock
/stop — pause the updates</blockquote>`,
    '',
    `Your clock: <code>${esc(tz)}</code> — wrong? Pick yours 👇`,
  ].join('\n');
}

const pad = (h) => String(h).padStart(2, '0');

export const TZ_CHOICES = [
  ['🇮🇳 India', 'Asia/Kolkata'], ['🇦🇪 Dubai', 'Asia/Dubai'], ['🇬🇧 London', 'Europe/London'],
  ['🇩🇪 Berlin', 'Europe/Berlin'], ['🇺🇸 New York', 'America/New_York'], ['🇺🇸 LA', 'America/Los_Angeles'],
  ['🇸🇬 Singapore', 'Asia/Singapore'], ['🇦🇺 Sydney', 'Australia/Sydney'], ['🌐 UTC', 'UTC'],
];

export function tzKeyboard(current) {
  const rows = [];
  for (let i = 0; i < TZ_CHOICES.length; i += 3) {
    rows.push(TZ_CHOICES.slice(i, i + 3).map(([label, tz]) =>
      btn(tz === current ? `● ${label}` : label, `tz:${tz}`, tz === current ? 'primary' : undefined)));
  }
  return rows;
}

export function tzMessage(tz, localTime) {
  return [
    `<b>Your clock</b>  <code>${esc(tz)}</code>`,
    `Local time: <b>${esc(localTime)}</b>`,
    '',
    'Pick one below, or send any IANA zone:',
    '<code>/timezone Asia/Kathmandu</code>',
  ].join('\n');
}

// ── focus sprints ───────────────────────────────────────────────────────────

const SPRINT_TIPS = [
  'One task. Phone face down.',
  'Close every tab you don\'t need.',
  'Ek kaam. Baaki sab baad mein.',
  'Don\'t check. Don\'t switch. Just do.',
  'Notifications off. Dimaag on.',
];

export function sprintCard(sp, now = Date.now()) {
  const total = sp.ends - sp.started;
  const pct = Math.min(100, ((now - sp.started) / total) * 100);
  const isBreak = sp.kind === 'break';
  return [
    `<b>${isBreak ? 'Break' : 'Focus'}</b>  ·  ${sp.minutes} min`,
    `<code>${bar(pct)}</code>`,
    `ends ${tgTime(sp.ends, 't', 'soon')}  ·  ${tgTime(sp.ends, 'r', `in ${Math.ceil((sp.ends - now) / 60000)} min`)}`,
    '',
    `<i>${esc(isBreak ? 'Stand up. Water. Breathe. Back soon.' : SPRINT_TIPS[sp.started % SPRINT_TIPS.length])}</i>`,
  ].join('\n');
}

export const sprintKeyboard = (sp) => sp.kind === 'break'
  ? [[btn('⚡ Skip break, focus 25m', 'f:25', 'success')]]
  : [[btn('✓ Done early', 'sp:done', 'success'), btn('✕ Give up', 'sp:quit', 'danger')]];

export function sprintClosed(sp, state, minutes) {
  const label = sp.kind === 'break' ? 'Break' : 'Focus';
  const tail = state === 'done' ? `✓ ${minutes} min, done` : state === 'quit' ? `✕ abandoned at ${minutes} min` : '✓ over';
  return `<b>${label}</b>  ·  ${sp.minutes} min\n<code>${bar(state === 'quit' ? (minutes / sp.minutes) * 100 : 100)}</code>\n<i>${tail}</i>`;
}

export function sprintReward(minutes, u, s) {
  return [
    `<b>+${minutes} min</b> of real work.`,
    '',
    `<pre>today    ${fmtDur(u.focus_today * 60_000)}
all time ${fmtDur(u.focus_min * 60_000)}
streak   ${u.streak} day${u.streak === 1 ? '' : 's'}</pre>`,
    `<i>${esc(s.daysLeft)} days left this year. Go again?</i>`,
  ].join('\n');
}

export const rewardKeyboard = [[btn('⚡ Again 25m', 'f:25', 'success'), btn('☕ Break 5m', 'b:5', 'primary')]];

// ── stats ───────────────────────────────────────────────────────────────────

export function statsCard(u, s, streak) {
  const days = Math.max(1, Math.round((s.now - u.created_at) / 86_400_000));
  return [
    `<b>You, in ${s.year}</b>`,
    `<pre>streak   ${streak} day${streak === 1 ? '' : 's'}  (best ${u.best_streak})
sprints  ${u.sprints}
focus    ${fmtDur(u.focus_min * 60_000)}
today    ${fmtDur((u.focus_day === s.date ? u.focus_today : 0) * 60_000)}
with me  ${days} day${days === 1 ? '' : 's'}</pre>`,
    streak
      ? `<i>Don't break the chain. ${fmtDur(s.dayLeftMs)} left today.</i>`
      : `<i>Streak is 0. One sprint fixes that.</i>`,
  ].join('\n');
}

export function notYet(s, lang = 'hi') {
  return lang === 'en'
    ? [
      `<b>Still ${fmtDur(s.dayLeftMs)} left today.</b>`,
      `<code>${bar(s.dayPct, 10)}</code>  today`,
      '',
      '<i>25 minutes is enough to start. Don’t be perfect — be started.</i>',
    ].join('\n')
    : [
      `<b>Abhi bhi ${fmtDur(s.dayLeftMs)} bache hain.</b>`,
      `<code>${bar(s.dayPct, 10)}</code>  today`,
      '',
      '<i>25 minute kaafi hain shuru karne ke liye. Perfect mat ban — shuru kar.</i>',
    ].join('\n');
}

export const HELP = `<b>Commands</b>
/now — where the year stands
/focus 25 — start a focus sprint (1–180 min)
/stats — your streak &amp; focus time
/quote — one line to get you moving
/timezone — set your clock
/stop — pause updates  ·  /start — resume
/id — your chat id`;

export const helpKeyboard = [[btn('⏳ Now', 'ref', 'primary'), btn('⚡ Focus 25m', 'f:25', 'success')]];
