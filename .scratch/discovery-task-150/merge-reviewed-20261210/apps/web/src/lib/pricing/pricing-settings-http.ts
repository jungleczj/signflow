const FIELDS = [
  "baseRate",
  "electrical",
  "raceway",
  "aluminumBase",
  "aluminumPerInch",
  "acrylicBase",
  "acrylicPerInch",
  "ledPerModule",
  "modulesPerLetter",
  "productionHours",
  "installationBaseHours",
  "installationPerLetterHours",
  "materialMarkup",
  "travelPerMile",
  "minimumCharge",
  "rushMultiplier",
  "productionHourlyRate",
  "installationHourlyRate",
  "designHourlyRate",
] as const;

export type PricingBookValues = Readonly<
  Record<(typeof FIELDS)[number], string>
>;
export type PricingBookSnapshot = Readonly<{
  values: PricingBookValues | null;
  version: number;
}>;
export type PricingSettingsHttpDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  readBook(): Promise<unknown>;
  saveBook(
    input: Readonly<{
      values: PricingBookValues;
      expectedVersion: number;
      idempotencyKey: string;
      actorUserId: string;
    }>,
  ): Promise<unknown>;
}>;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export function validPricingBookValues(
  value: unknown,
): value is PricingBookValues {
  const input = record(value);
  if (!input || Object.keys(input).length !== FIELDS.length) return false;
  return FIELDS.every((field) => {
    const amount = input[field];
    return (
      typeof amount === "string" &&
      /^\d+(?:\.\d{1,2})?$/.test(amount) &&
      Number(amount) <= 9_999_999.99 &&
      (!["materialMarkup", "rushMultiplier"].includes(field) ||
        Number(amount) >= 1) &&
      (field !== "modulesPerLetter" || /^\d+$/.test(amount))
    );
  });
}

function snapshot(value: unknown): PricingBookSnapshot | null {
  const input = record(value);
  if (
    !input ||
    !Number.isSafeInteger(input.version) ||
    Number(input.version) < 0
  )
    return null;
  if (input.values === null && input.version === 0)
    return { values: null, version: 0 };
  return validPricingBookValues(input.values)
    ? { values: input.values, version: Number(input.version) }
    : null;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function readPricingSettings(
  dependencies: PricingSettingsHttpDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  try {
    const result = snapshot(await dependencies.readBook());
    return result ? json(result) : json({ code: "PRICING_BOOK_INVALID" }, 503);
  } catch {
    return json({ code: "PRICING_BOOK_UNAVAILABLE" }, 503);
  }
}

export async function savePricingSettings(
  request: Request,
  dependencies: PricingSettingsHttpDependencies,
): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return json({ code: "PRICING_ORIGIN_DENIED" }, 403);
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  let input: Record<string, unknown> | null;
  try {
    input = record(await request.json());
  } catch {
    return json({ code: "PRICING_INPUT_INVALID" }, 400);
  }
  if (
    !input ||
    !validPricingBookValues(input.values) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    Number(input.expectedVersion) < 0 ||
    typeof input.idempotencyKey !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      input.idempotencyKey,
    )
  )
    return json({ code: "PRICING_INPUT_INVALID" }, 400);
  try {
    const result = snapshot(
      await dependencies.saveBook({
        values: input.values,
        expectedVersion: Number(input.expectedVersion),
        idempotencyKey: input.idempotencyKey,
        actorUserId: actor,
      }),
    );
    return result ? json(result) : json({ code: "PRICING_BOOK_INVALID" }, 503);
  } catch (error) {
    const code = record(error)?.code;
    if (code === "40001")
      return json({ code: "PRICING_VERSION_CONFLICT" }, 409);
    if (code === "23505")
      return json({ code: "PRICING_IDEMPOTENCY_CONFLICT" }, 409);
    if (code === "42501") return json({ code: "PRICING_ACCESS_DENIED" }, 403);
    return json({ code: "PRICING_SAVE_UNAVAILABLE" }, 503);
  }
}
