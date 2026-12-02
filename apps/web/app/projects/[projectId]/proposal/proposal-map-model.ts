export type ProposalMapRecord = Readonly<{
  id: string;
  label: string;
  type: string;
  assetHash: string | null;
}>;

export type ProposalMapSurface = Readonly<
  | {
      kind: "IMAGE";
      src: string;
      map: ProposalMapRecord;
    }
  | {
      kind: "GOOGLE";
      src: string;
      map: ProposalMapRecord | null;
    }
  | {
      kind: "EMPTY";
      src: null;
      map: ProposalMapRecord | null;
    }
>;

const SHA256_HEX = /^[0-9a-f]{64}$/;

export function proposalMapHasAsset(map: ProposalMapRecord): boolean {
  return Boolean(map.assetHash && SHA256_HEX.test(map.assetHash));
}

export function selectProposalMap(
  maps: readonly ProposalMapRecord[],
  preferredLabel: string,
  failedMapIds: readonly string[] = [],
): ProposalMapRecord | null {
  const usable = (map: ProposalMapRecord) =>
    proposalMapHasAsset(map) && !failedMapIds.includes(map.id);
  const preferred = maps.find((map) => map.label === preferredLabel) ?? null;
  if (preferred && usable(preferred)) return preferred;
  const fallbackWithAsset = maps.find(usable) ?? null;
  if (fallbackWithAsset) return fallbackWithAsset;
  return preferred ?? maps[0] ?? null;
}

export function proposalMapAssetUrl(
  projectId: string,
  map: ProposalMapRecord,
): string | null {
  if (!proposalMapHasAsset(map)) return null;
  return `/api/projects/${encodeURIComponent(projectId)}/maps/${encodeURIComponent(map.id)}/asset`;
}

export function buildProposalMapSurface(
  projectId: string,
  maps: readonly ProposalMapRecord[],
  preferredLabel: string,
  failedMapIds: readonly string[] = [],
  addressMapUrl: string | null = null,
): ProposalMapSurface {
  const map = selectProposalMap(maps, preferredLabel, failedMapIds);
  const src = map ? proposalMapAssetUrl(projectId, map) : null;
  if (src && map) return { kind: "IMAGE", src, map } as const;
  if (addressMapUrl)
    return { kind: "GOOGLE", src: addressMapUrl, map } as const;
  return { kind: "EMPTY", src: null, map } as const;
}
