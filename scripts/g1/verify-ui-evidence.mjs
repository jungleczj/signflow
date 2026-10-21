import { readFile } from "node:fs/promises";

const REQUIRED_VIEWPORTS = [
  "desktop-wide",
  "desktop-compact",
  "tablet",
  "mobile-large",
  "mobile-small",
];

export function verifyUiEvidence(evidence) {
  const failures = [];
  if (evidence?.e2e?.passed !== 12 || evidence?.e2e?.required !== 12) {
    failures.push("E2E_12_OF_12_REQUIRED");
  }
  if (evidence?.consoleErrors !== 0) failures.push("CONSOLE_ERRORS_PRESENT");
  if (evidence?.reducedMotion !== true)
    failures.push("REDUCED_MOTION_EVIDENCE_REQUIRED");
  if (evidence?.keyboard !== true) failures.push("KEYBOARD_EVIDENCE_REQUIRED");
  if (evidence?.wcagCriticalBlockers !== 0)
    failures.push("WCAG_CRITICAL_BLOCKERS_PRESENT");
  if (evidence?.visualBaselineApproved !== true)
    failures.push("VISUAL_BASELINE_APPROVAL_REQUIRED");

  const captures = evidence?.viewports;
  if (
    !Array.isArray(captures) ||
    captures.length !== REQUIRED_VIEWPORTS.length
  ) {
    failures.push("FIVE_VIEWPORT_EVIDENCE_REQUIRED");
  } else {
    for (const name of REQUIRED_VIEWPORTS) {
      const capture = captures.find((entry) => entry?.name === name);
      if (
        !capture ||
        capture.horizontalOverflow !== 0 ||
        !capture.screenshotHash
      ) {
        failures.push(`VIEWPORT_INVALID:${name}`);
      }
    }
  }
  return failures;
}

if (import.meta.main) {
  if (!process.env.G1_UI_EVIDENCE_PATH)
    throw new Error("G1_UI_EVIDENCE_PATH_REQUIRED");
  const evidence = JSON.parse(
    await readFile(process.env.G1_UI_EVIDENCE_PATH, "utf8"),
  );
  const failures = verifyUiEvidence(evidence);
  if (failures.length) throw new Error(failures.join("\n"));
  console.log("G1 UI/a11y/visual gate passed.");
}
