export type SessionClaimsGateway = Readonly<{
  getVerifiedUserId: () => Promise<string | null>;
}>;

export type SessionBoundaryDecision =
  | Readonly<{ kind: "next" }>
  | Readonly<{ kind: "redirect"; location: string }>;

export async function guardSessionBoundary(
  _request: Readonly<{ pathname: string; search: string }>,
  gateway: SessionClaimsGateway,
): Promise<SessionBoundaryDecision> {
  await gateway.getVerifiedUserId();
  return { kind: "next" };
}
