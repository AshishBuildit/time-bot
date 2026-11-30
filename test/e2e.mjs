// Drives a local `wrangler dev` (port 8787) against test/mock-telegram.mjs (port 8790).
import fs from 'node:fs';
const W = 'http://127.0.0.1:8787';
const LOG = new URL('./.calls.jsonl', import.meta.url);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let uid = 1;
const calls = () => fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

async function post(update, secret = 'testsecret') {
  const r = await fetch(`${W}/webhook`, { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret, 'content-type': 'application/json' }, body: JSON.stringify({ update_id: uid++, ...update }) });
  return r.status;
}
const msg = (from, text) => post({ message: { message_id: uid, from: { id: from, first_name: from === 111 ? 'Admin' : 'Riya' }, chat: { id: from, type: 'private' }, text, date: 0 } });
const tap = (from, data, message_id = 101, text = '2026  ·  91.34% gone', markup) => post({ callback_query: { id: String(uid), from: { id: from, first_name: 'Riya' }, data, message: { message_id, chat: { id: from, type: 'private' }, text, reply_markup: markup } } });

async function step(name, fn, ms = 2500) {
  const before = calls().length;
  await fn();
  await wait(ms);
  const got = calls().slice(before);
  console.log(`\n▶ ${name}`);
  for (const c of got) {
    const p = c.params;
    const kb = p.reply_markup?.inline_keyboard?.map((r) => r.map((b) => `[${b.text}${b.style ? `·${b.style}` : ''}]`).join(' ')).join(' / ');
    console.log(`  ${c.error ? '✕' : '·'} ${c.method}${p.message_effect_id ? ' +effect' : ''}${p.reaction ? ` ${p.reaction[0].emoji}` : ''}${p.text != null ? `: ${String(p.text).split('\n')[0].slice(0, 70)}` : ''}${p.raw ? ` (${p.raw})` : ''}${kb ? `\n      ${kb}` : ''}${c.error ? `\n      ERROR ${c.error}` : ''}`);
    if (p.text && /blockquote>/.test(p.text) && !/Commands/.test(p.text)) console.log(`      ❝ ${p.text.match(/<blockquote>(.*?)<\/blockquote>/s)?.[1]}`);
  }
  return got;
}

for (let i = 0; i < 60; i++) { try { await fetch(`${W}/health`); break; } catch { await wait(1000); } }
console.log('health:', await (await fetch(`${W}/health`)).text());
console.log('bad secret →', await post({ message: {} }, 'nope'));
console.log('landing →', (await fetch(W)).status);

await step('/start (new user)', () => msg(222, '/start'));
await step('tap timezone London on welcome', () => tap(222, 'tz:Europe/London', 103, "Hey, Riya. I'm Ora.\nTime is the one thing you can't earn back."));
await step('/timezone asia/kolkata', () => msg(222, '/timezone asia/kolkata'));
await step('/timezone bad', () => msg(222, '/timezone Mars/Base'));
await step('/now (AI)', () => msg(222, '/now'), 8000);
await step('tap ✓ Done today', () => tap(222, 'done'));
await step('tap ↻ Refresh', () => tap(222, 'ref', 101, '2026  ·  91.34% gone\n…', undefined));
await step('/quote', () => msg(222, '/quote'), 8000);
await step('/focus 1', () => msg(222, '/focus 1'));
await step('/focus again while running', () => msg(222, '/focus 5'));
await step('/stats', () => msg(222, '/stats'));
await step('tap ✗ Not yet', () => tap(222, 'notyet'));
await step('random text', () => msg(222, 'hello'));
await step('non-admin /admin', () => msg(222, '/admin'));

await step('admin /start', () => msg(111, '/start'));
await step('admin /admin', () => msg(111, '/admin'));
await step('admin /broadcast bad html', () => msg(111, '/broadcast <b>oops'));
await step('admin /broadcast', () => msg(111, '/broadcast <b>New:</b> focus sprints are live. Try /focus 25'));
const draft = calls().reverse().find((c) => c.params.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data?.startsWith('adm:go:'));
const jobId = draft.params.reply_markup.inline_keyboard[0][0].callback_data.split(':')[2];
await step('admin confirm broadcast', () => tap(111, `adm:go:${jobId}`, 150, 'Send this message…'));
await step('admin /users', () => msg(111, '/users'));
await step('admin /user 222', () => msg(111, '/user 222'));
await step('admin /schedule 7 22', () => msg(111, '/schedule 7 22'));
await step('admin /testai hi', () => msg(111, '/testai hi'), 8000);
await step('admin /export', () => msg(111, '/export'));
await step('admin /jobs', () => msg(111, '/jobs'));

await step('cron tick (sprint progress + broadcast queue)', () => fetch(`${W}/__scheduled?cron=*+*+*+*+*`), 5000);
console.log('\n…waiting 65s for the 1-min sprint to end');
await wait(65000);
await step('cron tick (sprint complete)', () => fetch(`${W}/__scheduled?cron=*+*+*+*+*`), 5000);
await step('admin /block 222 then user msg ignored', async () => { await msg(111, '/block 222'); await wait(1500); await msg(222, '/now'); });
await step('admin /unblock 222 + /admin dash', async () => { await msg(111, '/unblock 222'); await wait(1000); await msg(111, '/admin'); });

const errs = calls().filter((c) => c.error);
console.log(`\n${calls().length} Telegram calls, ${errs.length} rejected by HTML check (expected 1: the bad broadcast preview)`);
