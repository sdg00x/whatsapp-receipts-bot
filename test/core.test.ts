import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac } from "node:crypto";
import { decimal, formatPounds, toPence } from "../src/money.ts";
import { ruleBasedParse } from "../src/extract.ts";
import { quarterFor, summarise } from "../src/mtd.ts";
import { Store } from "../src/store.ts";
import { toXeroBillsCsv } from "../src/xero.ts";
import { handleMessage } from "../src/bot.ts";
import { validTwilioSignature } from "../src/twilio.ts";

delete process.env.ANTHROPIC_API_KEY; // tests always run in mock mode
const now = new Date("2026-11-10T10:00:00Z");

test("money stays exact in pence", () => {
  assert.equal(toPence("12.5"), 1250);
  assert.equal(toPence("£1,250.99"), 125099);
  assert.equal(toPence(0.1) + toPence(0.2), 30); // no 0.30000000000000004
  assert.equal(formatPounds(125099), "£1,250.99");
  assert.equal(decimal(5), "0.05");
  assert.throws(() => toPence("12.345"));
});

test("rule parser reads amount, merchant, category and property", () => {
  const r = ruleBasedParse("£180 boiler repair from Northside Plumbing #flat2", now)!;
  assert.equal(r.totalPence, 18000);
  assert.equal(r.category, "maintenanceCosts");
  assert.equal(r.merchant, "Northside Plumbing");
  assert.equal(r.property, "flat2");
  assert.equal(r.kind, "expense");
});

test("income and longer keywords win", () => {
  assert.equal(ruleBasedParse("got paid £1,250 rent received", now)!.kind, "income");
  assert.equal(ruleBasedParse("£64 client lunch at Dishoom", now)!.category, "businessEntertainmentCosts");
  assert.equal(ruleBasedParse("hello there", now), null);
});

test("MTD quarters follow the tax year", () => {
  assert.deepEqual(quarterFor("2026-04-05"), { taxYear: "2025-26", q: 4, start: "2026-01-06", end: "2026-04-05" });
  assert.equal(quarterFor("2026-04-06").q, 1);
  assert.equal(quarterFor("2026-07-06").q, 2);
  const q3 = quarterFor("2027-01-05");
  assert.equal(q3.q, 3);
  assert.equal(q3.taxYear, "2026-27");
});

test("summary leaves out disallowed costs and splits by property", () => {
  const store = new Store(mkdtempSync(join(tmpdir(), "t-")));
  const from = "whatsapp:+447700900001";
  for (const t of ["got paid £1000 rent received #flat2", "£200 boiler repair #flat2", "£50 client lunch at Dishoom"]) {
    store.add(from, "text", ruleBasedParse(t, now)!, now);
  }
  const s = summarise(store.list(from), quarterFor("2026-11-10"));
  assert.equal(s.incomePence, 100000);
  assert.equal(s.expensesPence, 20000);
  assert.equal(s.disallowedPence, 5000);
  assert.deepEqual(s.byProperty, [{ property: "flat2", incomePence: 100000, expensesPence: 20000 }]);
});

test("Xero CSV has the required columns and escapes commas", () => {
  const store = new Store(mkdtempSync(join(tmpdir(), "t-")));
  const rec = store.add("x", "text", { ...ruleBasedParse("£10 stationery", now)!, merchant: "Smith, Jones & Co" }, now);
  const csv = toXeroBillsCsv(store.list());
  const [header, row] = csv.trim().split("\n");
  assert.ok(header.startsWith("*ContactName,*InvoiceNumber,*InvoiceDate"));
  assert.ok(row.startsWith('"Smith, Jones & Co"'));
  assert.ok(row.includes(",10.00,461,No VAT"));
  assert.ok(rec.id);
});

test("bot logs, fixes and undoes", async () => {
  const store = new Store(mkdtempSync(join(tmpdir(), "t-")));
  const deps = { store, exportUrl: () => "http://x" };
  const from = "whatsapp:+447700900002";
  const r1 = await handleMessage({ from, body: "£45 fuel at Shell", media: [], now }, deps);
  assert.match(r1, /Logged £45\.00 at Shell/);
  assert.match(await handleMessage({ from, body: "fix 47.20", media: [], now }, deps), /£47\.20/);
  assert.equal(store.list(from)[0].totalPence, 4720);
  assert.match(await handleMessage({ from, body: "undo", media: [], now }, deps), /Removed/);
  assert.equal(store.list(from).length, 0);
});

test("Twilio signature check", () => {
  const url = "https://bot.example/webhook/whatsapp";
  const params = { Body: "hi", From: "whatsapp:+447700900003" };
  const sig = createHmac("sha1", "secret").update(url + "Bodyhi" + "Fromwhatsapp:+447700900003").digest("base64");
  assert.ok(validTwilioSignature("secret", sig, url, params));
  assert.ok(!validTwilioSignature("secret", sig, url, { ...params, Body: "changed" }));
  assert.ok(!validTwilioSignature("secret", undefined, url, params));
});
