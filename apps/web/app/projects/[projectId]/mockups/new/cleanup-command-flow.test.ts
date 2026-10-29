import { expect, it } from "vitest";
import { acceptCleanupCommandReceipt } from "./cleanup-command-flow";

it("confirms an applied version from the command receipt before claiming it is saved", () => {
  const effects: string[] = [];
  const confirmed = acceptCleanupCommandReceipt(
    "APPLY",
    { status: "APPLIED", activeCleanupVersionId: "21" },
    "21",
    () => effects.push("reload-project"),
    () => effects.push("refresh-session"),
  );
  expect(confirmed).toBe(true);
  expect(effects).toEqual(["reload-project", "refresh-session"]);
});

it("refreshes after an unconfirmed apply receipt without claiming the image was saved", () => {
  const effects: string[] = [];
  const confirmed = acceptCleanupCommandReceipt(
    "APPLY",
    { status: "APPLIED", activeCleanupVersionId: null },
    "21",
    () => effects.push("reload-project"),
    () => effects.push("refresh-session"),
  );
  expect(confirmed).toBe(false);
  expect(effects).toEqual(["reload-project", "refresh-session"]);
});

it("does not reload project artifacts for detection but refreshes session status", () => {
  const effects: string[] = [];
  const confirmed = acceptCleanupCommandReceipt(
    "DETECT",
    { status: "DETECTING", activeCleanupVersionId: null },
    null,
    () => effects.push("reload-project"),
    () => effects.push("refresh-session"),
  );
  expect(confirmed).toBe(false);
  expect(effects).toEqual(["refresh-session"]);
});
