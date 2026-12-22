import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  CATEGORIES,
  DATE_RE,
  OUTLETS,
  type BreakageEntry,
  type BreakageTotals,
  validateEntryInput,
} from "./schema";

const DATA_DIR = process.env.DATA_DIR || join(import.meta.dir, "..", "data");
const DB_PATH = process.env.DB_PATH || join(DATA_DIR, "breakage.db");
const PUBLIC_DIR = join(import.meta.dir, "..", "public");

mkdirSync(DATA_DIR, { recursive: true });

export function createDb(path = DB_PATH) {
  const db = new Database(path, { create: true });
  db.run("PRAGMA journal_mode = WAL;");
  db.run(`
    CREATE TABLE IF NOT EXISTS breakage_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      outlet TEXT NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_cost REAL,
      reason TEXT,
      reported_by TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  db.run("CREATE INDEX IF NOT EXISTS idx_breakage_date ON breakage_entries(date DESC, id DESC)");
  db.run("CREATE INDEX IF NOT EXISTS idx_breakage_outlet ON breakage_entries(outlet)");
  return db;
}

interface DbRow {
  id: number;
  date: string;
  outlet: string;
  item_name: string;
  category: string;
  quantity: number;
  unit_cost: number | null;
  reason: string | null;
  reported_by: string | null;
  created_at: number;
  updated_at: number;
}

function toEntry(row: DbRow): BreakageEntry {
  return {
    id: row.id,
    date: row.date,
    outlet: row.outlet as BreakageEntry["outlet"],
    itemName: row.item_name,
    category: row.category as BreakageEntry["category"],
    quantity: row.quantity,
    unitCost: row.unit_cost,
    reason: row.reason,
    reportedBy: row.reported_by,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function summarize(rows: DbRow[]): BreakageTotals {
  let items = 0;
  let cost = 0;
  let costedItems = 0;
  for (const row of rows) {
    items += row.quantity;
    if (row.unit_cost != null) {
      cost += row.quantity * row.unit_cost;
      costedItems += row.quantity;
    }
  }
  return { items, entries: rows.length, cost, costedItems };
}

function fmtLocalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function csvCell(val: unknown): string {
  const s = val == null ? "" : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function listEntries(db: Database, params: URLSearchParams): DbRow[] {
  const clauses: string[] = [];
  const bindings: (string | number)[] = [];

  const outlet = params.get("outlet");
  if (outlet && (OUTLETS as readonly string[]).includes(outlet)) {
    clauses.push("outlet = ?");
    bindings.push(outlet);
  }
  const category = params.get("category");
  if (category && (CATEGORIES as readonly string[]).includes(category)) {
    clauses.push("category = ?");
    bindings.push(category);
  }
  const from = params.get("from");
  if (from && DATE_RE.test(from)) {
    clauses.push("date >= ?");
    bindings.push(from);
  }
  const to = params.get("to");
  if (to && DATE_RE.test(to)) {
    clauses.push("date <= ?");
    bindings.push(to);
  }
  const rawLimit = Number(params.get("limit") || 2000);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(5000, rawLimit) : 2000;

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const sql = `SELECT * FROM breakage_entries ${where} ORDER BY date DESC, id DESC LIMIT ?`;
  return db.query(sql).all(...bindings, limit) as DbRow[];
}

export function createHandler(db: Database) {
  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const { pathname, searchParams } = url;

    try {
      // GET /api/health
      if (req.method === "GET" && pathname === "/api/health") {
        return jsonResponse({ ok: true });
      }

      // GET /api/breakage
      if (req.method === "GET" && pathname === "/api/breakage") {
        const rows = listEntries(db, searchParams);
        return jsonResponse({ entries: rows.map(toEntry) });
      }

      // GET /api/export.csv
      if (req.method === "GET" && pathname === "/api/export.csv") {
        const rows = listEntries(db, searchParams);
        const lines = [
          "Date,Outlet,Classification,Item,Quantity,Unit Cost,Total Cost,Reason,Reported By",
        ];
        for (const r of rows) {
          const total = r.unit_cost != null ? (r.unit_cost * r.quantity).toFixed(2) : "";
          lines.push(
            [
              r.date,
              r.outlet,
              r.category,
              r.item_name,
              r.quantity,
              r.unit_cost ?? "",
              total,
              r.reason ?? "",
              r.reported_by ?? "",
            ]
              .map(csvCell)
              .join(","),
          );
        }
        return new Response(lines.join("\n"), {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="daily-breakage.csv"',
          },
        });
      }

      // GET /api/summary?today=YYYY-MM-DD
      if (req.method === "GET" && pathname === "/api/summary") {
        const todayParam = searchParams.get("today") || fmtLocalDate(new Date());
        if (!DATE_RE.test(todayParam)) {
          return jsonResponse({ error: "Invalid today date." }, 400);
        }
        const rows = db.query("SELECT * FROM breakage_entries").all() as DbRow[];
        const todayDate = new Date(`${todayParam}T00:00:00`);
        const dayOfWeek = (todayDate.getDay() + 6) % 7;
        const weekStart = new Date(todayDate);
        weekStart.setDate(todayDate.getDate() - dayOfWeek);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        const weekFrom = fmtLocalDate(weekStart);
        const weekTo = fmtLocalDate(weekEnd);
        const monthPrefix = todayParam.slice(0, 7);

        const byOutlet = OUTLETS.map((outlet) => ({
          outlet,
          ...summarize(rows.filter((r) => r.outlet === outlet)),
        })).filter((o) => o.entries > 0);

        const byCategory = CATEGORIES.map((category) => ({
          category,
          ...summarize(rows.filter((r) => r.category === category)),
        })).filter((c) => c.entries > 0);

        const itemTotals = new Map<
          string,
          { itemName: string; category: string; items: number; cost: number }
        >();
        for (const r of rows) {
          const key = `${r.item_name.trim().toLowerCase()}|${r.category}`;
          const ex = itemTotals.get(key) ?? {
            itemName: r.item_name,
            category: r.category,
            items: 0,
            cost: 0,
          };
          ex.items += r.quantity;
          if (r.unit_cost != null) ex.cost += r.quantity * r.unit_cost;
          itemTotals.set(key, ex);
        }
        const mostBroken = [...itemTotals.values()]
          .sort((a, b) => b.items - a.items || b.cost - a.cost)
          .slice(0, 8);

        return jsonResponse({
          today: summarize(rows.filter((r) => r.date === todayParam)),
          week: summarize(rows.filter((r) => r.date >= weekFrom && r.date <= weekTo)),
          month: summarize(rows.filter((r) => r.date.startsWith(monthPrefix))),
          allTime: summarize(rows),
          byOutlet,
          byCategory,
          mostBroken,
        });
      }

      // POST /api/breakage
      if (req.method === "POST" && pathname === "/api/breakage") {
        const input = validateEntryInput(await req.json());
        const now = Date.now();
        const row = db
          .query(
            `INSERT INTO breakage_entries
              (date, outlet, item_name, category, quantity, unit_cost, reason, reported_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             RETURNING *`,
          )
          .get(
            input.date,
            input.outlet,
            input.itemName,
            input.category,
            input.quantity,
            input.unitCost,
            input.reason,
            input.reportedBy,
            now,
            now,
          ) as DbRow | null;
        if (!row) return jsonResponse({ error: "Could not save the breakage entry." }, 500);
        return jsonResponse({ entry: toEntry(row) }, 201);
      }

      // PUT /api/breakage/:id & DELETE /api/breakage/:id
      const match = pathname.match(/^\/api\/breakage\/(\d+)$/);
      if (match) {
        const id = Number(match[1]);
        if (!Number.isInteger(id) || id <= 0) {
          return jsonResponse({ error: "Invalid entry id." }, 400);
        }
        if (req.method === "PUT") {
          const input = validateEntryInput(await req.json());
          const now = Date.now();
          const row = db
            .query(
              `UPDATE breakage_entries
               SET date = ?, outlet = ?, item_name = ?, category = ?, quantity = ?,
                   unit_cost = ?, reason = ?, reported_by = ?, updated_at = ?
               WHERE id = ?
               RETURNING *`,
            )
            .get(
              input.date,
              input.outlet,
              input.itemName,
              input.category,
              input.quantity,
              input.unitCost,
              input.reason,
              input.reportedBy,
              now,
              id,
            ) as DbRow | null;
          if (!row) return jsonResponse({ error: "That breakage entry no longer exists." }, 404);
          return jsonResponse({ entry: toEntry(row) });
        }
        if (req.method === "DELETE") {
          const res = db.query("DELETE FROM breakage_entries WHERE id = ?").run(id);
          if (res.changes === 0) {
            return jsonResponse({ error: "That breakage entry no longer exists." }, 404);
          }
          return jsonResponse({ ok: true });
        }
      }

      // Static PWA assets & frontend fallback
      const STATIC_FILES: Record<string, string> = {
        "/": "index.html",
        "/index.html": "index.html",
        "/manifest.webmanifest": "manifest.webmanifest",
        "/sw.js": "sw.js",
        "/icon-192.png": "icon-192.png",
        "/icon-512.png": "icon-512.png",
        "/icon-maskable-512.png": "icon-maskable-512.png",
        "/apple-touch-icon.png": "apple-touch-icon.png",
        "/favicon.png": "favicon.png",
      };
      const MIME_TYPES: Record<string, string> = {
        ".html": "text/html; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".png": "image/png",
      };
      if (req.method === "GET" && pathname in STATIC_FILES) {
        const filename = STATIC_FILES[pathname]!;
        const file = Bun.file(join(PUBLIC_DIR, filename));
        if (await file.exists()) {
          const ext = filename.slice(filename.lastIndexOf("."));
          const headers: Record<string, string> = {
            "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          };
          if (pathname === "/sw.js") {
            headers["Cache-Control"] = "no-cache";
          }
          return new Response(file, { headers });
        }
      }

      return jsonResponse({ error: "Not found" }, 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unexpected error.";
      return jsonResponse({ error: msg }, 400);
    }
  };
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 3000);
  const db = createDb();
  const server = Bun.serve({
    port,
    fetch: createHandler(db),
  });
  console.log(`Daily Breakage Tracker running at http://localhost:${server.port} (DB: ${DB_PATH})`);
}
