export const OUTLETS = [
  "Nara",
  "Tamra Café",
  "Sky5 Café",
  "Banquet",
  "Blu Club House",
  "Room Service",
  "Events",
  "Shisha Outlet",
] as const;

export type Outlet = (typeof OUTLETS)[number];

export const CATEGORIES = ["glassware", "china", "cutlery", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface BreakageEntry {
  id: number;
  date: string;
  outlet: Outlet;
  itemName: string;
  category: Category;
  quantity: number;
  unitCost: number | null;
  reason: string | null;
  reportedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EntryInput {
  date: string;
  outlet: Outlet;
  itemName: string;
  category: Category;
  quantity: number;
  unitCost: number | null;
  reason: string | null;
  reportedBy: string | null;
}

export interface BreakageTotals {
  items: number;
  entries: number;
  cost: number;
  costedItems: number;
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanOptionalText(val: unknown, maxLen: number): string | null {
  if (val == null || val === "") return null;
  if (typeof val !== "string") throw new Error("Expected a text value.");
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLen) throw new Error(`Text must be ${maxLen} characters or fewer.`);
  return trimmed;
}

export function validateEntryInput(body: unknown): EntryInput {
  if (!body || typeof body !== "object") {
    throw new Error("Invalid request body.");
  }
  const raw = body as Record<string, unknown>;

  if (typeof raw.date !== "string" || !DATE_RE.test(raw.date)) {
    throw new Error("Use a valid date formatted as YYYY-MM-DD.");
  }
  if (typeof raw.outlet !== "string" || !(OUTLETS as readonly string[]).includes(raw.outlet)) {
    throw new Error("Select a valid outlet.");
  }
  if (typeof raw.category !== "string" || !(CATEGORIES as readonly string[]).includes(raw.category)) {
    throw new Error("Select a valid classification.");
  }
  const itemName = typeof raw.itemName === "string" ? raw.itemName.trim() : "";
  if (!itemName || itemName.length > 120) {
    throw new Error("Enter the broken item (1–120 characters).");
  }

  const quantity = Number(raw.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
    throw new Error("Quantity must be an integer between 1 and 10,000.");
  }

  let unitCost: number | null = null;
  if (raw.unitCost !== undefined && raw.unitCost !== null && raw.unitCost !== "") {
    const parsed = Number(raw.unitCost);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10000000) {
      throw new Error("Unit cost must be a number between 0 and 10,000,000.");
    }
    unitCost = parsed;
  }

  return {
    date: raw.date,
    outlet: raw.outlet as Outlet,
    itemName,
    category: raw.category as Category,
    quantity,
    unitCost,
    reason: cleanOptionalText(raw.reason, 500),
    reportedBy: cleanOptionalText(raw.reportedBy, 80),
  };
}
