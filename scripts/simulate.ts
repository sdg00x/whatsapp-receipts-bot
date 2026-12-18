// Runs a fake WhatsApp conversation through the bot with no Twilio and no API key.
// Usage: npm run simulate
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleMessage } from "../src/bot.ts";
import { renderDashboard } from "../src/dashboard.ts";
import { Store } from "../src/store.ts";
import { toXeroBillsCsv } from "../src/xero.ts";

const dir = mkdtempSync(join(tmpdir(), "receipts-"));
const store = new Store(dir);
const from = "whatsapp:+447700900123"; // Ofcom drama number, not a real person
const deps = { store, exportUrl: () => "https://your-server.example/u/demo/xero.csv" };

const conversation: [string, string][] = [
  ["2026-11-03", "£52.40 fuel at Shell"],
  ["2026-11-05", "got paid £1,250 rent received #flat2"],
  ["2026-11-08", "£180 boiler repair from Northside Plumbing #flat2"],
  ["2026-11-12", "£34.99 broadband at Vodafone"],
  ["2026-11-19", "£95 accountant fee to Clearbooks Ltd"],
  ["2026-11-21", "£64 client lunch at Dishoom"],
  ["2026-11-28", "got paid £1,250 rent received #flat5"],
  ["2026-12-02", "£220 letting agent fee to Bridge Lettings #flat5"],
  ["2026-12-04", "£18.50 parking at NCP"],
  ["2026-12-09", "£120 instagram ads"],
  ["2026-12-10", "summary"],
];

for (const [day, text] of conversation) {
  const reply = await handleMessage({ from, body: text, media: [], now: new Date(`${day}T12:00:00Z`) }, deps);
  console.log(`\n> ${text}\n${reply}`);
}

const out = join(process.cwd(), "examples");
writeFileSync(join(out, "xero-bills.csv"), toXeroBillsCsv(store.list(from)));
writeFileSync(join(out, "dashboard.html"), renderDashboard(store.list(from), "xero-bills.csv", "2026-12-10"));
console.log(`\nWrote examples/xero-bills.csv and examples/dashboard.html`);
