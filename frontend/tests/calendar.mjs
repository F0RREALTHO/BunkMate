import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome' });
const now = new Date();
const date = new Date(now.getFullYear(), now.getMonth(), 5, 10);
const later = new Date(now.getFullYear(), now.getMonth(), 9, 14);
const month = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const dayLabel = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const subject = { id: 1, name: 'Algorithms', code: 'CS', requiredPercentage: 75, attendedClasses: 2, totalClasses: 3,
  attendancePercentage: 66.7, classesCanSkip: 0, classesNeeded: 1, status: 'DANGER', statusMessage: 'Below target' };
const records = [
  { id: 1, subjectId: 1, subjectName: 'Algorithms', status: 'PRESENT', occurredAt: date.toISOString() },
  { id: 2, subjectId: 1, subjectName: 'Algorithms', status: 'ABSENT', occurredAt: date.toISOString() },
  { id: 3, subjectId: 1, subjectName: 'Algorithms', status: 'PRESENT', occurredAt: later.toISOString() },
];

try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme: width === 375 ? 'light' : 'dark' });
    page.setDefaultTimeout(7000);
    await page.addInitScript(() => localStorage.setItem('token', 'test-only'));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.hostname !== 'localhost') return route.abort();
      if (url.pathname === '/api/subjects') return route.fulfill({ json: {
        subjects: [subject], totalAttended: 2, totalClasses: 3, overallPercentage: 66.7,
      } });
      if (url.pathname === '/api/history') return route.fulfill({ json: records });
      return route.abort();
    });
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    const grid = page.getByLabel(month + ' attendance calendar');
    await grid.waitFor();
    assert.match(await page.getByLabel('Monthly logged attendance').innerText(), /66\.7%/);
    const day = page.getByRole('button', { name: dayLabel + ', 1 attended, 1 missed', exact: true });
    await day.click();
    assert.equal(await day.getAttribute('aria-pressed'), 'true');
    const details = page.getByLabel("Selected day's attendance");
    await details.getByText('2 classes logged').waitFor();
    assert.equal(await details.getByText('Algorithms', { exact: true }).count(), 2);
    assert.equal(await grid.evaluate(el => el.scrollWidth <= el.clientWidth), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    const empty = new Date(now.getFullYear(), now.getMonth(), 7);
    const emptyLabel = empty.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    await page.getByRole('button', { name: emptyLabel + ', 0 attended, 0 missed', exact: true }).press('Enter');
    await details.getByText('No classes logged', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.getByRole('heading', { name: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }).waitFor();
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await grid.waitFor();
    console.log(width, 'passed calendar summary, mixed days, keyboard selection, navigation and responsive width');
    await page.close();
  }
} finally {
  await browser.close();
}
