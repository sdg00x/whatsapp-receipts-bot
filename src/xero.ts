import { CATEGORY_BY_KEY } from "./categories.ts";
import { decimal } from "./money.ts";
import type { BookRecord } from "./types.ts";

// Columns follow Xero's bills import template. Starred columns are required by Xero.
const HEADERS = [
  "*ContactName", "*InvoiceNumber", "*InvoiceDate", "*DueDate", "Description",
  "*Quantity", "*UnitAmount", "*AccountCode", "*TaxType", "TrackingName1", "TrackingOption1", "Currency",
];

function cell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Expenses as Xero bills. Properties go into a tracking category so landlords see each one. */
export function toXeroBillsCsv(records: BookRecord[]): string {
  const rows = records
    .filter((r) => r.kind === "expense")
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => [
      r.merchant,
      `WA-${r.id.slice(0, 8).toUpperCase()}`,
      r.date,
      r.date,
      r.description,
      1,
      decimal(r.totalPence),
      CATEGORY_BY_KEY.get(r.category)?.xeroAccountCode ?? "429",
      r.vatPence ? "20% (VAT on Expenses)" : "No VAT",
      r.property ? "Property" : "",
      r.property ?? "",
      "GBP",
    ]);
  return [HEADERS, ...rows].map((row) => row.map(cell).join(",")).join("\n") + "\n";
}
