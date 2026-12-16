import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

import workerDefault, {
  createWorker,
  verifyWebexSignature,
  replyFor,
  timingSafeEqualString,
  REPLIES,
  SERVICE_NAME,
  SERVICE_VERSION,
} from '../src/worker.js';
import { scanPublicCopy, findBannedPhrases } from '../scripts/wording-scan.mjs';

const SECRET = 'test-webhook-secret';
const TOKEN = 'bot_access_token';
const ENV = {
  WEBEX_BOT_TOKEN: TOKEN,
  WEBEX_WEBHOOK_SECRET: SECRET,
  WEBEX_API_BASE_URL: 'https://webexapis.com/v1',
};

function hexHmac(secret, raw, algorithm) {
  return createHmac(algorithm, secret).update(raw).digest('hex');
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Fake Webex API: GET /messages/:id returns the stored message, POST /messages records a reply. */
function makeWorker({ sendStatus = 200, fetchMessageStatus = 200 } = {}) {
  const calls = [];
  const messages = new Map();
  const fetchImpl = async (url, init) => {
    const method = init?.method || 'GET';
    calls.push({ url, init, method, body: init?.body ? JSON.parse(init.body) : null });
    if (method === 'GET' && url.includes('/messages/')) {
      if (fetchMessageStatus !== 200) return jsonResponse({ error: 'boom' }, fetchMessageStatus);
      const id = decodeURIComponent(url.split('/messages/')[1]);
      const message = messages.get(id);
      if (!message) return jsonResponse({ error: { code: 'notFound' } }, 404);
      return jsonResponse(message);
    }
    if (method === 'POST' && url.endsWith('/messages')) {
      if (sendStatus !== 200) return jsonResponse({ error: 'boom' }, sendStatus);
      return jsonResponse({ id: 'reply_1' });
    }
    return jsonResponse({});
  };
  return { worker: createWorker({ fetchImpl }), calls, messages };
}

function event(overrides = {}) {
  return {
    resource: 'messages',
    event: 'created',
    data: {
      id: 'msg_1',
      roomId: 'room_1',
      personEmail: 'person@example.com',
      ...overrides,
    },
  };
}

async function delivery(worker, payload, { alg = 'sha1', secret = SECRET, headers = {} } = {}) {
  const raw = JSON.stringify(payload);
  const signature = hexHmac(secret, raw, alg);
  return worker.fetch(
    new Request('https://bot.example/webex/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(alg === 'sha256'
          ? { 'x-webex-signature': `SHA-256=${signature}` }
          : { 'x-spark-signature': signature }),
        ...headers,
      },
      body: raw,
    }),
    ENV,
  );
}

/** Store the message text and deliver the real-world event shape (no text in the payload). */
async function deliverText(ctx, text, { id = 'msg_1', roomId = 'room_1', personEmail = 'person@example.com', alg = 'sha1', secret = SECRET } = {}) {
  ctx.messages.set(id, { id, roomId, personEmail, text });
  return delivery(ctx.worker, event({ id, roomId, personEmail }), { alg, secret });
}

function posts(ctx) {
  return ctx.calls.filter((call) => call.method === 'POST');
}

// ---------------------------------------------------------------------------
// Signature verification
// ---------------------------------------------------------------------------

test('verifyWebexSignature accepts a valid X-Spark-Signature HMAC-SHA1 hex digest over the raw body', async () => {
  const raw = new TextEncoder().encode('{"hello":"world"}');
  const headers = new Headers({ 'x-spark-signature': hexHmac(SECRET, raw, 'sha1') });
  assert.equal(await verifyWebexSignature(raw, headers, SECRET), true);
});

test('verifyWebexSignature rejects a tampered body or wrong secret', async () => {
  const raw = new TextEncoder().encode('{"hello":"world"}');
  const headers = new Headers({ 'x-spark-signature': hexHmac(SECRET, raw, 'sha1') });
  assert.equal(await verifyWebexSignature(new TextEncoder().encode('{"hello":"there"}'), headers, SECRET), false);
  assert.equal(await verifyWebexSignature(raw, headers, 'other-secret'), false);
});

test('verifyWebexSignature accepts SHA-256 from an X-Webex-Signature pair list and prefers a supported pair', async () => {
  const raw = new TextEncoder().encode('{"example":"webhook"}');
  const sha512 = hexHmac(SECRET, raw, 'sha512');
  const sha256 = hexHmac(SECRET, raw, 'sha256');
  const headers = new Headers({ 'x-webex-signature': `SHA-512=${'0'.repeat(128)}, SHA-256=${sha256}` });
  assert.equal(await verifyWebexSignature(raw, headers, SECRET), true);

  const good512 = new Headers({ 'x-webex-signature': `SHA-512=${sha512}, SHA-256=${'0'.repeat(64)}` });
  assert.equal(await verifyWebexSignature(raw, good512, SECRET), true);

  const bad = new Headers({ 'x-webex-signature': `SHA-256=${'1'.repeat(64)}` });
  assert.equal(await verifyWebexSignature(raw, bad, SECRET), false);

  const unsupported = new Headers({ 'x-webex-signature': `MD5=${sha256}` });
  assert.equal(await verifyWebexSignature(raw, unsupported, SECRET), false);
});

test('verifyWebexSignature returns false without a secret or signature header', async () => {
  const raw = new TextEncoder().encode('{}');
  assert.equal(await verifyWebexSignature(raw, new Headers(), SECRET), false);
  assert.equal(await verifyWebexSignature(raw, new Headers({ 'x-spark-signature': 'abc' }), ''), false);
});

test('timingSafeEqualString matches only equal strings', () => {
  assert.equal(timingSafeEqualString('abc', 'abc'), true);
  assert.equal(timingSafeEqualString('abc', 'abd'), false);
  assert.equal(timingSafeEqualString('abc', 'abcd'), false);
});

// ---------------------------------------------------------------------------
// Reply selection
// ---------------------------------------------------------------------------

test('replyFor handles hi/hello/help/feedback/privacy/about and falls back', () => {
  assert.equal(replyFor('hi').command, 'greeting');
  assert.equal(replyFor('Hello!').command, 'greeting');
  assert.equal(replyFor('help').command, 'help');
  assert.equal(replyFor('@Rewuu Feedback help').command, 'help');
  assert.equal(replyFor('feedback').command, 'feedback');
  assert.equal(replyFor('privacy').command, 'privacy');
  assert.equal(replyFor('about').command, 'about');
  assert.equal(replyFor('something else').command, 'fallback');
  assert.equal(replyFor('').command, 'fallback');
});

test('reply text uses the approved Rewuu wording and real https://rewuu.com links', () => {
  for (const value of Object.values(REPLIES)) {
    assert.match(value, /Rewuu/);
    for (const match of value.matchAll(/https?:\/\/[^\s)]+/g)) {
      assert.match(match[0], /^https:\/\/rewuu\.com(\/|$)/);
    }
    assert.doesNotMatch(value, /nofollow|backlink|SEO|link building|ranking/i);
  }
  assert.match(REPLIES.help, /https:\/\/rewuu\.com/);
  assert.match(REPLIES.feedback, /https:\/\/rewuu\.com\/signup/);
  assert.match(REPLIES.privacy, /https:\/\/rewuu\.com\/privacy/);
  assert.match(REPLIES.about, /AI customer feedback software/);
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

test('GET /health returns the service JSON', async () => {
  const { worker } = makeWorker();
  const res = await worker.fetch(new Request('https://bot.example/health'), ENV);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, service: SERVICE_NAME, version: SERVICE_VERSION });
});

test('GET / serves the status page and GET /webex/webhook is 405', async () => {
  const { worker } = makeWorker();
  const page = await worker.fetch(new Request('https://bot.example/'), ENV);
  assert.equal(page.status, 200);
  const body = await page.text();
  assert.match(body, /Rewuu Feedback Bot/);
  assert.match(body, /https:\/\/rewuu\.com\/signup/);
  assert.match(body, /AI customer feedback software/);

  const wrongMethod = await worker.fetch(new Request('https://bot.example/webex/webhook'), ENV);
  assert.equal(wrongMethod.status, 405);

  const missing = await worker.fetch(new Request('https://bot.example/nope'), ENV);
  assert.equal(missing.status, 404);
});

// ---------------------------------------------------------------------------
// Webhook behaviour
// ---------------------------------------------------------------------------

test('valid hi webhook fetches the message text and replies in the same room', async () => {
  const ctx = makeWorker();
  const res = await deliverText(ctx, 'hi', { id: 'msg_hi' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, replied: true, command: 'greeting' });
  const [, reply] = ctx.calls;
  assert.equal(ctx.calls[0].url, 'https://webexapis.com/v1/messages/msg_hi');
  assert.equal(ctx.calls[0].init.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(reply.url, 'https://webexapis.com/v1/messages');
  assert.equal(reply.init.method, 'POST');
  assert.equal(reply.init.headers.authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(reply.body, { roomId: 'room_1', markdown: REPLIES.greeting });
});

test('help, feedback, privacy and about produce their replies', async () => {
  for (const [text, command, expected] of [
    ['help', 'help', REPLIES.help],
    ['feedback', 'feedback', REPLIES.feedback],
    ['privacy', 'privacy', REPLIES.privacy],
    ['about', 'about', REPLIES.about],
  ]) {
    const ctx = makeWorker();
    const res = await deliverText(ctx, text, { id: `msg_${command}` });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).command, command);
    assert.equal(posts(ctx)[0].body.markdown, expected);
  }
});

test('a message with the text already in the payload skips the extra fetch', async () => {
  const { worker, calls } = makeWorker();
  const res = await delivery(worker, {
    resource: 'messages',
    event: 'created',
    data: { id: 'msg_inline', roomId: 'room_1', personEmail: 'person@example.com', text: 'help' },
  });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
});

test('an X-Webex-Signature SHA-256 delivery is accepted', async () => {
  const ctx = makeWorker();
  const res = await deliverText(ctx, 'help', { id: 'msg_sha256', alg: 'sha256' });
  assert.equal(res.status, 200);
  assert.equal(posts(ctx).length, 1);
});

test('a missing or invalid signature is rejected with 401 and no Webex call', async () => {
  const ctx = makeWorker();
  const raw = JSON.stringify(event());
  const missing = await ctx.worker.fetch(
    new Request('https://bot.example/webex/webhook', { method: 'POST', body: raw }),
    ENV,
  );
  assert.equal(missing.status, 401);
  const bad = await delivery(ctx.worker, event(), { secret: 'wrong-secret' });
  assert.equal(bad.status, 401);
  assert.equal(ctx.calls.length, 0);
});

test('webhook without a configured secret returns 500', async () => {
  const ctx = makeWorker();
  const raw = JSON.stringify(event());
  const res = await ctx.worker.fetch(
    new Request('https://bot.example/webex/webhook', {
      method: 'POST',
      headers: { 'x-spark-signature': hexHmac(SECRET, raw, 'sha1') },
      body: raw,
    }),
    { WEBEX_BOT_TOKEN: TOKEN },
  );
  assert.equal(res.status, 500);
  assert.equal(ctx.calls.length, 0);
});

test('messages from any @webex.bot sender are ignored (no reply loops)', async () => {
  const ctx = makeWorker();
  const res = await delivery(ctx.worker, event({ id: 'msg_bot', personEmail: 'rewuu-feedback@webex.bot' }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ignored, 'bot_sender');
  assert.equal(ctx.calls.length, 0);
});

test('a fetched message whose sender is a bot is also ignored', async () => {
  const ctx = makeWorker();
  ctx.messages.set('msg_bot2', { id: 'msg_bot2', roomId: 'room_1', personEmail: 'other@webex.bot', text: 'hi' });
  const res = await delivery(ctx.worker, event({ id: 'msg_bot2' }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ignored, 'bot_sender');
  assert.equal(posts(ctx).length, 0);
});

test('a repeated message id is de-duplicated', async () => {
  const ctx = makeWorker();
  const first = await deliverText(ctx, 'help', { id: 'msg_dup' });
  const second = await deliverText(ctx, 'help', { id: 'msg_dup' });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).duplicate, true);
  assert.equal(posts(ctx).length, 1);
});

test('non-message events and missing room ids are ignored', async () => {
  const ctx = makeWorker();
  const other = await delivery(ctx.worker, { resource: 'memberships', event: 'created', data: { id: 'm_1' } });
  assert.equal(other.status, 200);
  assert.equal((await other.json()).ignored, 'unsupported_event');

  const noRoom = await delivery(ctx.worker, event({ id: 'msg_noroom', roomId: undefined }));
  assert.equal(noRoom.status, 200);
  assert.equal((await noRoom.json()).ignored, 'missing_room');
  assert.equal(ctx.calls.length, 0);
});

test('a failing Webex send returns 502; a failing message fetch returns 502; missing token returns 500', async () => {
  const sendFails = makeWorker({ sendStatus: 500 });
  const res = await deliverText(sendFails, 'help', { id: 'msg_fail' });
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, 'webex_send_failed');

  const fetchFails = makeWorker({ fetchMessageStatus: 500 });
  const fetchRes = await deliverText(fetchFails, 'help', { id: 'msg_fetchfail' });
  assert.equal(fetchRes.status, 502);
  assert.equal((await fetchRes.json()).error, 'webex_message_fetch_failed');

  const noToken = makeWorker();
  const raw = JSON.stringify(event({ id: 'msg_notoken' }));
  const tokenRes = await noToken.worker.fetch(
    new Request('https://bot.example/webex/webhook', {
      method: 'POST',
      headers: { 'x-spark-signature': hexHmac(SECRET, raw, 'sha1') },
      body: raw,
    }),
    { WEBEX_WEBHOOK_SECRET: SECRET },
  );
  assert.equal(tokenRes.status, 500);
  assert.equal((await tokenRes.json()).error, 'bot_token_not_configured');
});

test('the default export exposes fetch', () => {
  assert.equal(typeof workerDefault.fetch, 'function');
});

// ---------------------------------------------------------------------------
// Public wording
// ---------------------------------------------------------------------------

test('public copy has no banned phrases', async () => {
  const findings = await scanPublicCopy();
  assert.deepEqual(findings, []);
});

test('the wording scan still catches a banned phrase', () => {
  assert.ok(findBannedPhrases('This is an interview question').length > 0);
  assert.ok(findBannedPhrases('Collect CSAT scores').length > 0);
  assert.equal(findBannedPhrases('Rewuu Feedback Forms is AI customer feedback software').length, 0);
});
