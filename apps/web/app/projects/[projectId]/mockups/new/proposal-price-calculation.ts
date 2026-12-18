import type { PricingSettingsValues } from "../../../../settings/pricing-settings";
import type { ProposalEstimate } from "./proposal-details";

export type ChannelLetterBudgetInput = Readonly<{
  values: PricingSettingsValues;
  bookVersion: number;
  items: readonly Readonly<{
    letterCount: number;
    heightInches: number;
    kind?: "TEXT" | "ARTWORK";
  }>[];
  illumination: string | null;
  mounting: string | null;
  racewayLengthInches?: number | null;
  accuracy: string;
}>;

export type ChannelLetterBudgetResult = Readonly<{
  estimate: ProposalEstimate;
  estimateClass: "BUDGETARY";
  trace: Readonly<{
    pricingBookVersion: number;
    inputs: Readonly<{
      items: ChannelLetterBudgetInput["items"];
      illumination: string | null;
      mounting: string | null;
      racewayLengthInches: number | null;
      accuracy: string;
    }>;
    components: readonly Readonly<{ code: string; cents: number }>[];
    minimumAdjustmentCents: number;
    assumptions: readonly string[];
    exclusions: readonly string[];
  }>;
}>;

const parseCents = (value: string): number | null => {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
};
const parseHundredths = (value: string): number | null => {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
};
const roundDiv = (numerator: number, denominator: number) =>
  Number.isSafeInteger(numerator + denominator / 2)
    ? Math.floor((numerator + denominator / 2) / denominator)
    : Number.NaN;

/** Explicit budget-only policy. No tax, travel, permit or electrical-site assumptions. */
export function calculateChannelLetterBudget(
  input: ChannelLetterBudgetInput,
): ChannelLetterBudgetResult | null {
  // Match the editor's independent limits. One shared installation,
  // electrical connection and raceway apply to the whole composition.
  const artworkCount = input.items.filter(
    (item) => item.kind === "ARTWORK",
  ).length;
  if (
    artworkCount > 20 ||
    input.items.length - artworkCount > 20 ||
    !Number.isSafeInteger(input.bookVersion) ||
    input.bookVersion < 1 ||
    input.items.length === 0 ||
    input.items.some(
      (item) =>
        !Number.isSafeInteger(item.letterCount) ||
        item.letterCount < 1 ||
        item.letterCount > (item.kind === "ARTWORK" ? 1 : 200) ||
        !Number.isFinite(item.heightInches) ||
        item.heightInches <= 0 ||
        item.heightInches > 500,
    )
  )
    return null;
  const values = input.values;
  const money = {
    baseRate: parseCents(values.baseRate),
    aluminumBase: parseCents(values.aluminumBase),
    aluminumPerInch: parseCents(values.aluminumPerInch),
    acrylicBase: parseCents(values.acrylicBase),
    acrylicPerInch: parseCents(values.acrylicPerInch),
    ledPerModule: parseCents(values.ledPerModule),
    electrical: parseCents(values.electrical),
    raceway: parseCents(values.raceway),
    productionHourlyRate: parseCents(values.productionHourlyRate),
    installationHourlyRate: parseCents(values.installationHourlyRate),
    minimumCharge: parseCents(values.minimumCharge),
  };
  const unit = {
    modulesPerLetter: parseHundredths(values.modulesPerLetter),
    productionHours: parseHundredths(values.productionHours),
    installationBaseHours: parseHundredths(values.installationBaseHours),
    installationPerLetterHours: parseHundredths(
      values.installationPerLetterHours,
    ),
    materialMarkup: parseHundredths(values.materialMarkup),
  };
  if (
    Object.values(money).some((value) => value === null) ||
    Object.values(money).some((value) => value! > 100_000_000) ||
    Object.values(unit).some((value) => value === null) ||
    Object.values(unit).some((value) => value! > 10_000) ||
    unit.modulesPerLetter! % 100 !== 0 ||
    unit.materialMarkup! < 100
  )
    return null;
  const letterCount = input.items.reduce(
    (sum, item) => sum + item.letterCount,
    0,
  );
  const verticalInches = input.items.reduce(
    (sum, item) => sum + Math.round(item.heightInches * 100) * item.letterCount,
    0,
  );
  if (!Number.isSafeInteger(verticalInches)) return null;
  const lit = /led|halo|front.?lit|back.?lit/i.test(input.illumination ?? "");
  const raceway = /raceway/i.test(input.mounting ?? "");
  if (
    raceway &&
    (!Number.isFinite(input.racewayLengthInches) ||
      (input.racewayLengthInches ?? 0) <= 0)
  )
    return null;
  const base = roundDiv(money.baseRate! * verticalInches, 100);
  const returns =
    money.aluminumBase! * letterCount +
    roundDiv(money.aluminumPerInch! * verticalInches, 100);
  const faces =
    money.acrylicBase! * letterCount +
    roundDiv(money.acrylicPerInch! * verticalInches, 100);
  const leds = lit
    ? money.ledPerModule! * (unit.modulesPerLetter! / 100) * letterCount
    : 0;
  const materialsCents = roundDiv(
    (returns + faces + leds) * unit.materialMarkup!,
    100,
  );
  const laborCents = roundDiv(
    money.productionHourlyRate! * unit.productionHours! * letterCount,
    100,
  );
  const installationHours =
    unit.installationBaseHours! +
    unit.installationPerLetterHours! * letterCount;
  const installationCents = roundDiv(
    money.installationHourlyRate! * installationHours,
    100,
  );
  const addOnsCents =
    (lit ? money.electrical! : 0) +
    (raceway
      ? roundDiv(
          money.raceway! * Math.round(input.racewayLengthInches! * 100),
          1200,
        )
      : 0);
  const subtotalCents =
    base + materialsCents + laborCents + installationCents + addOnsCents;
  const totalCents = Math.max(subtotalCents, money.minimumCharge!);
  const numbers = [
    base,
    materialsCents,
    laborCents,
    installationCents,
    addOnsCents,
    subtotalCents,
    totalCents,
  ];
  // Only offer estimates that can be represented by the saved budget API.
  if (
    totalCents > 100_000_000_000 ||
    numbers.some((value) => !Number.isSafeInteger(value) || value < 0)
  )
    return null;
  return {
    estimateClass: "BUDGETARY",
    estimate: {
      totalCents,
      materialsCents: base + materialsCents,
      laborCents,
      installationCents,
      addOnsCents,
      subtotalCents,
    },
    trace: {
      pricingBookVersion: input.bookVersion,
      inputs: {
        items: input.items,
        illumination: input.illumination,
        mounting: input.mounting,
        racewayLengthInches: input.racewayLengthInches ?? null,
        accuracy: input.accuracy,
      },
      components: [
        { code: "BASE_VERTICAL_INCH", cents: base },
        { code: "RETURNS_BEFORE_MARKUP", cents: returns },
        { code: "FACES_BEFORE_MARKUP", cents: faces },
        { code: "LED_BEFORE_MARKUP", cents: leds },
        { code: "MATERIALS_AFTER_MARKUP", cents: materialsCents },
        { code: "PRODUCTION_LABOR", cents: laborCents },
        { code: "INSTALLATION_LABOR", cents: installationCents },
        { code: "ELECTRICAL_AND_RACEWAY", cents: addOnsCents },
      ],
      minimumAdjustmentCents: totalCents - subtotalCents,
      assumptions: [
        ...(input.items.some((item) => item.kind === "ARTWORK")
          ? ["Each artwork is priced as one fabrication unit."]
          : []),
        ...(raceway
          ? ["Raceway length uses the configured overall sign width."]
          : []),
      ],
      exclusions: [
        "Tax",
        "Permit",
        "Travel",
        "Site-specific installation conditions",
      ],
    },
  };
}
