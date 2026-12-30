import { type NextRequest, NextResponse } from "next/server";
import { withdrawSignup } from "../../../../src/lib/attribution/server";
import { authRequestOrigin } from "../../../../src/lib/auth/request-origin";

export async function POST(request: NextRequest) {
  if (
    request.headers.get("origin") !== authRequestOrigin(request) ||
    request.cookies.get("sf_analytics_consent")?.value !== "denied"
  )
    return new NextResponse(null, { status: 403 });
  const token = request.cookies.get("sf_seo_revoke")?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    if (request.cookies.get("sf_seo_linked")?.value === "1")
      return new NextResponse(null, { status: 409 });
  } else if (!(await withdrawSignup(token))) {
    return new NextResponse(null, { status: 503 });
  }
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete("sf_seo_revoke");
  response.cookies.delete("sf_seo_linked");
  return response;
}
