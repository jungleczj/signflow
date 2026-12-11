/**
 * Parser for the `workspace_usage()` RPC result.
 *
 * The SQL function is declared `returns jsonb` (a single object, NOT `setof`).
 * supabase-js therefore resolves `data` to the object itself, e.g.
 * `{ seats: 4, shop_locations: 15 }`.
 *
 * Earlier code did `Array.isArray(data) ? data[0] : null`, which treated that
 * object as "no row" and silently reported seats=0 — defeating every seat
 * gate (front-end `seatsFull` and the server-side invite pre-check alike)
 * even though the authoritative DB RPC still enforced the limit.
 *
 * Accept both shapes so the gate stays correct if the SQL signature is ever
 * changed to `returns setof`.
 */
export type WorkspaceUsage = Readonly<{ seats: number; shop_locations: number }>;

const ZERO: WorkspaceUsage = { seats: 0, shop_locations: 0 };

function toCount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function parseWorkspaceUsage(data: unknown): WorkspaceUsage {
  const candidate = Array.isArray(data) ? data[0] : data;
  if (!candidate || typeof candidate !== "object") return ZERO;
  const row = candidate as Record<string, unknown>;
  return {
    seats: toCount(row.seats),
    shop_locations: toCount(row.shop_locations),
  };
}
