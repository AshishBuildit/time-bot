# ⚠️ Year Urgency Bot

A Telegram bot that sends you a progress update of how much of the year is gone — twice a day, with a progress bar, countdown timer, and a motivational quote.

Single PHP file. No frameworks. No database. Works on shared hosting.

---

## Features

- **Twice-daily broadcast** via Cron Job (morning + evening)
- **Auto-deletes previous message** — only the latest update stays in chat
- **Alternates English ↔ Hinglish quotes** (morning = English, evening = Hinglish)
- **Per-user timezone** — everyone gets time in their local zone
- **Auto-registers bot commands** — command menu shows up without manual BotFather setup
- **100 motivational quotes** (50 English + 50 Hinglish)
- **Single file** — `bot.php` handles both webhook and cron broadcast

---

## Sample Message

```
⚠️ NO TIME TO WASTE.

📅 Thu, Feb 27, 2026
🕐 02:12:26 PM IST
─────────────────

🔥 2026 is 15.71407% GONE.

▓▓░░░░░░░░░░░░░
15.71407%

─────────────────

⏳ TIME REMAINING:

307 Days
 15 Hours
 26 Minutes
 50 Seconds

─────────────────

💬 "Tera time aayega, lekin tabhi jab tu
kaam karega. Baith ke wait mat kar."

─────────────────

🚀 Make every second count.
```

---

## Setup (Hostinger Shared Hosting)

### 1. Create the Bot

1. Open Telegram → search **@BotFather** → send `/newbot`.
2. Follow the prompts. Copy the API token (looks like `123456789:ABCdef...`).

### 2. Upload

Upload `bot.php` to your hosting directory:

```
/home/u123456789/public_html/bot.php
```

### 3. Set the Token

Open `bot.php` and replace the token. Two ways:

**Hardcode (simple):**
```php
define('BOT_TOKEN', getenv('BOT_TOKEN') ?: 'YOUR_ACTUAL_TOKEN');
```

**Environment variable (safer):**
Set `BOT_TOKEN` in your cron command (shown below).

### 4. Set the Webhook

Open this URL in your browser:

```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<YOUR_DOMAIN>/bot.php
```

Expected response:
```json
{"ok": true, "description": "Webhook was set"}
```

The bot commands (`/start`, `/stop`, etc.) will be auto-registered the first time someone messages the bot — no need to set them manually in BotFather.

### 5. Set Up Cron Jobs (2x Daily)

Go to **Hostinger hPanel** → **Advanced** → **Cron Jobs**.

Create **two** cron jobs:

**Morning (9:00 AM):**

| Field   | Value |
|---------|-------|
| Minute  | `0`   |
| Hour    | `9`   |
| Day     | `*`   |
| Month   | `*`   |
| Weekday | `*`   |

Command:
```
/usr/bin/php /home/u123456789/public_html/bot.php morning
```

**Evening (9:00 PM):**

| Field   | Value |
|---------|-------|
| Minute  | `0`   |
| Hour    | `21`  |
| Day     | `*`   |
| Month   | `*`   |
| Weekday | `*`   |

Command:
```
/usr/bin/php /home/u123456789/public_html/bot.php evening
```

> Replace `/home/u123456789/` with your actual home directory. Find it in hPanel or run `echo $HOME` via SSH.

The `morning` argument sends an **English** quote, `evening` sends a **Hinglish** quote. Each new message **deletes the previous one** so the chat stays clean.

### 6. Test

1. Send `/start` to your bot on Telegram.
2. Send `/progress` to get an instant update.
3. Run the broadcast manually via SSH:
   ```bash
   php ~/public_html/bot.php morning
   ```

---

## Bot Commands

| Command | What it does |
|---------|-------------|
| `/start` | Subscribe to updates |
| `/stop` | Unsubscribe |
| `/progress` | Get progress right now |
| `/timezone Asia/Kolkata` | Set your timezone ([list](https://www.php.net/timezones)) |
| `/timezone` | View current timezone |

These commands auto-register in Telegram's menu — no BotFather configuration needed.

---

## File Structure

```
time-bot/
├── bot.php          # Webhook + broadcast logic
├── users.json       # Subscribers (auto-created, gitignored)
├── .commands_set    # Flag file (auto-created, gitignored)
├── .env.example     # Token reference
├── .gitignore
└── README.md
```

---

## How It Works

| Trigger | Mode | Behavior |
|---------|------|----------|
| Telegram POST | Webhook | Handles `/start`, `/stop`, `/progress`, `/timezone` |
| `php bot.php morning` | Cron | Broadcasts with English quote, deletes old message |
| `php bot.php evening` | Cron | Broadcasts with Hinglish quote, deletes old message |
| Browser GET | Health check | Shows status, progress %, subscriber count |

Each subscriber's `users.json` entry stores:
- `chat_id` — Telegram user ID
- `timezone` — their local timezone
- `last_msg_id` — ID of the last broadcast (deleted before next send)

---

## Requirements

- PHP 7.4+ with `curl` (standard on Hostinger)
- Telegram Bot token from @BotFather

---

## License

MIT — do whatever you want.
