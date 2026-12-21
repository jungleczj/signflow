// Normal anonymous read-only record searches through the published public UI.
// No authentication, CSRF replay, application, payment or collection action.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = process.cwd();
const evidenceDir = "task150-accela-search-v3";
const base = `${root}/private/discovery-contact-review-20261205/${evidenceDir}`;
await mkdir(base, { recursive: true, mode: 0o700 });
const targets = [
  { name: "atlanta", url: "https://aca-prod.accela.com/ATLANTA_GA/Cap/CapHome.aspx?module=Building&customglobalsearch=true", type: "Building/Commercial/Alteration/NA" },
  { name: "birmingham", url: "https://aca-prod.accela.com/BIRMINGHAM/Cap/CapHome.aspx?module=Building", type: "Building/Building/Permit/NA" },
];
const browser = await chromium.launch({ headless: true });
const summaries = [];
async function save(name, bytes) {
  await writeFile(`${base}/${name}`, bytes, { mode: 0o600, flag: "wx" });
  return { path: `private/discovery-contact-review-20261205/${evidenceDir}/${name}`, bytes: bytes.length, rawHash: `sha256:${createHash("sha256").update(bytes).digest("hex")}` };
}
async function blocked(page) {
  return await page.locator('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],.g-recaptcha').evaluateAll(nodes => nodes.some(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0)) || /access denied|temporarily blocked|verify you are human/i.test(await page.locator("body").innerText());
}
async function selectAndWait(page, selector, value) {
  const input = page.locator(selector);
  if (await input.inputValue() === value) return;
  const eventTarget = await input.getAttribute("name");
  const waiting = page.waitForResponse(response => response.request().method() === "POST" && /\/Cap\/CapHome\.aspx/i.test(response.url()) && new URLSearchParams(response.request().postData() ?? "").get("__EVENTTARGET") === eventTarget, { timeout: 30000 });
  await input.selectOption(value);
  const response = await waiting;
  await response.finished();
  if ([401,403,429].includes(response.status())) throw new Error("FORM_POSTBACK_ACCESS_DENIED_STOP");
  await page.waitForLoadState("networkidle", { timeout: 10000 });
}
try {
  for (const target of targets) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const result = { name: target.name, url: target.url, observedAt: new Date().toISOString(), type: target.type, from: "11/07/2026", through: "12/06/2026", dateSemantics: "PUBLIC_SEARCH_DATE_FILTER_UNVERIFIED_EVENT_SEMANTICS", searchSubmissions: 0 };
    try {
      const initial = await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      if ([401, 403, 429].includes(initial.status()) || await blocked(page)) {
        result.outcome = "CONTROL_OR_RATE_DENIED_NO_SEARCH";
        summaries.push(result); await context.close(); break;
      }
      // ASP.NET UpdatePanel refreshes asynchronously without navigation.
      // Await the exact normal UI postback, never replay its state/tokens.
      await selectAndWait(page, '[id$="_ddlSearchType"]', "0");
      await selectAndWait(page, '[id$="_ddlGSPermitType"]', target.type);
      await page.locator('[id$="_txtGSStartDate"]').fill(result.from);
      await page.locator('[id$="_txtGSEndDate"]').fill(result.through);
      const button = page.locator('[id$="_btnNewSearch"]');
      if (!/^Search$/i.test((await button.innerText()).trim())) throw new Error("UNEXPECTED_NON_SEARCH_ACTION");
      const waiting = page.waitForResponse(response => response.request().method() === "POST" && /\/Cap\/CapHome\.aspx/i.test(response.url()) && new URLSearchParams(response.request().postData() ?? "").get("__EVENTTARGET") === "ctl00$PlaceHolderMain$btnNewSearch", { timeout: 30000 });
      result.searchSubmissions += 1;
      await button.click({ timeout: 10000 });
      const response = await waiting;
      result.httpStatus = response.status();
      result.responseUrl = response.url();
      result.response = await save(`${target.name}-search.http.response`, await response.body());
      const params = new URLSearchParams(response.request().postData() ?? "");
      result.submittedCriteria = [...params].filter(([key]) => /(_txtGSStartDate|_txtGSEndDate|_ddlGSPermitType|_ddlSearchType)$/.test(key)).map(([key, value]) => ({ field: key.split("$").at(-1), value }));
      await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
      result.visibleControl = await blocked(page);
      result.dom = await save(`${target.name}-result.dom.html`, Buffer.from(await page.content()));
      result.domFormat = "BROWSER_DOM_NOT_ORIGINAL_HTTP";
      result.grids = await page.locator('table[id*="gdv"],table[id*="Grid"],table[id*="grid"]').evaluateAll(nodes => nodes.map(node => ({ id: node.id, rows: node.querySelectorAll("tr").length, headers: [...node.querySelectorAll("th")].map(th => th.textContent.trim()).slice(0, 20) })));
      result.noResults = /no records found|no results found|no records matching|no matching records/i.test(await page.locator("body").innerText());
      result.outcome = result.visibleControl || [401,403,429].includes(result.httpStatus) ? "CONTROL_OR_RATE_DENIED_STOP" : result.httpStatus === 200 ? "ONE_PUBLIC_SEARCH_CAPTURED_NOT_COMPLETE_COVERAGE" : "HTTP_FAILURE_NO_RETRY";
    } catch (error) {
      result.outcome = "UNAVAILABLE"; result.errorType = error.name;
      await save(`${target.name}-failure.local.json`, Buffer.from(JSON.stringify({ message: error.message, stack: error.stack })));
      result.failureDom = await save(`${target.name}-failure.dom.html`, Buffer.from(await page.content()));
    }
    summaries.push(result);
    console.log(JSON.stringify(result));
    await context.close();
    if (/CONTROL_OR_RATE/.test(result.outcome)) break;
    await new Promise(resolve => setTimeout(resolve, 1200));
  }
} finally {
  await save("summary.local.json", Buffer.from(JSON.stringify(summaries, null, 2)));
  await browser.close();
}
