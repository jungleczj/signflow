import { handleCreateSignatureCeremony } from "../../../../src/lib/signatures/signature-http";
import { createSignatureServerDependencies } from "../../../../src/lib/signatures/server-signature-dependencies";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return handleCreateSignatureCeremony(
    request,
    await createSignatureServerDependencies(),
  );
}
