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
- **App Hub categories:** Productivity, Customer Support, Workflow & Automation (pick up to the form's limit; not Partner Solutions)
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
- **Webex API used:** `POST https://webexapis.com/v1/messages` with the bot token.
- **Data:** the Worker reads the message text, room id and sender email from the webhook, replies in the same room, and stores nothing. Message ids are kept in memory only for a short duplicate check.
- **Hosting:** Cloudflare Workers Free plan; zero dependencies.

## Status

- Gate J: APPROVED — receipt `daddy/gates/receipts/2026-12-16T11-20-59-168Z-webex-app-hub-build-submit.json`.
- Bot created: pending.
- App Hub submission: pending.
- Landing page: Webex asks for a public page on the organization's web domain that is solely about the app; rewuu.com does not have a dedicated Rewuu Feedback Bot page yet.
