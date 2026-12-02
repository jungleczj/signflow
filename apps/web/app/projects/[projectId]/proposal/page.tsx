import { readServerWorkspaceSession } from "../../../../src/lib/auth/server-workspace-access";
import { ProposalEditorScreen } from "./proposal-editor-screen";

export default async function ProposalEditorPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ signId?: string; photoId?: string }>;
}>) {
  const [{ projectId }, query, session] = await Promise.all([
    params,
    searchParams,
    readServerWorkspaceSession(),
  ]);
  return (
    <ProposalEditorScreen
      projectId={projectId}
      signId={query.signId ?? ""}
      photoId={query.photoId ?? ""}
      access={session.access}
      accountIdentity={session.account}
    />
  );
}
