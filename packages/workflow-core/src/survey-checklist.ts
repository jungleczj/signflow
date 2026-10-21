export type CheckItemDefinition = Readonly<{
  key: string;
  label: string;
  answerType: "CHECK";
}>;
export type CheckTemplate = Readonly<{
  key: string;
  version: number;
  items: readonly CheckItemDefinition[];
}>;
export type CheckResponse = CheckItemDefinition &
  Readonly<{
    checked: boolean;
    answered: boolean;
    version: number;
    savedAt: string | null;
  }>;
export type ChecklistSnapshot = Readonly<{
  organizationId: string;
  projectId: string;
  templateKey: string;
  templateVersion: number;
  canEdit: boolean;
  items: readonly CheckResponse[];
}>;
export type CheckUpdate = Readonly<{
  projectId: string;
  itemKey: string;
  checked: boolean;
  expectedVersion: number;
  idempotencyKey: string;
}>;

function validKey(key: string): boolean {
  return typeof key === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(key);
}
function validVersion(version: number, minimum: number): boolean {
  return Number.isSafeInteger(version) && version >= minimum;
}
function validateDefinition(item: CheckItemDefinition): void {
  if (
    !validKey(item.key) ||
    typeof item.label !== "string" ||
    !item.label.trim() ||
    item.answerType !== "CHECK"
  )
    throw new Error(
      "CHECK_ITEM_INVALID: provide a key, label and CHECK answer type",
    );
}
function validateResponse(item: CheckResponse): void {
  validateDefinition(item);
  if (
    typeof item.checked !== "boolean" ||
    typeof item.answered !== "boolean" ||
    !validVersion(item.version, 0)
  )
    throw new Error(
      "CHECK_RESPONSE_INVALID: booleans and a nonnegative integer version required",
    );
  if (
    item.savedAt !== null &&
    (typeof item.savedAt !== "string" ||
      !Number.isFinite(Date.parse(item.savedAt)))
  )
    throw new Error(
      "CHECK_RESPONSE_INVALID: savedAt must be an ISO timestamp or null",
    );
  if (item.answered && (item.version < 1 || item.savedAt === null))
    throw new Error(
      "CHECK_RESPONSE_INVALID: answered items require a persisted version and timestamp",
    );
  if (
    !item.answered &&
    (item.checked || item.version !== 0 || item.savedAt !== null)
  )
    throw new Error(
      "CHECK_RESPONSE_INVALID: unanswered items must keep the initial state",
    );
}
export function unansweredChecks(
  template: CheckTemplate,
): readonly CheckResponse[] {
  if (!validKey(template.key) || !validVersion(template.version, 1))
    throw new Error(
      "CHECK_TEMPLATE_INVALID: key and positive integer version required",
    );
  const keys = new Set<string>();
  return Object.freeze(
    template.items.map((item) => {
      validateDefinition(item);
      if (keys.has(item.key))
        throw new Error("CHECK_TEMPLATE_INVALID: duplicate item key");
      keys.add(item.key);
      return Object.freeze({
        ...item,
        checked: false,
        answered: false,
        version: 0,
        savedAt: null,
      });
    }),
  );
}
export function checkProgress(
  items: readonly CheckResponse[],
): Readonly<{ completed: number; total: number; nextKey: string | null }> {
  items.forEach(validateResponse);
  return Object.freeze({
    completed: items.filter((item) => item.checked).length,
    total: items.length,
    nextKey: items.find((item) => !item.checked)?.key ?? null,
  });
}
export function mergeCheckResponse(
  snapshot: ChecklistSnapshot,
  projectId: string,
  response: CheckResponse,
): ChecklistSnapshot {
  if (snapshot.projectId !== projectId) return snapshot;
  validateResponse(response);
  const current = snapshot.items.find((item) => item.key === response.key);
  if (
    !current ||
    current.label !== response.label ||
    current.answerType !== response.answerType
  )
    throw new Error(
      "CHECK_RESPONSE_INVALID: item must match the snapshot template",
    );
  if (response.version <= current.version) return snapshot;
  return Object.freeze({
    ...snapshot,
    items: Object.freeze(
      snapshot.items.map((item) =>
        item.key === response.key ? Object.freeze({ ...response }) : item,
      ),
    ),
  });
}
