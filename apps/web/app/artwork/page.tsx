import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { ArtworkLibrary } from "./artwork-library";

export default async function ArtworkPage() {
  const session = await readServerWorkspaceSession();
  return <ArtworkLibrary access={session.access} account={session.account} />;
}
