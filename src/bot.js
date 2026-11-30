// User-facing update handling: commands + button presses.
import { telegram, EFFECT, esc, btn } from './tg.js';
import { snapshot, canonicalTz, parts, localDate } from './time.js';
import { aiLine } from './ai.js';
import { upsertUser, setUser, getSettings, markDone } from './db.js';
import * as ui from './ui.js';
import { isAdmin, handleAdminCommand, handleAdminCallback } from './admin.js';

const CMD = /^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i;

export async function handleUpdate(env, update) {
  const tg = telegram(env);
  if (update.message?.text) return onMessage(env, tg, update.message);
  if (update.callback_query) return onCallback(env, tg, update.callback_query);
}

// Morning card = English, evening card = Hinglish; on-demand cards mix both.
const pickLang = () => (Math.random() < 0.5 ? 'en' : 'hi');
const today = (u, now = Date.now()) => [localDate(now, u.tz), localDate(now, u.tz, -1)];

// ── messages ────────────────────────────────────────────────────────────────

async function onMessage(env, tg, msg) {
  const chatId = msg.chat.id;
  const { user, isNew } = await upsertUser(env, msg.chat, msg.from);
  if (user.blocked) return;

  const m = msg.text.trim().match(CMD);
  const cmd = m?.[1].toLowerCase();
  const arg = (m?.[2] || '').trim();
  const admin = isAdmin(env, msg.from?.id);

  if (cmd && admin && (await handleAdminCommand(env, tg, msg, cmd, arg))) return;

  switch (cmd) {
    case 'start': return start(env, tg, msg, user, isNew);
    case 'stop': {
      await setUser(env, chatId, { active: 0 });
      return tg.send(chatId,
        '<b>Paused.</b> No more scheduled updates.\n<i>The clock doesn\'t pause though.</i>',
        { keyboard: [[btn('↺ Resume', 'resume', 'success')]] });
    }
    case 'now': case 'progress': return sendNow(env, tg, user);
    case 'focus': case 'sprint': {
      const mins = arg ? parseInt(arg, 10) : 25;
      if (!Number.isFinite(mins) || mins < 1 || mins > 180) {
        return tg.send(chatId, 'Sprint length 1–180 min. Example: <code>/focus 45</code>');
      }
      tg.react(chatId, msg.message_id, '⚡');
      return startSprint(env, tg, user, mins, 'focus');
    }
    case 'break': return startSprint(env, tg, user, Math.min(60, parseInt(arg, 10) || 5), 'break');
    case 'stats': case 'me': {
      const s = snapshot(Date.now(), user.tz);
      const [t, y] = today(user);
      return tg.send(chatId, ui.statsCard(user, s, ui.liveStreak(user, t, y)),
        { keyboard: [[btn('⚡ Focus 25m', 'f:25', 'success')]] });
    }
    case 'quote': return sendQuote(env, tg, user);
    case 'timezone': case 'tz': return arg ? setTz(env, tg, user, arg) : showTz(tg, user);
    case 'id': case 'whoami':
      return tg.send(chatId, `Your chat id: <code>${chatId}</code>${admin ? '\n<i>You are an admin.</i>' : ''}`);
    case 'help': return tg.send(chatId, ui.HELP + (admin ? '\n\n<i>Admin: /admin</i>' : ''), { keyboard: ui.helpKeyboard });
    default:
      if (!cmd && /^[A-Za-z_]+\/[A-Za-z_\-+/0-9]+$/.test(msg.text.trim())) return setTz(env, tg, user, msg.text);
      return tg.send(chatId, ui.HELP, { keyboard: ui.helpKeyboard });
  }
}

async function start(env, tg, msg, user, isNew) {
  const chatId = msg.chat.id;
  if (!user.active) await setUser(env, chatId, { active: 1 });
  tg.react(chatId, msg.message_id, '🫡');
  const settings = await getSettings(env);
  const s = snapshot(Date.now(), user.tz);
  const kb = [...ui.tzKeyboard(user.tz), [btn('⏳ Show me now', 'ref', 'success')]];
  return tg.send(chatId, ui.welcome(s, msg.from?.first_name, user.tz, settings),
    { keyboard: kb, effect: isNew || !user.active ? EFFECT.fire : undefined });
}

async function sendNow(env, tg, user) {
  const s = snapshot(Date.now(), user.tz);
  tg.thinking(user.chat_id, Date.now() % 2_000_000_000 || 1);
  const line = await aiLine(env, { lang: pickLang(), s });
  const [t] = today(user);
  return tg.send(user.chat_id, ui.progressCard(s, line, { slot: 'now', lang: pickLang() }),
    { keyboard: ui.progressKeyboard('now', user.last_done === t, user.streak) });
}

async function sendQuote(env, tg, user) {
  const s = snapshot(Date.now(), user.tz);
  tg.thinking(user.chat_id, Date.now() % 2_000_000_000 || 1);
  const lang = Math.random() < 0.5 ? 'en' : 'hi';
  const line = await aiLine(env, { lang, s });
  return tg.send(user.chat_id, quoteCard(line, s), { keyboard: quoteKeyboard });
}

const quoteCard = (line, s) => `<blockquote>${esc(line)}</blockquote>\n<i>${s.pct.toFixed(2)}% of ${s.year} gone.</i>`;
const quoteKeyboard = [[btn('✦ Another', 'qn', 'primary'), btn('⚡ Focus 25m', 'f:25', 'success')]];

function showTz(tg, user) {
  const p = parts(Date.now(), user.tz);
  const time = `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
  return tg.send(user.chat_id, ui.tzMessage(user.tz, time), { keyboard: ui.tzKeyboard(user.tz) });
}

async function setTz(env, tg, user, input) {
  const tz = canonicalTz(input);
  if (!tz) {
    return tg.send(user.chat_id,
      `<b>Unknown timezone</b> <code>${esc(input.slice(0, 60))}</code>\nUse Region/City, e.g. <code>/timezone Asia/Kolkata</code>`,
      { keyboard: ui.tzKeyboard(user.tz) });
  }
  await setUser(env, user.chat_id, { tz });
  user.tz = tz;
  return showTz(tg, user);
}

// ── focus sprints ───────────────────────────────────────────────────────────

export async function startSprint(env, tg, user, minutes, kind, cbId) {
  const now = Date.now();
  const running = await env.DB.prepare('SELECT * FROM sprints WHERE chat_id = ?').bind(user.chat_id).first();
  if (running) {
    if (running.kind === 'break' && kind === 'focus') {
      await finishSprint(env, tg, running, 'over', now, { quiet: true });
    } else {
      const msg = `A ${running.kind} is already running. Finish it first.`;
      return cbId ? tg.answer(cbId, msg) : tg.send(user.chat_id, msg);
    }
  }
  const sp = { chat_id: user.chat_id, kind, minutes, started: now, ends: now + minutes * 60_000 };
  const r = await tg.send(user.chat_id, ui.sprintCard(sp, now), { keyboard: ui.sprintKeyboard(sp) });
  if (!r.ok) return;
  sp.msg_id = r.result.message_id;
  await env.DB.prepare('INSERT OR REPLACE INTO sprints (chat_id, msg_id, kind, started, ends, minutes) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(sp.chat_id, sp.msg_id, kind, sp.started, sp.ends, minutes).run();
  if (cbId) tg.answer(cbId, kind === 'focus' ? `Go. ${minutes} minutes.` : 'Breathe.');
}

/** state: 'complete' (timer ran out) | 'done' (finished early) | 'quit' | 'over' (break replaced) */
export async function finishSprint(env, tg, sp, state, now = Date.now(), { quiet = false } = {}) {
  const del = await env.DB.prepare('DELETE FROM sprints WHERE chat_id = ? AND started = ?').bind(sp.chat_id, sp.started).run();
  if (!del.meta?.changes) return; // someone else already closed it

  const elapsed = Math.min(sp.minutes, Math.max(0, Math.round((now - sp.started) / 60_000)));
  const minutes = state === 'complete' ? sp.minutes : elapsed;
  await tg.edit(sp.chat_id, sp.msg_id, ui.sprintClosed(sp, state === 'complete' ? 'done' : state, minutes), []);
  if (quiet) return;

  if (sp.kind === 'break') {
    return tg.send(sp.chat_id, '<b>Break over.</b>\n<i>Back to it — the year didn\'t take a break.</i>',
      { keyboard: [[btn('⚡ Focus 25m', 'f:25', 'success')]] });
  }
  if (state === 'quit' || minutes < 1) {
    return tg.send(sp.chat_id, `<i>Stopped at ${elapsed} min. No streak today from this one.</i>\nRestart small:`,
      { keyboard: [[btn('⚡ Just 10 min', 'f:10', 'success'), btn('⚡ 25 min', 'f:25', 'primary')]] });
  }

  const user = await env.DB.prepare('SELECT * FROM users WHERE chat_id = ?').bind(sp.chat_id).first();
  if (!user) return;
  const s = snapshot(now, user.tz);
  const focusToday = (user.focus_day === s.date ? user.focus_today : 0) + minutes;
  await setUser(env, user.chat_id, {
    sprints: user.sprints + 1, focus_min: user.focus_min + minutes, focus_today: focusToday, focus_day: s.date,
  });
  Object.assign(user, { sprints: user.sprints + 1, focus_min: user.focus_min + minutes, focus_today: focusToday });
  await markDone(env, user, s.date, localDate(now, user.tz, -1));
  return tg.send(sp.chat_id, ui.sprintReward(minutes, user, s), { keyboard: ui.rewardKeyboard, effect: EFFECT.party });
}

// ── buttons ─────────────────────────────────────────────────────────────────

function blockquoteOf(msg) {
  const e = (msg?.entities || []).find((x) => x.type === 'blockquote' || x.type === 'expandable_blockquote');
  return e ? msg.text.slice(e.offset, e.offset + e.length).trim() : null;
}

async function onCallback(env, tg, cq) {
  const data = cq.data || '';
  const msg = cq.message;
  if (!msg) return tg.answer(cq.id, 'This message is too old.');
  const chatId = msg.chat.id;

  if (data.startsWith('adm:')) {
    if (!isAdmin(env, cq.from.id)) return tg.answer(cq.id, 'Admins only.');
    return handleAdminCallback(env, tg, cq);
  }

  const { user } = await upsertUser(env, msg.chat, cq.from);
  if (user.blocked) return tg.answer(cq.id);
  const now = Date.now();
  const s = snapshot(now, user.tz);
  const [t, y] = today(user, now);
  const wasEvening = JSON.stringify(msg.reply_markup || {}).includes('"notyet"');

  if (data === 'ref' || data === 'q') {
    const isCard = /% gone/.test((msg.text || '').split('\n')[0]);
    const keep = data === 'ref' && isCard ? blockquoteOf(msg) : null;
    const line = keep || (await aiLine(env, { lang: pickLang(), s }));
    const slot = wasEvening ? 'evening' : 'now';
    await tg.edit(chatId, msg.message_id, ui.progressCard(s, line, { slot, lang: slot === 'evening' ? 'hi' : pickLang() }),
      ui.progressKeyboard(slot, user.last_done === t, user.streak));
    return tg.answer(cq.id, data === 'ref' ? `${s.pct.toFixed(4)}% gone` : 'Fresh one.');
  }

  if (data === 'qn') {
    const line = await aiLine(env, { lang: Math.random() < 0.5 ? 'en' : 'hi', s });
    await tg.edit(chatId, msg.message_id, quoteCard(line, s), quoteKeyboard);
    return tg.answer(cq.id);
  }

  if (data === 'done') {
    const r = await markDone(env, user, t, y);
    tg.react(chatId, msg.message_id, '🔥', !r.already);
    await tg.editKeyboard(chatId, msg.message_id, ui.progressKeyboard(wasEvening ? 'evening' : 'now', true, r.streak));
    return tg.answer(cq.id, r.already ? `Already logged. ${r.streak}-day streak.` : `🔥 ${r.streak}-day streak. Best: ${r.best}.`);
  }

  if (data === 'streak') {
    return tg.answer(cq.id, `${ui.liveStreak(user, t, y)}-day streak. Keep it alive tomorrow.`);
  }

  if (data === 'notyet') {
    tg.answer(cq.id, 'Honest. Now fix it.');
    return tg.send(chatId, ui.notYet(s, Math.random() < 0.5 ? 'en' : 'hi'), { keyboard: [[btn('⚡ Start 25m now', 'f:25', 'success'), btn('⚡ Just 10m', 'f:10')]] });
  }

  let m;
  if ((m = data.match(/^([fb]):(\d{1,3})$/))) {
    return startSprint(env, tg, user, Math.min(180, +m[2]), m[1] === 'f' ? 'focus' : 'break', cq.id);
  }

  if (data === 'sp:done' || data === 'sp:quit') {
    const sp = await env.DB.prepare('SELECT * FROM sprints WHERE chat_id = ? AND msg_id = ?').bind(chatId, msg.message_id).first();
    if (!sp) {
      await tg.editKeyboard(chatId, msg.message_id, []);
      return tg.answer(cq.id, 'This sprint already ended.');
    }
    tg.answer(cq.id, data === 'sp:done' ? 'Nice.' : 'Okay.');
    return finishSprint(env, tg, sp, data === 'sp:done' ? 'done' : 'quit', now);
  }

  if (data.startsWith('tz:')) {
    const tz = canonicalTz(data.slice(3));
    if (!tz) return tg.answer(cq.id, 'Unknown timezone.');
    await setUser(env, chatId, { tz });
    const p = parts(now, tz);
    const time = `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
    // On the welcome card, just move the ● marker; elsewhere show the clock card.
    if (/Time is the one thing/.test(msg.text || '')) {
      const kb = [...ui.tzKeyboard(tz), [btn('⏳ Show me now', 'ref', 'success')]];
      await tg.editKeyboard(chatId, msg.message_id, kb);
    } else {
      await tg.edit(chatId, msg.message_id, ui.tzMessage(tz, time), ui.tzKeyboard(tz));
    }
    return tg.answer(cq.id, `Clock set: ${tz} · ${time}`);
  }

  if (data === 'resume') {
    await setUser(env, chatId, { active: 1 });
    await tg.edit(chatId, msg.message_id, '<b>Back on.</b> Updates resume at your next slot.', ui.helpKeyboard);
    return tg.answer(cq.id, 'Welcome back.');
  }

  return tg.answer(cq.id);
}
