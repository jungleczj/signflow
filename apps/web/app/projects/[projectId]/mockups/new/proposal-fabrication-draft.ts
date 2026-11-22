export type FabricationDraft = Readonly<{
  depthInches: string;
  returnMaterial: string;
}>;
type DraftStorage = Pick<Storage, "getItem" | "setItem">;
export const emptyFabricationDraft: FabricationDraft = {
  depthInches: "",
  returnMaterial: "",
};
export function validateFabricationDraft(
  draft: FabricationDraft,
): Partial<Record<keyof FabricationDraft, string>> {
  const errors: Partial<Record<keyof FabricationDraft, string>> = {};
  if (
    draft.depthInches.trim() &&
    (!/^\d+(?:\.\d+)?$/.test(draft.depthInches.trim()) ||
      !Number.isFinite(Number(draft.depthInches)) ||
      Number(draft.depthInches) <= 0)
  )
    errors.depthInches = "Enter a positive depth in inches, or leave blank.";
  if (draft.returnMaterial.length > 80)
    errors.returnMaterial = "Use 80 characters or fewer.";
  return errors;
}
function validKey(key: string) {
  return /^signflow:[a-zA-Z0-9:._-]{1,240}$/.test(key);
}
export function readFabricationDraft(
  storage: DraftStorage | null,
  key: string,
): Readonly<{ draft: FabricationDraft; saved: boolean; available: boolean }> {
  const empty = {
    draft: emptyFabricationDraft,
    saved: false,
    available: Boolean(storage && validKey(key)),
  };
  if (!storage || !validKey(key)) return empty;
  try {
    const raw = storage.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.depthInches !== "string" ||
      typeof parsed?.returnMaterial !== "string" ||
      Object.keys(validateFabricationDraft(parsed)).length
    )
      return empty;
    return {
      draft: {
        depthInches: parsed.depthInches,
        returnMaterial: parsed.returnMaterial,
      },
      saved: true,
      available: true,
    };
  } catch {
    return { ...empty, available: false };
  }
}
export function saveFabricationDraft(
  storage: DraftStorage | null,
  key: string,
  draft: FabricationDraft,
): boolean {
  if (
    !storage ||
    !validKey(key) ||
    Object.keys(validateFabricationDraft(draft)).length
  )
    return false;
  try {
    storage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
