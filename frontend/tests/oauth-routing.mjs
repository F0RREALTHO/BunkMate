// The preview was built with the retired VM URL. Intercept the navigation;
 // no Google account, network exchange, or production data is needed.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const expected = 'https://bunkmate-api.onrender.com/oauth2/authorization/google';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('https://bunkmate-api.duckdns.org/**', route => route.abort());
  await page.route(expected, route => route.fulfill({ status: 200, body: 'OAuth start intercepted' }));
  await page.goto('http://127.0.0.1:4174/login', { waitUntil: 'domcontentloaded' });
  const request = page.waitForRequest(req => req.url() === expected, { timeout: 10000 });
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  assert.equal((await request).url(), expected);
  console.log('Google sign-in navigates to Render even with a retired DuckDNS build variable');
} finally {
  await browser.close();
}
