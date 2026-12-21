import "server-only";
import { createProjectAssetReadServerDependencies } from "./server-project-dependencies";
import type { MockupTextPreparationDependencies } from "./mockup-text-prepare";
export async function createMockupTextPreparationDependencies(): Promise<MockupTextPreparationDependencies> {
  const d = await createProjectAssetReadServerDependencies();
  if (!d.downloadAsset) throw new Error("MOCKUP_TEXT_SOURCE_UNAVAILABLE");
  return { ...d, downloadAsset: d.downloadAsset };
}
