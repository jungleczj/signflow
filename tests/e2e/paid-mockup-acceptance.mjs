import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const terminal = new Set(["SUCCEEDED", "MANUAL_REVIEW", "FAILED"]);
const hashFromUrl = (value) => {
  try {
    return (
      new URL(value, "https://signflow.cn").pathname.match(
        /[a-f0-9]{64}/,
      )?.[0] ?? null
    );
  } catch {
    return null;
  }
};
const id = (value) =>
  typeof value === "string" && /^[1-9]\d{0,18}$/.test(value) ? value : null;
const code = (value) =>
  typeof value === "string" && /^[A-Z][A-Z0-9_]{1,100}$/.test(value)
    ? value
    : null;

/** Whitelist evidence: never retain signed URLs, credentials, raw prompts or account information. */
export function mockupAcceptanceFacts(payload) {
  const job = payload?.job;
  if (!job || !id(job.id)) return null;
  const cards = Array.isArray(job.cardElements) ? job.cardElements : [];
  return {
    jobId: job.id,
    cleanupVersionId: id(job.cleanupVersionId),
    status: ["QUEUED", "RUNNING", ...terminal].includes(job.status)
      ? job.status
      : null,
    dayHash: hashFromUrl(job.dayUrl ?? job.preview?.dayUrl),
    nightHash: hashFromUrl(job.nightUrl ?? job.preview?.nightUrl),
    autoRefine: job.autoRefine === true,
    qualified:
      job.refinementRequired?.day === false &&
      job.refinementRequired?.night === false,
    errorCode: code(job.errorCode),
    cards: cards.length,
    measuredCards: cards.filter((card) =>
      [
        card.confirmedDimensions?.widthInches,
        card.confirmedDimensions?.heightInches,
      ].every((n) => typeof n === "number" && Number.isFinite(n) && n > 0),
    ).length,
  };
}

/**
 * One real UI submission, including up to three automatic refinements.
 * Importing this module performs no work. The caller supplies the already
 * authenticated Playwright Page and the exact Generate button action.
 * No routes are mocked, credentials exported, roles changed, or retries sent.
 */
export async function runPaidMockupAcceptance(page, options) {
  assert.equal(
    options.authorization,
    "OWNER_APPROVED_ONE_PAID_JOURNEY",
    "PAID_JOURNEY_NOT_AUTHORIZED",
  );
  assert.ok(
    id(options.projectId) && id(options.signId),
    "PAID_JOURNEY_SCOPE_INVALID",
  );
  const url = new URL(page.url());
  assert.equal(
    url.origin,
    "https://signflow.cn",
    "PAID_JOURNEY_ORIGIN_INVALID",
  );
  assert.equal(
    url.pathname,
    `/projects/${options.projectId}/mockups/new`,
    "PAID_JOURNEY_PROJECT_MISMATCH",
  );
  assert.equal(
    url.searchParams.get("signId"),
    options.signId,
    "PAID_JOURNEY_SIGN_MISMATCH",
  );
  assert.equal(
    await page
      .getByRole("heading", { name: "Project access required" })
      .count(),
    0,
    "PAID_JOURNEY_LOGIN_REQUIRED",
  );
  assert.equal(
    typeof options.submit,
    "function",
    "PAID_JOURNEY_UI_ACTION_REQUIRED",
  );

  const started = Date.now();
  const jobs = new Map(),
    initialKeys = new Set(),
    autoKeys = new Set();
  const report = {
    startedAt: new Date(started).toISOString(),
    firstImageMs: null,
    firstPairMs: null,
    firstDayLoadedMs: null,
    firstNightLoadedMs: null,
    automaticRequests: 0,
    initialRequests: 0,
    nightRequested: false,
    cad: null,
    qualifiedRefineSkipped: false,
    jobs: [],
    events: [],
    failure: null,
  };
  const endpoint = `/api/projects/${options.projectId}/mockup/generation`;
  const after = page.getByAltText("After cleanup", { exact: true });
  const beforeHash = hashFromUrl(await after.getAttribute("src"));
  let responseWork = Promise.resolve();
  let rootId = null,
    childId = null,
    terminalAt = null;
  let requestedDayObservation = false,
    requestedNightObservation = false;
  const emit = (event) => {
    report.events.push(event);
    options.onEvent?.(event);
  };
  const onRequest = (request) => {
    const u = new URL(request.url());
    if (u.pathname !== endpoint || request.method() !== "POST") return;
    const key = request.headers()["idempotency-key"] ?? "";
    if (u.searchParams.has("refine")) {
      autoKeys.add(key);
      report.automaticRequests = autoKeys.size;
      if (
        u.searchParams.get("automatic") !== "1" ||
        key !== `mockup-auto-refine-${u.searchParams.get("refine")}`
      )
        report.failure = "UNEXPECTED_PAID_MANUAL_REFINEMENT";
    } else if (!u.searchParams.has("resume") && !u.searchParams.has("cancel")) {
      initialKeys.add(key);
      report.initialRequests = initialKeys.size;
      try {
        report.nightRequested = request.postDataJSON()?.nightView === true;
      } catch {
        report.failure = "GENERATION_REQUEST_INVALID";
      }
    }
    if (initialKeys.size > 1 || autoKeys.size > 3)
      report.failure = "EXTRA_GENERATION_REQUEST";
    emit({
      stage: "request",
      elapsedMs: Date.now() - started,
      kind: u.searchParams.has("refine") ? "AUTOMATIC_REFINE" : "INITIAL",
    });
  };
  const onResponse = (response) => {
    const u = new URL(response.url());
    if (u.pathname !== endpoint) return;
    responseWork = responseWork
      .then(async () => {
        let data;
        try {
          data = await response.json();
        } catch {
          return;
        }
        const elapsedMs = Date.now() - started;
        if (response.request().method() === "POST") {
          if (!response.ok()) {
            report.failure = code(data.code) ?? "GENERATION_HTTP_FAILED";
            return;
          }
          if (u.searchParams.has("refine")) childId = id(data.jobId);
          else if (!u.search) rootId = id(data.jobId);
          return;
        }
        if (
          !data?.job ||
          (!Object.hasOwn(data.job, "dayUrl") &&
            !Object.hasOwn(data.job, "preview"))
        )
          return;
        const fact = mockupAcceptanceFacts(data);
        if (
          !fact ||
          ((!rootId || fact.jobId !== rootId) &&
            (!childId || fact.jobId !== childId))
        )
          return;
        const previous = jobs.get(fact.jobId);
        jobs.set(fact.jobId, fact);
        if (
          fact.jobId === rootId &&
          fact.dayHash &&
          fact.nightHash &&
          report.firstPairMs === null
        )
          report.firstPairMs = elapsedMs;
        if (!previous || JSON.stringify(previous) !== JSON.stringify(fact))
          emit({ stage: "job", elapsedMs, ...fact });
      })
      .catch(() => {
        report.failure = "ACCEPTANCE_OBSERVATION_FAILED";
      });
  };
  page.on("request", onRequest);
  page.on("response", onResponse);
  try {
    await options.submit();
    while (Date.now() - started < 480_000) {
      if (options.signal?.aborted)
        throw new Error("ACCEPTANCE_OBSERVATION_CANCELLED");
      await responseWork;
      assert.equal(report.failure, null, report.failure ?? "ACCEPTANCE_FAILED");
      const image = await after.evaluate((img) => ({
        loaded: img.complete && img.naturalWidth > 0,
        hash:
          new URL(img.currentSrc || img.src).pathname.match(
            /[a-f0-9]{64}/,
          )?.[0] ?? null,
      }));
      const belongsToRun = [...jobs.values()].some((j) =>
        [j.dayHash, j.nightHash].includes(image.hash),
      );
      if (
        report.firstImageMs === null &&
        image.loaded &&
        image.hash &&
        image.hash !== beforeHash &&
        belongsToRun
      ) {
        report.firstImageMs = Date.now() - started;
        emit({
          stage: "first_image_loaded",
          elapsedMs: report.firstImageMs,
          imageHash: image.hash,
        });
      }
      const first = jobs.get(rootId);
      if (image.loaded && first?.dayHash && image.hash === first.dayHash)
        report.firstDayLoadedMs ??= Date.now() - started;
      if (image.loaded && first?.nightHash && image.hash === first.nightHash)
        report.firstNightLoadedMs ??= Date.now() - started;
      // Observe both real browser images while the first pair is displayed;
      // API hashes alone do not prove that the requested NIGHT has loaded.
      if (report.nightRequested && first?.dayHash && first?.nightHash) {
        if (
          report.firstDayLoadedMs !== null &&
          report.firstNightLoadedMs === null &&
          !requestedNightObservation
        ) {
          await page
            .getByRole("button", { name: "Night", exact: true })
            .click();
          requestedNightObservation = true;
        } else if (
          report.firstNightLoadedMs !== null &&
          report.firstDayLoadedMs === null &&
          !requestedDayObservation
        ) {
          await page.getByRole("button", { name: "Day", exact: true }).click();
          requestedDayObservation = true;
        }
      }
      const latest = jobs.get(childId ?? rootId);
      if (latest && terminal.has(latest.status)) {
        terminalAt ??= Date.now();
        if (!latest.autoRefine) {
          if (
            Date.now() - terminalAt >= 2500 &&
            (!report.nightRequested ||
              (report.firstDayLoadedMs !== null &&
                report.firstNightLoadedMs !== null))
          )
            break;
        }
      } else terminalAt = null;
      await page.waitForTimeout(250);
    }
    await responseWork;
    report.jobs = [...jobs.values()];
    assert.equal(
      report.initialRequests,
      1,
      "EXPECTED_ONE_INITIAL_UI_SUBMISSION",
    );
    assert.ok(report.firstImageMs !== null, "NO_NEW_IMAGE_LOADED");
    assert.ok(
      report.firstImageMs <= 120_000,
      "FIRST_IMAGE_EXCEEDS_TWO_MINUTES",
    );
    if (report.nightRequested) {
      assert.ok(
        report.firstPairMs !== null && report.firstPairMs <= 120_000,
        "REQUESTED_PAIR_NOT_AVAILABLE_WITHIN_TWO_MINUTES",
      );
      assert.ok(
        report.firstDayLoadedMs !== null &&
          report.firstDayLoadedMs <= 120_000 &&
          report.firstNightLoadedMs !== null &&
          report.firstNightLoadedMs <= 120_000,
        "REQUESTED_PAIR_NOT_LOADED_IN_BROWSER_WITHIN_TWO_MINUTES",
      );
    }
    const final = jobs.get(childId ?? rootId);
    assert.ok(final && terminal.has(final.status), "GENERATION_NOT_TERMINAL");
    assert.notEqual(final.status, "FAILED", "GENERATION_FAILED");
    assert.equal(final.autoRefine, false, "AUTOMATIC_REFINEMENT_CHAIN_STILL_PENDING");
    assert.ok(
      !jobs.get(rootId)?.autoRefine || childId,
      "AUTOMATIC_REFINEMENT_NOT_STARTED",
    );
    if (options.requireMeasuredCards)
      assert.ok(
        final.cards > 0 && final.measuredCards === final.cards,
        "CARD_DIMENSIONS_NOT_ARCHIVED",
      );
    const verifyVisibleImage = async (mode, expectedHash) => {
      await page.getByRole("button", { name: mode, exact: true }).click();
      await page.waitForFunction(
        ({ hash }) =>
          [...document.querySelectorAll("img")].some(
            (img) =>
              img.alt === "After cleanup" &&
              img.complete &&
              img.naturalWidth > 0 &&
              new URL(img.currentSrc || img.src).pathname.match(
                /[a-f0-9]{64}/,
              )?.[0] === hash,
          ),
        { hash: expectedHash },
        { timeout: 15000 },
      );
      emit({
        stage: mode === "Night" ? "night_view_loaded" : "day_view_loaded",
        elapsedMs: Date.now() - started,
        imageHash: expectedHash,
      });
    };
    if (report.nightRequested && final.nightHash)
      await verifyVisibleImage("Night", final.nightHash);
    if (final.dayHash) await verifyVisibleImage("Day", final.dayHash);
    const finalHash = final.dayHash ?? final.nightHash;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      ({ hash }) =>
        [...document.querySelectorAll("img")].some(
          (img) =>
            img.alt === "After cleanup" &&
            img.complete &&
            img.naturalWidth > 0 &&
            new URL(img.currentSrc || img.src).pathname.match(
              /[a-f0-9]{64}/,
            )?.[0] === hash,
        ),
      { hash: finalHash },
      { timeout: 15000 },
    );
    report.reloadPreserved = true;
    assert.ok(
      [...jobs.values()].every(
        (job) => job.cleanupVersionId === jobs.get(rootId).cleanupVersionId,
      ),
      "CLEANUP_SOURCE_CHANGED_DURING_GENERATION",
    );
    assert.equal(
      report.failure,
      null,
      report.failure ?? "RELOAD_TRIGGERED_UNEXPECTED_GENERATION",
    );
    if (final.qualified) {
      const requestsBefore = report.initialRequests + report.automaticRequests;
      await page.getByRole("button", { name: "Refine", exact: true }).click();
      await page
        .getByText("Images are already perfect. No refinement needed.", {
          exact: true,
        })
        .waitFor({ state: "visible", timeout: 5000 });
      assert.equal(
        report.failure,
        null,
        "QUALIFIED_REFINE_MADE_A_PAID_REQUEST",
      );
      assert.equal(
        report.initialRequests + report.automaticRequests,
        requestsBefore,
        "QUALIFIED_REFINE_MADE_A_PAID_REQUEST",
      );
      report.qualifiedRefineSkipped = true;
    }
    if (options.requireMeasuredCards) {
      const cad = page
        .getByRole("button", { name: "Export CAD", exact: true })
        .first();
      assert.ok(await cad.isEnabled(), "MEASURED_CAD_BUTTON_DISABLED");
      const pending = page.waitForEvent("download", { timeout: 15000 });
      await cad.click();
      const download = await pending;
      const file = await download.path();
      assert.ok(file, "CAD_DOWNLOAD_MISSING");
      const dxf = await readFile(file, "utf8");
      assert.ok(
        dxf.startsWith("0\nSECTION\n") && dxf.endsWith("0\nEOF\n"),
        "CAD_DOWNLOAD_INVALID",
      );
      const frontLines = (dxf.match(/0\nLINE\n8\nFRONT\n/g) ?? []).length;
      assert.ok(
        frontLines >= 4 && !/NaN|Infinity|undefined/.test(dxf),
        "CAD_GEOMETRY_INVALID",
      );
      report.cad = { valid: true, frontLines, bytes: Buffer.byteLength(dxf) };
    }
    report.completedAt = new Date().toISOString();
    return report;
  } finally {
    page.off("request", onRequest);
    page.off("response", onResponse);
  }
}
