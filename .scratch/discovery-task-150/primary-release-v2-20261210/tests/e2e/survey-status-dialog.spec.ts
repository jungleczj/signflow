import { mkdir } from "node:fs/promises";
import { expect, test } from "playwright/test";
import { openSurveyStatusFixture } from "./fixtures/survey-status";

test("Open shows the default checks; Escape returns focus and immediate reopen stays open", async ({
  page,
}) => {
  await openSurveyStatusFixture(page);
  const open = page.getByRole("button", { name: "Open", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("checkbox", { name: "Check facade type", exact: true }),
  ).not.toBeChecked();
  await expect(dialog.getByText("0/3 complete", { exact: true })).toBeVisible();
  await expect(
    dialog.getByText("Next: Check facade type · Check"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  for (let iteration = 0; iteration < 3; iteration++) {
    await open.click();
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("button", { name: "Close site survey status" })
      .click();
    await expect(dialog).toBeHidden();
  }
});

test("Saved checks update counters, pending disables repeat submission, and uncheck restores next item", async ({
  page,
}) => {
  const fixture = await openSurveyStatusFixture(page, { saveDelayMs: 300 });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  const first = dialog.getByRole("checkbox", {
    name: "Check facade type",
    exact: true,
  });
  await first.click();
  await expect(first).toBeDisabled();
  await expect(dialog.getByText("Saving…")).toBeVisible();
  await expect(first).toBeEnabled();
  await expect(first).toBeChecked();
  await expect(dialog.getByText("1/3 complete", { exact: true })).toBeVisible();
  await dialog
    .getByRole("checkbox", { name: "Power Source", exact: true })
    .click();
  await expect(
    dialog.getByRole("checkbox", { name: "Power Source", exact: true }),
  ).toBeEnabled();
  await dialog.getByRole("checkbox", { name: "Width", exact: true }).click();
  await expect(dialog.getByText("3/3 complete", { exact: true })).toBeVisible();
  await expect(dialog.getByText("0 left", { exact: true })).toBeVisible();
  await first.click();
  await expect(dialog.getByText("2/3 complete", { exact: true })).toBeVisible();
  await expect(
    dialog.getByText("Next: Check facade type · Check"),
  ).toBeVisible();
  expect(fixture.commands).toHaveLength(4);
});

test("Failure retains confirmed checks and exposes trace; explicit retry saves", async ({
  page,
}) => {
  await openSurveyStatusFixture(page, { failSaves: 1 });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  const first = dialog.getByRole("checkbox", {
    name: "Check facade type",
    exact: true,
  });
  await first.click();
  await expect(dialog.getByRole("alert")).toContainText("fixture-save");
  await expect(first).not.toBeChecked();
  await expect(dialog.getByText("Saving…")).toHaveCount(0);
  await expect(dialog.getByText("0/3 complete", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(first).toBeChecked();
});

test("Saved checks are re-read on reload and summary agrees with the dialog", async ({
  page,
}) => {
  const fixture = await openSurveyStatusFixture(page);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  await dialog
    .getByRole("checkbox", { name: "Power Source", exact: true })
    .click();
  await expect(dialog.getByText("1/3 complete", { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.locator('[data-purpose="pm-checklist-card"]'),
  ).toContainText("1/3 complete");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(
    dialog.getByRole("checkbox", { name: "Power Source", exact: true }),
  ).toBeChecked();
  expect(fixture.commands).toHaveLength(1);
});

test("An uncertain save keeps Retry after reopening and another item's successful save", async ({
  page,
}) => {
  const fixture = await openSurveyStatusFixture(page, { failSaves: 1 });
  const open = page.getByRole("button", { name: "Open", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  const first = dialog.getByRole("checkbox", {
    name: "Check facade type",
    exact: true,
  });
  await first.click();
  await expect(dialog.getByRole("alert")).toContainText("fixture-save");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();
  await expect(
    dialog.getByRole("button", { name: "Retry", exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("checkbox", { name: "Power Source", exact: true })
    .click();
  await expect(dialog.getByText("1/3 complete", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("fixture-save");
  await expect(
    dialog.getByRole("button", { name: "Retry", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(first).toBeChecked();
  await expect(
    dialog.getByRole("button", { name: "Retry", exact: true }),
  ).toHaveCount(0);
  expect(fixture.commands[2]).toEqual(fixture.commands[0]);
});

test("Readonly and zero signs preserve honest statistics; Review focuses Project signs", async ({
  page,
}) => {
  await openSurveyStatusFixture(page, { signs: 0, canEdit: false });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  for (const checkbox of await dialog.getByRole("checkbox").all())
    await expect(checkbox).toBeDisabled();
  await expect(dialog.getByText("0/0 ready", { exact: true })).toBeVisible();
  await expect(
    dialog.getByText("Not available", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("progressbar", {
      name: "Checklist and sign evidence progress",
    }),
  ).toHaveAttribute("max", "3");
  await dialog.getByRole("button", { name: "Review", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Project signs", exact: true }),
  ).toBeFocused();
});

test("Unavailable read shows error without fabricated checkbox state", async ({
  page,
}) => {
  await openSurveyStatusFixture(page, { failReads: true });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  await expect(dialog.getByRole("alert")).toContainText("fixture-read");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
});

test("Dialog has five viewport evidence, traps focus, and supports Reduced Motion without errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurveyStatusFixture(page, { checked: ["facade_type"] });
  await mkdir(".scratch/survey-status-checklist", { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Open", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Site survey status" });
    await expect(dialog).toBeVisible();
    for (let index = 0; index < 8; index++) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      ).toBe(true);
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    const close = dialog.getByRole("button", {
      name: "Close site survey status",
    });
    await close.focus();
    await expect(close).toBeFocused();
    expect(
      await close.evaluate((element) => getComputedStyle(element).outlineStyle),
    ).toBe("solid");
    const restingBackground = await close.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    await close.hover();
    expect(
      await close.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    ).not.toBe(restingBackground);
    await page.screenshot({
      path: `.scratch/survey-status-checklist/dialog-${width}x${height}.png`,
    });
    await page.keyboard.press("Escape");
  }
  expect(errors).toEqual([]);
});
