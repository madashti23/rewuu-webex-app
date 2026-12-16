# Webex App Hub listing — Rewuu Feedback Bot

## Listing metadata

- **Submission name:** Rewuu Feedback Forms
- **Bot name:** Rewuu Feedback
- **Bot username:** `rewuu-feedback` (`rewuu-feedback@webex.bot`)
- **Vendor / company:** Rewuu
- **Product category:** AI customer feedback software
- **Price:** Free
- **Website:** https://rewuu.com
- **Privacy policy URL:** https://rewuu.com/privacy
- **Support URL:** https://rewuu.com/docs
- **Source repository:** https://github.com/madashti23/rewuu-webex-app
- **Logo:** `assets/icon-512x512.png` — exactly 512×512 PNG, no Cisco or Webex marks
- **Screenshot:** `assets/screenshot-1.png` — 1152×866 PNG of a Webex space with the bot's help reply
- **App Hub categories (selected):** Productivity, Self Service & Bots
- **Contact:** Mohammed Ali Dashti — madashti23@gmail.com

## Summary (App Hub)

Share your Rewuu feedback form link in Webex without leaving the conversation.

## Description (App Hub)

Rewuu builds AI customer feedback software. Rewuu Feedback Forms turns questions into short, natural conversations: customers answer in their own words and Rewuu follows up on what matters to them. Rewuu Feedback Bot shares a link to Rewuu Feedback Forms in Webex.

Benefits:
- Keep feedback requests in the space where your team already talks.
- Collect answers in customers' own words.
- Start from a free Rewuu Feedback Forms account.

To use Rewuu Feedback Bot, add the bot to a Webex space and type help. You need a free Webex account and a free Rewuu account at https://rewuu.com/signup. The app is free.

## Bot registration description

Rewuu builds AI customer feedback software. Rewuu Feedback Bot replies to hi, hello, help, and feedback with a link to Rewuu Feedback Forms. Add the bot to a Webex space and type help to get started. You need a free Webex account and a free Rewuu account at https://rewuu.com/signup. The app is free.

## Bot commands

| Command | Reply |
| --- | --- |
| `hi` / `hello` | "Hi! I'm **Rewuu Feedback Bot**. Type `help` to see what I can do." |
| `help` | Command list, https://rewuu.com and the line "Rewuu is AI customer feedback software." |
| `feedback` | Link to https://rewuu.com/signup plus how to share a form link. |
| `privacy` | https://rewuu.com/privacy |
| `about` | What Rewuu and Rewuu Feedback Forms do. |
| anything else | "I can share a link to **Rewuu Feedback Forms**. Type `help` to see what I can do." |

## Testing instructions (for the App Hub review team)

1. Add **Rewuu Feedback** (`rewuu-feedback@webex.bot`) to a Webex space, or open a 1:1 chat with it.
2. Send `hi` — expect: "Hi! I'm **Rewuu Feedback Bot**. Type `help` to see what I can do."
3. Send `help` — expect the command list with a link to https://rewuu.com.
4. Send `feedback` — expect a link to https://rewuu.com/signup and the note that the app is free.
5. In a group space, mention the bot and send `help` — expect the same reply.
6. Send an unknown message, e.g. `test` — expect the short hint to type `help`.

No Webex admin role, no Rewuu account and no API key are needed to test the bot replies. The bot never posts unless it is messaged or mentioned.

## App Hub technical notes

- **App type:** Bot (webhook-based, no OAuth scopes).
- **Webhook:** `POST https://rewuu-webex-bot.madashti23.workers.dev/webex/webhook`, resource `messages`, event `created`, signed with a per-registration secret.
- **Webex API used:** `GET https://webexapis.com/v1/messages/{id}` to read the message text, then `POST https://webexapis.com/v1/messages` to reply, both with the bot token.
- **Data:** the Worker reads the message text, room id and sender email from the webhook, replies in the same room, and stores nothing. Message ids are kept in memory only for a short duplicate check.
- **Hosting:** Cloudflare Workers Free plan; zero dependencies.

## Status

- **Gate J:** APPROVED — receipt `daddy/gates/receipts/2026-12-16T11-20-59-168Z-webex-app-hub-build-submit.json`.
- **Bot created:** 2026-12-16 ~16:59 IST — `Rewuu Feedback` (`rewuu-feedback@webex.bot`).
  - App page: https://developer.webex.com/my-apps/rewuu-feedback-rewuu
  - Bot id: `Y2lzY29zcGFyazovL3VzL0FQUExJQ0FUSU9OLzUxYjFhMjViLWE0NTMtNDljMS1iZGQ2LTExZDYzNWRlYWIzMg`
  - Bot person id: `Y2lzY29zcGFyazovL3VzL1BFT1BMRS81MWIxYTI1Yi1hNDUzLTQ5YzEtYmRkNi0xMWQ2MzVkZWFiMzI`
- **Worker:** https://rewuu-webex-bot.madashti23.workers.dev (Workers Free plan; repo commit `d2deaf8`).
- **Webhook:** active — resource `messages`, event `created`, `targetUrl` https://rewuu-webex-bot.madashti23.workers.dev/webex/webhook.
- **Live test (2026-12-16):** 1:1 messages `hello`, `help`, `feedback`, `privacy` returned the expected replies; a group-space @mention with `help` returned the help reply.
- **App Hub submission:** **Submitted 2026-12-16 ~17:16 IST**; status **Submitted** (review ETA 1–3 weeks).
  - Submission view: https://developer.webex.com/my-apps/Y2lzY29zcGFyazovL3VzL0FQUExJQ0FUSU9OLzUxYjFhMjViLWE0NTMtNDljMS1iZGQ2LTExZDYzNWRlYWIzMg
  - Uploaded: description, summary, tagline, 2 categories, support URL, privacy URL, company + website, contact, testing instructions and 1 screenshot (`assets/screenshot-1.png`).
  - KYC: none requested by the form; no KYC form was submitted. The form accepted the contact email `madashti23@gmail.com`; it only recommends a company-domain email.
  - Landing page: the current App Hub submission form has no landing-page field, so none was supplied.
