import { CATEGORY_BY_KEY } from "./categories.ts";
import { formatPounds } from "./money.ts";
import { quarterFor, summarise } from "./mtd.ts";
import type { BookRecord } from "./types.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function renderDashboard(records: BookRecord[], exportHref: string, today: string): string {
  const q = quarterFor(today);
  const s = summarise(records, q);
  const max = Math.max(1, ...s.byCategory.map((c) => c.pence));
  const rows = [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Your books</title>
<style>
  :root{--ink:#14161a;--muted:#6b7280;--line:#eceef1;--accent:#f26a1b}
  *{box-sizing:border-box}body{margin:0;font:15px/1.5 Inter,system-ui,-apple-system,sans-serif;color:var(--ink);background:#fff}
  .wrap{max-width:980px;margin:0 auto;padding:40px 24px}
  h1{font-size:26px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 28px}
  .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:28px}
  .card{border:1px solid var(--line);border-radius:14px;padding:18px}
  .card .k{color:var(--muted);font-size:13px}.card .v{font-size:26px;font-weight:650;margin-top:4px}
  .card.profit .v{color:var(--accent)}
  .grid{display:grid;grid-template-columns:1fr 1.3fr;gap:20px}
  h2{font-size:15px;margin:0 0 12px}
  .bar{display:flex;align-items:center;gap:10px;margin:8px 0;font-size:13px}
  .bar .l{width:170px;color:var(--muted)}.bar .t{display:block;flex:1;background:#f6f7f9;border-radius:6px;height:10px;overflow:hidden}
  .bar .f{display:block;height:100%;background:var(--accent);border-radius:6px}.bar .n{width:80px;text-align:right}
  table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:9px 6px;border-bottom:1px solid var(--line);text-align:left}
  th{color:var(--muted);font-weight:500}td.r,th.r{text-align:right}
  .pill{font-size:11px;padding:2px 8px;border-radius:99px;background:#f6f7f9;color:var(--muted)}
  .pill.in{background:#fff1e8;color:var(--accent)}
  a.btn{display:inline-block;margin-top:24px;background:var(--ink);color:#fff;text-decoration:none;padding:10px 16px;border-radius:10px;font-size:14px}
</style></head><body><div class="wrap">
<h1>Your books</h1>
<p class="sub">Q${q.q} ${q.taxYear} · ${q.start} to ${q.end} · everything sent on WhatsApp</p>
<div class="cards">
  <div class="card"><div class="k">Money in</div><div class="v">${formatPounds(s.incomePence)}</div></div>
  <div class="card"><div class="k">Money out (allowable)</div><div class="v">${formatPounds(s.expensesPence)}</div></div>
  <div class="card profit"><div class="k">Profit so far</div><div class="v">${formatPounds(s.incomePence - s.expensesPence)}</div></div>
</div>
<div class="grid">
  <div><h2>Where the money went</h2>
  ${s.byCategory.map((c) => `<div class="bar"><span class="l">${esc(c.label)}</span><span class="t"><span class="f" style="width:${Math.round((c.pence / max) * 100)}%"></span></span><span class="n">${formatPounds(c.pence)}</span></div>`).join("")}
  </div>
  <div><h2>Latest</h2><table><tr><th>Date</th><th>What</th><th>Type</th><th class="r">Amount</th></tr>
  ${rows.map((r) => `<tr><td>${r.date.slice(5)}</td><td>${r.merchant !== "Unknown" ? `${esc(r.merchant)}<br>` : ""}<span style="color:#6b7280">${esc(r.description)}${r.property ? ` · ${esc(r.property)}` : ""}</span></td><td><span class="pill ${r.kind === "income" ? "in" : ""}">${r.kind === "income" ? "Income" : esc(CATEGORY_BY_KEY.get(r.category)?.short ?? "")}</span></td><td class="r">${formatPounds(r.totalPence)}</td></tr>`).join("")}
  </table></div>
</div>
<a class="btn" href="${esc(exportHref)}">Download for Xero</a>
</div></body></html>`;
}
