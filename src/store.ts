import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { BookRecord, Extracted, Source } from "./types.ts";

/**
 * Small JSON file store. Fine for one business or a demo.
 * Swap for Postgres when you have many users: the functions below are the only API.
 */
export class Store {
  private file: string;
  private records: BookRecord[];

  constructor(dir = process.env.DATA_DIR || "./data") {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, "records.json");
    this.records = existsSync(this.file) ? JSON.parse(readFileSync(this.file, "utf8")) : [];
  }

  private save() {
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.records, null, 2));
    renameSync(tmp, this.file); // atomic swap so a crash never leaves half a file
  }

  add(from: string, source: Source, data: Extracted, now = new Date()): BookRecord {
    const record: BookRecord = { ...data, id: randomUUID(), from, source, createdAt: now.toISOString() };
    this.records.push(record);
    this.save();
    return record;
  }

  list(from?: string): BookRecord[] {
    return from ? this.records.filter((r) => r.from === from) : [...this.records];
  }

  removeLast(from: string): BookRecord | null {
    for (let i = this.records.length - 1; i >= 0; i--) {
      if (this.records[i].from === from) {
        const [removed] = this.records.splice(i, 1);
        this.save();
        return removed;
      }
    }
    return null;
  }

  update(id: string, patch: Partial<Extracted>): BookRecord | null {
    const r = this.records.find((x) => x.id === id);
    if (!r) return null;
    Object.assign(r, patch);
    this.save();
    return r;
  }
}
