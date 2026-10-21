import { expect, test } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const fakeSession = "sb-cqgahycxekkmjgowwldo-auth-token.0=settings-surveyor-fixture";

test("organization owner can add, disable, and restore Surveyor roster emails without invitations", async ({ page }) => {
  const consoleErrors: string[] = [];
  const commands: Array<Readonly<{
    method: string;
    body: Record<string, unknown>;
    idempotencyKey: string | undefined;
  }>> = [];
  let entries = [
    { id: "21", email: "existing@example.test", status: "active", version: 1 },
  ];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await addCookieHeader(page.context(), fakeSession);
  await page.route("**/api/organization/surveyors", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "x-trace-id": "trace-surveyor-list" },
        body: JSON.stringify({ surveyors: entries, traceId: "trace-surveyor-list" }),
      });
      return;
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    commands.push({
      method: request.method(),
      body,
      idempotencyKey: request.headers()["idempotency-key"],
    });
    entries = [
      ...entries,
      { id: "22", email: String(body.email), status: "active", version: 1 },
    ];
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "trace-surveyor-add" },
      body: JSON.stringify({
        result: { surveyorId: "22", version: 1, replayed: false },
        traceId: "trace-surveyor-add",
      }),
    });
  });
  await page.route("**/api/organization/surveyors/22", async (route) => {
    const request = route.request();
    const body = request.postDataJSON() as { status: "active" | "disabled"; expectedVersion: number };
    commands.push({
      method: request.method(),
      body,
      idempotencyKey: request.headers()["idempotency-key"],
    });
    entries = entries.map((entry) => entry.id === "22"
      ? { ...entry, status: body.status, version: body.expectedVersion + 1 }
      : entry,
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "x-trace-id": "trace-surveyor-status" },
      body: JSON.stringify({
        result: {
          surveyorId: "22",
          status: body.status,
          version: body.expectedVersion + 1,
          replayed: false,
        },
        traceId: "trace-surveyor-status",
      }),
    });
  });

  await page.goto(`${baseUrl}/settings?tab=organization`);
  await expect(page.getByRole("heading", { name: "Surveyors" })).toBeVisible();
  await expect(page.getByText("It does not send an invitation or create a login.")).toBeVisible();
  await expect(page.getByText("existing@example.test")).toBeVisible();

  await page.getByLabel("Surveyor email").fill(" Field@Example.TEST ");
  await page.getByRole("button", { name: "Add Surveyor" }).click();
  await expect(page.getByText("field@example.test", { exact: true })).toBeVisible();
  expect(commands[0]).toMatchObject({ method: "POST", body: { email: "field@example.test" } });
  expect(commands[0]?.idempotencyKey).toMatch(/^organization-surveyor:add:v1:/);

  const row = page.getByRole("listitem").filter({ hasText: "field@example.test" });
  await row.getByRole("button", { name: "Disable" }).click();
  await expect(row.getByText("Disabled", { exact: true })).toBeVisible();
  expect(commands[1]).toMatchObject({
    method: "PATCH",
    body: { status: "disabled", expectedVersion: 1 },
  });
  expect(commands[1]?.idempotencyKey).toMatch(/^organization-surveyor:status:22:disabled:v1:/);

  await row.getByRole("button", { name: "Restore" }).click();
  await expect(row.getByText("Available for Projects", { exact: true })).toBeVisible();
  expect(commands[2]).toMatchObject({
    method: "PATCH",
    body: { status: "active", expectedVersion: 2 },
  });
  expect(consoleErrors).toEqual([]);
});
