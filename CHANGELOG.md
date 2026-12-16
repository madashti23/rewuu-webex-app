# Changelog

## 1.0.0 — 2026-12-16

- First public release of Rewuu Feedback Bot for Cisco Webex.
- Webhook receiver at `POST /webex/webhook` with `X-Webex-Signature` (HMAC-SHA256/512) and `X-Spark-Signature` (HMAC-SHA1 hex) verification over the raw request body.
- Replies to `hi`, `hello`, `help`, `feedback`, `privacy`, and `about` with a link to Rewuu Feedback Forms.
- Ignores messages from bots, prevents reply loops, and de-duplicates retried message events.
- `GET /health` health check and `GET /` status page.
- Zero dependencies; runs on the Cloudflare Workers Free plan.
