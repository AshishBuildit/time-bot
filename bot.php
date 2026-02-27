<?php
/**
 * ============================================================================
 *  YEAR URGENCY TELEGRAM BOT — bot.php
 * ============================================================================
 *
 *  Features:
 *    • Webhook: /start, /stop, /progress, /timezone
 *    • Cron broadcast: sends progress to all subscribers (2x daily)
 *    • Auto-registers bot commands via setMyCommands
 *    • Deletes previous broadcast message to keep chat clean
 *    • Alternates between English and Hinglish quotes
 *    • Per-user timezone support
 *
 * ============================================================================
 */

// ─── CONFIGURATION ──────────────────────────────────────────────────────────

define('BOT_TOKEN', getenv('BOT_TOKEN') ?: 'YOUR_BOT_TOKEN_HERE');
define('TELEGRAM_API', 'https://api.telegram.org/bot' . BOT_TOKEN . '/');
define('USERS_FILE', __DIR__ . '/users.json');
define('TARGET_YEAR', 2026);
define('PROGRESS_BAR_LENGTH', 15);
define('DEFAULT_TIMEZONE', 'UTC');
define('COMMANDS_SET_FLAG', __DIR__ . '/.commands_set');

date_default_timezone_set(DEFAULT_TIMEZONE);

// ─── MOTIVATIONAL QUOTES ────────────────────────────────────────────────────

$QUOTES_EN = [
    "The trouble is, you think you have time. — Buddha",
    "Lost time is never found again. — Benjamin Franklin",
    "Time waits for no one. — Folklore",
    "The best time to plant a tree was 20 years ago. The second best time is now. — Chinese Proverb",
    "You may delay, but time will not. — Benjamin Franklin",
    "Don't watch the clock; do what it does. Keep going. — Sam Levenson",
    "A year from now you may wish you had started today. — Karen Lamb",
    "Time is what we want most, but what we use worst. — William Penn",
    "The key is in not spending time, but in investing it. — Stephen R. Covey",
    "It's not that we have little time, but more that we waste a good deal of it. — Seneca",
    "Your time is limited. Don't waste it living someone else's life. — Steve Jobs",
    "Either you run the day, or the day runs you. — Jim Rohn",
    "Time is the most valuable thing a man can spend. — Theophrastus",
    "One day you will wake up and there won't be any more time to do the things you've always wanted. Do it now. — Paulo Coelho",
    "If not now, when? — Hillel the Elder",
    "Stop killing time. It has no resurrection. — Unknown",
    "Discipline is choosing between what you want now and what you want most. — Abraham Lincoln",
    "Until you value yourself, you won't value your time. — M. Scott Peck",
    "The way we spend our time defines who we are. — Jonathan Estrin",
    "Time flies over us, but leaves its shadow behind. — Nathaniel Hawthorne",
    "They always say time changes things, but you actually have to change them yourself. — Andy Warhol",
    "Action is the foundational key to all success. — Pablo Picasso",
    "Procrastination is the thief of time. — Edward Young",
    "You don't need more time. You need more focus. — Unknown",
    "Every second is a chance to turn your life around. — Unknown",
    "Someday is not a day of the week. — Janet Dailey",
    "Time is a created thing. To say 'I don't have time' is to say 'I don't want to.' — Lao Tzu",
    "The clock is ticking. Are you becoming the person you want to be? — Greg Plitt",
    "We are what we repeatedly do. Excellence is not an act, but a habit. — Aristotle",
    "Success is the sum of small efforts repeated day in and day out. — Robert Collier",
    "What you do today can improve all your tomorrows. — Ralph Marston",
    "It always seems impossible until it's done. — Nelson Mandela",
    "Wake up with determination. Go to bed with satisfaction. — Unknown",
    "The only way to do great work is to love what you do. — Steve Jobs",
    "The future depends on what you do today. — Mahatma Gandhi",
    "Days are expensive. When you spend a day you have one less day to spend. — Jim Rohn",
    "Regret for wasted time is more wasted time. — Mason Cooley",
    "Don't count the days. Make the days count. — Muhammad Ali",
    "You will never find time for anything. If you want time, you must make it. — Charles Buxton",
    "Yesterday is gone. Tomorrow has not yet come. We have only today. Let us begin. — Mother Teresa",
    "Do something today that your future self will thank you for. — Sean Patrick Flanery",
    "The secret of getting ahead is getting started. — Mark Twain",
    "In a year from now, you'll wish you had started today. — Unknown",
    "While we are postponing, life speeds by. — Seneca",
    "There is no glory in practice, but without practice there is no glory. — Unknown",
    "Hustle in silence. Let your success make the noise. — Unknown",
    "Hard work beats talent when talent doesn't work hard. — Tim Notke",
    "Dreams don't work unless you do. — John C. Maxwell",
    "Small daily improvements are the key to staggering long-term results. — Unknown",
    "The pain of discipline is nothing like the pain of disappointment. — Justin Langer",
];

$QUOTES_HI = [
    "Waqt kisi ka intezaar nahi karta, beta. Uth aur kaam kar.",
    "Kal kare so aaj kar, aaj kare so ab. Pal mein pralaya hoyegi, bahuri karega kab. — Kabir",
    "Sapne wo nahi jo neend mein aayein, sapne wo hain jo neend hi na aane dein. — APJ Abdul Kalam",
    "Mehnat itni khamoshi se karo ki success shor machaye.",
    "Agar aaj tu aaram karega, toh kal tujhe taras khana padega.",
    "Life mein shortcut dhundhna band kar. Rasta lamba hai toh chal, wahi asli maza hai.",
    "Tera time aayega, lekin tabhi jab tu kaam karega. Baith ke wait mat kar.",
    "Duniya mein do tarah ke log hote hain — excuses dene wale aur results dene wale. Tu kaun hai?",
    "Aaj ka din wapas nahi aayega. Isko waste mat kar, bhai.",
    "Zindagi ek race nahi hai, lekin tujhe bhagna toh padega — apne goals ke peeche.",
    "Mushkilein tujhe todne nahi aayein, tujhe banana aayein hain. Sambhal ke lad.",
    "Padhai kar, mehnat kar, grind kar — baaki sab time pe hoga.",
    "Comfort zone mein rehna hai toh average ban ke reh. Bahar nikal toh kuch hoga.",
    "Results chahiye toh roz thoda sa push kar khud ko. Ek din mein kuch nahi hota.",
    "Jab tak todega nahi khud ko, tab tak banayega kaise khud ko?",
    "Success ek din mein nahi milti, lekin ek din zaroor milti hai. Bas rukna mat.",
    "Roz uth, roz lad, roz jeet. Yahi formula hai, bhai.",
    "Tujhe koi nahi rok sakta, sirf tu khud rok sakta hai apne aapko.",
    "Time barbaad karna sabse bada paap hai. Aaj se band kar.",
    "Jitni der se shuru karega, utni der se phukega. Abhi shuru kar.",
    "Kismat bhi unhi ka saath deti hai jo khud ka saath nahi chodte.",
    "Beta, grinding karo — result apne time pe aayega.",
    "Sapne poore karne hain toh neend sacrifice karni padegi.",
    "Agar plan A kaam nahi aaya, toh yaad rakh — alphabet mein 25 aur letters hain.",
    "Aaj ki mehnat kal ka aaram hai. Laga de puri jaan.",
    "Udna hai toh pankh khud banaane padenge. Koi tujhe nahi uthayega.",
    "Paisa kamana hai toh pehle khud ki value badha. Baaki apne aap hoga.",
    "Jis din excuses dena band karega, usi din life change hogi.",
    "Tu haar nahi maan sakta — kyunki tere pe bharosa karne waale log hain.",
    "Chota soch, chota result. Bada soch, bada result. Simple hai.",
    "Struggle temporary hai, lekin quit karna permanent hai. Mat ruk.",
    "Agar mehnat karna easy hota, toh har koi successful hota. Isliye tu special hai.",
    "Logon ko result dikhao, raasta nahi. Raasta toh sirf tumhara hai.",
    "Teri kahani abhi shuru hui hai. Climax pe mat rok, bhai.",
    "Motivation se kaam nahi chalta. Discipline se chalta hai. Roz uth, roz kar.",
    "Jo log tujhe aaj ignore kar rahe hain, kal unhe tera naam yaad aayega.",
    "Focus itna strong rakh ki distractions khud door ho jaayein.",
    "Ek din mein sab nahi hoga, par har din kuch toh hoga — agar tu karega.",
    "Tu wahi banega jo tu roz karta hai. Aaj kya kar raha hai?",
    "Kal ka tujhe aaj ke tu pe depend karta hai. Soch ke chal.",
    "Bade sapne dekhne mein koi paise nahi lagte. Dekh, aur phir kar ke dikha.",
    "Zindagi mein timing se zyada effort matter karta hai. Laga de.",
    "Tujhe prove karna kisi aur ko nahi, khud ko karna hai.",
    "Har subah ek naya chance hai. Isko barbaad mat kar, bhai.",
    "Success ke liye talent optional hai, lekin mehnat compulsory hai.",
    "Aaj mushkil lagta hai, kal aasan lagega — agar aaj kiya toh.",
    "Sab bolte hain time nahi hai. Asli baat ye hai — priority nahi hai.",
    "Beta, consistency se empires bante hain. Ek din se kuch nahi hota.",
    "Agar tujhe duniya badalni hai, toh pehle khud ko badal.",
    "Kaam bolta hai, log nahi. Chup chaap lage reh.",
];

// ─── SUBSCRIBER STORAGE ─────────────────────────────────────────────────────
// Format: [{"chat_id":123, "timezone":"Asia/Kolkata", "last_msg_id":456}, ...]

/**
 * Load all subscribers from the JSON file.
 */
function loadUsers(): array
{
    if (!file_exists(USERS_FILE)) {
        file_put_contents(USERS_FILE, json_encode([], JSON_PRETTY_PRINT));
        return [];
    }

    $data  = file_get_contents(USERS_FILE);
    $users = json_decode($data, true);

    if (!is_array($users)) {
        return [];
    }

    // Migration: convert old formats to new format
    $migrated = false;
    foreach ($users as $i => $entry) {
        if (is_int($entry) || is_numeric($entry)) {
            $users[$i] = ['chat_id' => (int) $entry, 'timezone' => DEFAULT_TIMEZONE, 'last_msg_id' => null];
            $migrated = true;
        } elseif (is_array($entry) && !isset($entry['last_msg_id'])) {
            $users[$i]['last_msg_id'] = null;
            $migrated = true;
        }
    }
    if ($migrated) {
        file_put_contents(USERS_FILE, json_encode($users, JSON_PRETTY_PRINT), LOCK_EX);
    }

    return $users;
}

/**
 * Save the full users array to disk.
 */
function saveUsers(array $users): void
{
    file_put_contents(USERS_FILE, json_encode(array_values($users), JSON_PRETTY_PRINT), LOCK_EX);
}

/**
 * Add a new subscriber. Returns true if newly added.
 */
function saveUser(int $chatId): bool
{
    $users = loadUsers();

    foreach ($users as $u) {
        if ((int) $u['chat_id'] === $chatId) {
            return false;
        }
    }

    $users[] = ['chat_id' => $chatId, 'timezone' => DEFAULT_TIMEZONE, 'last_msg_id' => null];
    saveUsers($users);
    return true;
}

/**
 * Remove a subscriber by chat ID.
 */
function removeUser(int $chatId): bool
{
    $users = loadUsers();
    $found = false;

    foreach ($users as $i => $u) {
        if ((int) $u['chat_id'] === $chatId) {
            unset($users[$i]);
            $found = true;
            break;
        }
    }

    if (!$found) {
        return false;
    }

    saveUsers($users);
    return true;
}

/**
 * Update timezone for a subscriber.
 */
function updateUserTimezone(int $chatId, string $timezone): bool
{
    $users = loadUsers();

    foreach ($users as $i => $u) {
        if ((int) $u['chat_id'] === $chatId) {
            $users[$i]['timezone'] = $timezone;
            saveUsers($users);
            return true;
        }
    }

    return false;
}

/**
 * Store the last broadcast message_id for a user (so we can delete it next time).
 */
function updateUserLastMsgId(int $chatId, int $msgId): void
{
    $users = loadUsers();

    foreach ($users as $i => $u) {
        if ((int) $u['chat_id'] === $chatId) {
            $users[$i]['last_msg_id'] = $msgId;
            saveUsers($users);
            return;
        }
    }
}

/**
 * Get a subscriber's timezone.
 */
function getUserTimezone(int $chatId): string
{
    $users = loadUsers();

    foreach ($users as $u) {
        if ((int) $u['chat_id'] === $chatId) {
            return $u['timezone'] ?? DEFAULT_TIMEZONE;
        }
    }

    return DEFAULT_TIMEZONE;
}

// ─── YEAR PROGRESS ENGINE ───────────────────────────────────────────────────

/**
 * Calculate year progress and remaining time in a given timezone.
 */
function getYearProgress(string $tz = 'UTC'): array
{
    $year = TARGET_YEAR;

    $dtz       = new DateTimeZone($tz);
    $now       = new DateTime('now', $dtz);
    $yearStart = new DateTime("{$year}-01-01 00:00:00", $dtz);
    $yearEnd   = new DateTime(($year + 1) . "-01-01 00:00:00", $dtz);

    if ($now < $yearStart) $now = clone $yearStart;
    if ($now > $yearEnd)   $now = clone $yearEnd;

    $totalSeconds   = $yearEnd->getTimestamp() - $yearStart->getTimestamp();
    $elapsedSeconds = $now->getTimestamp() - $yearStart->getTimestamp();
    $remainSeconds  = $yearEnd->getTimestamp() - $now->getTimestamp();

    $percentage = ($elapsedSeconds / $totalSeconds) * 100;

    $days    = intdiv($remainSeconds, 86400);
    $hours   = intdiv($remainSeconds % 86400, 3600);
    $minutes = intdiv($remainSeconds % 3600, 60);
    $seconds = $remainSeconds % 60;

    $filledCount = (int) round(($percentage / 100) * PROGRESS_BAR_LENGTH);
    $emptyCount  = PROGRESS_BAR_LENGTH - $filledCount;
    $progressBar = str_repeat('▓', $filledCount) . str_repeat('░', $emptyCount);

    return [
        'year'        => $year,
        'percentage'  => number_format($percentage, 5),
        'days'        => $days,
        'hours'       => $hours,
        'minutes'     => $minutes,
        'seconds'     => $seconds,
        'progressBar' => $progressBar,
        'date'        => $now->format('D, M j, Y'),
        'time'        => $now->format('h:i:s A'),
        'tzLabel'     => $now->format('T'),
        'tzFull'      => $tz,
    ];
}

// ─── QUOTE PICKER (alternates English ↔ Hinglish) ──────────────────────────

/**
 * Pick a quote, alternating between English and Hinglish.
 * Uses the day-of-year + broadcast slot to determine language.
 * Even slot = English, Odd slot = Hinglish (2 broadcasts/day).
 */
function pickQuote(array $quotesEn, array $quotesHi, int $slot = 0): string
{
    // slot 0 = morning broadcast, slot 1 = evening broadcast
    // day-of-year * 2 + slot gives a unique number per broadcast
    $dayOfYear = (int) date('z'); // 0-365
    $index = ($dayOfYear * 2) + $slot;

    if ($index % 2 === 0) {
        // English
        return $quotesEn[$index % count($quotesEn)];
    } else {
        // Hinglish
        return $quotesHi[$index % count($quotesHi)];
    }
}

// ─── MESSAGE BUILDER ────────────────────────────────────────────────────────

/**
 * Build the broadcast message (HTML formatted, mobile-friendly).
 */
function buildMessage(array $quotesEn, array $quotesHi, string $tz = 'UTC', int $slot = 0): string
{
    $p = getYearProgress($tz);
    $quote = pickQuote($quotesEn, $quotesHi, $slot);

    $dPad = str_pad($p['days'], 3, ' ', STR_PAD_LEFT);
    $hPad = str_pad($p['hours'], 3, ' ', STR_PAD_LEFT);
    $mPad = str_pad($p['minutes'], 3, ' ', STR_PAD_LEFT);
    $sPad = str_pad($p['seconds'], 3, ' ', STR_PAD_LEFT);

    $msg  = "⚠️ <b>NO TIME TO WASTE.</b>\n\n";
    $msg .= "📅 <i>{$p['date']}</i>\n";
    $msg .= "🕐 <i>{$p['time']} {$p['tzLabel']}</i>\n";
    $msg .= "─────────────────\n\n";

    $msg .= "🔥 <b>{$p['year']} is {$p['percentage']}% GONE.</b>\n\n";
    $msg .= "<code>{$p['progressBar']}</code>\n";
    $msg .= "<code>{$p['percentage']}%</code>\n";
    $msg .= "\n─────────────────\n\n";

    $msg .= "⏳ <b>TIME REMAINING:</b>\n\n";
    $msg .= "<code>";
    $msg .= "{$dPad} Days\n";
    $msg .= "{$hPad} Hours\n";
    $msg .= "{$mPad} Minutes\n";
    $msg .= "{$sPad} Seconds";
    $msg .= "</code>\n";
    $msg .= "\n─────────────────\n\n";

    $msg .= "💬 <i>\"{$quote}\"</i>\n";
    $msg .= "\n─────────────────\n\n";

    $msg .= "🚀 <b>Make every second count.</b>";

    return $msg;
}

/**
 * Build the welcome message for new /start subscribers.
 */
function buildWelcomeMessage(string $tz = 'UTC'): string
{
    $p = getYearProgress($tz);

    $msg  = "🎯 <b>Welcome to Year Urgency Bot!</b>\n\n";
    $msg .= "You're now subscribed to\n";
    $msg .= "<b>progress updates</b> for {$p['year']}.\n\n";
    $msg .= "Twice a day you'll receive:\n";
    $msg .= "• Real-time year progress bar\n";
    $msg .= "• Exact time remaining\n";
    $msg .= "• A motivational quote\n\n";

    $msg .= "Right now, <b>{$p['percentage']}%</b> of\n";
    $msg .= "{$p['year']} is already gone.\n\n";
    $msg .= "<code>{$p['progressBar']}</code>\n";
    $msg .= "<code>{$p['percentage']}%</code>\n\n";

    $msg .= "⏳ <b>{$p['days']}d {$p['hours']}h {$p['minutes']}m</b> left\n\n";

    $msg .= "─────────────────\n\n";
    $msg .= "🌍 <b>Set your timezone:</b>\n";
    $msg .= "<code>/timezone Asia/Kolkata</code>\n\n";
    $msg .= "📋 <i>Commands:</i>\n";
    $msg .= "/start — Subscribe\n";
    $msg .= "/stop — Unsubscribe\n";
    $msg .= "/progress — Update now\n";
    $msg .= "/timezone — Set timezone";

    return $msg;
}

// ─── TELEGRAM API ───────────────────────────────────────────────────────────

/**
 * Generic Telegram API call. Returns decoded response or null on failure.
 */
function telegramRequest(string $method, array $params = []): ?array
{
    $url = TELEGRAM_API . $method;

    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL            => $url,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => http_build_query($params),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_CONNECTTIMEOUT => 5,
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($curlError) {
        error_log("[YearBot] cURL error ({$method}): {$curlError}");
        return null;
    }

    $decoded = json_decode($response, true);

    if ($httpCode !== 200 || !isset($decoded['ok']) || !$decoded['ok']) {
        error_log("[YearBot] API error ({$method}): HTTP {$httpCode} — {$response}");
        return null;
    }

    return $decoded;
}

/**
 * Send a message. Returns the message_id on success, or 0 on failure.
 */
function sendMessage(int $chatId, string $text): int
{
    $result = telegramRequest('sendMessage', [
        'chat_id'                  => $chatId,
        'text'                     => $text,
        'parse_mode'               => 'HTML',
        'disable_web_page_preview' => true,
    ]);

    if ($result && isset($result['result']['message_id'])) {
        return (int) $result['result']['message_id'];
    }

    // Check if user blocked the bot
    if ($result === null) {
        // Re-read the raw error from logs; for 403 auto-remove
        // We handle this in broadcast specifically
    }

    return 0;
}

/**
 * Delete a message from a chat. Silently fails if the message is already gone.
 */
function deleteMessage(int $chatId, int $messageId): bool
{
    $result = telegramRequest('deleteMessage', [
        'chat_id'    => $chatId,
        'message_id' => $messageId,
    ]);

    return $result !== null;
}

/**
 * Register bot commands with Telegram so they appear in the command menu.
 * Only runs once (flag file prevents repeated calls).
 */
function registerBotCommands(): void
{
    if (file_exists(COMMANDS_SET_FLAG)) {
        return; // already set
    }

    $commands = json_encode([
        ['command' => 'start',    'description' => 'Subscribe to daily updates'],
        ['command' => 'stop',     'description' => 'Unsubscribe from updates'],
        ['command' => 'progress', 'description' => 'Get year progress right now'],
        ['command' => 'timezone', 'description' => 'Set your timezone (e.g. Asia/Kolkata)'],
    ]);

    $result = telegramRequest('setMyCommands', [
        'commands' => $commands,
    ]);

    if ($result) {
        file_put_contents(COMMANDS_SET_FLAG, date('Y-m-d H:i:s'));
        error_log("[YearBot] Bot commands registered successfully.");
    }
}

// ─── WEBHOOK HANDLER ────────────────────────────────────────────────────────

function handleWebhook(array $quotesEn, array $quotesHi): void
{
    // Register commands on first webhook call
    registerBotCommands();

    $input = file_get_contents('php://input');

    if (empty($input)) {
        http_response_code(200);
        echo "OK";
        return;
    }

    $update = json_decode($input, true);

    if (!$update || !isset($update['message'])) {
        http_response_code(200);
        echo "OK";
        return;
    }

    $chatId = (int) $update['message']['chat']['id'];
    $text   = trim($update['message']['text'] ?? '');

    // Handle /timezone with argument
    if (preg_match('/^\/timezone\s+(.+)$/i', $text, $matches)) {
        handleTimezoneCommand($chatId, trim($matches[1]));
        http_response_code(200);
        echo "OK";
        return;
    }

    switch ($text) {
        case '/start':
            $isNew = saveUser($chatId);
            $tz = getUserTimezone($chatId);
            sendMessage($chatId, buildWelcomeMessage($tz));
            if ($isNew) {
                error_log("[YearBot] New subscriber: {$chatId}");
            }
            break;

        case '/stop':
            $removed = removeUser($chatId);
            if ($removed) {
                sendMessage($chatId, "🛑 <b>Unsubscribed.</b>\n\nYou won't receive updates.\nSend /start to re-subscribe.");
                error_log("[YearBot] Unsubscribed: {$chatId}");
            } else {
                sendMessage($chatId, "You're not subscribed.\nSend /start to subscribe.");
            }
            break;

        case '/progress':
            $tz = getUserTimezone($chatId);
            sendMessage($chatId, buildMessage($quotesEn, $quotesHi, $tz));
            break;

        case '/timezone':
            $tz = getUserTimezone($chatId);
            $msg  = "🌍 <b>Your timezone:</b> <code>{$tz}</code>\n\n";
            $msg .= "To change it, send:\n";
            $msg .= "<code>/timezone Region/City</code>\n\n";
            $msg .= "<i>Examples:</i>\n";
            $msg .= "<code>/timezone Asia/Kolkata</code>\n";
            $msg .= "<code>/timezone America/New_York</code>\n";
            $msg .= "<code>/timezone Europe/London</code>\n";
            $msg .= "<code>/timezone Asia/Dubai</code>";
            sendMessage($chatId, $msg);
            break;

        default:
            $msg  = "🤖 <i>Available commands:</i>\n\n";
            $msg .= "/start — Subscribe\n";
            $msg .= "/stop — Unsubscribe\n";
            $msg .= "/progress — Update now\n";
            $msg .= "/timezone — Set timezone";
            sendMessage($chatId, $msg);
            break;
    }

    http_response_code(200);
    echo "OK";
}

function handleTimezoneCommand(int $chatId, string $requestedTz): void
{
    $validTimezones = timezone_identifiers_list();

    if (!in_array($requestedTz, $validTimezones, true)) {
        $found = false;
        foreach ($validTimezones as $tz) {
            if (strcasecmp($tz, $requestedTz) === 0) {
                $requestedTz = $tz;
                $found = true;
                break;
            }
        }

        if (!$found) {
            $msg  = "❌ <b>Invalid timezone.</b>\n\n";
            $msg .= "\"<code>{$requestedTz}</code>\" not found.\n\n";
            $msg .= "<i>Examples:</i>\n";
            $msg .= "<code>/timezone Asia/Kolkata</code>\n";
            $msg .= "<code>/timezone America/New_York</code>\n";
            $msg .= "<code>/timezone Europe/London</code>\n\n";
            $msg .= "📋 Full list:\n";
            $msg .= "https://www.php.net/timezones";
            sendMessage($chatId, $msg);
            return;
        }
    }

    $updated = updateUserTimezone($chatId, $requestedTz);

    if ($updated) {
        $dt = new DateTime('now', new DateTimeZone($requestedTz));
        $localTime = $dt->format('h:i:s A (T)');
        $msg  = "✅ <b>Timezone updated!</b>\n\n";
        $msg .= "🌍 <code>{$requestedTz}</code>\n";
        $msg .= "🕐 Local time: <b>{$localTime}</b>\n\n";
        $msg .= "All updates will use your timezone.";
        sendMessage($chatId, $msg);
    } else {
        sendMessage($chatId, "⚠️ Send /start first, then set timezone.");
    }
}

// ─── BROADCAST (Cron Job — runs 2x daily) ───────────────────────────────────

/**
 * Broadcast to all subscribers.
 * - Deletes the previous broadcast message before sending the new one.
 * - Stores the new message_id for next deletion.
 *
 * $slot: 0 = morning, 1 = evening (determines EN vs HI quote)
 */
function broadcast(array $quotesEn, array $quotesHi, int $slot = 0): void
{
    // Register commands if not yet done
    registerBotCommands();

    $users = loadUsers();
    $total = count($users);

    if ($total === 0) {
        echo "[YearBot] No subscribers. Nothing to send.\n";
        return;
    }

    $success = 0;
    $failed  = 0;

    echo "[YearBot] Broadcasting to {$total} subscriber(s) [slot={$slot}]...\n";

    foreach ($users as $user) {
        $chatId    = (int) $user['chat_id'];
        $tz        = $user['timezone'] ?? DEFAULT_TIMEZONE;
        $lastMsgId = $user['last_msg_id'] ?? null;

        // Delete previous broadcast message
        if ($lastMsgId) {
            deleteMessage($chatId, (int) $lastMsgId);
        }

        // Build and send new message
        $message = buildMessage($quotesEn, $quotesHi, $tz, $slot);
        $newMsgId = sendMessage($chatId, $message);

        if ($newMsgId > 0) {
            updateUserLastMsgId($chatId, $newMsgId);
            $success++;
        } else {
            $failed++;
            // Check if user blocked bot — try to clean up
            $result = telegramRequest('getChat', ['chat_id' => $chatId]);
            if ($result === null) {
                removeUser($chatId);
                error_log("[YearBot] Removed unreachable user: {$chatId}");
            }
        }

        usleep(50000); // 50ms — respect rate limits
    }

    echo "[YearBot] Done: {$success} sent, {$failed} failed.\n";
    echo "[YearBot] Timestamp: " . date('Y-m-d H:i:s') . " UTC\n";
}

// ─── ENTRY POINT ────────────────────────────────────────────────────────────

if (BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE') {
    $msg = "[YearBot] ERROR: Set BOT_TOKEN first!\n";
    if (php_sapi_name() === 'cli') {
        echo $msg;
    } else {
        http_response_code(500);
        echo $msg;
    }
    exit(1);
}

if (php_sapi_name() === 'cli') {
    // Determine broadcast slot from CLI argument: "morning" or "evening"
    $arg = $argv[1] ?? 'morning';
    $slot = ($arg === 'evening') ? 1 : 0;
    broadcast($QUOTES_EN, $QUOTES_HI, $slot);

} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    handleWebhook($QUOTES_EN, $QUOTES_HI);

} else {
    // Health check
    $p = getYearProgress();
    header('Content-Type: text/plain; charset=utf-8');
    echo "Year Urgency Bot is running.\n";
    echo "Year: {$p['year']}\n";
    echo "Progress: {$p['percentage']}%\n";
    echo "Subscribers: " . count(loadUsers()) . "\n";
    echo "Time: " . date('Y-m-d H:i:s') . " UTC\n";
}
