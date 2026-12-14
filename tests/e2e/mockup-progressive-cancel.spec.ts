import { expect, test } from 'playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { installTextFixture } from './fixtures/mockup-text';
import { handleMockupGenerationStart } from '../../apps/web/src/lib/projects/mockup-generation-http';

// UI/HTTP contract only. All business reads and writes are intercepted; no
// production identity, DB, Storage, reviewer or image provider is contacted.
for (const viewport of [
  { width: 1440, height: 900 }, { width: 1280, height: 720 },
  { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 360, height: 800 },
]) test(`progressive pair cancellation ${viewport.width}`, async ({ page }) => {
  await page.addInitScript(() => {
    const report = console.error.bind(console);
    console.error = (...args) => {
      if (String(args[0]).includes('Maximum update depth')) {
        (window as unknown as { updateDepthStack?: string }).updateDepthStack ??= new Error('preview update loop').stack;
      }
      report(...args);
    };
  });
  await page.setViewportSize(viewport);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
  await page.routeWebSocket(/example\.supabase\.co/, ws => ws.close());
  const day = '/api/projects/42/assets/' + 'd'.repeat(64);
  const night = '/api/projects/42/assets/' + 'e'.repeat(64);
  let paired = false, finishReview = false, cancelled = false;
  const requests: unknown[] = [];
  const job = () => ({ id: '83', status: finishReview ? 'MANUAL_REVIEW' : 'RUNNING', cleanupVersionId: null,
    dayUrl: finishReview ? day : null, nightUrl: finishReview ? night : null,
    nightView: true, artworkVersionId: '13', placement: { centerX: 0.5, centerY: 0.35, widthRatio: 0.4, rotationDegrees: 0 },
    ...(finishReview ? { canRefine: true, refinementRequired: { day: false, night: true } } : {
      preview: { candidateId: (paired ? 'b' : 'a').repeat(32), dayUrl: paired ? day : null, nightUrl: night },
    }), errorCode: finishReview ? 'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED' : null });
  const blocked = await installTextFixture(page, true, async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.endsWith('/mockup/generation')) {
      if (req.method() === 'GET') {
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ job: url.searchParams.has('jobId') ? job() : null }) });
      } else {
        requests.push({ url: url.search, body: req.postDataJSON(), key: req.headers()['idempotency-key'] });
        const response = await handleMockupGenerationStart(new Request(req.url(), {
          method: 'POST', headers: req.headers(), body: req.postData(),
        }), '42', {
          verifiedActorUserId: async () => 'fixture-actor',
          cancelJob: async () => { expect(paired).toBe(true); cancelled = true; return { id: '83', status: 'RUNNING', replayed: false }; },
          startJob: async () => { throw new Error('unexpected generation'); },
          readJob: async () => null,
          scheduleJob: () => { throw new Error('unexpected scheduling'); },
        });
        await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
      }
      return true;
    }
    if (url.pathname.includes('/assets/') && (url.pathname.endsWith('d'.repeat(64)) || url.pathname.endsWith('e'.repeat(64)))) {
      await route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${url.pathname.endsWith('d'.repeat(64)) ? '#c8c3bb' : '#343c49'}"/><rect x="140" y="90" width="120" height="40" fill="#daa23a"/></svg>` });
      return true;
    }
    return false;
  });
  await page.evaluate(() => sessionStorage.setItem('signflow:mockup-generation-pending:42:8:72:original', '83'));
  await page.reload();
  const overlay = page.getByTestId('mockup-generation-overlay');
  try { await expect(overlay).toContainText('Refining your mockup'); }
  catch (error) {
    console.info('preview-diagnostic', await page.locator('img').evaluateAll(images => images.map(image => ({ alt:image.alt,src:image.getAttribute('src'),complete:image.complete,naturalWidth:image.naturalWidth }))));
    console.info('preview-errors', errors);
    console.info('preview-loop-stack', await page.evaluate(() => (window as unknown as { updateDepthStack?: string }).updateDepthStack));
    throw error;
  }
  await expect(overlay.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  paired = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  const cancel = overlay.getByRole('button', { name: 'Cancel', exact: true });
  await expect(cancel).toBeVisible();
  await cancel.focus();
  await expect(cancel).toBeFocused();
  expect(await cancel.evaluate(el => getComputedStyle(el).pointerEvents)).toBe('auto');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await overlay.locator('[aria-hidden="true"]').evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  await mkdir('.scratch/mockup-editor/evaluation/progressive-2026-12-13', { recursive: true });
  await page.screenshot({ path: `.scratch/mockup-editor/evaluation/progressive-2026-12-13/${viewport.width}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await cancel.click();
  await expect.poll(() => cancelled).toBe(true);
  await expect(overlay).toContainText('Finishing review');
  await expect(overlay.getByRole('button')).toBeDisabled();
  expect(requests).toHaveLength(1);
  finishReview = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(overlay).toHaveCount(0);
  await expect(page.getByRole('alert').filter({ hasText: /could not|failed/i })).toHaveCount(0);
  expect(blocked).toEqual([]);
  expect(errors).toEqual([]);
  await writeFile(`.scratch/mockup-editor/evaluation/progressive-2026-12-13/${viewport.width}.json`,
    JSON.stringify({ viewport, requests, errors, overflow: false, scope: 'isolated UI and actual HTTP handler; no database or model' }, null, 2));
});

test('first image must decode before the single durable automatic refinement request', async ({page})=>{
 const requests: string[]=[];let child=false;let releaseImage!:()=>void;
 const imageGate=new Promise<void>(resolve=>{releaseImage=resolve;});
 const day='/api/projects/42/assets/'+'d'.repeat(64);
 const root={id:'83',status:'MANUAL_REVIEW',cleanupVersionId:null,dayUrl:day,nightUrl:null,nightView:false,
  artworkVersionId:'13',canRefine:true,autoRefine:true,refinementRequired:{day:true,night:false},
  renderedArtworkVersionIds:['13'],renderedTextLineIds:[],errorCode:'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED'};
 await installTextFixture(page,true,async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname.endsWith('/mockup/generation')){
   if(req.method()==='GET') await route.fulfill({json:{job:child?{...root,id:'84',autoRefine:false,errorCode:'MOCKUP_REFINEMENT_UNCHANGED'}:root}});
   else{
    requests.push(url.search);expect(url.searchParams.get('automatic')).toBe('1');
    expect(req.headers()['idempotency-key']).toBe('mockup-auto-refine-83');child=true;
    await route.fulfill({status:202,json:{jobId:'84',status:'QUEUED'}});
   }
   return true;
  }
  if(url.pathname.endsWith('d'.repeat(64))){await imageGate;await route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#aaa"/></svg>'});return true;}
  return false;
 });
 await page.evaluate(()=>sessionStorage.setItem('signflow:mockup-generation-pending:42:8:72:original','83'));
 await page.reload();
 await expect.poll(()=>page.locator('img').evaluateAll(images=>images.some(img=>img.src.includes('dddddddd')))).toBe(true);
 expect(requests).toEqual([]);
 releaseImage();
 await expect.poll(()=>requests.length).toBe(1);
 await expect(page.getByRole('button',{name:'Refine',exact:true})).toBeEnabled();
 await page.reload();
 await expect(page.getByRole('button',{name:'Refine',exact:true})).toBeEnabled();
 expect(requests).toHaveLength(1);
});
