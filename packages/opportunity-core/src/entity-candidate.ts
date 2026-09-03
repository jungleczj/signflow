export type EntityCandidateInput = Readonly<{
  id: string;
  organizationId: string;
  normalizedName: string;
  normalizedAddress: string;
  stablePlaceId?: string;
  websiteDomain?: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
}>;

export type EntityCandidate = Readonly<{
  organizationId: string;
  leftEntityId: string;
  rightEntityId: string;
  confidenceBps: number;
  reasons: readonly string[];
  disposition: "REVIEW";
}>;

export function buildEntityCandidates(
  inputs: readonly EntityCandidateInput[],
): readonly EntityCandidate[] {
  const entities = [...inputs].sort((a, b) => a.id.localeCompare(b.id));
  const candidates: EntityCandidate[] = [];
  for (let leftIndex = 0; leftIndex < entities.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < entities.length;
      rightIndex += 1
    ) {
      const left = entities[leftIndex];
      const right = entities[rightIndex];
      if (
        !left ||
        !right ||
        left.organizationId !== right.organizationId ||
        left.id === right.id
      )
        continue;
      const evaluated = confidence(left, right);
      if (evaluated.points < 7_200) continue;
      candidates.push(
        Object.freeze({
          organizationId: left.organizationId,
          leftEntityId: left.id,
          rightEntityId: right.id,
          confidenceBps: evaluated.points,
          reasons: Object.freeze(evaluated.reasons),
          disposition: "REVIEW" as const,
        }),
      );
    }
  }
  return Object.freeze(candidates);
}

function confidence(left: EntityCandidateInput, right: EntityCandidateInput) {
  if (
    left.stablePlaceId &&
    right.stablePlaceId &&
    left.stablePlaceId !== right.stablePlaceId
  ) {
    return { points: 0, reasons: [] as string[] };
  }
  const reasons: string[] = [];
  let points = 0;
  if (left.stablePlaceId && left.stablePlaceId === right.stablePlaceId) {
    return { points: 10_000, reasons: ["STABLE_PLACE_ID"] };
  }
  if (nonEmptyEqual(left.normalizedAddress, right.normalizedAddress)) {
    points += 7_000;
    reasons.push("NORMALIZED_ADDRESS");
  }
  if (nonEmptyEqual(left.normalizedName, right.normalizedName)) {
    points += 1_500;
    reasons.push("NORMALIZED_NAME");
  }
  if (nonEmptyEqual(left.websiteDomain, right.websiteDomain)) {
    points += 1_000;
    reasons.push("WEBSITE_DOMAIN");
  }
  if (nonEmptyEqual(left.phone, right.phone)) {
    points += 1_000;
    reasons.push("PHONE");
  }
  if (distanceMeters(left, right) <= 100) {
    points += 800;
    reasons.push("NEARBY_COORDINATES");
  }
  return { points: Math.min(10_000, points), reasons };
}

function nonEmptyEqual(
  left: string | undefined,
  right: string | undefined,
): boolean {
  return Boolean(left && right && left === right);
}

function distanceMeters(
  left: EntityCandidateInput,
  right: EntityCandidateInput,
): number {
  if (
    left.latitude === undefined ||
    left.longitude === undefined ||
    right.latitude === undefined ||
    right.longitude === undefined
  )
    return Number.POSITIVE_INFINITY;
  const toRadians = Math.PI / 180;
  const latitudeDelta = (right.latitude - left.latitude) * toRadians;
  const longitudeDelta = (right.longitude - left.longitude) * toRadians;
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(left.latitude * toRadians) *
      Math.cos(right.latitude * toRadians) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
