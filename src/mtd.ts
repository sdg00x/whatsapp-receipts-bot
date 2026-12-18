import { CATEGORIES, CATEGORY_BY_KEY, type CategoryKey } from "./categories.ts";
import type { BookRecord } from "./types.ts";

/**
 * Making Tax Digital standard quarters run with the tax year:
 * Q1 6 Apr to 5 Jul, Q2 6 Jul to 5 Oct, Q3 6 Oct to 5 Jan, Q4 6 Jan to 5 Apr.
 */
export interface Quarter {
  taxYear: string; // e.g. "2026-27"
  q: 1 | 2 | 3 | 4;
  start: string; // inclusive YYYY-MM-DD
  end: string; // inclusive YYYY-MM-DD
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

export function quarterFor(date: string): Quarter {
  const [y, m, d] = date.split("-").map(Number);
  const md = m * 100 + d;
  // tax year starts 6 April
  const startYear = md >= 406 ? y : y - 1;
  const taxYear = `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
  const bounds: [Quarter["q"], string, string][] = [
    [1, ymd(startYear, 4, 6), ymd(startYear, 7, 5)],
    [2, ymd(startYear, 7, 6), ymd(startYear, 10, 5)],
    [3, ymd(startYear, 10, 6), ymd(startYear + 1, 1, 5)],
    [4, ymd(startYear + 1, 1, 6), ymd(startYear + 1, 4, 5)],
  ];
  const found = bounds.find(([, s, e]) => date >= s && date <= e)!;
  return { taxYear, q: found[0], start: found[1], end: found[2] };
}

export interface QuarterSummary {
  quarter: Quarter;
  incomePence: number;
  expensesPence: number; // allowable only
  disallowedPence: number;
  byCategory: { key: CategoryKey; label: string; pence: number }[];
  byProperty: { property: string; incomePence: number; expensesPence: number }[];
  count: number;
}

export function summarise(records: BookRecord[], quarter: Quarter): QuarterSummary {
  const inQ = records.filter((r) => r.date >= quarter.start && r.date <= quarter.end);
  const totals = new Map<CategoryKey, number>();
  const props = new Map<string, { incomePence: number; expensesPence: number }>();
  let income = 0, expenses = 0, disallowed = 0;

  for (const r of inQ) {
    if (r.kind === "income") income += r.totalPence;
    else if (CATEGORY_BY_KEY.get(r.category)?.allowable) expenses += r.totalPence;
    else disallowed += r.totalPence;
    if (r.kind === "expense") totals.set(r.category, (totals.get(r.category) ?? 0) + r.totalPence);
    if (r.property) {
      const p = props.get(r.property) ?? { incomePence: 0, expensesPence: 0 };
      if (r.kind === "income") p.incomePence += r.totalPence; else p.expensesPence += r.totalPence;
      props.set(r.property, p);
    }
  }

  return {
    quarter,
    incomePence: income,
    expensesPence: expenses,
    disallowedPence: disallowed,
    byCategory: CATEGORIES.filter((c) => totals.has(c.key)).map((c) => ({ key: c.key, label: c.label, pence: totals.get(c.key)! })),
    byProperty: [...props].map(([property, v]) => ({ property, ...v })),
    count: inQ.length,
  };
}
