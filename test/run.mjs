// Offline checks: time math + every card renders valid Telegram HTML.
import assert from 'node:assert/strict';
import { snapshot, zoned, canonicalTz, localDate } from '../src/time.js';
import * as ui from '../src/ui.js';

import { checkHtml } from './html.mjs';

// time math
const t = Date.UTC(2026, 10, 30, 3, 30); // 30 Nov 2026 09:00 IST
const s = snapshot(t, 'Asia/Kolkata');
assert.equal(s.year, 2026); assert.equal(s.hour, 9); assert.equal(s.doy, 334); assert.equal(s.daysLeft, 31);
assert.equal(s.weekends, 4); // Dec 5, 12, 19, 26
assert.equal(zoned(2026, 1, 1, 'Asia/Kolkata'), Date.UTC(2025, 11, 31, 18, 30));
assert.equal(zoned(2026, 7, 1, 'America/New_York'), Date.UTC(2026, 6, 1, 4)); // DST
assert.equal(canonicalTz('asia/kolkata'), 'Asia/Kolkata');
assert.equal(canonicalTz('Mars/Base'), null);
assert.equal(localDate(t, 'Asia/Kolkata', -1), '2026-11-29');
assert.ok(Math.abs(s.pct - 91.336) < 0.01, `pct ${s.pct}`);
const ny = snapshot(Date.UTC(2026, 11, 31, 23, 0), 'America/New_York'); // Dec 31 18:00 NY
assert.equal(ny.daysLeft, 0);
const jan = snapshot(Date.UTC(2027, 0, 1, 5, 0), 'America/New_York'); // Jan 1 00:00 NY
assert.equal(jan.year, 2027); assert.ok(jan.pct < 0.01);

// cards
const line = 'Tu kal ka wait kar raha hai & kal tera wait nahi karega <seriously>.';
const user = { chat_id: 1, streak: 4, best_streak: 9, sprints: 12, focus_min: 410, focus_today: 50, focus_day: s.date, created_at: t - 20 * 864e5, last_done: '2026-11-29' };
const sp = { chat_id: 1, msg_id: 2, kind: 'focus', minutes: 25, started: t - 10 * 60000, ends: t + 15 * 60000 };
const cards = {
  morning: ui.progressCard(s, line, { slot: 'morning', lang: 'en' }),
  evening: ui.progressCard(s, line, { slot: 'evening', lang: 'hi' }),
  welcome: ui.welcome(s, 'Ash <&>', 'Asia/Kolkata', { morning_hour: '9', evening_hour: '21' }),
  sprint: ui.sprintCard(sp, t),
  closed: ui.sprintClosed(sp, 'quit', 10),
  reward: ui.sprintReward(25, user, s),
  stats: ui.statsCard(user, s, 4),
  notYet: ui.notYet(s),
  tz: ui.tzMessage('Asia/Kolkata', '09:00'),
  help: ui.HELP,
};
for (const [name, html] of Object.entries(cards)) checkHtml(html), console.log(`\n── ${name} ──\n${html}`);
for (const kb of [ui.progressKeyboard('morning'), ui.progressKeyboard('evening'), ui.progressKeyboard('now', true, 5), ui.tzKeyboard('UTC'), ui.sprintKeyboard(sp)]) {
  for (const b of kb.flat()) {
    assert.ok(Buffer.byteLength(b.callback_data) <= 64, 'callback_data too long');
    if (b.style) assert.ok(['primary', 'success', 'danger'].includes(b.style));
  }
}
console.log('\n✓ all offline checks passed');
