const { chromium } = require('/Users/chenzhijiang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });

  assert.equal(await page.locator('h1').innerText(), 'Find and win more signage deals.');

  const map = page.locator('iframe.opportunity-map');
  assert.equal(await map.count(), 1);
  assert.match(await map.getAttribute('src'), /^https:\/\/www\.google\.com\/maps/);
  assert.match(await map.getAttribute('title'), /opportunity map/i);

  const placeSymbols = await page.locator('.feed-icon [data-google-symbol]').evaluateAll(elements => elements.map(element => element.dataset.googleSymbol));
  assert.deepEqual(placeSymbols, ['local_cafe', 'spa', 'pets']);

  const surveyImage = page.locator('img.site-survey-capture');
  assert.equal(await surveyImage.count(), 1);
  assert.match(await surveyImage.getAttribute('src'), /site-survey-phone-capture\.png$/);
  await surveyImage.evaluate(image => image.decode());
  assert.ok(await surveyImage.evaluate(image => image.naturalWidth > 0));

  assert.equal(await page.locator('[data-stage-visual]').count(), 8);
  assert.equal(await page.locator('[data-demo-step="signatures"]').count(), 1);
  assert.match(await page.locator('[data-demo-panel="signatures"]').innerText(), /Seller signed[\s\S]*Client signed[\s\S]*Executed/i);
  assert.equal(await page.locator('[data-demo-step="approval"]').count(), 0);
  await page.locator('.demo-frame').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.locator('[data-demo-step="survey"]').click();
  assert.notEqual(await page.locator('[data-demo-panel="survey"] .demo-copy').evaluate(element => getComputedStyle(element).animationName), 'none');

  const comparison = page.locator('#comparison-slider');
  assert.equal(await comparison.count(), 1);
  assert.equal(await comparison.getAttribute('type'), 'range');
  await comparison.fill('34');
  assert.equal(await page.locator('.before-after').evaluate(element => element.style.getPropertyValue('--split')), '34%');
  assert.match(await page.locator('.comparison-hint').innerText(), /drag to compare/i);

  const comparisonSurface = page.locator('.before-after');
  await comparisonSurface.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const comparisonBox = await comparisonSurface.boundingBox();
  assert.ok(comparisonBox, 'comparison surface must have a visible bounding box');
  const dragY = comparisonBox.y + comparisonBox.height * 0.24;
  await page.mouse.move(comparisonBox.x + comparisonBox.width * 0.76, dragY);
  await page.mouse.down();
  await page.mouse.move(comparisonBox.x + comparisonBox.width * 0.24, dragY, { steps: 6 });
  await page.mouse.up();
  const draggedValue = Number(await comparison.inputValue());
  assert.ok(draggedValue >= 22 && draggedValue <= 26, `dragging anywhere on the image should move comparison to 24%, got ${draggedValue}%`);
  assert.match(await comparisonSurface.evaluate(element => element.style.getPropertyValue('--split')), /^2[2-6](?:\.\d+)?%$/);
  await comparison.focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(Number(await comparison.inputValue()) > draggedValue, 'keyboard arrows should continue to operate the comparison range');

  const proposalImage = page.locator('img.proposal-template-image');
  assert.equal(await proposalImage.count(), 1);
  assert.match(await proposalImage.getAttribute('src'), /proposal-template-page\.png$/);
  await proposalImage.evaluate(image => image.decode());
  assert.ok(await proposalImage.evaluate(image => image.naturalWidth > 0));

  await page.locator('#benefits').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1400);
  assert.deepEqual(await page.locator('[data-count-up]').allInnerTexts(), ['10+ hrs', '30% more', '$200k+']);

  await page.setViewportSize({ width: 584, height: 795 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const mobileWidths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  assert.equal(mobileWidths.scroll, mobileWidths.client, 'horizontal overflow at browser-comment viewport 584x795');

  const mobileComparison = page.locator('.before-after');
  await mobileComparison.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const mobileBox = await mobileComparison.boundingBox();
  assert.ok(mobileBox, 'mobile comparison surface must be visible');
  const mobileDragY = mobileBox.y + mobileBox.height * 0.7;
  await page.mouse.move(mobileBox.x + mobileBox.width * 0.7, mobileDragY);
  await page.mouse.down();
  await page.mouse.move(mobileBox.x + mobileBox.width * 0.3, mobileDragY, { steps: 6 });
  await page.mouse.up();
  assert.ok(Number(await page.locator('#comparison-slider').inputValue()) >= 28 && Number(await page.locator('#comparison-slider').inputValue()) <= 32, 'comparison must drag across the whole image at 584x795');

  assert.deepEqual(errors, []);
  console.log('landing review contract: PASS');
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
