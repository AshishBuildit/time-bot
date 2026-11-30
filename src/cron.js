// Runs every minute: sprint timers, per-user scheduled updates, admin broadcast queue.
import { telegram, btn } from './tg.js';
import { snapshot, parts } from './time.js';
import { aiLine } from './ai.js';
import { getSettings, getMeta, setMeta, setUser } from './db.js';
import { finishSprint } from './bot.js';
import { batch } from './admin.js';
import * as ui from './ui.js';

export async function tick(env, now = Date.now()) {
  const tg = telegram(env);
  const budget = { left: batch(env) }; // Telegram sends per tick (keeps us under subrequest limits)
  const settings = await getSettings(env);

  await sprints(env, tg, now, budget);
  if (settings.maintenance !== 'on') await scheduled(env, tg, now, budget, settings);
  await drainOutbox(env, tg, budget);

  if (new Date(now).getUTCMinutes() === 0) {
    await env.DB.prepare("DELETE FROM meta WHERE key LIKE 'q:%' AND updated < ?").bind(now - 3 * 86_400_000).run();
  }
}

// ── sprints: finish the ones that ran out, animate the rest ─────────────────

async function sprints(env, tg, now, budget) {
  const { results } = await env.DB.prepare('SELECT * FROM sprints ORDER BY ends').all();
  for (const sp of results) {
    if (budget.left <= 0) return;
    if (sp.ends <= now + 20_000) {
      budget.left -= 2;
      await finishSprint(env, tg, sp, 'complete', Math.max(now, sp.ends));
    } else {
      budget.left -= 1;
      await tg.edit(sp.chat_id, sp.msg_id, ui.sprintCard(sp, now), ui.sprintKeyboard(sp));
    }
  }
}

// ── scheduled morning / evening card, in each user's own timezone ──────────

async function scheduled(env, tg, now, budget, settings) {
  const mh = +settings.morning_hour, eh = +settings.evening_hour;
  const { results: users } = await env.DB.prepare(
    'SELECT * FROM users WHERE active = 1 AND blocked = 0 ORDER BY chat_id',
  ).all();

  for (const u of users) {
    if (budget.left <= 0) return;
    const p = parts(now, u.tz);
    const slot = p.h === mh ? 'morning' : p.h === eh ? 'evening' : null;
    if (!slot) continue;
    const s = snapshot(now, u.tz);
    const key = `${s.date}:${slot}`;
    if (u.last_slot === key) continue;

    budget.left -= 2;
    await sendScheduled(env, tg, u, s, slot, key);
  }
}

async function lineFor(env, s, slot) {
  const lang = slot === 'evening' ? 'hi' : 'en';
  const cacheKey = `q:${s.date}:${slot}`;
  let line = await getMeta(env, cacheKey);
  if (!line) {
    line = await aiLine(env, { lang, s, slot });
    await setMeta(env, cacheKey, line);
  }
  return { line, lang };
}

async function sendScheduled(env, tg, u, s, slot, key) {
  const { line, lang } = await lineFor(env, s, slot);
  if (u.last_msg_id) await tg.delete(u.chat_id, u.last_msg_id);
  const today = s.date;
  const r = await tg.send(u.chat_id, ui.progressCard(s, line, { slot, lang }), {
    keyboard: ui.progressKeyboard(slot, u.last_done === today, u.streak),
  });
  if (r.ok) {
    await setUser(env, u.chat_id, { last_msg_id: r.result.message_id, last_slot: key });
  } else if (r.error_code === 403 || r.error_code === 400 && /chat not found/i.test(r.description || '')) {
    await setUser(env, u.chat_id, { active: 0, last_slot: key }); // user blocked the bot / deleted chat
  } else {
    await setUser(env, u.chat_id, { last_slot: key }); // don't hammer a failing chat every minute
  }
}

// ── admin broadcast queue ───────────────────────────────────────────────────

async function drainOutbox(env, tg, budget) {
  if (budget.left <= 0) return;
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.chat_id, j.id job_id, j.kind, j.text, u.tz, u.last_msg_id, u.last_done, u.streak
       FROM outbox o JOIN jobs j ON j.id = o.job_id LEFT JOIN users u ON u.chat_id = o.chat_id
      WHERE j.status = 'running' ORDER BY o.id LIMIT ?`,
  ).bind(budget.left).all();

  const touched = new Set();
  for (const row of results) {
    budget.left -= 1;
    touched.add(row.job_id);
    let r;
    if (row.kind === 'progress') {
      const s = snapshot(Date.now(), row.tz || 'UTC');
      if (row.last_msg_id) await tg.delete(row.chat_id, row.last_msg_id);
      r = await tg.send(row.chat_id, ui.progressCard(s, row.text, { slot: 'now', lang: 'en' }), {
        keyboard: ui.progressKeyboard('now', row.last_done === s.date, row.streak),
      });
      if (r.ok) await setUser(env, row.chat_id, { last_msg_id: r.result.message_id });
    } else {
      r = await tg.send(row.chat_id, row.text, { keyboard: [[btn('⏳ Where\'s my year at?', 'ref', 'primary')]] });
    }
    if (!r.ok && r.error_code === 403) await setUser(env, row.chat_id, { active: 0 });
    await env.DB.batch([
      env.DB.prepare('DELETE FROM outbox WHERE id = ?').bind(row.id),
      env.DB.prepare(`UPDATE jobs SET ${r.ok ? 'sent = sent + 1' : 'failed = failed + 1'} WHERE id = ?`).bind(row.job_id),
    ]);
  }

  // Close finished jobs and tell the admin who started them.
  const { results: running } = await env.DB.prepare(
    "SELECT j.* FROM jobs j WHERE j.status = 'running' AND NOT EXISTS (SELECT 1 FROM outbox o WHERE o.job_id = j.id)",
  ).all();
  for (const j of running) {
    await env.DB.prepare("UPDATE jobs SET status = 'done', done_at = ? WHERE id = ?").bind(Date.now(), j.id).run();
    if (j.admin_id) {
      await tg.send(j.admin_id, `<b>Broadcast done</b> <code>${j.id}</code>\n<pre>sent    ${j.sent}\nfailed  ${j.failed}\ntotal   ${j.total}</pre>`,
        { silent: true });
    }
  }
}
