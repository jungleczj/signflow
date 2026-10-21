import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

/**
 * Serve the Product Owner-approved landing page at the application's canonical
 * root. The source remains the accepted landing artifact; this route only makes
 * its relative assets and app entry links work inside the running Next server.
 */
export async function GET() {
  const landingPath = join(process.cwd(), "public", "landing", "index.html");
  const acceptedLanding = await readFile(landingPath, "utf8");
  const serverIntegratedLanding = acceptedLanding
    .replaceAll('src="assets/', 'src="/landing/assets/')
    .replaceAll(
      'href="http://127.0.0.1:3018/opportunities"',
      'href="/opportunities"',
    );

  return new Response(serverIntegratedLanding, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}
