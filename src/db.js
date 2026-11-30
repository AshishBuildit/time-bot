// D1 helpers.

export const getUser = (env, id) =>
  env.DB.prepare('SELECT * FROM users WHERE chat_id = ?').bind(id).first();

/** Insert or refresh a user from a Telegram `from`/`chat` object. Returns { user, isNew }. */
export async function upsertUser(env, chat, from) {
  const now = Date.now();
  const existing = await getUser(env, chat.id);
  if (existing) {
    await env.DB.prepare('UPDATE users SET first_name = ?, username = ?, seen_at = ? WHERE chat_id = ?')
      .bind(from?.first_name ?? existing.first_name, from?.username ?? existing.username, now, chat.id).run();
    return { user: { ...existing, seen_at: now }, isNew: false };
  }
  const tz = env.DEFAULT_TZ || 'Asia/Kolkata';
  await env.DB.prepare(
    'INSERT INTO users (chat_id, first_name, username, tz, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(chat.id, from?.first_name ?? null, from?.username ?? null, tz, now, now).run();
  return { user: await getUser(env, chat.id), isNew: true };
}

export async function setUser(env, id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const sql = `UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE chat_id = ?`;
  await env.DB.prepare(sql).bind(...keys.map((k) => fields[k]), id).run();
}

// ── settings (meta table, with defaults from env vars) ─────────────────────

const DEFAULTS = (env) => ({
  morning_hour: env.MORNING_HOUR || '9',
  evening_hour: env.EVENING_HOUR || '21',
  ai_model: env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  maintenance: 'off',
});

export async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM meta WHERE key LIKE 'set:%'").all();
  const s = DEFAULTS(env);
  for (const r of results) s[r.key.slice(4)] = r.value;
  return s;
}

export const setSetting = (env, key, value) => setMeta(env, `set:${key}`, String(value));

export const getMeta = async (env, key) =>
  (await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind(key).first())?.value ?? null;

export const setMeta = (env, key, value) =>
  env.DB.prepare(
    'INSERT INTO meta (key, value, updated) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated = excluded.updated',
  ).bind(key, value, Date.now()).run();

// ── streaks ────────────────────────────────────────────────────────────────

/** Mark today as done. Returns { streak, best, already }. */
export async function markDone(env, user, today, yesterday) {
  if (user.last_done === today) return { streak: user.streak, best: user.best_streak, already: true };
  const streak = user.last_done === yesterday ? user.streak + 1 : 1;
  const best = Math.max(streak, user.best_streak);
  await setUser(env, user.chat_id, { streak, best_streak: best, last_done: today });
  user.streak = streak; user.best_streak = best; user.last_done = today;
  return { streak, best, already: false };
}
