import assert from 'node:assert/strict';

const ALLOWED = new Set(['b', 'strong', 'i', 'em', 'u', 'ins', 's', 'strike', 'del', 'span', 'tg-spoiler', 'a', 'tg-emoji', 'tg-time', 'code', 'pre', 'blockquote']);
export function checkHtml(html) {
  const stack = [];
  for (const m of html.matchAll(/<(\/?)([a-z-]+)[^>]*>/g)) {
    const [, close, tag] = m;
    assert.ok(ALLOWED.has(tag), `tag <${tag}> not allowed`);
    if (close) assert.equal(stack.pop(), tag, `bad nesting at </${tag}>`);
    else stack.push(tag);
  }
  assert.equal(stack.length, 0, `unclosed: ${stack}`);
  assert.ok(!/&(?!(lt|gt|amp|quot|#\d+);)/.test(html), 'raw & in html');
  assert.ok(html.replace(/<[^>]+>/g, '').length <= 4096, 'too long');
}

