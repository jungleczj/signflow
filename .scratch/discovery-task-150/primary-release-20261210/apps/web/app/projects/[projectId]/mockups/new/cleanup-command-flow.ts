import type {
  CleanupCommandResult,
  CleanupOperation,
} from "../../../../../src/lib/projects/cleanup-session-contract";

export function acceptCleanupCommandReceipt(
  operation: CleanupOperation,
  receipt: Pick<CleanupCommandResult, "status" | "activeCleanupVersionId">,
  expectedCleanupVersionId: string | null,
  onCommitted: () => void,
  refreshSession: () => void,
): boolean {
  if (operation === "APPLY" || operation === "RESTORE") onCommitted();
  refreshSession();
  if (operation === "APPLY")
    return Boolean(
      expectedCleanupVersionId &&
        receipt.status === "APPLIED" &&
        receipt.activeCleanupVersionId === expectedCleanupVersionId,
    );
  if (operation === "RESTORE")
    return receipt.status === "RESTORED" && receipt.activeCleanupVersionId === null;
  return false;
}
