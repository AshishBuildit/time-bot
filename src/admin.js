// Admin panel: dashboard, broadcasts (queued + confirmed), users, settings, export.
import { esc, btn } from './tg.js';
import { snapshot, localDate, fmtDur } from './time.js';
import { aiLine } from './ai.js';
import { getUser, setUser, getSettings, setSetting } from './db.js';
import * as ui from './ui.js';

export const isAdmin = (env, id) =>
  !!id && String(env.ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean).includes(String(id));

export const ADMIN_COMMANDS = [
  ['admin', 'Admin dashboard'],
  ['broadcast', 'Message everyone (preview first)'],
  ['push', 'Send the progress update to everyone now'],
  ['jobs', 'Broadcast queue & history'],
  ['users', 'Browse subscribers'],
  ['user', 'Look up one user by id'],
  ['dm', 'Message one user: /dm id text'],
  ['block', 'Block a user: /block id'],
  ['unblock', 'Unblock a user: /unblock id'],
  ['schedule', 'Update hours: /schedule 9 21'],
  ['model', 'Workers AI model: /model name'],
  ['testai', 'Preview an AI line: /testai hi'],
  ['maintenance', 'Pause scheduled updates: on/off'],
  ['export', 'Download subscribers as CSV'],
  ['adminhelp', 'All admin commands'],
];

const ADMIN_HELP = `<b>Admin</b>
<blockquote expandable>/admin — live dashboard
/broadcast <i>text</i> — message all active users (HTML ok, preview + confirm)
/push — send the progress card to everyone now
/jobs — queue &amp; history, cancel running sends
/users [page] — browse subscribers
/user <i>id</i> — details, block, test send
/dm <i>id</i> <i>text</i> — message one user
/block <i>id</i> · /unblock <i>id</i>
/schedule <i>9 21</i> — morning / evening hour (user local time)
/model [<i>name</i>|reset] — Workers AI model
/testai [en|hi] — preview a generated line
/maintenance on|off — pause scheduled updates
/export — subscribers as CSV</blockquote>`;

const pad2 = (h) => String(h).padStart(2, '0');
const who = (u) => `${esc(u.first_name || '—')}${u.username ? ` @${esc(u.username)}` : ''}`;
const ago = (ms) => (ms ? `${fmtDur(Date.now() - ms)} ago` : 'never');

// ── dashboard ───────────────────────────────────────────────────────────────

async function dashboard(env) {
  const now = Date.now();
  const y = localDate(now, 'UTC', -1);
  const [u, live, queue, settings] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) total,
        COALESCE(SUM(active = 1 AND blocked = 0), 0) active,
        COALESCE(SUM(active = 0 AND blocked = 0), 0) paused,
        COALESCE(SUM(blocked), 0) blocked,
        COALESCE(SUM(created_at > ?1), 0) new1,
        COALESCE(SUM(created_at > ?2), 0) new7,
        COALESCE(SUM(seen_at > ?1), 0) seen1,
        COALESCE(SUM(sprints), 0) sprints,
        COALESCE(SUM(focus_min), 0) focus,
        COALESCE(SUM(streak >= 3 AND last_done >= ?3), 0) fire
      FROM users`).bind(now - 86_400_000, now - 7 * 86_400_000, y).first(),
    env.DB.prepare('SELECT COUNT(*) c FROM sprints').first(),
    env.DB.prepare("SELECT COUNT(*) c FROM outbox o JOIN jobs j ON j.id = o.job_id WHERE j.status = 'running'").first(),
    getSettings(env),
  ]);
  const s = snapshot(now, 'UTC');
  const mt = settings.maintenance === 'on';
  const text = `<b>Admin</b>  ·  ${mt ? '🛠 maintenance' : '🟢 live'}
<pre>users     ${u.total}
  active  ${u.active}
  paused  ${u.paused}
  blocked ${u.blocked}
new       ${u.new1} today · ${u.new7} this week
seen 24h  ${u.seen1}
sprints   ${live.c} live · ${u.sprints} total
focus     ${fmtDur(u.focus * 60_000)}
on fire   ${u.fire} users with 3d+ streak
schedule  ${pad2(settings.morning_hour)}:00 / ${pad2(settings.evening_hour)}:00 local
queue     ${queue.c} pending
year      ${s.pct.toFixed(2)}% (UTC)</pre>
<i>ai: ${esc(settings.ai_model)}</i>`;
  const kb = [
    [btn('📣 Push update now', 'adm:push', 'primary'), btn('👥 Users', 'adm:u:0')],
    [btn('🤖 Test AI', 'adm:ai'), btn('📄 Export CSV', 'adm:csv'), btn('🧾 Jobs', 'adm:jobs')],
    [btn(mt ? '▶ Resume updates' : '🛠 Maintenance', 'adm:mt', mt ? 'success' : 'danger'), btn('↻', 'adm:dash')],
  ];
  return { text, kb };
}

// ── broadcasts ──────────────────────────────────────────────────────────────

const activeCount = async (env) =>
  (await env.DB.prepare('SELECT COUNT(*) c FROM users WHERE active = 1 AND blocked = 0').first()).c;

async function draftJob(env, tg, adminId, kind, text) {
  const id = crypto.randomUUID().slice(0, 8);
  await env.DB.prepare('INSERT INTO jobs (id, kind, text, admin_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, kind, text, adminId, 'draft', Date.now()).run();
  const count = await activeCount(env);
  const label = kind === 'progress' ? 'the progress card' : 'this message';
  return tg.send(adminId, `<b>Send ${label} to ${count} active users?</b>\n<i>Sends in batches of ${batch(env)}/min via cron.</i>`, {
    keyboard: [[btn(`✓ Send to ${count}`, `adm:go:${id}`, 'danger'), btn('✕ Cancel', `adm:x:${id}`)]],
  });
}

export const batch = (env) => Math.max(1, parseInt(env.BATCH_SIZE, 10) || 15);

async function jobsList(env) {
  const { results } = await env.DB.prepare('SELECT * FROM jobs ORDER BY created_at DESC LIMIT 8').all();
  if (!results.length) return { text: '<b>Jobs</b>\n<i>No broadcasts yet.</i>', kb: [[btn('← Dashboard', 'adm:dash')]] };
  const lines = results.map((j) => {
    const what = j.kind === 'progress' ? 'progress' : esc((j.text || '').replace(/<[^>]+>/g, '').slice(0, 28));
    return `<code>${j.id}</code> ${j.status.padEnd(9)} ${j.sent}/${j.total}${j.failed ? ` ✕${j.failed}` : ''} · ${what}`;
  });
  const running = results.filter((j) => j.status === 'running');
  const kb = running.map((j) => [btn(`✕ Cancel ${j.id}`, `adm:x:${j.id}`, 'danger')]);
  kb.push([btn('↻', 'adm:jobs'), btn('← Dashboard', 'adm:dash')]);
  return { text: `<b>Jobs</b>\n${lines.join('\n')}`, kb };
}

// ── users ───────────────────────────────────────────────────────────────────

const PAGE = 8;
async function usersPage(env, page) {
  const total = (await env.DB.prepare('SELECT COUNT(*) c FROM users').first()).c;
  const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY seen_at DESC LIMIT ? OFFSET ?')
    .bind(PAGE, page * PAGE).all();
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const lines = results.map((u) => {
    const state = u.blocked ? '⛔' : u.active ? '●' : '○';
    return `${state} ${who(u)}  🔥${u.streak}\n   <code>${u.chat_id}</code> · ${esc(u.tz)} · ${ago(u.seen_at)}`;
  });
  const kb = results.map((u) => [btn(`${u.first_name || u.chat_id}`.slice(0, 30), `adm:ud:${u.chat_id}`)]);
  const nav = [];
  if (page > 0) nav.push(btn('←', `adm:u:${page - 1}`));
  nav.push(btn(`${page + 1}/${pages}`, 'adm:dash'));
  if (page + 1 < pages) nav.push(btn('→', `adm:u:${page + 1}`));
  kb.push(nav);
  return { text: `<b>Users</b> · ${total}  <i>(● active ○ paused ⛔ blocked)</i>\n\n${lines.join('\n') || '<i>none</i>'}`, kb };
}

async function userCard(env, id) {
  const u = await getUser(env, id);
  if (!u) return { text: `No user <code>${esc(id)}</code>.`, kb: [[btn('👥 Users', 'adm:u:0')]] };
  const sp = await env.DB.prepare('SELECT * FROM sprints WHERE chat_id = ?').bind(u.chat_id).first();
  const text = `<b>${who(u)}</b>
<pre>id        ${u.chat_id}
status    ${u.blocked ? 'blocked' : u.active ? 'active' : 'paused'}
timezone  ${u.tz}
streak    ${u.streak} (best ${u.best_streak}) · last ${u.last_done || '—'}
sprints   ${u.sprints} · ${fmtDur(u.focus_min * 60_000)} focus
sprint    ${sp ? `${sp.kind} ${sp.minutes}m, ends in ${fmtDur(sp.ends - Date.now())}` : '—'}
last slot ${u.last_slot || '—'}
joined    ${new Date(u.created_at).toISOString().slice(0, 10)}
seen      ${ago(u.seen_at)}</pre>`;
  const kb = [
    [u.blocked ? btn('✓ Unblock', `adm:ub:${u.chat_id}`, 'success') : btn('⛔ Block', `adm:b:${u.chat_id}`, 'danger'),
      btn('⏳ Send card', `adm:sp:${u.chat_id}`, 'primary')],
    [btn('👥 Users', 'adm:u:0'), btn('← Dashboard', 'adm:dash')],
  ];
  return { text, kb };
}

async function setBlocked(env, id, blocked) {
  const u = await getUser(env, id);
  if (!u) return false;
  await setUser(env, u.chat_id, { blocked: blocked ? 1 : 0 });
  if (blocked) await env.DB.prepare('DELETE FROM sprints WHERE chat_id = ?').bind(u.chat_id).run();
  return true;
}

async function exportCsv(env, tg, adminId) {
  const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY created_at').all();
  const cols = ['chat_id', 'first_name', 'username', 'tz', 'active', 'blocked', 'streak', 'best_streak', 'last_done', 'sprints', 'focus_min', 'created_at', 'seen_at'];
  const cell = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = results.map((u) => cols.map((c) => cell(c.endsWith('_at') && u[c] ? new Date(u[c]).toISOString() : u[c])).join(','));
  const csv = [cols.join(','), ...rows].join('\n');
  return tg.sendFile(adminId, `time-bot-users-${localDate(Date.now(), 'UTC')}.csv`, csv, 'text/csv',
    `<b>${results.length}</b> subscribers`);
}

async function sendCardTo(env, tg, id) {
  const u = await getUser(env, id);
  if (!u) return { ok: false };
  const s = snapshot(Date.now(), u.tz);
  const lang = s.hour < 15 ? 'en' : 'hi';
  const line = await aiLine(env, { lang, s });
  return tg.send(u.chat_id, ui.progressCard(s, line, { slot: 'now', lang }), { keyboard: ui.progressKeyboard('now') });
}

// ── commands ────────────────────────────────────────────────────────────────

/** Returns true if the command was an admin command. */
export async function handleAdminCommand(env, tg, msg, cmd, arg) {
  const me = msg.chat.id;
  const [a1, ...rest] = arg.split(/\s+/);

  switch (cmd) {
    case 'admin': { const d = await dashboard(env); await tg.send(me, d.text, { keyboard: d.kb }); return true; }
    case 'adminhelp': await tg.send(me, ADMIN_HELP); return true;

    case 'broadcast': {
      if (!arg) {
        await tg.send(me, 'Usage: <code>/broadcast your message</code>\nHTML works: &lt;b&gt;, &lt;i&gt;, &lt;blockquote&gt;, &lt;tg-spoiler&gt;…');
        return true;
      }
      // The preview doubles as validation: if Telegram rejects the HTML, we stop here.
      const preview = await tg.send(me, arg);
      if (!preview.ok) {
        await tg.send(me, `<b>Telegram rejected it:</b>\n<code>${esc(preview.description || 'unknown error')}</code>`);
        return true;
      }
      await draftJob(env, tg, me, 'custom', arg);
      return true;
    }

    case 'push': await draftJob(env, tg, me, 'progress', null); return true;
    case 'jobs': { const j = await jobsList(env); await tg.send(me, j.text, { keyboard: j.kb }); return true; }

    case 'users': {
      const p = await usersPage(env, Math.max(0, (parseInt(a1, 10) || 1) - 1));
      await tg.send(me, p.text, { keyboard: p.kb });
      return true;
    }
    case 'user': {
      if (!a1) { await tg.send(me, 'Usage: <code>/user 123456789</code>'); return true; }
      const c = await userCard(env, a1); await tg.send(me, c.text, { keyboard: c.kb }); return true;
    }
    case 'block': case 'unblock': {
      const ok = a1 && (await setBlocked(env, a1, cmd === 'block'));
      await tg.send(me, ok ? `${cmd === 'block' ? '⛔ Blocked' : '✓ Unblocked'} <code>${esc(a1)}</code>` : `No user <code>${esc(a1 || '?')}</code>.`);
      return true;
    }
    case 'dm': {
      const text = rest.join(' ').trim();
      if (!a1 || !text) { await tg.send(me, 'Usage: <code>/dm 123456789 your message</code>'); return true; }
      const r = await tg.send(a1, text);
      await tg.send(me, r.ok ? `✓ Delivered to <code>${esc(a1)}</code>` : `✕ ${esc(r.description || 'failed')}`);
      return true;
    }

    case 'schedule': {
      const settings = await getSettings(env);
      const m = parseInt(a1, 10), e = parseInt(rest[0], 10);
      if (!a1) {
        await tg.send(me, `Schedule: <b>${pad2(settings.morning_hour)}:00</b> / <b>${pad2(settings.evening_hour)}:00</b> (each user's local time)\nChange: <code>/schedule 7 22</code>`);
        return true;
      }
      if (![m, e].every((h) => Number.isInteger(h) && h >= 0 && h <= 23) || m === e) {
        await tg.send(me, 'Two different hours, 0–23. Example: <code>/schedule 7 22</code>');
        return true;
      }
      await setSetting(env, 'morning_hour', m);
      await setSetting(env, 'evening_hour', e);
      await tg.send(me, `✓ Updates now at <b>${pad2(m)}:00</b> and <b>${pad2(e)}:00</b>.`);
      return true;
    }

    case 'model': {
      const settings = await getSettings(env);
      if (!a1) {
        await tg.send(me, `Model: <code>${esc(settings.ai_model)}</code>\nChange: <code>/model @cf/…</code> · <code>/model reset</code>`);
        return true;
      }
      if (a1 === 'reset') {
        await env.DB.prepare("DELETE FROM meta WHERE key = 'set:ai_model'").run();
        await tg.send(me, `✓ Back to <code>${esc(env.AI_MODEL)}</code>`);
        return true;
      }
      try {
        await env.AI.run(a1, { messages: [{ role: 'user', content: 'Say ok.' }], max_tokens: 5 });
      } catch (err) {
        await tg.send(me, `✕ That model didn't answer:\n<code>${esc(String(err).slice(0, 300))}</code>`);
        return true;
      }
      await setSetting(env, 'ai_model', a1);
      await tg.send(me, `✓ Model set to <code>${esc(a1)}</code>`);
      return true;
    }

    case 'testai': {
      const lang = a1 === 'hi' ? 'hi' : a1 === 'en' ? 'en' : Math.random() < 0.5 ? 'en' : 'hi';
      tg.thinking(me, 7);
      const s = snapshot(Date.now(), (await getUser(env, me))?.tz || env.DEFAULT_TZ || 'UTC');
      const t0 = Date.now();
      const line = await aiLine(env, { lang, s });
      await tg.send(me, `<blockquote>${esc(line)}</blockquote>\n<i>${lang} · ${Date.now() - t0} ms</i>`,
        { keyboard: [[btn('↻ Again', `adm:ai:${lang}`, 'primary')]] });
      return true;
    }

    case 'maintenance': {
      const on = a1 ? a1 === 'on' : (await getSettings(env)).maintenance !== 'on';
      await setSetting(env, 'maintenance', on ? 'on' : 'off');
      await tg.send(me, on ? '🛠 <b>Maintenance on.</b> Scheduled updates paused.' : '▶ <b>Live.</b> Scheduled updates resumed.');
      return true;
    }

    case 'export': await exportCsv(env, tg, me); return true;
  }
  return false;
}

// ── buttons ─────────────────────────────────────────────────────────────────

export async function handleAdminCallback(env, tg, cq) {
  const me = cq.message.chat.id;
  const mid = cq.message.message_id;
  const [, action, arg] = cq.data.split(':');
  const show = async (view, note) => { await tg.edit(me, mid, view.text, view.kb); return tg.answer(cq.id, note); };

  switch (action) {
    case 'dash': return show(await dashboard(env));
    case 'jobs': return show(await jobsList(env));
    case 'u': return show(await usersPage(env, Math.max(0, +arg || 0)));
    case 'ud': return show(await userCard(env, arg));
    case 'b': case 'ub':
      await setBlocked(env, arg, action === 'b');
      return show(await userCard(env, arg), action === 'b' ? 'Blocked.' : 'Unblocked.');
    case 'sp': {
      const r = await sendCardTo(env, tg, arg);
      return tg.answer(cq.id, r.ok ? 'Sent.' : `Failed: ${r.description || 'unknown'}`.slice(0, 190), !r.ok);
    }
    case 'push': tg.answer(cq.id); return draftJob(env, tg, me, 'progress', null);
    case 'csv': tg.answer(cq.id, 'Preparing…'); return exportCsv(env, tg, me);
    case 'mt': {
      const on = (await getSettings(env)).maintenance !== 'on';
      await setSetting(env, 'maintenance', on ? 'on' : 'off');
      return show(await dashboard(env), on ? 'Maintenance on.' : 'Live again.');
    }
    case 'ai': {
      tg.answer(cq.id, 'Generating…');
      const lang = arg || (Math.random() < 0.5 ? 'en' : 'hi');
      const s = snapshot(Date.now(), (await getUser(env, me))?.tz || 'UTC');
      const t0 = Date.now();
      const line = await aiLine(env, { lang, s });
      return tg.send(me, `<blockquote>${esc(line)}</blockquote>\n<i>${lang} · ${Date.now() - t0} ms</i>`,
        { keyboard: [[btn('↻ Again', `adm:ai:${lang}`, 'primary')]] });
    }
    case 'go': {
      const job = await env.DB.prepare('SELECT * FROM jobs WHERE id = ?').bind(arg).first();
      if (!job || job.status !== 'draft') return tg.answer(cq.id, `Job is ${job?.status || 'gone'}.`);
      let text = job.text;
      if (job.kind === 'progress') {
        // One AI line for the whole push, so it's fast and consistent.
        text = await aiLine(env, { lang: 'en', s: snapshot(Date.now(), env.DEFAULT_TZ || 'UTC') });
      }
      const ins = await env.DB.prepare(
        "INSERT INTO outbox (job_id, chat_id) SELECT ?, chat_id FROM users WHERE active = 1 AND blocked = 0",
      ).bind(job.id).run();
      const total = ins.meta?.changes ?? 0;
      await env.DB.prepare("UPDATE jobs SET status = 'running', total = ?, text = ? WHERE id = ?").bind(total, text, job.id).run();
      const eta = Math.ceil(total / batch(env));
      await tg.edit(me, mid, `<b>Queued</b> <code>${job.id}</code> · ${total} users · ~${eta} min\n<i>I'll message you when it's done.</i>`,
        [[btn('✕ Cancel', `adm:x:${job.id}`, 'danger'), btn('🧾 Jobs', 'adm:jobs')]]);
      return tg.answer(cq.id, 'Sending…');
    }
    case 'x': {
      await env.DB.prepare("UPDATE jobs SET status = 'cancelled', done_at = ? WHERE id = ? AND status IN ('draft', 'running')")
        .bind(Date.now(), arg).run();
      await env.DB.prepare('DELETE FROM outbox WHERE job_id = ?').bind(arg).run();
      await tg.edit(me, mid, `<s>Broadcast</s> <code>${esc(arg)}</code> cancelled.`, [[btn('🧾 Jobs', 'adm:jobs')]]);
      return tg.answer(cq.id, 'Cancelled.');
    }
  }
  return tg.answer(cq.id);
}

// Commands menu shown to admins (user commands + admin ones).
export const USER_COMMANDS = [
  ['now', 'Where the year stands'],
  ['focus', 'Start a focus sprint (e.g. /focus 45)'],
  ['stats', 'Your streak & focus time'],
  ['quote', 'One line to get you moving'],
  ['timezone', 'Set your clock'],
  ['stop', 'Pause updates'],
  ['start', 'Subscribe / resume'],
];
