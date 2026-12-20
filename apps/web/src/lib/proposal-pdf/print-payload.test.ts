import { expect, it } from "vitest";

import { imageFetchCredentials } from "./print-payload";

const site = "https://signflow.example";
const page = `${site}/projects/42/proposal`;

it("sends the seller session cookie to same-origin asset proxies", () => {
  expect(
    imageFetchCredentials(
      "/api/projects/42/assets/".concat("a".repeat(64)),
      page,
      site,
    ),
  ).toBe("include");
  expect(
    imageFetchCredentials(`${site}/project-assets/sign-waterdrop-mask.png`, page, site),
  ).toBe("include");
});

it("omits credentials for cross-origin signed storage URLs", () => {
  expect(
    imageFetchCredentials(
      "https://project.supabase.co/storage/v1/object/sign/assets/day.png?token=abc",
      page,
      site,
    ),
  ).toBe("omit");
  expect(
    imageFetchCredentials(
      "https://project.supabase.co/storage/v1/render/image/sign/assets/night.png?token=abc",
      page,
      site,
    ),
  ).toBe("omit");
});

it("omits credentials for a relative URL on another origin", () => {
  expect(imageFetchCredentials("//cdn.example.com/day.png", page, site)).toBe(
    "omit",
  );
});

it("omits credentials for a malformed source instead of throwing", () => {
  expect(imageFetchCredentials("http://[", page, site)).toBe("omit");
});
