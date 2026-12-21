import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const events = [];
const safeUrl = (value) => {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}${
      url.searchParams.has("provider")
        ? `?provider=${url.searchParams.get("provider")}`
        : ""
    }`;
  } catch {
    return value;
  }
};

page.on("console", (message) =>
  events.push({
    type: `console:${message.type()}`,
    text: message.text().slice(0, 500),
  }),
);
page.on("pageerror", (error) =>
  events.push({ type: "pageerror", text: error.message.slice(0, 500) }),
);
page.on("request", (request) => {
  if (request.url().includes("auth")) {
    events.push({
      type: "request",
      url: safeUrl(request.url()),
      method: request.method(),
    });
  }
});
page.on("response", (response) => {
  if (response.url().includes("auth")) {
    events.push({
      type: "response",
      url: safeUrl(response.url()),
      status: response.status(),
    });
  }
});
page.on("requestfailed", (request) =>
  events.push({
    type: "failed",
    url: safeUrl(request.url()),
    text: request.failure()?.errorText,
  }),
);

await page.goto(
  "http://127.0.0.1:3019/login?next=%2Fopportunities",
  { waitUntil: "networkidle" },
);
await page.getByRole("button", { name: "Continue with Google" }).click();
await page.waitForTimeout(10_000);

console.log(
  JSON.stringify(
    {
      url: safeUrl(page.url()),
      buttons: await page.getByRole("button").allInnerTexts(),
      alerts: await page.locator('[role="alert"]').allInnerTexts(),
      body: (await page.locator("body").innerText()).slice(0, 1_500),
      events,
    },
    null,
    2,
  ),
);
await browser.close();
