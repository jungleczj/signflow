// Normal anonymous UI inspection; no submissions, credentials or CAPTCHA work.
// Page HTML can include public record names. Persist privately; log controls only.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = process.cwd();
const base = `${root}/private/discovery-contact-review-20261205/task150-accela-ui`;
await mkdir(base, { recursive: true, mode: 0o700 });
const targets = [
  { name: "birmingham", url: "https://aca-prod.accela.com/BIRMINGHAM/Cap/CapHome.aspx?module=Building" },
  { name: "atlanta", url: "https://aca-prod.accela.com/ATLANTA_GA/Cap/CapHome.aspx?module=Building&customglobalsearch=true" },
];
const browser = await chromium.launch({ headless: true });
const summaries = [];
try {
  for (const target of targets) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const result = { name: target.name, url: target.url, observedAt: new Date().toISOString(), submissionCount: 0 };
    try {
      const response = await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      result.httpStatus = response.status();
      if ([401, 403, 429].includes(response.status())) {
        result.outcome = "ACCESS_OR_RATE_DENIED_NO_RETRY";
        summaries.push(result);
        await context.close();
        break;
      }
      const html = Buffer.from(await page.content());
      await writeFile(`${base}/${target.name}.html.response`, html, { mode: 0o600, flag: "wx" });
      result.rawHash = `sha256:${createHash("sha256").update(html).digest("hex")}`;
      result.snapshotFormat = "browser-dom-html-not-http-response";
      result.captchaVisible = await page.locator('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],.g-recaptcha').evaluateAll(
        nodes => nodes.some(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0),
      );
      result.visibleAccessDenial = /access denied|temporarily blocked|verify you are human/i.test(await page.locator("body").innerText());
      result.startDateVisible = await page.locator('[id$="_txtGSStartDate"]').isVisible();
      result.endDateVisible = await page.locator('[id$="_txtGSEndDate"]').isVisible();
      result.searchTypeOptions = await page.locator('[id$="_ddlSearchType"] option').evaluateAll(nodes => nodes.map(node => ({ label: node.textContent.trim(), value: node.value })));
      result.commercialTypeOptions = await page.locator('[id$="_ddlGSPermitType"] option').evaluateAll(nodes => nodes.filter(node => /commercial|tenant|remodel|sign/i.test(node.textContent)).slice(0, 25).map(node => ({ label: node.textContent.trim(), value: node.value })));
      result.searchButtonVisible = await page.locator('[id$="_btnNewSearch"]').isVisible();
      result.outcome = result.captchaVisible || result.visibleAccessDenial ? "CONTROL_REVIEW_REQUIRED_NO_SUBMIT" : "PUBLIC_FORM_INSPECTED_NOT_RECORD_QUERY";
    } catch (error) {
      result.outcome = "UNAVAILABLE";
      result.errorType = error.name;
    }
    summaries.push(result);
    console.log(JSON.stringify(result));
    await context.close();
    await new Promise(resolve => setTimeout(resolve, 1200));
  }
} finally {
  await writeFile(`${base}/inspection.local.json`, JSON.stringify(summaries, null, 2), { mode: 0o600, flag: "wx" });
  await browser.close();
}
