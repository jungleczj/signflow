import {
  handleArtworkLibraryDelete,
  handleArtworkLibraryUpdate,
} from "../../../../src/lib/artwork/artwork-library-http";
import { createArtworkLibraryServerDependencies } from "../../../../src/lib/artwork/server-artwork-library-dependencies";

export const dynamic = "force-dynamic";

type Context = Readonly<{ params: Promise<{ id: string }> }>;

function parseId(value: string): bigint | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  const id = parseId((await context.params).id);
  if (!id) return Response.json({ code: "ARTWORK_ID_INVALID" }, { status: 400 });
  return handleArtworkLibraryUpdate(
    request,
    id,
    await createArtworkLibraryServerDependencies(),
  );
}

export async function DELETE(_request: Request, context: Context): Promise<Response> {
  const id = parseId((await context.params).id);
  if (!id) return Response.json({ code: "ARTWORK_ID_INVALID" }, { status: 400 });
  return handleArtworkLibraryDelete(
    id,
    await createArtworkLibraryServerDependencies(),
  );
}
