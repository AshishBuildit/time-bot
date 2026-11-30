# Ora · @OraNowBot

A minimal Telegram bot that shows how much of the year is gone and pushes you to start working. Runs on **Cloudflare Workers** with **D1** (database), **Workers AI** (fresh one-line nudges) and a **cron trigger** that runs every minute.

## What it does

- **Two cards a day, in each user's own timezone** (09:00 and 21:00 by default): a year progress bar, the days, weekends and hours left, a bar for today, and one line written by AI. The evening card asks *"Aaj kuch ship kiya?"* and has ✓ / ✗ buttons. Each new card deletes the previous one.
- **Live countdown** with Telegram's `<tg-time>` entity (Bot API 9.5+), so "year ends in 4 weeks" shows in the reader's own language.
- **Focus sprints**: `/focus 25` posts a progress bar that the cron updates every minute. When it ends you get a reward card with a 🎉 effect and the option to go again or take a 5-minute break.
- **Streaks** from "✓ Done today" or a finished sprint. `/stats` shows your streak, sprint count and focus time.
- **Telegram UI features used**: coloured buttons (`style` primary/success/danger, Bot API 9.4), message effects, reactions, the `sendMessageDraft` "Thinking…" bubble while the AI writes, expandable blockquotes, timezone picker buttons.
- **Landing page** at `/` with a live year counter.

### User commands
`/start` · `/now` · `/focus [min]` · `/break [min]` · `/stats` · `/quote` · `/timezone [Region/City]` · `/stop` · `/id` · `/help`

### Admin commands (only for chat ids in `ADMIN_IDS`)
| | |
|---|---|
| `/admin` | Live dashboard: users, new users, streaks, sprints, queue, plus buttons |
| `/broadcast <html>` | Sends you a preview first, then asks before sending to everyone |
| `/push` | Sends the progress card to everyone now |
| `/jobs` | Broadcast history; you can cancel a running send |
| `/users [page]`, `/user <id>` | Browse users, block or unblock them, send a test card |
| `/dm <id> <text>` | Message one user |
| `/block <id>`, `/unblock <id>` | |
| `/schedule 9 21` | Change the morning and evening hours (each user's local time) |
| `/model <@cf/…>`, `/model reset` | Switch the Workers AI model (it is test-called first) |
| `/testai [en\|hi]` | Preview a generated line |
| `/maintenance on\|off` | Pause the scheduled cards |
| `/export` | Subscribers as a CSV file |

Admins get these in their own command menu (a chat-scoped `setMyCommands`).

Broadcasts are queued in D1 and sent in batches of `BATCH_SIZE` per minute, so a large list never goes over the Workers subrequest limit. You get a message when a broadcast finishes.

## Deploy (about 5 minutes)

```powershell
npm install
```
```powershell
npx wrangler d1 create ora-time-bot
```
Copy the `database_id` it prints into `wrangler.jsonc`, replacing `local-dev-placeholder`. Then:
```powershell
npm run db:migrate
```
```powershell
npx wrangler secret put BOT_TOKEN
```
(paste the token from @BotFather)
```powershell
npx wrangler secret put WEBHOOK_SECRET
```
(any long random string; only letters, digits, `_` and `-`)
```powershell
npx wrangler secret put ADMIN_IDS
```
(your Telegram chat id; separate several with commas. Send `/id` to the bot to find yours.)
```powershell
npm run deploy
```
Finally, open this once in a browser. It sets the webhook, the command menus and the bot's name and descriptions:
```
https://ora-time-bot.<your-subdomain>.workers.dev/setup?key=<WEBHOOK_SECRET>
```
Every result in the JSON should show `"ok": true`. This moves the bot off the old PHP webhook.

## Config (`wrangler.jsonc` → `vars`)
| var | default | |
|---|---|---|
| `DEFAULT_TZ` | `Asia/Kolkata` | timezone for new users |
| `MORNING_HOUR` / `EVENING_HOUR` | `9` / `21` | can be changed live with `/schedule` |
| `AI_MODEL` | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | can be changed live with `/model` |
| `BATCH_SIZE` | `15` | Telegram sends per minute. Free plan: keep it ≤ 20. Paid plan: raise it. |

## Develop
```powershell
npm test
```
Offline checks: time maths and that every card is valid Telegram HTML.

For a full local run against a fake Telegram, start these in two terminals, then run the e2e script:
```powershell
node test/mock-telegram.mjs
```
```powershell
npx wrangler dev --test-scheduled --var TG_API:http://127.0.0.1:8790 --var BOT_TOKEN:TEST --var WEBHOOK_SECRET:testsecret --var ADMIN_IDS:111
```
```powershell
node test/e2e.mjs
```

## Layout
```
src/index.js     routes: /webhook, /setup, /, cron entry
src/bot.js       user commands + buttons, focus sprints
src/admin.js     admin panel
src/cron.js      every minute: sprints, scheduled cards, broadcast queue
src/ui.js        every message and keyboard
src/ai.js        Workers AI prompt, with a fallback quote list (src/quotes.js)
src/time.js      timezone-aware year maths
src/branding.js  bot name / descriptions applied by /setup
migrations/      D1 schema
legacy/bot.php   the old PHP version
```
