const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const HASH = /^[0-9a-f]{64}$/;
const MONEY = /^\d{1,12}$/;
const SCOPE = /^[\w-]{1,128}$/;

export type BudgetEstimateAmounts = Readonly<{
  totalCents: number;
  materialsCents: number;
  laborCents: number;
  installationCents: number;
  addOnsCents: number;
  subtotalCents: number;
}>;

export type SavedBudgetEstimate = Readonly<{
  inputHash: string;
  pricingBookVersion: number;
  estimate: BudgetEstimateAmounts;
  savedAt: string | null;
}>;

export type BudgetEstimateScope = Readonly<{
  signId: string;
  photoId: string;
  generationId: string;
}>;

export type BudgetEstimateSaveInput = BudgetEstimateScope &
  Readonly<{
    pricingBookVersion: number;
    inputHash: string;
    estimate: BudgetEstimateAmounts;
    idempotencyKey: string;
    actorUserId: string;
  }>;

export type BudgetEstimateDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  readEstimate(
    scope: Readonly<{ projectId: number } & BudgetEstimateScope>,
  ): Promise<unknown>;
  saveEstimate(
    input: Readonly<{ projectId: number } & BudgetEstimateSaveInput>,
  ): Promise<unknown>;
}>;

export function validProjectId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function validScope(value: Record<string, unknown>): BudgetEstimateScope | null {
  const { signId, photoId, generationId } = value;
  if (
    typeof signId !== "string" ||
    !SCOPE.test(signId) ||
    typeof photoId !== "string" ||
    !SCOPE.test(photoId) ||
    typeof generationId !== "string" ||
    !SCOPE.test(generationId)
  )
    return null;
  return { signId, photoId, generationId };
}

export function validAmounts(value: unknown): value is BudgetEstimateAmounts {
  const input = record(value);
  if (!input) return false;
  const fields = [
    "totalCents",
    "materialsCents",
    "laborCents",
    "installationCents",
    "addOnsCents",
    "subtotalCents",
  ] as const;
  if (fields.some((field) => !MONEY.test(String(input[field])))) return false;
  const total = Number(input.totalCents);
  const materials = Number(input.materialsCents);
  const labor = Number(input.laborCents);
  const installation = Number(input.installationCents);
  const addOns = Number(input.addOnsCents);
  const subtotal = Number(input.subtotalCents);
  return (
    [total, materials, labor, installation, addOns, subtotal].every(
      (amount) => Number.isSafeInteger(amount) && amount <= 100_000_000_000,
    ) &&
    materials + labor + installation + addOns === subtotal &&
    total >= subtotal
  );
}

export function parseSavedEstimate(value: unknown): SavedBudgetEstimate | null {
  const input = record(value);
  if (
    !input ||
    typeof input.inputHash !== "string" ||
    !HASH.test(input.inputHash) ||
    !Number.isSafeInteger(input.pricingBookVersion) ||
    Number(input.pricingBookVersion) < 1 ||
    !validAmounts(input.estimate)
  )
    return null;
  return {
    inputHash: input.inputHash,
    pricingBookVersion: Number(input.pricingBookVersion),
    estimate: input.estimate,
    savedAt:
      typeof input.savedAt === "string" && !Number.isNaN(Date.parse(input.savedAt))
        ? input.savedAt
        : null,
  };
}

const noStore = { "cache-control": "no-store" };

export async function getBudgetEstimate(
  request: Request,
  projectId: number,
  dependencies: BudgetEstimateDependencies,
): Promise<Response> {
  const url = new URL(request.url);
  const scope = validScope({
    signId: url.searchParams.get("signId"),
    photoId: url.searchParams.get("photoId"),
    generationId: url.searchParams.get("generationId"),
  });
  if (!scope)
    return Response.json({ code: "BUDGET_ESTIMATE_SCOPE_INVALID" }, { status: 400, headers: noStore });
  try {
    const row = await dependencies.readEstimate({ projectId, ...scope });
    const saved = parseSavedEstimate(row);
    // The RPC uses SQL NULL specifically for a missing scoped estimate.
    if (row !== null && !saved) throw new Error("BUDGET_ESTIMATE_INVALID");
    return Response.json({ saved }, { headers: noStore });
  } catch (error) {
    const failure = record(error);
    if (failure?.code === "42501") {
      const status = failure.message === "AUTHENTICATION_REQUIRED" ? 401 : 403;
      return Response.json({ code: "BUDGET_ESTIMATE_ACCESS_DENIED" }, { status, headers: noStore });
    }
    return Response.json({ code: "BUDGET_ESTIMATE_UNAVAILABLE" }, { status: 503, headers: noStore });
  }
}

export async function putBudgetEstimate(
  request: Request,
  projectId: number,
  dependencies: BudgetEstimateDependencies,
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ code: "BUDGET_ESTIMATE_BODY_INVALID" }, { status: 400, headers: noStore });
  }
  const input = record(body);
  const scope = input ? validScope(input) : null;
  if (
    !input ||
    !scope ||
    !Number.isSafeInteger(input.pricingBookVersion) ||
    Number(input.pricingBookVersion) < 1 ||
    typeof input.inputHash !== "string" ||
    !HASH.test(input.inputHash) ||
    !validAmounts(input.estimate) ||
    typeof input.idempotencyKey !== "string" ||
    !/^[\w:-]{1,256}$/.test(input.idempotencyKey)
  )
    return Response.json({ code: "BUDGET_ESTIMATE_BODY_INVALID" }, { status: 400, headers: noStore });

  try {
    const actorUserId = await dependencies.verifiedActorUserId();
    if (!actorUserId)
      return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401, headers: noStore });
    const saved = await dependencies.saveEstimate({
      projectId,
      ...scope,
      pricingBookVersion: Number(input.pricingBookVersion),
      inputHash: input.inputHash,
      estimate: input.estimate,
      idempotencyKey: input.idempotencyKey,
      actorUserId,
    });
    return Response.json({ ok: saved !== null && saved !== undefined }, { headers: noStore });
  } catch {
    return Response.json({ code: "BUDGET_ESTIMATE_SAVE_UNAVAILABLE" }, { status: 503, headers: noStore });
  }
}
