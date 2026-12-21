import { expect, test, type Page } from "playwright/test";

import { baseUrl } from "./helpers";

test("login, Opportunities, Projects and New Project behave as one connected application", async ({
  page,
}) => {
  test.setTimeout(90_000);

  const expectedNavigation = [
    { label: "Home", href: "/" },
    { label: "Opportunities", href: "/opportunities" },
    { label: "Projects", href: "/projects" },
  ];

  await page.goto(`${baseUrl}/opportunities`, { waitUntil: "domcontentloaded" });
  const opportunitiesShell = await shellSnapshot(page);
  expect(opportunitiesShell).toMatchObject({
    brandHref: "/",
    workspace: "SignFlow",
    navigation: expectedNavigation,
    signInHref: "/login?next=%2Fopportunities",
  });

  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(page).toHaveURL(`${baseUrl}/projects`);
  const projectsShell = await shellSnapshot(page);
  expect(projectsShell).toMatchObject({
    brandHref: "/",
    workspace: "SignFlow",
    navigation: expectedNavigation,
    signInHref: "/login?next=%2Fprojects",
  });

  await page.getByRole("link", { name: "New Project" }).click();
  await expect(page).toHaveURL(`${baseUrl}/projects/new`);
  const newProjectShell = await shellSnapshot(page);
  expect(newProjectShell).toMatchObject({
    brandHref: "/",
    workspace: "SignFlow",
    navigation: expectedNavigation,
    signInHref: "/login?next=%2Fprojects%2Fnew",
  });

  await page.getByRole("link", { name: "Sign in to create" }).click();
  await expect(page).toHaveURL(
    `${baseUrl}/login?next=%2Fprojects%2Fnew`,
  );
  await expect(
    page.getByRole("heading", { name: "Sign in to SignFlow" }),
  ).toBeVisible();
});

async function shellSnapshot(page: Page) {
  return {
    brandHref: await page.locator(".brand").getAttribute("href"),
    workspace: await page.locator(".org-switcher strong").innerText(),
    navigation: await page.locator(".sidebar nav a").evaluateAll((links) =>
      links.map((link) => ({
        label: link.textContent?.replace(/\d+$/, "").trim(),
        href: link.getAttribute("href"),
      })),
    ),
    signInHref: await page.locator(".user-action").getAttribute("href"),
  };
}
