export type ProposalSite = Readonly<{
  id: string;
  state: string | null;
  city: string | null;
  address: string | null;
  country: string | null;
}>;
export type ProposalProjectContext = Readonly<{
  sites: readonly ProposalSite[];
  signIds: readonly string[];
  proposalExists: boolean;
  version: number | null;
}>;
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const id = (value: unknown) =>
  (typeof value === "string" || typeof value === "number") &&
  /^[1-9]\d*$/.test(String(value))
    ? String(value)
    : null;

export function proposalProjectContext(value: unknown): ProposalProjectContext {
  const root = object(value);
  const project = object(root.project);
  const rawVersion = project.version ?? root.version;
  const version =
    typeof rawVersion === "number" &&
    Number.isInteger(rawVersion) &&
    rawVersion > 0
      ? rawVersion
      : typeof rawVersion === "string" && /^[1-9]\d*$/.test(rawVersion)
        ? Number.parseInt(rawVersion, 10)
        : null;
  const sites = (Array.isArray(root.sites) ? root.sites : []).flatMap((raw) => {
    const site = object(raw),
      siteId = id(site.id);
    return siteId
      ? [
          {
            id: siteId,
            state: text(site.region),
            city: text(site.city),
            address: text(site.address_line_1),
            country: text(site.country_code),
          },
        ]
      : [];
  });
  const signIds: string[] = [];
  for (const raw of Array.isArray(root.signs) ? root.signs : []) {
    const sign = object(raw),
      signId = id(sign.id);
    if (signId) signIds.push(signId);
  }
  const proposalExists = (
    Array.isArray(root.stageEvents) ? root.stageEvents : []
  ).some((event) => object(event).milestone === "proposal_published");
  return { sites, signIds, proposalExists, version };
}

export function proposalSignLocation(
  context: ProposalProjectContext,
  signId: string,
): ProposalSite | null {
  if (!context.signIds.includes(signId)) return null;
  return context.sites.length === 1 ? context.sites[0]! : null;
}
