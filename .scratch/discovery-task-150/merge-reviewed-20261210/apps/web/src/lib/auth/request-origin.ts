/** Next dev may expose its wildcard bind address instead of the browser host. */
export function authRequestOrigin(
  request: Pick<Request, "url" | "headers">,
): string {
  const url = new URL(request.url);
  if (!["[::]", "0.0.0.0"].includes(url.hostname)) return url.origin;

  const host = request.headers.get("host");
  if (host) {
    const browser = new URL(`${url.protocol}//${host}`);
    if (
      ["localhost", "127.0.0.1", "[::1]"].includes(browser.hostname) &&
      browser.host === host.toLowerCase() &&
      browser.port === url.port
    )
      return browser.origin;
  }
  throw new Error("AUTH_CALLBACK_ORIGIN_INVALID");
}
