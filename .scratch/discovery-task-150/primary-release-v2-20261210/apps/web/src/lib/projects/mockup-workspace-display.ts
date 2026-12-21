import type { MockupGenerationJob } from "./mockup-generation-client";
import type { GeneratedMockupGeneration } from "./mockup-read-model";

/** Reuse an already loaded rendition only after job, base version and content match. */
export function reuseWorkspaceDisplayUrls(
  job: MockupGenerationJob,
  summary: GeneratedMockupGeneration | undefined,
  failedWorkspaceUrl?: string | null,
): MockupGenerationJob {
  if (
    job.status !== "SUCCEEDED" ||
    job.id !== summary?.currentJobId ||
    job.cleanupVersionId !== summary.currentCleanupVersionId
  )
    return job;

  const reuse = (
    url: string | null,
    asset: GeneratedMockupGeneration["dayAsset"],
  ) => {
    if (!url || !asset?.fallbackAssetUrl) return url;
    try {
      return new URL(url, "https://signflow.local").pathname
        .split("/")
        .at(-1) === asset.hash
        ? asset.assetUrl === failedWorkspaceUrl
          ? asset.fallbackAssetUrl
          : asset.assetUrl
        : url;
    } catch {
      return url;
    }
  };
  return {
    ...job,
    dayUrl: reuse(job.dayUrl, summary.dayAsset),
    nightUrl: reuse(job.nightUrl, summary.nightAsset),
  };
}
