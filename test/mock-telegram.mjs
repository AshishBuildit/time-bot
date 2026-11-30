// Fake Telegram Bot API for local e2e tests. Logs every call to test/.calls.jsonl.
import http from 'node:http';
import fs from 'node:fs';
import { checkHtml } from './html.mjs';

const LOG = new URL('./.calls.jsonl', import.meta.url);
fs.writeFileSync(LOG, '');
let id = 100;

http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const method = req.url.split('/').pop();
    let params = {};
    try { params = JSON.parse(body || '{}'); } catch { params = { raw: `${body.length} bytes (multipart)` }; }
    let error = null;
    if (params.parse_mode === 'HTML' && params.text) {
      try { checkHtml(params.text); } catch (e) { error = e.message; }
    }
    fs.appendFileSync(LOG, JSON.stringify({ method, params, error }) + '\n');
    res.setHeader('content-type', 'application/json');
    if (error) return res.end(JSON.stringify({ ok: false, error_code: 400, description: `Bad Request: ${error}` }));
    const result = /^send/.test(method) && method !== 'sendMessageDraft' ? { message_id: ++id } : true;
    res.end(JSON.stringify({ ok: true, result }));
  });
}).listen(8790, () => console.log('mock telegram on :8790'));
