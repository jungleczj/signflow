import { describe, expect, it } from "vitest";
import { authRequestOrigin } from "./request-origin";

describe("browser auth origin", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])(
    "recovers %s from a local wildcard bind",
    (host) => {
      expect(
        authRequestOrigin(
          new Request("http://[::]:3000/auth/callback", {
            headers: { host: `${host}:3000` },
          }),
        ),
      ).toBe(`http://${host}:3000`);
    },
  );
  it.each([
    "evil.example:3000",
    "localhost:4000",
    "localhost:3000/",
    "user@localhost:3000",
    "localhost:3000#x",
  ])("rejects untrusted or mismatched local authority %s", (host) => {
    expect(() =>
      authRequestOrigin(
        new Request("http://0.0.0.0:3000/auth/callback", { headers: { host } }),
      ),
    ).toThrow("AUTH_CALLBACK_ORIGIN_INVALID");
  });
  it("leaves production authority unchanged and ignores forwarded-host injection", () => {
    expect(
      authRequestOrigin(
        new Request("https://signflow.cn/auth/callback", {
          headers: {
            host: "localhost:3000",
            "x-forwarded-host": "evil.example",
          },
        }),
      ),
    ).toBe("https://signflow.cn");
  });
});
