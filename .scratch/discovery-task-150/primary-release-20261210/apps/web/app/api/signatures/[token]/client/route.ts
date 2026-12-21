import { handleClientSignature } from "../../../../../src/lib/signatures/signature-http";
import { createSignatureServerDependencies } from "../../../../../src/lib/signatures/server-signature-dependencies";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: Readonly<{ params: Promise<{ token: string }> }>,
): Promise<Response> {
  const { token } = await context.params;
  return handleClientSignature(
    request,
    token,
    await createSignatureServerDependencies(),
  );
}
