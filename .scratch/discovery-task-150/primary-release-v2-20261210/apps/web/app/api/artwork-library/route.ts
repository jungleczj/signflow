import {
  handleArtworkLibraryAdd,
  handleArtworkLibraryRead,
} from "../../../src/lib/artwork/artwork-library-http";
import { createArtworkLibraryServerDependencies } from "../../../src/lib/artwork/server-artwork-library-dependencies";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(): Promise<Response> {
  return handleArtworkLibraryRead(await createArtworkLibraryServerDependencies());
}

export async function POST(request: Request): Promise<Response> {
  return handleArtworkLibraryAdd(
    request,
    await createArtworkLibraryServerDependencies(),
  );
}
