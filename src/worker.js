/**
 * Rewuu Feedback Bot — Cisco Webex bot (Cloudflare Worker, zero dependencies).
 *
 * Routes:
 *   GET  /                 status / landing page
 *   GET  /health           JSON health check
 *   POST /webex/webhook    Webex message webhook receiver
 *
 * The bot replies to hi / hello / help / feedback / privacy / about in Webex with a
 * link to Rewuu Feedback Forms (https://rewuu.com). Incoming webhooks are verified
 * with X-Webex-Signature (HMAC-SHA256/512) when present, falling back to
 * X-Spark-Signature (HMAC-SHA1 hex) over the unmodified raw request body.
 */

export const SERVICE_NAME = 'rewuu-webex-bot';
export const SERVICE_VERSION = '1.0.0';

export const REWUU_SITE_URL = 'https://rewuu.com';
export const REWUU_SIGNUP_URL = 'https://rewuu.com/signup';
export const REWUU_PRIVACY_URL = 'https://rewuu.com/privacy';
export const GITHUB_REPO_URL = 'https://github.com/madashti23/rewuu-webex-app';
export const DEFAULT_WEBEX_API_BASE_URL = 'https://webexapis.com/v1';

export const REPLIES = {
  greeting: "Hi! I'm **Rewuu Feedback Bot**. Type `help` to see what I can do.",
  help: '**Rewuu Feedback Bot** shares a link to **Rewuu Feedback Forms** in Webex.\n\n'
    + '- `feedback` — get your Rewuu feedback form link\n'
    + '- `privacy` — privacy policy\n'
    + '- `help` — this message\n\n'
    + 'Open https://rewuu.com to create a form. Rewuu is AI customer feedback software.',
  feedback: 'Ready to collect feedback? Open https://rewuu.com/signup to create a **Rewuu Feedback Forms** account, then share your form link. The app is free.',
  privacy: 'Rewuu privacy policy: https://rewuu.com/privacy',
  about: 'Rewuu builds **AI customer feedback software**. Rewuu Feedback Forms turns questions into short, natural conversations: customers answer in their own words and Rewuu follows up on what matters to them.',
  fallback: 'I can share a link to **Rewuu Feedback Forms**. Type `help` to see what I can do.',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'",
};

const MAX_SEEN_MESSAGES = 500;

function json(data, { status = 200 } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function html(markup, status = 200) {
  return new Response(markup, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Length-independent constant-time string comparison for equal-length hex digests. */
export function timingSafeEqualString(a, b) {
  const left = String(a ?? '');
  const right = String(b ?? '');
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacHex(secret, rawBytes, hash) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, rawBytes);
  return toHex(signature);
}

/**
 * Verify a Webex webhook delivery against its raw request body.
 * Prefers X-Webex-Signature (comma-separated algorithm=hex pairs; SHA-256 / SHA-512)
 * and falls back to X-Spark-Signature (HMAC-SHA1 hex) when the newer header is absent.
 */
export async function verifyWebexSignature(rawBody, headers, secret) {
  if (!secret || typeof secret !== 'string') return false;
  const rawBytes = rawBody instanceof Uint8Array ? rawBody : new TextEncoder().encode(String(rawBody ?? ''));

  const multi = headers.get('x-webex-signature');
  if (multi) {
    let supported = 0;
    for (const part of multi.split(',')) {
      const pair = part.trim();
      const eq = pair.indexOf('=');
      if (eq < 1) continue;
      const algorithm = pair.slice(0, eq).trim().toUpperCase();
      const digest = pair.slice(eq + 1).trim().toLowerCase();
      const hash = algorithm === 'SHA-256' ? 'SHA-256' : algorithm === 'SHA-512' ? 'SHA-512' : null;
      if (!hash) continue;
      supported += 1;
      const expected = await hmacHex(secret, rawBytes, hash);
      if (timingSafeEqualString(expected, digest)) return true;
    }
    // Docs: reject a request if no supported signature verifies.
    return false;
  }

  const spark = headers.get('x-spark-signature');
  if (!spark) return false;
  const expected = await hmacHex(secret, rawBytes, 'SHA-1');
  return timingSafeEqualString(expected, spark.trim().toLowerCase());
}

function isBotEmail(email) {
  return typeof email === 'string' && /@webex\.bot\s*$/i.test(email);
}

/**
 * Pick the reply for an incoming message. Mentions are ignored by matching whole
 * words anywhere in the text, so "@Rewuu Feedback help" and "help" both work.
 */
export function replyFor(text) {
  const value = String(text ?? '').toLowerCase();
  if (/\bhi\b/.test(value) || /\bhello\b/.test(value)) return { command: 'greeting', markdown: REPLIES.greeting };
  if (/\bhelp\b/.test(value)) return { command: 'help', markdown: REPLIES.help };
  if (/\bfeedback\b/.test(value)) return { command: 'feedback', markdown: REPLIES.feedback };
  if (/\bprivacy\b/.test(value)) return { command: 'privacy', markdown: REPLIES.privacy };
  if (/\babout\b/.test(value)) return { command: 'about', markdown: REPLIES.about };
  return { command: 'fallback', markdown: REPLIES.fallback };
}

function renderLandingPage() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rewuu Feedback Bot — Webex bot for Rewuu Feedback Forms</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; background: #0d0d0f; color: #f3f3f4; }
  main { max-width: 720px; margin: 0 auto; padding: 56px 24px 72px; }
  .badge { display: inline-block; font-size: 13px; letter-spacing: .02em; padding: 4px 10px; border: 1px solid #3a3a40; border-radius: 999px; color: #c9c9cf; }
  h1 { font-size: 36px; line-height: 1.15; margin: 18px 0 12px; }
  p { color: #c9c9cf; }
  code { background: #1d1d22; padding: 2px 6px; border-radius: 6px; color: #f3f3f4; }
  pre { background: #1d1d22; padding: 14px 16px; border-radius: 10px; overflow-x: auto; }
  .links a { color: #fff; margin-right: 18px; }
  footer { margin-top: 44px; color: #8a8a93; font-size: 14px; }
</style>
</head>
<body>
<main>
  <span class="badge">Cisco Webex bot · ${escapeHtml(SERVICE_NAME)} v${escapeHtml(SERVICE_VERSION)}</span>
  <h1>Rewuu Feedback Bot</h1>
  <p>Rewuu builds AI customer feedback software. Rewuu Feedback Bot shares a link to
     <strong>Rewuu Feedback Forms</strong> in Webex. Add the bot to a Webex space and type
     <code>hi</code>, <code>help</code>, or <code>feedback</code> to get started.</p>
  <h2>Commands</h2>
  <pre>hi / hello   greeting
help         what the bot can do
feedback     link to Rewuu Feedback Forms
privacy      privacy policy
about        about Rewuu</pre>
  <p class="links">
    <a href="${REWUU_SITE_URL}">rewuu.com</a>
    <a href="${REWUU_SIGNUP_URL}">Create a free account</a>
    <a href="${REWUU_PRIVACY_URL}">Privacy</a>
    <a href="${GITHUB_REPO_URL}">Source code</a>
  </p>
  <footer>Rewuu Feedback Bot is free to use. It replies only when someone messages the bot or mentions it in a Webex space.</footer>
</main>
</body>
</html>`;
}

/**
 * Build the Worker. `fetchImpl` is injectable so the Webex API call can be stubbed in tests.
 */
export function createWorker({ fetchImpl = (...args) => fetch(...args) } = {}) {
  const seenMessageIds = new Set();

  function isDuplicate(id) {
    return Boolean(id) && seenMessageIds.has(id);
  }

  function rememberMessage(id) {
    if (!id) return;
    seenMessageIds.add(id);
    if (seenMessageIds.size > MAX_SEEN_MESSAGES) {
      const oldest = seenMessageIds.values().next().value;
      seenMessageIds.delete(oldest);
    }
  }

  /** Webex message events do not carry the text, so read the message by id with the bot token. */
  async function getMessage(env, messageId) {
    const token = env?.WEBEX_BOT_TOKEN;
    if (!token) return { ok: false, status: 500, error: 'bot_token_not_configured' };
    const base = String(env?.WEBEX_API_BASE_URL || DEFAULT_WEBEX_API_BASE_URL).replace(/\/+$/, '');
    let response;
    try {
      response = await fetchImpl(`${base}/messages/${encodeURIComponent(messageId)}`, {
        method: 'GET',
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      });
    } catch {
      return { ok: false, status: 502, error: 'webex_message_fetch_failed' };
    }
    if (!response.ok) {
      return { ok: false, status: 502, error: 'webex_message_fetch_failed', upstreamStatus: response.status };
    }
    try {
      return { ok: true, message: await response.json() };
    } catch {
      return { ok: false, status: 502, error: 'webex_message_fetch_failed' };
    }
  }

  async function sendMessage(env, roomId, markdown) {
    const token = env?.WEBEX_BOT_TOKEN;
    if (!token) return { ok: false, status: 500, error: 'bot_token_not_configured' };
    const base = String(env?.WEBEX_API_BASE_URL || DEFAULT_WEBEX_API_BASE_URL).replace(/\/+$/, '');
    let response;
    try {
      response = await fetchImpl(`${base}/messages`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json; charset=utf-8',
          accept: 'application/json',
        },
        body: JSON.stringify({ roomId, markdown }),
      });
    } catch {
      return { ok: false, status: 502, error: 'webex_send_failed' };
    }
    if (!response.ok) {
      return { ok: false, status: 502, error: 'webex_send_failed', upstreamStatus: response.status };
    }
    return { ok: true, status: 200 };
  }

  async function handleWebhook(request, env) {
    const secret = env?.WEBEX_WEBHOOK_SECRET;
    if (!secret) return json({ ok: false, error: 'webhook_secret_not_configured' }, { status: 500 });

    const rawBytes = new Uint8Array(await request.arrayBuffer());
    const valid = await verifyWebexSignature(rawBytes, request.headers, secret);
    if (!valid) return json({ ok: false, error: 'invalid_signature' }, { status: 401 });

    let event;
    try {
      event = JSON.parse(new TextDecoder().decode(rawBytes));
    } catch {
      return json({ ok: false, error: 'invalid_json' }, { status: 400 });
    }

    if (!event || event.resource !== 'messages' || event.event !== 'created') {
      return json({ ok: true, ignored: 'unsupported_event' });
    }

    const data = event.data || {};
    const senderEmail = data.personEmail;
    // Never answer another bot (this also prevents reply loops with our own messages).
    if (isBotEmail(senderEmail)) return json({ ok: true, ignored: 'bot_sender' });
    const ownEmail = env?.WEBEX_BOT_EMAIL;
    if (ownEmail && String(senderEmail || '').toLowerCase() === String(ownEmail).toLowerCase()) {
      return json({ ok: true, ignored: 'self' });
    }
    const roomId = data.roomId;
    if (!roomId) return json({ ok: true, ignored: 'missing_room' });
    if (isDuplicate(data.id)) return json({ ok: true, duplicate: true });

    // The messages/created event has no text field; fetch the message body by id.
    let text = data.text;
    if (typeof text !== 'string') {
      const fetched = await getMessage(env, data.id);
      if (!fetched.ok) {
        return json({ ok: false, error: fetched.error, upstreamStatus: fetched.upstreamStatus }, { status: fetched.status });
      }
      if (isBotEmail(fetched.message?.personEmail)) return json({ ok: true, ignored: 'bot_sender' });
      text = typeof fetched.message?.text === 'string' ? fetched.message.text : '';
    }

    const reply = replyFor(text);
    const sent = await sendMessage(env, roomId, reply.markdown);
    if (!sent.ok) {
      return json({ ok: false, error: sent.error, upstreamStatus: sent.upstreamStatus }, { status: sent.status });
    }
    rememberMessage(data.id);
    return json({ ok: true, replied: true, command: reply.command });
  }

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, '');

      if (request.method === 'GET' && path === '/') return html(renderLandingPage());
      if (request.method === 'GET' && path === '/health') {
        return json({ ok: true, service: SERVICE_NAME, version: SERVICE_VERSION });
      }
      if (path === '/webex/webhook') {
        if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, { status: 405 });
        return handleWebhook(request, env);
      }
      return json({ ok: false, error: 'not_found' }, { status: 404 });
    },
  };
}

export default createWorker();
