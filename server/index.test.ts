import { describe, expect, test } from "bun:test";
import { createDb, createHandler } from "./index";

function makeApp() {
  const db = createDb(":memory:");
  const handle = createHandler(db);
  return { db, handle };
}

async function reqJson(
  handle: (req: Request) => Promise<Response>,
  path: string,
  init?: RequestInit,
) {
  const res = await handle(
    new Request(`http://localhost${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    }),
  );
  const data = await res.json();
  return { status: res.status, data };
}

describe("Daily Breakage Tracker API", () => {
  test("creates, lists, updates, summarizes, exports CSV, and deletes entries", async () => {
    const { handle } = makeApp();

    // Empty initially
    const initial = await reqJson(handle, "/api/breakage");
    expect(initial.status).toBe(200);
    expect(initial.data.entries).toHaveLength(0);

    // Create two entries
    const created1 = await reqJson(handle, "/api/breakage", {
      method: "POST",
      body: JSON.stringify({
        date: "2026-12-22",
        outlet: "Nara",
        itemName: "Wine glass (red)",
        category: "glassware",
        quantity: 3,
        unitCost: 8.5,
        reason: "Dropped, terrace",
        reportedBy: "Amina",
      }),
    });
    expect(created1.status).toBe(201);
    expect(created1.data.entry.id).toBe(1);
    expect(created1.data.entry.quantity).toBe(3);

    const created2 = await reqJson(handle, "/api/breakage", {
      method: "POST",
      body: JSON.stringify({
        date: "2026-12-21",
        outlet: "Banquet",
        itemName: "Dinner plate",
        category: "china",
        quantity: 2,
        unitCost: 12,
      }),
    });
    expect(created2.status).toBe(201);

    // Filter by outlet
    const filtered = await reqJson(handle, "/api/breakage?outlet=Nara");
    expect(filtered.data.entries).toHaveLength(1);
    expect(filtered.data.entries[0].itemName).toBe("Wine glass (red)");

    // Update entry 1
    const updated = await reqJson(handle, "/api/breakage/1", {
      method: "PUT",
      body: JSON.stringify({
        date: "2026-12-22",
        outlet: "Nara",
        itemName: "Wine glass (red)",
        category: "glassware",
        quantity: 4,
        unitCost: 8.5,
        reason: "Dropped, terrace",
        reportedBy: "Amina",
      }),
    });
    expect(updated.status).toBe(200);
    expect(updated.data.entry.quantity).toBe(4);

    // Summary
    const summary = await reqJson(handle, "/api/summary?today=2026-12-22");
    expect(summary.status).toBe(200);
    expect(summary.data.today.items).toBe(4);
    expect(summary.data.today.cost).toBe(34);
    expect(summary.data.week.items).toBe(6);
    expect(summary.data.allTime.cost).toBe(58);
    expect(summary.data.mostBroken[0].itemName).toBe("Wine glass (red)");

    // CSV export properly quotes comma inside reason
    const csvRes = await handle(new Request("http://localhost/api/export.csv"));
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('"Dropped, terrace"');
    expect(csvText).toContain("Dinner plate");

    // Delete entry 1
    const del = await reqJson(handle, "/api/breakage/1", { method: "DELETE" });
    expect(del.status).toBe(200);
    expect(del.data.ok).toBe(true);

    const after = await reqJson(handle, "/api/breakage");
    expect(after.data.entries).toHaveLength(1);
  });

  test("rejects invalid outlet, date, and quantity", async () => {
    const { handle } = makeApp();

    const badOutlet = await reqJson(handle, "/api/breakage", {
      method: "POST",
      body: JSON.stringify({
        date: "2026-12-22",
        outlet: "Unknown",
        itemName: "Cup",
        category: "china",
        quantity: 1,
      }),
    });
    expect(badOutlet.status).toBe(400);

    const badQty = await reqJson(handle, "/api/breakage", {
      method: "POST",
      body: JSON.stringify({
        date: "2026-12-22",
        outlet: "Nara",
        itemName: "Cup",
        category: "china",
        quantity: 0,
      }),
    });
    expect(badQty.status).toBe(400);

    const badDate = await reqJson(handle, "/api/breakage", {
      method: "POST",
      body: JSON.stringify({
        date: "22-12-2026",
        outlet: "Nara",
        itemName: "Cup",
        category: "china",
        quantity: 1,
      }),
    });
    expect(badDate.status).toBe(400);
  });
});
