import { describe, expect, it } from "vitest";
import {
  createMerchantSiteReader,
  isPublicMerchantIp,
  robotsAllows,
} from "./merchant-site-reader";

describe("merchant website network boundary", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.1",
    "172.16.5.1",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.1.1",
    "198.18.0.1",
    "192.0.2.1",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "2001:db8::1",
  ])("rejects nonpublic target %s", (ip) => {
    expect(isPublicMerchantIp(ip)).toBe(false);
  });
  it("pins the validated public address and reads robots before the merchant page", async () => {
    const requests: Array<{ url: string; address: string }> = [];
    const reader = createMerchantSiteReader({
      resolve: async () => [{ address: "93.184.216.34", family: 4 }],
      request: async (url, address) => {
        requests.push({ url, address });
        return {
          status: 200,
          text: url.endsWith("/robots.txt")
            ? "User-agent: *\nAllow: /"
            : "<html>QA</html>",
          contentType: "text/html",
          location: null,
        };
      },
    });
    expect(
      await reader.read(
        "https://merchant.example.com/contact",
        new AbortController().signal,
      ),
    ).toMatchObject({ state: "READY", html: "<html>QA</html>" });
    expect(requests).toEqual([
      {
        url: "https://merchant.example.com/robots.txt",
        address: "93.184.216.34",
      },
      { url: "https://merchant.example.com/contact", address: "93.184.216.34" },
    ]);
  });
  it("does not request forbidden targets, mixed public/private DNS or a robots deny", async () => {
    let requests = 0;
    const request = async () => {
      requests++;
      return {
        status: 200,
        text: "User-agent: *\nDisallow: /",
        contentType: "text/plain",
        location: null,
      };
    };
    for (const url of [
      "http://merchant.example.com",
      "https://localhost",
      "https://127.1",
      "https://user:password@merchant.example.com",
      "https://merchant.example.com:8080/",
    ])
      expect(
        (
          await createMerchantSiteReader({
            resolve: async () => [],
            request,
          }).read(url, new AbortController().signal)
        ).state,
      ).toBe("UNAVAILABLE");
    expect(requests).toBe(0);
    const mixed = createMerchantSiteReader({
      resolve: async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.2", family: 4 },
      ],
      request,
    });
    expect(
      (
        await mixed.read(
          "https://merchant.example.com",
          new AbortController().signal,
        )
      ).state,
    ).toBe("UNAVAILABLE");
    expect(requests).toBe(0);
    const denied = createMerchantSiteReader({
      resolve: async () => [{ address: "93.184.216.34", family: 4 }],
      request,
    });
    expect(
      (
        await denied.read(
          "https://merchant.example.com",
          new AbortController().signal,
        )
      ).state,
    ).toBe("ROBOTS_DENIED");
    expect(requests).toBe(1);
  });
  it("fails closed on robots server errors and refuses redirects to another origin", async () => {
    let calls = 0;
    const reader = createMerchantSiteReader({
      resolve: async () => [{ address: "93.184.216.34", family: 4 }],
      request: async () => {
        calls++;
        return {
          status: 503,
          text: "",
          contentType: "text/plain",
          location: null,
        };
      },
    });
    expect(
      (
        await reader.read(
          "https://merchant.example.com",
          new AbortController().signal,
        )
      ).state,
    ).toBe("UNAVAILABLE");
    expect(calls).toBe(1);
    const redirected = createMerchantSiteReader({
      resolve: async () => [{ address: "93.184.216.34", family: 4 }],
      request: async (url) => ({
        status: url.endsWith("robots.txt") ? 404 : 302,
        text: "",
        contentType: "text/html",
        location: "http://169.254.169.254/latest",
      }),
    });
    expect(
      (
        await redirected.read(
          "https://merchant.example.com",
          new AbortController().signal,
        )
      ).state,
    ).toBe("UNAVAILABLE");
  });
});

describe("robots selection", () => {
  it("normalizes encoded unreserved paths and IPv6 reserved blocks", () => {
    expect(
      robotsAllows("User-agent: *\nDisallow: /contact", "/%63ontact"),
    ).toBe(false);
    expect(
      robotsAllows("User-agent: *\nDisallow: /%63ontact", "/contact"),
    ).toBe(false);
    expect(isPublicMerchantIp("2001:0db8::1")).toBe(false);
    expect(isPublicMerchantIp("2001:0000:1234::1")).toBe(false);
    expect(isPublicMerchantIp("2606:4700:4700::1111")).toBe(true);
  });
  it("uses crawler-specific groups, merges duplicates and chooses the longest path", () => {
    const robots =
      "User-agent: *\nDisallow: /\n\nUser-agent: SignFlowContactBot\nDisallow: /private\nAllow: /private/contact\n\nUser-agent: SignFlowContactBot\nDisallow: /hidden";
    expect(robotsAllows(robots, "/about")).toBe(true);
    expect(robotsAllows(robots, "/private/team")).toBe(false);
    expect(robotsAllows(robots, "/private/contact")).toBe(true);
    expect(robotsAllows(robots, "/hidden")).toBe(false);
    expect(
      robotsAllows("User-agent: *\nDisallow: /*?secret=", "/about?secret=x"),
    ).toBe(false);
  });
});
