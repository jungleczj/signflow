export function classifyOpportunityAccessResponse(
  status: number,
  code: string | undefined,
): "PREVIEW" | "PERMISSION_DENIED" | null {
  if (status === 401 && code === "AUTHENTICATION_REQUIRED") return "PREVIEW";
  if (status === 401 || status === 403) return "PERMISSION_DENIED";
  return null;
}
