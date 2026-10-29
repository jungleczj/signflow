export type ProjectAssetImageVariant = "display" | "thumbnail";

const PROJECT_ASSET_PATH = /^\/api\/projects\/\d+\/assets\/[a-f0-9]{64}$/;
const URL_BASE = "http://signflow.local";

export function projectAssetVariantUrl(
  assetUrl: string,
  variant: ProjectAssetImageVariant,
): string {
  const url = new URL(assetUrl, URL_BASE);
  if (!PROJECT_ASSET_PATH.test(url.pathname)) return assetUrl;
  url.searchParams.delete("download");
  url.searchParams.set("variant", variant);
  return assetUrl.startsWith("http")
    ? url.toString()
    : `${url.pathname}${url.search}${url.hash}`;
}

export function originalProjectAssetUrl(assetUrl: string): string {
  const url = new URL(assetUrl, URL_BASE);
  if (!PROJECT_ASSET_PATH.test(url.pathname)) return assetUrl;
  url.searchParams.delete("download");
  url.searchParams.delete("variant");
  return assetUrl.startsWith("http")
    ? url.toString()
    : `${url.pathname}${url.search}${url.hash}`;
}
