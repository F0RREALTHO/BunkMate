// Browser regression tests use isolated simulated API data, never production accounts.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme: width === 375 ? 'light' : 'dark' });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let subject = null, records = [], createBody, resets = 0, deletes = 0;
    const recalc = data => {
      const { attendedClasses: a, totalClasses: t, requiredPercentage: target } = data;
      return { ...data, attendancePercentage: t ? 100 * a / t : null, classesCanSkip: target ? Math.max(0, Math.floor((a*100-t*target)/target)) : 0, classesNeeded: target < 100 ? Math.max(0, Math.ceil((t*target-a*100)/(100-target))) : 0, status: t && a*100 < t*target ? 'DANGER' : 'SAFE', statusMessage: t ? 'Attendance calculated' : 'No classes' };
    };
    await page.addInitScript(() => localStorage.setItem('token', 'test-only'));
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url()), method = req.method();
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.hostname !== 'localhost') return route.abort();
      const path = url.pathname;
      if (path === '/api/history') return route.fulfill({ json: records });
      if (path === '/api/subjects' && method === 'POST') {
        createBody = req.postDataJSON();
        subject = recalc({ id: 1, ...createBody });
        return route.fulfill({ json: subject });
      }
      if (path === '/api/subjects') return route.fulfill({ json: { userName: 'Test', subjects: subject ? [subject] : [], totalAttended: subject?.attendedClasses ?? 0, totalClasses: subject?.totalClasses ?? 0, overallPercentage: subject?.attendancePercentage ?? null } });
      if (path === '/api/subjects/1' && method === 'PUT') {
        subject = recalc({ ...subject, ...req.postDataJSON() });
        return route.fulfill({ json: subject });
      }
      if (path === '/api/subjects/1' && method === 'DELETE') {
        deletes++; subject = null; records = [];
        return route.fulfill({ status: 204 });
      }
      if (path === '/api/subjects/1') return route.fulfill({ json: subject });
      if (path === '/api/subjects/1/reset') {
        resets++; records = []; subject = recalc({ ...subject, attendedClasses: 0, totalClasses: 0 });
        return route.fulfill({ json: subject });
      }
      if (path === '/api/subjects/1/attendance' && method === 'POST') {
        const { status, idempotencyKey } = req.postDataJSON();
        subject = recalc({ ...subject, totalClasses: subject.totalClasses + 1, attendedClasses: subject.attendedClasses + (status === 'PRESENT' ? 1 : 0) });
        records.unshift({ id: records.length+1, subjectId: 1, subjectName: subject.name, status, idempotencyKey, occurredAt: new Date().toISOString() });
        return route.fulfill({ json: subject });
      }
      if (path === '/api/subjects/1/attendance') return route.fulfill({ json: records });
      return route.abort();
    });
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    const add = page.getByRole('button', { name: 'Add new subject' });
    await add.click();
    let dialog = page.getByRole('dialog', { name: 'Add subject' });
    await dialog.getByLabel('Subject name').fill('Linear Algebra');
    await dialog.getByRole('button', { name: '80%', exact: true }).click();
    assert.equal(await dialog.getByLabel('Required attendance').inputValue(), '80');
    await dialog.getByLabel('Required attendance').fill('0');
    await dialog.getByRole('button', { name: /Already attended classes/ }).click();
    await dialog.getByLabel('Classes attended').fill('3');
    await dialog.getByLabel('Classes missed').fill('1');
    await dialog.getByText('75.0%', { exact: true }).waitFor();
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await dialog.getByRole('button', { name: 'Add Subject', exact: true }).click();
    await dialog.waitFor({ state:'hidden' });
    assert.equal(createBody.requiredPercentage, 0);
    assert.equal(createBody.attendedClasses, 3);
    assert.equal(createBody.totalClasses, 4);
    await page.getByRole('article', { name: 'Linear Algebra' }).getByRole('button').first().click();
    await page.getByRole('heading', { name: 'Linear Algebra', exact: true }).waitFor();
    await page.getByText('No activity yet').waitFor();
    await page.getByRole('button', { name: 'Mark class attended' }).click();
    await page.getByText('80.0%', { exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Recent activity' }).waitFor();
    await page.getByText('Present', { exact: true }).last().waitFor();
    await page.getByRole('button', { name: 'Edit subject' }).click();
    await page.getByLabel('Required attendance (%)').fill('85');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('85% target', { exact: true }).waitFor();
    await page.getByText('Below target', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Reset attendance' }).click();
    dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(resets, 0);
    await page.getByRole('button', { name: 'Reset attendance' }).click();
    await dialog.getByRole('button', { name: 'Reset attendance' }).click();
    await dialog.waitFor({state:'hidden'});
    await page.getByText('Not started', { exact:true }).waitFor();
    assert.equal(resets, 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.getByRole('button', { name: 'Delete subject' }).click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(deletes, 0);
    await page.getByRole('button', { name: 'Delete subject' }).click();
    await dialog.getByRole('button', { name: 'Delete subject' }).click();
    await add.waitFor();
    assert.equal(deletes, 1);
    assert.deepEqual(errors, []);
    console.log(width, 'passed add, preset, zero target, counts preview, subject details, mark, edit, reset/delete confirmations, responsive width');
    await page.close();
  }
} finally { await browser.close(); }
