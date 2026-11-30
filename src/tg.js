// Thin Telegram Bot API client (Bot API 10.x).

// Message effects (private chats only). If Telegram ever rejects one, we resend without it.
export const EFFECT = {
  fire: '5104841245755180586',
  party: '5046509860389126442',
  like: '5107584321108051014',
  heart: '5159385139981059251',
};

export function telegram(env) {
  const base = `${env.TG_API || 'https://api.telegram.org'}/bot${env.BOT_TOKEN}/`;

  async function call(method, body = {}) {
    try {
      const res = await fetch(base + method, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
      if (!json.ok && !/message is not modified/.test(json.description || '')) {
        console.warn(`[tg] ${method} failed: ${json.error_code ?? ''} ${json.description ?? ''}`);
      }
      return json;
    } catch (err) {
      console.error(`[tg] ${method} network error`, err);
      return { ok: false, description: String(err) };
    }
  }

  return {
    call,

    /** sendDocument with an in-memory file. */
    async sendFile(chat_id, filename, content, mime, caption) {
      const fd = new FormData();
      fd.append('chat_id', String(chat_id));
      fd.append('document', new Blob([content], { type: mime }), filename);
      if (caption) { fd.append('caption', caption); fd.append('parse_mode', 'HTML'); }
      const res = await fetch(base + 'sendDocument', { method: 'POST', body: fd });
      return res.json().catch(() => ({ ok: false }));
    },

    /** sendMessage with HTML + no link previews. Returns the API response. */
    async send(chat_id, text, { keyboard, effect, silent } = {}) {
      const body = {
        chat_id, text, parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      };
      if (keyboard) body.reply_markup = { inline_keyboard: keyboard };
      if (effect) body.message_effect_id = effect;
      if (silent) body.disable_notification = true;
      let r = await call('sendMessage', body);
      if (!r.ok && effect && r.error_code === 400) {
        delete body.message_effect_id;
        r = await call('sendMessage', body);
      }
      return r;
    },

    edit(chat_id, message_id, text, keyboard) {
      return call('editMessageText', {
        chat_id, message_id, text, parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: keyboard || [] },
      });
    },

    editKeyboard(chat_id, message_id, keyboard) {
      return call('editMessageReplyMarkup', { chat_id, message_id, reply_markup: { inline_keyboard: keyboard || [] } });
    },

    delete: (chat_id, message_id) => call('deleteMessage', { chat_id, message_id }),

    react: (chat_id, message_id, emoji, is_big = false) =>
      call('setMessageReaction', { chat_id, message_id, reaction: [{ type: 'emoji', emoji }], is_big }),

    /** Shows the animated "Thinking…" draft bubble while we generate something. */
    thinking: (chat_id, draft_id) => call('sendMessageDraft', { chat_id, draft_id, text: '' }),

    answer: (callback_query_id, text, show_alert = false) =>
      call('answerCallbackQuery', { callback_query_id, text, show_alert }),
  };
}

/** Escape text for parse_mode=HTML. */
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Inline button. style: 'primary' (blue) | 'success' (green) | 'danger' (red). */
export const btn = (text, data, style) => (style ? { text, callback_data: data, style } : { text, callback_data: data });
