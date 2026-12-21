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

export function projectAssetThumbnailUrl(
  assetUrl: string,
  fallbackAssetUrl?: string | null,
): string {
  const primary = new URL(assetUrl, URL_BASE);
  const fallback = fallbackAssetUrl
    ? new URL(fallbackAssetUrl, URL_BASE)
    : null;
  let source = assetUrl;
  if (
    fallbackAssetUrl &&
    fallback &&
    PROJECT_ASSET_PATH.test(fallback.pathname) &&
    !PROJECT_ASSET_PATH.test(primary.pathname)
  ) {
    source = fallbackAssetUrl;
  }
  return projectAssetVariantUrl(source, "thumbnail");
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

export function projectAssetDownloadUrl(assetUrl: string): string {
  const url = new URL(assetUrl, URL_BASE);
  if (!PROJECT_ASSET_PATH.test(url.pathname)) return assetUrl;
  url.searchParams.delete("variant");
  url.searchParams.set("download", "1");
  return assetUrl.startsWith("http")
    ? url.toString()
    : `${url.pathname}${url.search}${url.hash}`;
}
