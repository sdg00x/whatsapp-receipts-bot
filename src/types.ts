import type { CategoryKey } from "./categories.ts";

export type Source = "photo" | "voice" | "text";

/** What the extractor pulls out of one message. Money is always in pence. */
export interface Extracted {
  kind: "expense" | "income";
  date: string; // YYYY-MM-DD
  merchant: string;
  totalPence: number;
  vatPence: number | null;
  category: CategoryKey;
  description: string;
  property: string | null; // for landlords: which property this belongs to
  confidence: number; // 0 to 1
}

export interface BookRecord extends Extracted {
  id: string;
  from: string; // WhatsApp number of the sender
  createdAt: string;
  source: Source;
}

export interface IncomingMessage {
  from: string;
  body: string;
  media: { data: Buffer; contentType: string }[];
  now?: Date;
}
