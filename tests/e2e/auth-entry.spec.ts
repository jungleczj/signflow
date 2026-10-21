import { mkdir } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "playwright/test";

import { baseUrl } from "./helpers";

const loginEvidenceDirectory = path.resolve(
  ".scratch/phase-1-opportunity-discovery/visuals/signflow-login",
);

test("authentication presents the approved SignFlow passwordless entry surface", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/login?next=%2Fopportunities`);

  await expect(
    page.getByRole("link", { name: "SignFlow home" }),
  ).toHaveAttribute("href", "/");
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Start a workspace" }),
  ).toHaveAttribute("href", "/login?next=%2Fonboarding");
  await expect(
    page.getByRole("heading", { name: "Sign in to SignFlow" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveAttribute(
    "placeholder",
    "Enter your work email",
  );
  await expect(
    page.getByRole("button", { name: "Send secure sign-in link" }),
  ).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(
    page.getByText("Password-free access", { exact: false }),
  ).toBeVisible();
});

test("magic-link submission confirms delivery without revealing account existence", async ({
  page,
}) => {
  await page.route("**/auth/v1/otp**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
  await page.goto(`${baseUrl}/login?next=%2Fopportunities`);
  await page.getByLabel("Email address").fill("owner@example.com");
  await page.getByRole("button", { name: "Send secure sign-in link" }).click();

  await expect(page.getByRole("status")).toContainText(
    "Check owner@example.com",
  );
  await expect(page.getByRole("status")).toContainText(
    "You can request another link in 60 seconds",
  );
});

test("Google authentication leaves the embedded surface through the approved callback", async ({
  page,
}) => {
  let authorizationUrl: URL | null = null;
  await page.route("**/auth/v1/authorize?**", async (route) => {
    authorizationUrl = new URL(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Google authorization request captured</title>",
    });
  });
  await page.goto(`${baseUrl}/login?next=%2Fopportunities`);
  await page.getByRole("button", { name: "Continue with Google" }).click();

  await expect
    .poll(() => authorizationUrl?.searchParams.get("provider") ?? null)
    .toBe("google");
  expect(authorizationUrl?.searchParams.get("redirect_to")).toBe(
    `${baseUrl}/auth/callback?next=%2Fopportunities`,
  );
});

test("invalid authentication callbacks return to the login surface without exposing secrets", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/auth/callback?next=https://malicious.example`);
  await expect(page).toHaveURL(/\/login\?authError=google$/);
  await expect(page.locator('p[role="alert"]')).toContainText(
    "That sign-in link could not be completed",
  );

  await page.goto(`${baseUrl}/auth/confirm?token_hash=secret&type=unsupported`);
  await expect(page).toHaveURL(/\/login\?authError=magic-link$/);
  await expect(page.url()).not.toContain("token_hash");
});

test("login remains accessible and stable across the five approved viewports", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mkdir(loginEvidenceDirectory, { recursive: true });

  const viewports = [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ] as const;

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseUrl}/login?next=%2Fopportunities`);
    await expect(
      page.getByRole("heading", { name: "Sign in to SignFlow" }),
    ).toBeVisible();

    const metrics = await page.evaluate(() => {
      const button = document.querySelector("button");
      const pageSurface = document.querySelector<HTMLElement>(
        '[data-auth-surface="signflow"]',
      );
      const main = document.querySelector<HTMLElement>("main");
      const stack = document.querySelector<HTMLElement>(
        '[data-auth-stack="signflow"]',
      );
      const panel = document.querySelector<HTMLElement>("main section");
      const leftCloud = pageSurface
        ? getComputedStyle(pageSurface, "::before")
        : null;
      const rightCloud = pageSurface
        ? getComputedStyle(pageSurface, "::after")
        : null;
      const rect = (element: Element | null) => {
        const box = element?.getBoundingClientRect();
        return box
          ? { x: box.x, y: box.y, width: box.width, height: box.height }
          : null;
      };
      return {
        overflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        backgroundImage: pageSurface
          ? getComputedStyle(pageSurface).backgroundImage
          : "",
        main: rect(main),
        stack: rect(stack),
        panel: rect(panel),
        leftCloud: leftCloud
          ? {
              backgroundImage: leftCloud.backgroundImage,
              left: Number.parseFloat(leftCloud.left),
              top: Number.parseFloat(leftCloud.top),
              width: Number.parseFloat(leftCloud.width),
              height: Number.parseFloat(leftCloud.height),
            }
          : null,
        rightCloud: rightCloud
          ? {
              backgroundImage: rightCloud.backgroundImage,
              right: Number.parseFloat(rightCloud.right),
              top: Number.parseFloat(rightCloud.top),
              width: Number.parseFloat(rightCloud.width),
              height: Number.parseFloat(rightCloud.height),
            }
          : null,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)")
          .matches,
        transitionDuration: button
          ? Number.parseFloat(getComputedStyle(button).transitionDuration)
          : Number.NaN,
      };
    });
    expect(metrics.overflow).toBeLessThanOrEqual(0);
    expect(metrics.reducedMotion).toBe(true);
    expect(metrics.transitionDuration).toBeLessThanOrEqual(0.001);
    expect(metrics.backgroundImage).toContain("rgb(156, 193, 231)");
    expect(metrics.backgroundImage).toContain("rgb(247, 222, 195)");
    expect(metrics.main).not.toBeNull();
    expect(metrics.stack).not.toBeNull();
    expect(metrics.panel).not.toBeNull();
    expect(metrics.leftCloud).not.toBeNull();
    expect(metrics.rightCloud).not.toBeNull();

    const main = metrics.main!;
    const stack = metrics.stack!;
    const panel = metrics.panel!;
    const left = metrics.leftCloud!;
    const right = metrics.rightCloud!;
    const topGap = stack.y - main.y;
    const bottomGap = main.y + main.height - (stack.y + stack.height);
    expect(Math.abs(topGap - bottomGap)).toBeLessThanOrEqual(2);
    expect(panel.width).toBeCloseTo(Math.min(448, viewport.width - 32), 0);

    const expectedCloudWidth =
      viewport.width >= 1024 ? 465 : viewport.width >= 640 ? 415 : 350;
    const expectedCloudOffset = viewport.width >= 640 ? -256 : -320;
    expect(left.backgroundImage).toContain(
      "https://vuely.app/clouds/left_cloud.avif",
    );
    expect(right.backgroundImage).toContain(
      "https://vuely.app/clouds/right_cloud.avif",
    );
    expect(left.width).toBeCloseTo(expectedCloudWidth, 0);
    expect(right.width).toBeCloseTo(expectedCloudWidth, 0);
    expect(left.left).toBeCloseTo(expectedCloudOffset, 0);
    expect(right.right).toBeCloseTo(expectedCloudOffset, 0);
    expect(left.top).toBeCloseTo(viewport.height * 0.16, 0);
    expect(right.top).toBeCloseTo(viewport.height * 0.16, 0);

    await page.screenshot({
      fullPage: true,
      path: path.join(
        loginEvidenceDirectory,
        `login-${viewport.width}x${viewport.height}.png`,
      ),
    });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/login?next=%2Fopportunities`);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "SignFlow home" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Start a workspace" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Send secure sign-in link" }),
  ).toBeFocused();
  expect(errors).toEqual([]);
});
