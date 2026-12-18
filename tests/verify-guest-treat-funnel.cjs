// Real SPA regression with synthetic auth and no requests to production services.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:5186';
const launchOptions = process.env.CHEFFO_BROWSER_EXECUTABLE_PATH
  ? { executablePath: process.env.CHEFFO_BROWSER_EXECUTABLE_PATH, headless: true }
  : { channel: 'msedge', headless: true };

async function openFixture(browser, viewport, signedIn = false) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  const events = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname === '/src/lib/supabase.ts') {
      return route.fulfill({ contentType: 'application/javascript', body:
        'export const isSupabaseConfigured=true; export const supabase=window.__mockSupabase;' });
    }
    if (url.pathname === '/api/analytics/event') {
      events.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  await page.addInitScript(({ signedIn }) => {
    const session = signedIn ? {
      user: { id: 'fixture', email: 'fixture@example.invalid', app_metadata: { cheffo_adult_confirmed: true } },
      access_token: 'synthetic',
    } : null;
    localStorage.setItem('chef-doggo:onboarding-seen:fixture', 'true');
    window.__mockSupabase = {
      auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      from(table) {
        const data = ['subscriptions', 'user_preferences'].includes(table) ? null : [];
        const result = { data, error: null };
        const chain = {
          select: () => chain, eq: () => chain, order: () => chain,
          maybeSingle: async () => result,
          then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
        };
        return chain;
      },
    };
  }, { signedIn });
  return { context, page, errors, events };
}

async function assertNoHorizontalOverflow(page, label) {
  const sizes = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth }));
  assert.ok(sizes.width <= sizes.viewport + 1, `${label}: horizontal overflow ${JSON.stringify(sizes)}`);
}

async function assertDisclosureBeforeLink(page, selector) {
  const link = page.locator(selector);
  const id = await link.getAttribute('aria-describedby');
  assert.ok(id);
  const disclosure = page.locator(`#${id}`);
  await disclosure.waitFor({ state: 'visible' });
  assert.match(await disclosure.innerText(), /free account/i);
  const [noteRect, linkRect] = await Promise.all([disclosure.boundingBox(), link.boundingBox()]);
  assert.ok(noteRect.y + noteRect.height <= linkRect.y + 1, 'account disclosure must appear before the CTA');
}

async function assertCalculatorTop(page) {
  await page.getByRole('heading', { name: 'Food Amount Calculator' }).waitFor();
  // Wait two frames so late lazy-route layout and scroll restoration have settled.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'Calculator must start at the top');
  const heading = await page.getByRole('heading', { name: 'Food Amount Calculator' }).boundingBox();
  assert.ok(heading.y >= 0 && heading.y < 200, 'Calculator title must be visible near top');
}

(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }, { width: 390, height: 844 }]) {
      const { page, context, errors, events } = await openFixture(browser, viewport);
      try {
        await page.goto(base);
        await page.locator('#free-treat form').waitFor();
        await assertNoHorizontalOverflow(page, `${viewport.width} landing`);
        await assertDisclosureBeforeLink(page, 'a[aria-describedby="hero-treat-account-note"]');
        if (viewport.width < 640) {
          await assertDisclosureBeforeLink(page, 'a[aria-describedby="mobile-treat-account-note"]');
          const sticky = await page.locator('a[aria-describedby="mobile-treat-account-note"]').boundingBox();
          assert.ok(sticky.y >= 0 && sticky.y + sticky.height <= viewport.height, 'mobile CTA must fit in viewport');
          await page.locator('a[aria-describedby="mobile-treat-account-note"]').click();
          await page.waitForURL('**/#free-treat');
        } else {
          assert.equal(await page.locator('a[aria-describedby="mobile-treat-account-note"]').isVisible(), false);
          await page.locator('a[aria-describedby="hero-treat-account-note"]').click();
          await page.waitForURL('**/#free-treat');
        }
        const form = page.locator('#free-treat form');
        assert.match(await form.innerText(), /A free account is required to create one complete personalized treat recipe/);
        await assertDisclosureBeforeLink(page, 'button[aria-describedby="guest-preview-account-note"]');
        const preview = form.getByRole('button', { name: /Preview .* treat/ });
        assert.equal(await preview.isEnabled(), false);
        await form.getByLabel(/Dog’s name/).fill('Cooper');
        await form.getByLabel('Weight (lbs)').fill('45');
        await form.getByRole('button', { name: 'Senior (7+)' }).click();
        assert.equal(await preview.isEnabled(), true);
        await preview.click();
        const result = page.locator('#free-treat');
        const signup = result.getByRole('link', { name: 'Create a free account' });
        await signup.waitFor();
        assert.match(await result.innerText(), /A free account is required for a complete recipe/);
        assert.match(await result.innerText(), /may differ from this preview/);
        assert.doesNotMatch(await result.innerText(), /typical store-bought treat|common additives|0 additives/i);
        const ingredients = result.locator('ul li');
        const count = await ingredients.count();
        assert.ok(count > 0);
        assert.match(await result.innerText(), new RegExp(`${count} ingredients? in this recipe idea`));
        await assertDisclosureBeforeLink(page, 'a[aria-describedby="guest-treat-account-note"]');
        await assertNoHorizontalOverflow(page, `${viewport.width} preview`);
        let expectedDog = { name: 'Cooper', weightLbs: 45, lifeStage: 'senior' };
        if (viewport.width < 640) {
          const mobileCta = page.locator('a[aria-describedby="mobile-treat-account-note"]');
          assert.equal(await mobileCta.isVisible(), false, 'mobile preview bar must be hidden after generation');
          assert.equal(await page.locator('#mobile-treat-account-note').isVisible(), false);
          await result.getByRole('button', { name: /Try a different dog/ }).click();
          await form.waitFor();
          await assertDisclosureBeforeLink(page, 'a[aria-describedby="mobile-treat-account-note"]');
          const sticky = await mobileCta.boundingBox();
          assert.ok(sticky.y >= 0 && sticky.y + sticky.height <= viewport.height, 'mobile CTA must return in the viewport');
          await form.getByLabel(/Dog’s name/).fill('Fixture Pup');
          await form.getByLabel('Weight (lbs)').fill('30');
          await form.getByRole('button', { name: 'Adult (1–7)' }).click();
          await preview.click();
          await signup.waitFor();
          assert.match(await result.innerText(), /Fixture Pup’s treat preview/i);
          assert.equal(await mobileCta.isVisible(), false, 'mobile preview bar must stay hidden on subsequent previews');
          await assertDisclosureBeforeLink(page, 'a[aria-describedby="guest-treat-account-note"]');
          await assertNoHorizontalOverflow(page, `${viewport.width} regenerated preview`);
          expectedDog = { name: 'Fixture Pup', weightLbs: 30, lifeStage: 'adult' };
          console.log(`PASS ${viewport.width}×${viewport.height}: mobile preview bar hides, returns on reset, and hides again`);
        }
        assert.equal(await signup.getAttribute('href'), '/signup?src=guest-treat');
        await signup.click();
        await page.getByRole('heading', { name: 'Create your Cheffo Doggo account' }).waitFor();
        assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('cheffo:guest-dog'))),
          expectedDog);
        assert.equal(await page.evaluate(() => localStorage.getItem('cheffo_src')), 'guest-treat');
        assert.ok(events.some(event => event.event === 'preview_started'), 'preview analytics preserved');
        await page.goto(base);
        const footerCalculator = page.locator('footer').getByRole('link', { name: 'Calculator', exact: true });
        await footerCalculator.scrollIntoViewIfNeeded();
        assert.ok(await page.evaluate(() => window.scrollY) > 0, 'start on a scrolled landing page');
        await footerCalculator.click();
        await page.waitForURL('**/calculator');
        await assertCalculatorTop(page);
        await page.getByLabel('Weight (lbs)').fill('50');
        assert.equal(await page.getByLabel('Weight (lbs)').inputValue(), '50');
        await page.evaluate(() => window.scrollTo(0, 200));
        await page.getByLabel('Activity Level').selectOption('active');
        assert.ok(await page.evaluate(() => window.scrollY) > 0, 'changing an input must not reset scroll');
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        assert.ok(await page.evaluate(() => window.scrollY) > 0, 'Calculator must remain scrollable');
        await page.goBack();
        await page.locator('#free-treat form').waitFor();
        await page.goForward();
        await assertCalculatorTop(page);
        await page.goto(`${base}/calculator`);
        await assertCalculatorTop(page);
        assert.deepEqual(errors, []);
        console.log(`PASS ${viewport.width}×${viewport.height}: disclosure, preview, ingredients, signup handoff, footer navigation, edit/scroll, history and direct Calculator entry`);
      } finally { await context.close(); }
    }

    const android = await openFixture(browser, { width: 390, height: 844 });
    try {
      await android.page.goto(`${base}/?distribution=google-play`);
      await android.page.locator('#free-treat form').waitFor();
      await assertDisclosureBeforeLink(android.page, 'a[aria-describedby="mobile-treat-account-note"]');
      assert.equal(await android.page.getByRole('link', { name: 'Pricing', exact: true }).count(), 0);
      assert.doesNotMatch(await android.page.locator('body').innerText(), /\$8|\$59|Subscribe for weekly batches/);
      await assertNoHorizontalOverflow(android.page, 'Android landing');
      const androidForm = android.page.locator('#free-treat form');
      await androidForm.getByLabel('Weight (lbs)').fill('30');
      await androidForm.getByRole('button', { name: /Preview .* treat/ }).click();
      await android.page.locator('#free-treat').getByRole('link', { name: 'Create a free account' }).waitFor();
      assert.equal(await android.page.locator('a[aria-describedby="mobile-treat-account-note"]').isVisible(), false);
      assert.doesNotMatch(await android.page.locator('body').innerText(), /\$8|\$59|Subscribe for weekly batches/);
      assert.deepEqual(android.errors, []);
      console.log('PASS Android distribution: disclosure visible before preview, bar hides afterward, no pricing or purchase links');
    } finally { await android.context.close(); }

    const signedIn = await openFixture(browser, { width: 1280, height: 800 }, true);
    try {
      await signedIn.page.goto(base);
      const calculatorLink = signedIn.page.getByRole('link', { name: 'Calculator', exact: true });
      await calculatorLink.waitFor();
      await signedIn.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      assert.ok(await signedIn.page.evaluate(() => window.scrollY) > 0, 'signed-in page must be scrolled');
      await calculatorLink.click();
      await assertCalculatorTop(signedIn.page);
      assert.deepEqual(signedIn.errors, []);
      console.log('PASS signed-in desktop: AppShell Calculator link resets scroll');
    } finally { await signedIn.context.close(); }

    const signedInMobile = await openFixture(browser, { width: 390, height: 844 }, true);
    try {
      await signedInMobile.page.goto(base);
      await signedInMobile.page.getByRole('button', { name: 'Open menu' }).waitFor();
      await signedInMobile.page.getByRole('heading', { name: /Welcome/ }).waitFor();
      await signedInMobile.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      assert.ok(await signedInMobile.page.evaluate(() => window.scrollY) > 0);
      await signedInMobile.page.getByRole('button', { name: 'Open menu' }).click();
      await signedInMobile.page.getByRole('button', { name: 'Calculator', exact: true }).click();
      await assertCalculatorTop(signedInMobile.page);
      assert.deepEqual(signedInMobile.errors, []);
      console.log('PASS signed-in mobile: menu Calculator button resets scroll');
    } finally { await signedInMobile.context.close(); }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
