// Run against vite preview with Playwright installed. No live accounts or API calls.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme: width === 375 ? 'light' : 'dark' });
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => console.error(error));
    const subject = { id: 1, name: 'Algorithms', code: 'CS', requiredPercentage: 75,
      attendedClasses: 3, totalClasses: 4, attendancePercentage: 75,
      classesCanSkip: 0, classesNeeded: 0, status: 'WARNING', statusMessage: 'On target' };
    const history = Promise.withResolvers();
    const write = Promise.withResolvers();
    let posts = 0;
    await page.addInitScript(() => localStorage.setItem('token', 'test-only'));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.hostname !== 'localhost') return route.abort();
      if (url.pathname === '/api/history') {
        await history.promise;
        return route.fulfill({ json: [] });
      }
      if (url.pathname === '/api/subjects') return route.fulfill({ json: {
        subjects: [subject], totalAttended: 3, totalClasses: 4, overallPercentage: 75,
      }});
      if (url.pathname === '/api/subjects/1') return route.fulfill({ json: subject });
      if (url.pathname === '/api/subjects/1/attendance') {
        posts++;
        await write.promise;
        return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
      }
      return route.abort();
    });
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    const absent = page.getByRole('button', { name: 'Mark Absent for Algorithms' });
    await absent.click(); // history and save are both unresolved
    await page.getByText('Saving…', { exact: true }).waitFor();
    for (const selector of ['header', 'article']) {
      assert.match(await page.locator(selector).innerText(), /60\.0%/);
    }
    assert.equal(await absent.isDisabled(), true);
    assert.equal(await page.locator('article').evaluate(el => el.scrollWidth <= el.clientWidth), true);
    history.resolve();
    write.resolve();
    await page.getByText('Saving…', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(posts, 1);
    assert.equal(await absent.isEnabled(), true);
    for (const selector of ['header', 'article']) {
      assert.match(await page.locator(selector).innerText(), /75\.0%/);
    }
    console.log(width, 'passed independent load, instant absence, write lock, rollback and card width');
    await page.close();
  }
} finally {
  await browser.close();
}
