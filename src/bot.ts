import { CATEGORY_BY_KEY, guessCategory } from "./categories.ts";
import { extractFromImage, extractFromText, transcribe } from "./extract.ts";
import { formatPounds, toPence } from "./money.ts";
import { quarterFor, summarise } from "./mtd.ts";
import type { Store } from "./store.ts";
import type { Extracted, IncomingMessage, Source } from "./types.ts";

export interface BotDeps {
  store: Store;
  exportUrl: (from: string) => string;
}

const HELP = [
  "Send me a photo of a receipt, a voice note, or a text like:",
  "  £45 fuel at Shell",
  "  got paid £600 by Lewis Plumbing",
  "  £120 boiler repair #flat2  (tag a property)",
  "",
  "Commands:",
  "  summary  this quarter's totals",
  "  export   download for Xero",
  "  undo     remove the last one",
  "  fix 12.50  change the last amount",
  "  cat travel  change the last category",
].join("\n");

export async function handleMessage(msg: IncomingMessage, deps: BotDeps): Promise<string> {
  const now = msg.now ?? new Date();
  const text = msg.body.trim();
  const cmd = text.toLowerCase();

  if (!msg.media.length) {
    if (["help", "hi", "hello", "start", "menu"].includes(cmd)) return HELP;
    if (cmd === "summary") return summaryReply(deps.store, msg.from, now);
    if (cmd === "export") return `Your Xero file is ready:\n${deps.exportUrl(msg.from)}\n\nImport it in Xero under Business > Bills to pay > Import.`;
    if (cmd === "undo") {
      const removed = deps.store.removeLast(msg.from);
      return removed ? `Removed ${formatPounds(removed.totalPence)} at ${removed.merchant}.` : "Nothing to undo.";
    }
    const fix = cmd.match(/^fix\s+£?([\d.,]+)$/);
    if (fix) return fixLast(deps.store, msg.from, { totalPence: toPence(fix[1]) });
    const cat = cmd.match(/^cat\s+(.+)$/);
    if (cat) {
      const key = guessCategory(cat[1]);
      return fixLast(deps.store, msg.from, { category: key, kind: key === "income" ? "income" : "expense" });
    }
  }

  let extracted: Extracted | null = null;
  let source: Source = "text";

  const image = msg.media.find((m) => m.contentType.startsWith("image/"));
  const audio = msg.media.find((m) => m.contentType.startsWith("audio/"));

  if (image) {
    source = "photo";
    extracted = await extractFromImage(image.data, image.contentType, text, now);
  } else if (audio) {
    source = "voice";
    const said = await transcribe(audio.data, audio.contentType);
    if (!said) return "I got your voice note but transcription isn't switched on yet. Send it as text for now.";
    extracted = await extractFromText(said, now);
  } else if (text) {
    extracted = await extractFromText(text, now);
  }

  if (!extracted) return "I couldn't find an amount in that. Try a clearer photo, or text me like: £45 fuel at Shell";

  const record = deps.store.add(msg.from, source, extracted, now);
  const cat = CATEGORY_BY_KEY.get(record.category);
  const lines = [
    `${record.kind === "income" ? "Income logged" : "Logged"} ${formatPounds(record.totalPence)}${record.merchant !== "Unknown" ? ` at ${record.merchant}` : ""}`,
    `${cat?.label ?? record.category} · ${record.date}${record.property ? ` · ${record.property}` : ""}`,
  ];
  if (record.vatPence) lines.push(`VAT ${formatPounds(record.vatPence)}`);
  if (cat && !cat.allowable) lines.push("Heads up: HMRC doesn't allow this one against tax, but it's kept for your records.");
  if (record.confidence < 0.6) lines.push("I'm not fully sure on this one. Reply 'fix 12.50' or 'cat travel' if it's wrong.");
  return lines.join("\n");
}

function fixLast(store: Store, from: string, patch: Partial<Extracted>): string {
  const last = store.list(from).at(-1);
  if (!last) return "Nothing to fix yet.";
  const r = store.update(last.id, { ...patch, confidence: 1 })!;
  return `Updated: ${formatPounds(r.totalPence)} · ${CATEGORY_BY_KEY.get(r.category)?.label}`;
}

function summaryReply(store: Store, from: string, now: Date): string {
  const q = quarterFor(now.toISOString().slice(0, 10));
  const s = summarise(store.list(from), q);
  if (!s.count) return `Nothing logged yet for Q${q.q} ${q.taxYear} (${q.start} to ${q.end}).`;
  const lines = [
    `Q${q.q} ${q.taxYear} so far (${s.count} items)`,
    `Income: ${formatPounds(s.incomePence)}`,
    `Expenses: ${formatPounds(s.expensesPence)}`,
    `Profit: ${formatPounds(s.incomePence - s.expensesPence)}`,
    "",
    ...s.byCategory.map((c) => `  ${c.label}: ${formatPounds(c.pence)}`),
  ];
  if (s.byProperty.length) {
    lines.push("", "By property:");
    for (const p of s.byProperty) lines.push(`  ${p.property}: in ${formatPounds(p.incomePence)}, out ${formatPounds(p.expensesPence)}`);
  }
  return lines.join("\n");
}
