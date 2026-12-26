// A client books on her phone while the nail tech uses the app, with the postbox between them.
// Run: npm run test:booking (then npm run build again, because this build points at a local postbox)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as playwright from 'playwright-core';

const BASE = 'http://localhost:4173';
const shots = process.env.SHOTS;
const file = join(mkdtempSync(join(tmpdir(), 'postbox-')), 'postbox.db');
const problems = [];
const start = (args, env) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, args, { env: { ...process.env, ...env } });
    child.stdout.once('data', () => resolve(child));
  });
const servers = [
  await start(['scripts/preview.mjs'], { PORT: '4173' }),
  // POSTBOX=running uses one already on port 4190, such as `wrangler dev`.
  ...(process.env.POSTBOX === 'running' ? [] : [await start(['postbox/serve.ts'], { PORT: '4190', POSTBOX_FILE: file })]),
];
const browser = await playwright.chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const newPage = async (options) => {
  const { defaultBrowserType, ...rest } = options;
  const context = await browser.newContext({ ...rest, timezoneId: 'Europe/London', locale: 'en-GB' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => problems.push(e.message));
  return page;
};
const shot = (page, name) => shots && page.screenshot({ path: join(shots, `booking-${name}.png`), fullPage: true });
const step = async (name, work) => {
  try {
    await work();
    console.log(`PASS  ${name}`);
  } catch (error) {
    console.log(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 4).join('\n      ')}`);
    await shot(tech, 'fail-tech');
    await shot(client, 'fail-client');
    process.exitCode = 1;
  }
};

const tech = await newPage({ viewport: { width: 1180, height: 820 } });
const client = await newPage(playwright.devices['iPhone 13']);
const tap = (page, name) => page.getByRole('button', { name, exact: true }).click();
const go = (name) => tech.locator('aside').getByRole('link', { name }).click();
const checkNow = () => tech.evaluate(() => window.dispatchEvent(new Event('online')));
const refresh = () => client.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const isLate = new Date().getHours() >= 20; // no room left today to test same-day booking
let link;

async function fillIn(page, { name, phone, message = '', nth = 0, day = 0 }) {
  await page.locator('summary').first().click();
  await page.locator('details[open] input[type=checkbox]').first().check();
  if (day > 0) await page.locator('section button[aria-expanded]').nth(day).click();
  await page.locator('button[aria-pressed]').nth(nth).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByLabel('Anything to add?').fill(message);
  return page.locator('button[aria-pressed=true]').getAttribute('aria-label');
}

await step('She switches on online booking and gets a link', async () => {
  await tech.goto(`${BASE}/settings/`);
  await tech.locator('#opening_time').fill('00:00');
  await tech.locator('#closing_time').fill('23:45');
  for (const day of await tech.locator('[role=checkbox][id$=day], input[type=checkbox][id$=day]').all()) {
    const isOn = (await day.getAttribute('aria-checked')) === 'true' || (await day.isChecked().catch(() => false));
    if (!isOn) await day.click();
  }
  await tap(tech, 'Update Settings');
  await tap(tech, 'Confirm and Save');
  await go('Settings');
  await tech.getByLabel('Name clients will see').fill('The Nail Room');
  await tech.getByLabel(/Phone or email clients/).fill('07700 900555');
  await tap(tech, 'Switch on online booking');
  await tech.getByText('Your booking page is on', { exact: true }).waitFor();
  link = (await tech.getByText(/^http.*\/book\/#/).textContent()).trim();
  await shot(tech, 'settings');
});

await step('She looks at her page as a client sees it, and gets back to her app', async () => {
  const pages = tech.context().pages().length;
  await tech.getByRole('link', { name: 'See your page' }).click();
  await tech.getByRole('heading', { name: 'The Nail Room' }).waitFor();
  await tech.getByText('This is what clients see.').waitFor();
  assert.equal(tech.context().pages().length, pages, 'must not open a second tab');
  await shot(tech, 'preview');
  await tap(tech, 'Back to my app');
  await tech.getByText('Your booking page is on', { exact: true }).waitFor();
});

await step('A client sees free times, today included, and asks for one', async () => {
  await client.goto(link);
  await client.getByRole('heading', { name: 'The Nail Room' }).waitFor();
  assert.equal(await client.getByText('Back to my app').count(), 0, 'clients must not see the way into the app');
  const label = await fillIn(client, { name: "Sue O'Brien", phone: '07700 900123', message: "Don't like acetone" });
  if (!isLate) assert.match(label, /^Today at/);
  await shot(client, 'form');
  await tap(client, 'Ask for this time');
  await client.getByRole('heading', { name: 'Waiting for an answer' }).waitFor();
  await shot(client, 'waiting');
  assert.equal(await client.evaluate(async () => (await indexedDB.databases()).length), 0, 'clients must not get a diary');
  assert.equal(await client.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
});

if (process.env.POSTBOX !== 'running') await step('The postbox can’t read who she is', async () => {
  const stored = ['', '-wal', '-journal'].map((end) => { try { return readFileSync(file + end, 'latin1'); } catch { return ''; } }).join('');
  assert.ok(stored.includes('The Nail Room'), 'should be looking at the real file');
  assert.doesNotMatch(stored, /Brien|900123|acetone/);
});

await step('The nail tech is told, accepts it, and it is in the diary with a new client', async () => {
  await go('Calendar');
  await checkNow();
  await tech.getByText('1 booking request needs an answer').click();
  await tech.getByRole('heading', { name: "Sue O'Brien" }).waitFor();
  await tech.getByText('(new client)').waitFor();
  await shot(tech, 'request');
  await tap(tech, 'Accept');
  const dialog = tech.getByRole('dialog', { name: 'Booked. Let them know?' });
  assert.match(await dialog.getByLabel('Message').inputValue(), /Hi Sue/);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await tech.locator('h3', { hasText: "Sue O'Brien" }).waitFor();
  await tech.getByText('No booking requests waiting').waitFor();
  await refresh();
  await client.getByRole('heading', { name: 'You’re booked' }).waitFor();
  await shot(client, 'booked');
});

let second;
await step('The time she took is not offered to anyone else', async () => {
  second = await newPage(playwright.devices['iPhone SE']);
  await tech.waitForTimeout(2500); // free times are sent a second after a change
  await second.goto(link);
  const label = await fillIn(second, { name: 'Pat Lee', phone: '07700 900456' });
  const booked = await client.getByText(/ at \d/).first().textContent();
  assert.ok(!booked.includes(label.split(' at ')[1]) , `${label} was already booked: ${booked}`);
});

await step('Two clients after the same time: the slower one is asked to pick again', async () => {
  const third = await newPage(playwright.devices['iPhone SE']);
  await third.goto(link);
  const a = await second.locator('button[aria-pressed=true]').getAttribute('aria-label');
  assert.equal(await fillIn(third, { name: 'Kim Roe', phone: '07700 900789' }), a);
  await tap(second, 'Ask for this time');
  await second.getByRole('heading', { name: 'Waiting for an answer' }).waitFor();
  await tap(third, 'Ask for this time');
  await third.getByText('Sorry, that time has just gone.').waitFor();
  await third.context().close();
});

await step('She declines, and the client can choose another time', async () => {
  await checkNow();
  await tech.getByRole('heading', { name: 'Pat Lee' }).waitFor();
  await tap(tech, 'Decline');
  await tap(tech, 'Yes, decline it');
  const dialog = tech.getByRole('dialog', { name: 'Declined. Let them know?' });
  assert.match(await dialog.getByLabel('Message').inputValue(), /sorry, I can’t do/);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await second.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await second.getByRole('heading', { name: 'That time isn’t possible' }).waitFor();
  await second.getByRole('link', { name: 'Book another time' }).click();
  await second.getByText('1. What would you like?').waitFor();
});

await step('The client moves her visit: the old time stays until accepted, then goes', async () => {
  await tap(client, 'Change the time');
  await client.locator('section button[aria-expanded]').nth(2).click();
  await client.locator('button[aria-pressed]').nth(3).click();
  await shot(client, 'move');
  await client.getByRole('button', { name: /^Ask for / }).click();
  await client.getByRole('heading', { name: 'Waiting for an answer' }).waitFor();
  await checkNow();
  await tech.getByText('Wants to change the time').waitFor();
  await tech.getByText("(already a client: Sue O'Brien)").waitFor();
  assert.equal(await tech.locator('div.grid h3', { hasText: "Sue O'Brien" }).count(), 1);
  await tap(tech, 'Accept');
  await tech.getByRole('dialog', { name: 'Booked. Let them know?' }).getByRole('button', { name: 'Close' }).click();
  await tech.waitForTimeout(500);
  assert.equal(await tech.locator('div.grid h3', { hasText: "Sue O'Brien" }).count(), 1, 'moved, not added');
  await refresh();
  await client.getByRole('heading', { name: 'You’re booked' }).waitFor();
});

await step('She moves the booking herself, and the client’s page shows the new time', async () => {
  await tech.locator('div.grid h3', { hasText: "Sue O'Brien" }).click();
  await tap(tech, 'Change date or time');
  const dialog = tech.getByRole('dialog', { name: 'Change date or time' });
  const later = new Date(Date.now() + 5 * 864e5);
  await dialog.getByLabel('New date').fill(later.toISOString().slice(0, 10));
  await dialog.getByRole('button', { name: '4:15 PM', exact: true }).click();
  await dialog.getByRole('button', { name: /^Move to/ }).click();
  await tech.getByRole('dialog', { name: 'Moved. Let them know?' }).getByRole('button', { name: 'Close' }).click();
  await tech.waitForTimeout(2500);
  await refresh();
  await client.getByText(/ at 4:15 pm/).waitFor();
  assert.equal(await tech.locator('div.grid h3', { hasText: "Sue O'Brien" }).count(), 1);
});

await step('The client can see who holds her details and how to get in touch', async () => {
  await client.getByText('07700 900555').first().waitFor();
  await client.locator('summary', { hasText: 'Your details and privacy' }).click();
  await client.getByText(/deletes your request about a week after/).waitFor();
  await shot(client, 'privacy');
});

await step('An alert reaches the closed app and opens her requests', async () => {
  await tech.context().grantPermissions(['notifications'], { origin: BASE });
  await tech.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await tech.context().newCDPSession(tech);
  const registration = new Promise((resolve) =>
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId))
  );
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: await registration, data: '' });
  await tech.waitForTimeout(1000);
  const shown = await tech.evaluate(async () => {
    const all = await (await navigator.serviceWorker.getRegistration()).getNotifications();
    return all.map((n) => [n.title, n.body]);
  });
  assert.deepEqual(shown, [['Booking request', 'A client is waiting for your answer. Tap to open.']]);
  // Tapping it while the app is open on another page.
  await go('Budget');
  await tech.getByText('Taken this month').waitFor();
  await tech.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: 'show-requests' })));
  await tech.waitForURL(/bookings/);
});

await step('Cancelling in the diary while offline reaches the client later', async () => {
  await tech.context().setOffline(true);
  await tech.locator('div.grid h3', { hasText: "Sue O'Brien" }).click();
  await tap(tech, 'Cancel booking');
  await tap(tech, 'Yes, cancel booking');
  await tech.getByText('No bookings found').waitFor();
  await tech.getByText(/Can’t reach online booking/).waitFor();
  await tech.context().setOffline(false);
  await checkNow();
  await tech.waitForTimeout(1500);
  await refresh();
  await client.getByRole('heading', { name: 'Cancelled', exact: true }).waitFor();
});

await step('A client who can’t come is shown to the tech, who takes it off the diary', async () => {
  await fillIn(second, { name: 'Pat Lee', phone: '07700 900456', day: 1 });
  await tap(second, 'Ask for this time');
  await second.getByRole('heading', { name: 'Waiting for an answer' }).waitFor();
  await checkNow();
  await tap(tech, 'Accept');
  await tech.getByRole('dialog', { name: 'Booked. Let them know?' }).getByRole('button', { name: 'Close' }).click();
  await second.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await tap(second, 'I can’t come');
  await tap(second, 'Yes, I can’t come');
  await second.getByRole('heading', { name: 'Cancelling' }).waitFor();
  await checkNow();
  await tech.getByText('Can’t come').waitFor();
  await tap(tech, 'Take off the diary');
  await tech.getByText('No bookings found').waitFor();
  await second.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await second.getByRole('heading', { name: 'Cancelled', exact: true }).waitFor();
});

await step('Switching it off closes the page and deletes everything the postbox held', async () => {
  await go('Settings');
  await tap(tech, 'Switch off');
  await tap(tech, 'Yes, switch it off');
  await tech.getByText('Online booking is off.').waitFor();
  await client.goto('about:blank');
  await client.goto(link);
  await client.getByText('This booking page isn’t open').waitFor();
});

await step('No errors in either browser', async () => assert.deepEqual(problems, []));
await browser.close();
servers.forEach((server) => server.kill());
