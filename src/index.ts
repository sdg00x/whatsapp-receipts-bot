import express from "express";
import { createHmac } from "node:crypto";
import { handleMessage } from "./bot.ts";
import { renderDashboard } from "./dashboard.ts";
import { aiEnabled } from "./extract.ts";
import { Store } from "./store.ts";
import { downloadMedia, twiml, validTwilioSignature } from "./twilio.ts";
import { toXeroBillsCsv } from "./xero.ts";

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const SECRET = process.env.EXPORT_SECRET || process.env.TWILIO_AUTH_TOKEN || "dev-only-secret";

const store = new Store();
const app = express();
app.use(express.urlencoded({ extended: false }));

// Each user gets a private link. The token is an HMAC of their number, so links can't be guessed.
const tokenFor = (from: string) => createHmac("sha256", SECRET).update(from).digest("hex").slice(0, 24);
const userForToken = (token: string) => store.list().map((r) => r.from).find((f) => tokenFor(f) === token);
const exportUrl = (from: string) => `${PUBLIC_URL}/u/${tokenFor(from)}/xero.csv`;

app.post("/webhook/whatsapp", async (req, res) => {
  const params = req.body as Record<string, string>;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (authToken && !validTwilioSignature(authToken, req.header("X-Twilio-Signature"), `${PUBLIC_URL}${req.originalUrl}`, params)) {
    res.status(403).send("Bad signature");
    return;
  }

  try {
    const media = [];
    for (let i = 0; i < Number(params.NumMedia || 0); i++) {
      if (params[`MediaUrl${i}`]) media.push(await downloadMedia(params[`MediaUrl${i}`]));
    }
    const reply = await handleMessage({ from: params.From, body: params.Body ?? "", media }, { store, exportUrl });
    res.type("text/xml").send(twiml(reply));
  } catch (err) {
    console.error(err);
    res.type("text/xml").send(twiml("Something went wrong reading that. Try again in a minute."));
  }
});

app.get("/u/:token/xero.csv", (req, res) => {
  const from = userForToken(req.params.token);
  if (!from) { res.status(404).send("Not found"); return; }
  res.type("text/csv").attachment("xero-bills.csv").send(toXeroBillsCsv(store.list(from)));
});

app.get("/u/:token", (req, res) => {
  const from = userForToken(req.params.token);
  if (!from) { res.status(404).send("Not found"); return; }
  res.send(renderDashboard(store.list(from), `/u/${req.params.token}/xero.csv`, new Date().toISOString().slice(0, 10)));
});

app.get("/health", (_req, res) => { res.json({ ok: true, ai: aiEnabled() }); });

app.listen(PORT, () => {
  console.log(`Receipts bot on ${PUBLIC_URL} (${aiEnabled() ? "AI on" : "mock mode, no API key"})`);
  console.log(`Point your Twilio WhatsApp number's webhook at ${PUBLIC_URL}/webhook/whatsapp`);
});
