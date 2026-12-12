import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../src/lib/auth/role-capabilities";
import { ArtworkLibraryClient } from "./artwork-library-client";

export default async function ArtworkPage() {
  const session = await readServerWorkspaceSession();
  return (
    <ArtworkLibraryClient
      access={session.access}
      account={session.account}
      roleLabel={displayRole(session.role)}
    />
  );
}
