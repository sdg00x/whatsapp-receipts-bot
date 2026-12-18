# WhatsApp Receipts Bot

Snap a receipt, send a voice note or type "£45 fuel at Shell" on WhatsApp. The bot reads it, puts it in the right HMRC category, and keeps your books ready for Xero and Making Tax Digital.

Built for UK sole traders and landlords who hate admin. No new app to learn, it lives in the chat they already use.

![Dashboard](docs/dashboard.png)

## The problem

From April 2026, Making Tax Digital means sole traders and landlords earning over £50k have to keep digital records and send HMRC quarterly updates. Most of them keep receipts in a carrier bag and send their accountant a shoebox once a year. Bookkeeping apps exist, but people don't open them.

## What it does

- **Photo of a receipt**: Claude reads the merchant, date, total and VAT
- **Voice note**: transcribed, then read the same way
- **Text message**: "got paid £600 by Lewis Plumbing", "£120 boiler repair #flat2"
- **Categorises** every item using the same expense fields HMRC uses for MTD quarterly updates
- **Landlords** tag a property with `#flat2` and get per-property totals
- **Flags** costs HMRC won't allow (like client lunches) but keeps them on record
- **Asks for help** when it isn't sure, so nothing wrong slips through
- **Exports** a Xero bills CSV, with properties as a tracking category
- **Quarter summary** on demand: money in, money out, profit, by category and by property

## A real conversation (from `npm run simulate`)

```
> £180 boiler repair from Northside Plumbing #flat2
Logged £180.00 at Northside Plumbing
Repairs and maintenance · 2026-11-08 · flat2

> £64 client lunch at Dishoom
Logged £64.00 at Dishoom
Business entertainment (not allowable) · 2026-11-21
Heads up: HMRC doesn't allow this one against tax, but it's kept for your records.

> summary
Q3 2026-27 so far (10 items)
Income: £2,500.00
Expenses: £720.89
Profit: £1,779.11

By property:
  flat2: in £1,250.00, out £180.00
  flat5: in £1,250.00, out £220.00
```

Commands: `summary`, `export`, `undo`, `fix 12.50`, `cat travel`, `help`.

## How it works

```mermaid
flowchart LR
  A[WhatsApp] -->|Twilio webhook| B[Express server]
  B --> C{Photo, voice or text?}
  C -->|photo| D[Claude vision]
  C -->|voice| E[Whisper] --> F
  C -->|text| F[Claude, or rule parser in mock mode]
  D --> G[Validate + store in pence]
  F --> G
  G --> H[Reply on WhatsApp]
  G --> I[Dashboard + Xero CSV + MTD quarter totals]
```

A few choices worth calling out:

- **Money is stored as integer pence**, never floats, so totals can't drift (0.1 + 0.2 stays 30p)
- **Twilio signatures are checked** on every webhook, so nobody else can post fake receipts
- **Private links** for each user's dashboard and export are an HMAC of their number, so they can't be guessed
- **The AI output is validated** before it's saved. If Claude returns a category that doesn't exist, it falls back to "Other" instead of breaking the books
- **Mock mode**: with no API key it still works on text messages using a rule-based parser, so you can demo it anywhere

## Run it

```bash
npm install
cp .env.example .env     # add keys, or leave empty for mock mode
npm run simulate         # fake conversation, writes examples/
npm test
npm start                # server on :3000
```

To go live, buy a Twilio WhatsApp number (or use the sandbox) and set its incoming message webhook to `https://your-server/webhook/whatsapp`.

## Stack

TypeScript, Node, Express, Claude (vision + text), OpenAI Whisper for voice notes, Twilio WhatsApp.

## Not included here

Sending the quarterly update to HMRC needs the app registered with HMRC's MTD APIs and tested in their sandbox. That step, plus a direct Xero API sync instead of CSV, is what a production setup adds.

---

Built by **Samuel Ayo**. Want this set up for your business or your clients? [aystoai.com](https://aystoai.com)
