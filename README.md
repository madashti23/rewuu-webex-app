# Rewuu Feedback Bot — Cisco Webex

A **$0 Cisco Webex bot** that shares a link to **Rewuu Feedback Forms** in Webex. It runs as a zero-dependency **Cloudflare Worker** on the Workers Free plan.

- **Company:** Rewuu
- **Product:** Rewuu Feedback Forms
- **Category:** AI customer feedback software
- **Bot name:** Rewuu Feedback
- **Bot username:** `rewuu-feedback` (`rewuu-feedback@webex.bot`)
- **Website:** [https://rewuu.com](https://rewuu.com)

## What it does

| Message to the bot | Reply |
| --- | --- |
| `hi` / `hello` | Greeting and a pointer to `help`. |
| `help` | Command list and a link to Rewuu. |
| `feedback` | A link to create a free Rewuu Feedback Forms account and share a form link. |
| `privacy` | Link to the Rewuu privacy policy. |
| `about` | What Rewuu and Rewuu Feedback Forms do. |
| anything else | A short hint to type `help`. |

The bot only replies with links to the live `https://rewuu.com` site. It does not call a Rewuu API, create forms, or store messages.

## Routes

| Route | Method | Response |
| --- | --- | --- |
| `/` | GET | Status page with the bot commands and links to Rewuu. |
| `/health` | GET | `{ "ok": true, "service": "rewuu-webex-bot", "version": "1.0.0" }` |
| `/webex/webhook` | POST | Webex message webhook receiver. |

## How the webhook works

1. Webex posts a `messages` / `created` event to `/webex/webhook`.
2. The Worker verifies the delivery against the **unmodified raw request body**:
   - `X-Webex-Signature` (preferred) carries comma-separated `SHA-256=<hex>` / `SHA-512=<hex>` pairs;
   - `X-Spark-Signature` (fallback) carries an HMAC-SHA1 hex digest.
   Digests are compared in constant time; requests without a valid signature get `401`.
3. Messages from any `@webex.bot` sender are ignored, so the bot can never answer itself or another bot.
4. Webex message events do not include the message text, so the Worker reads the message with `GET https://webexapis.com/v1/messages/{id}` using the bot token, then picks a reply.
5. Retried deliveries are de-duplicated by message id (best effort, per Worker isolate, last 500 ids).
6. The reply is posted with `POST https://webexapis.com/v1/messages` using the bot access token and `{ roomId, markdown }`.

In group spaces Webex only delivers message events that mention the bot; in 1:1 spaces the bot sees every message. The reply matcher looks for whole words (`help`, `feedback`, …), so both `help` and an @mention followed by `help` work.

## Webex API calls

| Purpose | Request |
| --- | --- |
| Read the message | `GET https://webexapis.com/v1/messages/{id}` with `Authorization: Bearer <bot token>` |
| Send a reply | `POST https://webexapis.com/v1/messages` with `Authorization: Bearer <bot token>` and `{ "roomId": "...", "markdown": "..." }` |
| Register the webhook | `POST https://webexapis.com/v1/webhooks` with `{ "name", "targetUrl", "resource": "messages", "event": "created", "secret" }` |

## Setup

1. Create the bot at [developer.webex.com/my-apps/new/bot](https://developer.webex.com/my-apps/new/bot): name **Rewuu Feedback**, username `rewuu-feedback`, icon `assets/icon-512x512.png` (exactly 512×512 PNG), and the App Hub description from `MARKETPLACE_LISTING.md`.
2. Copy the bot access token — Webex shows it once. Keep it in a secrets manager; never commit it.
3. Deploy the Worker:

   ```bash
   npx wrangler deploy
   ```

4. Set the secrets:

   ```bash
   npx wrangler secret put WEBEX_BOT_TOKEN
   npx wrangler secret put WEBEX_WEBHOOK_SECRET
   ```

5. Register the webhook (run once, after both secrets are set):

   ```bash
   curl -X POST https://webexapis.com/v1/webhooks \
     -H "Authorization: Bearer $WEBEX_BOT_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "name": "Rewuu Feedback Bot messages",
       "targetUrl": "https://rewuu-webex-bot.<your-subdomain>.workers.dev/webex/webhook",
       "resource": "messages",
       "event": "created",
       "secret": "'"$WEBEX_WEBHOOK_SECRET"'"
     }'
   ```

6. Message the bot `hi` and then `help` in Webex; confirm `GET /health` returns `"ok": true`.

## Configuration

Variables (`wrangler.toml`):

| Name | Default | Notes |
| --- | --- | --- |
| `REWUU_SITE_URL` | `https://rewuu.com` | Shown on the status page. |
| `REWUU_SIGNUP_URL` | `https://rewuu.com/signup` | Free Rewuu account sign-up link. |
| `REWUU_PRIVACY_URL` | `https://rewuu.com/privacy` | Privacy policy link. |
| `WEBEX_API_BASE_URL` | `https://webexapis.com/v1` | Webex REST API base. |
| `WEBEX_BOT_EMAIL` | *(unset)* | Optional; the Worker already ignores any `@webex.bot` sender. |

Secrets (set with `npx wrangler secret put <NAME>`):

| Name | Required | Notes |
| --- | --- | --- |
| `WEBEX_BOT_TOKEN` | yes | Bot access token from the Webex developer portal. |
| `WEBEX_WEBHOOK_SECRET` | yes | The same secret supplied when registering the webhook. |

## Tests

```bash
npm test            # node --test (signature checks, replies, routes)
npm run scan:wording # public-copy wording check
```

## Limits

- Static replies only: the bot does not read or write Rewuu data, and it does not call a Rewuu API.
- Message de-duplication is best effort inside one Worker isolate.
- Webex can disable a webhook after repeated delivery failures; check `/health` and re-enable it from the Webex API if needed.

## License

MIT — see [LICENSE](LICENSE).
