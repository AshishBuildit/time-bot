// Ora (@OraNowBot) — year-progress urgency bot on Cloudflare Workers.
//   POST /webhook   Telegram updates (verified by secret header)
//   GET  /setup     one-time: webhook + commands + profile (needs ?key=WEBHOOK_SECRET)
//   GET  /          tiny live landing page
//   cron * * * * *  sprints, scheduled updates, broadcast queue
import { handleUpdate } from './bot.js';
import { tick } from './cron.js';
import { telegram } from './tg.js';
import { snapshot } from './time.js';
import { ADMIN_COMMANDS, USER_COMMANDS } from './admin.js';
import { BOT_NAME, SHORT_DESCRIPTION, DESCRIPTION } from './branding.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/webhook') {
      if (!env.WEBHOOK_SECRET || request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) {
        return new Response('forbidden', { status: 403 });
      }
      const update = await request.json().catch(() => null);
      // Answer Telegram immediately; do the work in the background.
      if (update) ctx.waitUntil(handleUpdate(env, update).catch((e) => console.error('[update]', e)));
      return new Response('ok');
    }

    if (url.pathname === '/setup') {
      if (!env.WEBHOOK_SECRET || url.searchParams.get('key') !== env.WEBHOOK_SECRET) {
        return new Response('forbidden', { status: 403 });
      }
      return Response.json(await setup(env, url.origin), { headers: { 'cache-control': 'no-store' } });
    }

    if (url.pathname === '/') return landing(env);
    if (url.pathname === '/health') return Response.json({ ok: true, ...yearInfo() });
    return new Response('not found', { status: 404 });
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(tick(env, controller.scheduledTime).catch((e) => console.error('[cron]', e)));
  },
};

async function setup(env, origin) {
  const tg = telegram(env);
  const cmds = (list) => list.map(([command, description]) => ({ command, description }));
  const out = {};
  out.webhook = await tg.call('setWebhook', {
    url: `${origin}/webhook`,
    secret_token: env.WEBHOOK_SECRET,
    allowed_updates: ['message', 'callback_query'],
    max_connections: 40,
  });
  out.commands = await tg.call('setMyCommands', { commands: cmds(USER_COMMANDS) });
  out.admin_menus = [];
  for (const id of String(env.ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean)) {
    out.admin_menus.push(await tg.call('setMyCommands', {
      commands: cmds([...ADMIN_COMMANDS, ...USER_COMMANDS]).slice(0, 100),
      scope: { type: 'chat', chat_id: Number(id) },
    }));
  }
  out.name = await tg.call('setMyName', { name: BOT_NAME });
  out.short_description = await tg.call('setMyShortDescription', { short_description: SHORT_DESCRIPTION });
  out.description = await tg.call('setMyDescription', { description: DESCRIPTION });
  return out;
}

function yearInfo(tz = 'UTC') {
  const s = snapshot(Date.now(), tz);
  return { year: s.year, pct: +s.pct.toFixed(4), daysLeft: s.daysLeft, yearEnd: s.yearEnd };
}

function landing(env) {
  const s = snapshot(Date.now(), 'UTC');
  const bot = env.BOT_USERNAME || 'OraNowBot';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ora — ${s.year} is ${s.pct.toFixed(1)}% gone</title>
<meta name="description" content="Your year, counting down. A quiet nudge twice a day on Telegram.">
<style>
:root{color-scheme:dark}*{box-sizing:border-box;margin:0}
body{min-height:100svh;display:grid;place-items:center;background:#0b0b0c;color:#ededed;
font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
main{width:min(440px,100%)}
.k{font:500 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase;color:#7a7a7a}
h1{font-weight:600;font-size:clamp(40px,11vw,64px);letter-spacing:-.04em;margin:14px 0 4px;font-variant-numeric:tabular-nums}
h1 small{font-size:.38em;color:#7a7a7a;font-weight:500;letter-spacing:0}
.bar{height:6px;background:#1c1c1f;border-radius:6px;overflow:hidden;margin:18px 0 10px}
.bar i{display:block;height:100%;background:linear-gradient(90deg,#f5f5f5,#ff6a3d);width:${s.pct.toFixed(3)}%}
.row{display:flex;justify-content:space-between;color:#9a9a9a;font:13px ui-monospace,monospace;font-variant-numeric:tabular-nums}
p{color:#a3a3a3;margin:28px 0}
a{display:inline-block;background:#ededed;color:#0b0b0c;text-decoration:none;font-weight:600;padding:12px 18px;border-radius:999px}
a:hover{background:#ff6a3d;color:#0b0b0c}
</style></head><body><main>
<div class="k">Ora · ${s.year}</div>
<h1 id="p">${s.pct.toFixed(5)}<small>% gone</small></h1>
<div class="bar"><i id="b"></i></div>
<div class="row"><span id="d">${s.daysLeft} days left</span><span id="c"></span></div>
<p>Twice a day, in your timezone: what's left of the year, and one line to make you start. No feeds. Just the clock.</p>
<a href="https://t.me/${bot}">Open in Telegram →</a>
</main><script>
const y=${s.year},a=Date.UTC(y,0,1),z=Date.UTC(y+1,0,1),P=document.getElementById('p'),B=document.getElementById('b'),C=document.getElementById('c'),D=document.getElementById('d');
(function t(){const n=Date.now(),p=Math.min(100,(n-a)/(z-a)*100),l=Math.max(0,z-n),d=Math.floor(l/864e5),h=Math.floor(l/36e5)%24,m=Math.floor(l/6e4)%60,s=Math.floor(l/1e3)%60;
P.firstChild.nodeValue=p.toFixed(5);B.style.width=p+'%';D.textContent=d+' days left';C.textContent=[h,m,s].map(v=>String(v).padStart(2,'0')).join(':');requestAnimationFrame(t)})();
</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' } });
}
