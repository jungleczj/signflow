import { expect, test } from "playwright/test";
import { writeFile } from "node:fs/promises";
import { installTextFixture } from "./fixtures/mockup-text";

test("an older saved bitmap cannot authorize automatic Refine for a pending job", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "signflow:mockup-generation-pending:42:8:72:original",
      "83",
    );
  });
  const oldHash = "f".repeat(64);
  const newHash = "d".repeat(64);
  const oldDay = `/api/projects/42/assets/${oldHash}`;
  const newDay = `/api/projects/42/assets/${newHash}`;
  const saved = {
    id: "80",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: oldDay,
    nightUrl: null,
    nightView: false,
    artworkVersionId: "13",
    canRefine: true,
    refinementRequired: { day: false, night: false },
    renderedArtworkVersionIds: ["13"],
    renderedTextLineIds: [],
    errorCode: null,
  };
  const root = {
    ...saved,
    id: "83",
    status: "MANUAL_REVIEW",
    dayUrl: newDay,
    autoRefine: true,
    refinementRequired: { day: true, night: false },
    errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
  };
  let completeRoot = false;
  let child = false;
  let oldImageRequested = false;
  let releaseOld!: () => void;
  let releaseNew!: () => void;
  const oldImageGate = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  const newImageGate = new Promise<void>((resolve) => {
    releaseNew = resolve;
  });
  const automaticRequests: string[] = [];
  const fixture = installTextFixture(page, true, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/mockup/generation")) {
      if (request.method() === "GET") {
        const job = !url.searchParams.has("jobId")
          ? saved
          : child
            ? {
                ...root,
                id: "84",
                autoRefine: false,
                errorCode: "MOCKUP_REFINEMENT_UNCHANGED",
              }
            : completeRoot
              ? root
              : { ...root, status: "RUNNING", dayUrl: null, preview: null };
        await route.fulfill({ json: { job } });
      } else {
        expect(url.searchParams.get("automatic")).toBe("1");
        expect(request.headers()["idempotency-key"]).toBe(
          "mockup-auto-refine-83",
        );
        automaticRequests.push(url.search);
        child = true;
        await route.fulfill({
          status: 202,
          json: { jobId: "84", status: "QUEUED" },
        });
      }
      return true;
    }
    if (url.pathname.endsWith(oldHash) || url.pathname.endsWith(newHash)) {
      if (url.pathname.endsWith(oldHash)) {
        oldImageRequested = true;
        await oldImageGate;
      } else await newImageGate;
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#b7b0a4"/></svg>',
      });
      return true;
    }
    return false;
  }, false);
  const image = page.getByAltText("After cleanup", { exact: true });
  await expect.poll(() => oldImageRequested).toBe(true);
  await expect(page.getByTestId("mockup-generation-overlay")).toBeVisible();
  releaseOld();
  await expect
    .poll(() =>
      image.evaluate(
        (img: HTMLImageElement) =>
          img.complete &&
          img.naturalWidth > 0 &&
          img.currentSrc.includes("f".repeat(64)),
      ),
    )
    .toBe(true);
  await page.waitForLoadState("load");
  completeRoot = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => image.getAttribute("src")).toContain(newHash);
  // React has observed the terminal root, while its actual new image is held.
  await expect(page.getByTestId("mockup-generation-overlay")).toBeVisible();
  expect(automaticRequests).toEqual([]);
  releaseNew();
  await expect.poll(() => automaticRequests.length).toBe(1);
  const writes = await fixture;
  await expect(
    page.getByRole("button", { name: "Refine", exact: true }),
  ).toBeEnabled();
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath("job-bound-first-image.png"),
    fullPage: true,
  });
  await writeFile(
    testInfo.outputPath("job-bound-first-image.json"),
    JSON.stringify(
      {
        automaticRequests,
        errors,
        writes,
        oldImageDidNotAuthorizeNewJob: true,
        scope:
          "isolated browser fixture; no production, database or model calls",
      },
      null,
      2,
    ),
  );
});
