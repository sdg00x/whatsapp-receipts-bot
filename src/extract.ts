import Anthropic from "@anthropic-ai/sdk";
import { CATEGORIES, guessCategory, isCategoryKey } from "./categories.ts";
import { toPence } from "./money.ts";
import type { Extracted } from "./types.ts";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

const SYSTEM = `You are a bookkeeping assistant for UK sole traders and landlords.
You read one receipt, invoice, voice note transcript or text message and return ONE JSON object, nothing else.

Fields:
- kind: "expense" or "income"
- date: YYYY-MM-DD. Use the date on the receipt. If none is given, use TODAY.
- merchant: who was paid (or who paid, for income). Short name.
- total: the total paid in pounds as a string like "12.50"
- vat: VAT amount in pounds as a string, or null if not shown
- category: one of ${CATEGORIES.map((c) => c.key).join(", ")}
- description: 3 to 8 plain words on what it was for
- property: if the user tags a property (e.g. "#flat2", "for 14 Elm Road") return that label, else null
- confidence: 0 to 1, how sure you are the amount and category are right

Rules: client meals are businessEntertainmentCosts. Fuel, parking, trains and taxis are carVanTravelExpenses.
If the image is not a receipt or the amount is unreadable, set confidence below 0.4.`;

function today(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function parseAiJson(text: string, now: Date): Extracted {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Model did not return JSON");
  const raw = JSON.parse(match[0]);
  return {
    kind: raw.kind === "income" ? "income" : "expense",
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : today(now),
    merchant: String(raw.merchant || "Unknown").slice(0, 80),
    totalPence: toPence(raw.total),
    vatPence: raw.vat == null ? null : toPence(raw.vat),
    category: raw.kind === "income" ? "income" : isCategoryKey(raw.category) ? raw.category : "otherExpenses",
    description: String(raw.description || "").slice(0, 120),
    property: raw.property ? String(raw.property).slice(0, 40) : null,
    confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0)),
  };
}

export async function extractFromText(text: string, now = new Date()): Promise<Extracted | null> {
  if (!aiEnabled()) return ruleBasedParse(text, now);
  const res = await anthropic().messages.create({
    model: MODEL,
    max_tokens: 400,
    system: SYSTEM,
    messages: [{ role: "user", content: `TODAY is ${today(now)}.\nMessage: ${text}` }],
  });
  const out = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return parseAiJson(out, now);
}

export async function extractFromImage(
  image: Buffer,
  contentType: string,
  caption: string,
  now = new Date(),
): Promise<Extracted | null> {
  if (!aiEnabled()) {
    // Mock mode can't read pictures. Use the caption if it has an amount in it.
    return caption ? ruleBasedParse(caption, now) : null;
  }
  const mediaType = (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(contentType)
    ? contentType
    : "image/jpeg") as "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  const res = await anthropic().messages.create({
    model: MODEL,
    max_tokens: 400,
    system: SYSTEM,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: mediaType, data: image.toString("base64") } },
        { type: "text", text: `TODAY is ${today(now)}.${caption ? ` The user added: "${caption}"` : ""}` },
      ],
    }],
  });
  const out = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return parseAiJson(out, now);
}

/** Voice notes are transcribed with Whisper if an OpenAI key is set. */
export async function transcribe(audio: Buffer, contentType: string): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const form = new FormData();
  const ext = contentType.includes("ogg") ? "ogg" : contentType.includes("mpeg") ? "mp3" : "m4a";
  form.append("file", new Blob([new Uint8Array(audio)], { type: contentType }), `note.${ext}`);
  form.append("model", "whisper-1");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Transcription failed: ${res.status}`);
  const json = (await res.json()) as { text?: string };
  return json.text ?? null;
}

/**
 * Works with no AI at all. Handles messages like
 * "£45.20 fuel at Shell", "spent 12.99 on printer ink #flat2", "got paid £600 by Lewis Plumbing".
 */
export function ruleBasedParse(text: string, now = new Date()): Extracted | null {
  const amount = text.match(/£?\s?(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)/);
  if (!amount) return null;
  const totalPence = toPence(amount[1]);
  if (totalPence === 0) return null;

  const category = guessCategory(text);
  const kind = category === "income" ? "income" : "expense";
  const merchantMatch = text.match(/\b(?:at|from|by|to)\s+([A-Z][\w&'.-]*(?:\s+[A-Z][\w&'.-]*)*)/);
  const property = text.match(/#([\w-]+)/)?.[1] ?? null;
  const dateMatch = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  let date = today(now);
  if (dateMatch) {
    const [, d, m, y] = dateMatch;
    const year = y.length === 2 ? `20${y}` : y;
    date = `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const description = text
    .replace(amount[0], "")
    .replace(/#[\w-]+/, "")
    .replace(/\b(spent|paid|on|for|got)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

  return {
    kind,
    date,
    merchant: merchantMatch?.[1] ?? "Unknown",
    totalPence,
    vatPence: null,
    category,
    description: description || (kind === "income" ? "Income" : "Expense"),
    property,
    confidence: category === "otherExpenses" ? 0.5 : 0.8,
  };
}
