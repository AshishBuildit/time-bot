// One-line urgency copy from Workers AI, with a hand-written fallback.
import { QUOTES_EN, QUOTES_HI } from './quotes.js';
import { getMeta } from './db.js';

const ANGLES = [
  'the brutal arithmetic of the days left',
  'your future self watching what you do today',
  'someone with your exact goal is working right now',
  'tiny action beats a perfect plan',
  'the cost of "tomorrow"',
  'identity: you become what you repeat daily',
  'comfort is the quiet thief',
  'the year will end whether you show up or not',
  'one focused hour versus a scrolled hour',
  'excuses vs results',
  'the finish line of the year is visible now',
  'boring consistency wins',
];

const SYSTEM = `You write ONE line for Ora, a minimalist Telegram bot that shows people how much of the year is gone and pushes them to start working right now.
Rules:
- Max 16 words. One sentence, or two very short ones.
- Punchy, concrete, a little confrontational, warm underneath. Speak to "you" (English) or "tu" (Hinglish).
- Prefer a vivid everyday image (phone, reels, bed, the open laptop, the to-do list) over abstract words.
- Do NOT state numbers, dates or percentages; the card already shows them.
- No hashtags, emojis, quotation marks or attribution. Never pretend a real person said it.
- No clichés ("time is money", "seize the day", "hustle", "grind"). Output only the line.

Style examples (do not copy them):
- Nobody is coming to start it for you. Open the file.
- January you had big plans. Make them not a joke.
- Plan bana bana ke thak gaya? Ab bas ek kaam shuru kar.
- Reels khatam nahi hongi, saal ho jayega. Phone neeche rakh.`;

function langRule(lang) {
  return lang === 'hi'
    ? 'Language: Hinglish — Hindi written in Roman/English letters mixed naturally with English, the way young Indians text. Never use Devanagari.'
    : 'Language: simple, sharp English.';
}

function clean(raw) {
  let t = String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
    .split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
  t = t.replace(/^[-*•\d.)\s]+/, '').replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, '').trim();
  if (/[ऀ-ॿ]/.test(t)) return ''; // Devanagari slipped in
  if (t.length < 12 || t.length > 180) return '';
  return t;
}

export function fallbackLine(lang, seed = Date.now()) {
  const list = lang === 'hi' ? QUOTES_HI : QUOTES_EN;
  return list[Math.abs(Math.floor(seed)) % list.length];
}

/**
 * @param {object} env
 * @param {{lang:'en'|'hi', s:object, slot?:string}} o  s = snapshot() of the user
 */
export async function aiLine(env, { lang, s, slot }) {
  if (!env.AI) return fallbackLine(lang, Math.random() * 1e6);
  const angle = ANGLES[Math.floor(Math.random() * ANGLES.length)];
  const moment = slot === 'evening' ? 'late evening, the day is almost over'
    : slot === 'morning' ? 'early morning, the day is just starting'
    : `${s.hour}:${String(s.minute).padStart(2, '0')} local time`;
  const phase = s.pct > 90 ? 'the final weeks of the year' : s.pct > 66 ? 'the last third of the year'
    : s.pct > 40 ? 'the middle of the year' : 'the early part of the year';
  const user = `Context: it is ${phase}. It is ${s.weekday}, ${moment}.
Angle: ${angle}.
${langRule(lang)}
Write the line.`;

  const model = (await getMeta(env, 'set:ai_model').catch(() => null))
    || env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const base = {
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }],
    temperature: 0.95,
  };
  // Reasoning models (gpt-oss, gemma 4, glm, qwen, deepseek…) think before answering: give them room,
  // and ask them to think briefly. Plain instruct models (llama, mistral) get a tight budget.
  const reasoning = !/llama|mistral|granite/i.test(model);
  const attempts = reasoning
    ? [{ ...base, max_tokens: 1200, reasoning_effort: 'low' }, { ...base, max_tokens: 1200 }]
    : [{ ...base, max_tokens: 90 }];

  for (const input of attempts) {
    try {
      const out = await env.AI.run(model, input);
      const text = clean(out?.response ?? out?.choices?.[0]?.message?.content ?? out?.result?.response);
      if (text) return text;
    } catch (err) {
      console.error(`[ai] ${model} failed`, err?.message || err);
    }
  }
  return fallbackLine(lang, Math.random() * 1e6);
}
