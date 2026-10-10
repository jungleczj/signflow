import { readServerWorkspaceSession } from "../../../../../src/lib/auth/server-workspace-access";
import { MockupEditor } from "./mockup-editor";

export default async function NewMockupPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ signId?: string }>;
}>) {
  const [{ projectId }, { signId }, session] = await Promise.all([
    params,
    searchParams,
    readServerWorkspaceSession(),
  ]);

  return (
    <MockupEditor
      projectId={projectId}
      signId={signId ?? ""}
      access={session.access}
      accountIdentity={session.account}
    />
  );
}
