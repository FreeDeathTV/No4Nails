// Uses the built app the way a nail tech would, in a real browser.
// Run: npm run build && npm run test:app
// BROWSER=webkit uses Safari's engine (needs: npx playwright-core install webkit)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as playwright from 'playwright-core';

const PORT = 4173;
const BASE = `http://localhost:${PORT}`;
const engine = process.env.BROWSER ?? 'chromium';
const work = mkdtempSync(join(tmpdir(), 'no4nails-'));
const shots = process.env.SHOTS;
const strangers = new Set();
const problems = [];

let server;
const startServer = () =>
  new Promise((resolve) => {
    server = spawn(process.execPath, ['scripts/preview.mjs'], { env: { ...process.env, PORT: String(PORT) } });
    server.stdout.once('data', resolve);
  });
const stopServer = () =>
  new Promise((resolve) => {
    server.once('exit', resolve);
    server.kill();
  });

async function launch() {
  const context = await playwright[engine].launchPersistentContext(join(work, 'profile'), {
    ...(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {}),
    viewport: { width: 1180, height: 820 },
    timezoneId: 'Europe/London',
    locale: 'en-GB',
    acceptDownloads: true,
  });
  context.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(BASE)) strangers.add(r.url());
  });
  const page = context.pages()[0] ?? (await context.newPage());
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('dialog', (d) => d.accept());
  return { context, page };
}

const open = async (page, path) => {
  await page.goto(BASE + path);
  await page.locator('aside').waitFor({ timeout: 30_000 });
};
const shot = (page, name) => shots && page.screenshot({ path: join(shots, `${engine}-${name}.png`) });

async function addClient(page, name, initials) {
  await open(page, '/clients/');
  await page.getByRole('button', { name: /new|add|register/i }).first().click();
  await page.getByPlaceholder('Jane Smith').fill(name);
  await page.getByPlaceholder('JS').fill(initials);
  await page.getByRole('button', { name: 'Register Client' }).click();
  await page.getByText(name).first().waitFor({ timeout: 5000 });
}

async function addBooking(page, slot) {
  await open(page, '/');
  await page.locator('main button').nth(1).click(); // next week
  await page.locator('main .h-32.cursor-pointer').nth(slot).click({ position: { x: 20, y: 20 } });
  await page.locator('form select').first().selectOption({ label: 'Jane Smith' });
  await page.locator('form input[type=checkbox]').first().check();
  await page.getByRole('button', { name: 'Confirm Booking' }).click();
  await page.locator('form').waitFor({ state: 'detached', timeout: 5000 });
}

const bookingCount = async (page, expected) => {
  await open(page, '/bookings/');
  const cards = page.locator('h3', { hasText: 'Jane Smith' });
  if (expected) await cards.first().waitFor({ timeout: 5000 });
  else await page.getByText('No bookings found').waitFor({ timeout: 5000 });
  assert.equal(await cards.count(), expected);
};

const restoreFrom = async (page, file) => {
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: 'Yes, replace it' }).click();
};

const step = async (name, run) => {
  try {
    const note = await run();
    console.log(`PASS  ${name}${note ? ` (${note})` : ''}`);
  } catch (error) {
    console.log(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 3).join('\n      ')}`);
    process.exitCode = 1;
  }
};

await startServer();
let { context, page } = await launch();
const backup = join(work, 'backup.json');

await step('First launch opens the diary with the starter price list', async () => {
  const started = Date.now();
  await open(page, '/');
  await shot(page, 'calendar');
  const took = Date.now() - started;
  await open(page, '/treatments/');
  await page.getByText('Builder on natural nails').first().waitFor({ timeout: 5000 });
  return `${took} ms`;
});
await step('Clients save, including a name with an apostrophe', async () => {
  await addClient(page, 'Jane Smith', 'JS');
  await addClient(page, "Sue O'Brien", 'SO');
});
await step('A booking saves', async () => {
  await addBooking(page, 2);
  await bookingCount(page, 1);
  await page.getByText('confirmed', { exact: true }).waitFor({ timeout: 3000 });
  await shot(page, 'bookings');
});
await step('A second tab is told the diary is already open', async () => {
  const second = await context.newPage();
  await second.goto(BASE);
  await second.getByText('Already open').waitFor({ timeout: 10_000 });
  await second.close();
});
await step('A backup file downloads', async () => {
  await open(page, '/settings/');
  await shot(page, 'settings');
  await page.getByRole('button', { name: 'Make one without a password' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save backup file' }).click(),
  ]);
  await download.saveAs(backup);
  const { data } = JSON.parse(readFileSync(backup, 'utf8'));
  assert.deepEqual([data.clients.length, data.appointments.length, data.treatments.length], [2, 1, 21]);
});

await page.evaluate(() => navigator.serviceWorker.ready);
await context.close();
await stopServer();
({ context, page } = await launch());

await step('Web server off, browser restarted: the app opens with everything in it', async () => {
  const started = Date.now();
  await open(page, '/');
  const took = Date.now() - started;
  await bookingCount(page, 1);
  await open(page, '/clients/');
  await page.getByText("Sue O'Brien").first().waitFor({ timeout: 5000 });
  return `${took} ms`;
});
await step('Every page opens with the server off', async () => {
  for (const link of ['Bookings', 'Clients', 'Treatments', 'Budget', 'Settings', 'Calendar']) {
    await page.locator('aside').getByRole('link', { name: link }).click();
    await page.waitForURL(link === 'Calendar' ? `${BASE}/` : (url) => url.pathname !== '/', { timeout: 5000 });
    await page.waitForTimeout(300);
  }
});
await step('With the server off, the menu moves between pages without reloading the app', async () => {
  await open(page, '/');
  await page.evaluate(() => (window.stillHere = true));
  for (const [name, text] of [['Bookings', 'Bookings'], ['Treatments', 'Add New Service'], ['Budget', 'Taken this month'], ['Calendar', 'Today']]) {
    await page.locator('aside').getByRole('link', { name }).click();
    await page.locator('main').getByText(text, { exact: false }).first().waitFor({ timeout: 5000 });
  }
  assert.equal(await page.evaluate(() => window.stillHere), true, 'the app should not have reloaded');
});
await step('A new client and booking save with the server off', async () => {
  await addClient(page, 'Offline Olivia', 'OO');
  await addBooking(page, 5);
  await bookingCount(page, 2);
});
await step('A damaged backup is refused and nothing is lost', async () => {
  const broken = JSON.parse(readFileSync(backup, 'utf8'));
  broken.data.appointments[0].booking_status = 'nonsense';
  const file = join(work, 'broken.json');
  writeFileSync(file, JSON.stringify(broken));
  await open(page, '/settings/');
  await restoreFrom(page, file);
  await page.getByText(/Nothing was changed/).waitFor({ timeout: 5000 });
  problems.length = 0; // the refusal is expected to log an error
  await bookingCount(page, 2);
  await open(page, '/clients/');
  await page.getByText('Offline Olivia').first().waitFor({ timeout: 5000 });
});
await context.close();

await startServer();
await step('A brand new device is fully restored from the backup file', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const device = await fresh.newContext({ viewport: { width: 1180, height: 820 }, timezoneId: 'Europe/London' });
  const other = await device.newPage();
  other.on('dialog', (d) => d.accept());
  await bookingCount(other, 0);
  await open(other, '/settings/');
  await Promise.all([other.waitForEvent('load'), restoreFrom(other, backup)]);
  await bookingCount(other, 1);
  await open(other, '/clients/');
  await other.getByText("Sue O'Brien").first().waitFor({ timeout: 5000 });
  await fresh.close();
});
await step('iPhone: book from the day view, see it at its real length, and reach every page', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const { defaultBrowserType, ...iphone } = playwright.devices['iPhone SE'];
  const device = await fresh.newContext({ ...iphone, timezoneId: 'Europe/London', locale: 'en-GB' });
  const phone = await device.newPage();
  phone.setDefaultTimeout(8000);
  phone.on('pageerror', (e) => problems.push(e.message));
  const tabs = phone.getByRole('navigation', { name: 'Main' });

  await phone.goto(`${BASE}/clients/`);
  await phone.getByRole('button', { name: 'New Client' }).click();
  await phone.getByPlaceholder('Jane Smith').fill('Jane Smith');
  await phone.getByPlaceholder('JS').fill('JS');
  await phone.getByRole('button', { name: 'Register Client' }).click();
  await phone.getByText('Jane Smith').first().waitFor();

  await tabs.getByRole('link', { name: 'Calendar' }).click();
  await phone.getByRole('button', { name: 'Next week' }).click();
  await phone.getByRole('button', { name: 'Book 11:30 AM' }).click();
  await phone.locator('form select').first().selectOption({ label: 'Jane Smith' });
  await phone.locator('form input[type=checkbox]').nth(1).check(); // 90 minutes
  await phone.getByRole('button', { name: 'Confirm Booking' }).click();
  const block = phone.getByRole('button', { name: /Jane Smith.*11:30.1:00 PM/ });
  const { height } = await block.boundingBox();
  assert.ok(Math.abs(height - 120) < 3, `90 minutes should be 120px tall, not ${height}`);

  await block.click();
  await phone.getByText('£35.00').waitFor();
  const complete = phone.getByRole('button', { name: 'Complete' });
  await complete.scrollIntoViewIfNeeded();
  assert.ok(await complete.isVisible());
  await phone.locator('.sheet button').first().click();

  for (const name of ['Bookings', 'Clients', 'Treatments']) await tabs.getByRole('link', { name }).click();
  for (const [name, path] of [['Budget', '/budget/'], ['Settings', '/settings/']]) {
    await tabs.getByRole('button', { name: 'More' }).click();
    await phone.getByRole('link', { name }).click();
    await phone.waitForURL(BASE + path);
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `${name} is ${overflow}px too wide`);
  }
  await fresh.close();
});
await step('iPhone: cancelling, completing, removing and deleting all ask first', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const { defaultBrowserType, ...iphone } = playwright.devices['iPhone SE'];
  const device = await fresh.newContext({ ...iphone, timezoneId: 'Europe/London', locale: 'en-GB' });
  const phone = await device.newPage();
  phone.setDefaultTimeout(8000);
  phone.on('pageerror', (e) => problems.push(e.message));
  const tabs = phone.getByRole('navigation', { name: 'Main' });
  const dialog = phone.getByRole('alertdialog');
  const tap = (name) => phone.getByRole('button', { name, exact: true }).click();

  await phone.goto(`${BASE}/clients/`);
  await tap('New Client');
  await phone.getByPlaceholder('Jane Smith').fill("Sue O'Brien");
  await phone.getByPlaceholder('JS').fill('SO');
  await phone.locator('form textarea').first().fill("Doesn't like acetone");
  await tap('Register Client');
  await phone.getByText("Sue O'Brien").first().waitFor();

  await tabs.getByRole('link', { name: 'Calendar' }).click();
  await tap('Next week');
  await tap('Book 11:30 AM');
  await phone.locator('form select').first().selectOption({ label: "Sue O'Brien" });
  await phone.locator('form input[type=checkbox]').nth(1).check();
  await tap('Confirm Booking');
  const block = phone.getByRole('button', { name: /O'Brien.*11:30/ });
  await block.click();

  // Complete: "not yet" changes nothing, "yes" goes to checkout.
  await tap('Complete');
  await shot(phone, 'confirm-complete');
  await tap('Not finished yet');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await phone.getByText('Checkout').count(), 0);
  await tap('Complete');
  await tap('Yes, go to checkout');
  await phone.getByRole('button', { name: 'Payment Received' }).waitFor();
  await phone.locator('.sheet button').first().click();

  // Removing a treatment.
  await block.click();
  await phone.getByRole('button', { name: /^Remove / }).click();
  await tap('Keep it');
  await phone.getByText('£35.00').waitFor();

  // Cancel: keeping, tapping outside and Escape all leave the booking open and untouched.
  await tap('Cancel booking');
  await dialog.getByText("Sue O'Brien").waitFor();
  await shot(phone, 'confirm-cancel');
  await tap('Keep booking');
  await tap('Cancel booking');
  await dialog.waitFor();
  await phone.mouse.click(5, 5);
  await dialog.waitFor({ state: 'detached' });
  await tap('Cancel booking');
  await dialog.waitFor();
  await phone.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(await phone.getByRole('button', { name: 'Cancel booking', exact: true }).isVisible(), 'the booking should still be open');
  assert.equal(await block.count(), 1);
  await tap('Cancel booking');
  await tap('Yes, cancel booking');
  await block.waitFor({ state: 'detached' });

  // Gone from the diary after a reload, the time is free, and the client record remembers it.
  await phone.reload();
  await tap('Next week');
  await phone.getByRole('button', { name: 'Book 11:30 AM' }).waitFor();
  assert.equal(await block.count(), 0);
  await tabs.getByRole('link', { name: 'Clients' }).click();
  await phone.getByText("Sue O'Brien").first().click();
  await phone.getByRole('button', { name: 'history' }).click();
  await phone.getByText('cancelled', { exact: true }).waitFor();
  await phone.getByText('Builder with gel polish').waitFor();
  await shot(phone, 'history');
  await tap('details');

  await tap('Delete client');
  await shot(phone, 'confirm-delete');
  await tap('Yes, delete client');
  await phone.getByText("Sue O'Brien").first().waitFor({ state: 'detached' });
  await fresh.close();
});
await step('View in calendar opens the right week with the booking on screen (iPad and iPhone)', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  // An 8pm booking five weeks away: outside opening hours and nowhere near this week.
  const moved = JSON.parse(readFileSync(backup, 'utf8'));
  const start = new Date();
  start.setDate(start.getDate() + 35);
  start.setHours(20, 0, 0, 0);
  moved.data.appointments[0].start_time = start.toISOString();
  const file = join(work, 'moved.json');
  writeFileSync(file, JSON.stringify(moved));

  for (const name of ['iPad Mini landscape', 'iPhone SE']) {
    const { defaultBrowserType, ...options } = playwright.devices[name];
    const device = await fresh.newContext({ ...options, timezoneId: 'Europe/London', locale: 'en-GB' });
    const page = await device.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(`${BASE}/settings/`);
    await page.locator('input[type=file]').waitFor({ state: 'attached' });
    await Promise.all([page.waitForEvent('load'), restoreFrom(page, file)]);

    const link = (label) => page.getByRole('link', { name: label }).locator('visible=true').first();
    await link('Bookings').click();
    await page.locator('h3', { hasText: 'Jane Smith' }).click();
    const date = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(start);
    await page.getByText(date.replace(',', ''), { exact: true }).waitFor();
    await shot(page, `view-button-${name}`);
    await page.getByRole('button', { name: 'View in calendar' }).click();
    const block = page.locator(`[data-booking-id="${moved.data.appointments[0].id}"]`).first();
    await block.waitFor();
    await page.waitForTimeout(500);
    const box = await block.boundingBox();
    const { width, height } = page.viewportSize();
    assert.ok(box.y >= 0 && box.y + 40 < height && box.x >= 0 && box.x < width, `${name}: booking is off screen at ${JSON.stringify(box)}`);
    await shot(page, `view-calendar-${name}`);

    // Leaving and coming back starts at today again.
    await link('Bookings').click();
    await page.locator('h3', { hasText: 'Jane Smith' }).waitFor();
    await link('Calendar').click();
    await page.waitForTimeout(700);
    assert.equal(await block.count(), 0, `${name}: calendar should be back at this week`);

    // Cancelling from the list takes it off the list straight away.
    await link('Bookings').click();
    await page.locator('h3', { hasText: 'Jane Smith' }).click();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await page.getByRole('button', { name: 'Yes, cancel booking' }).click();
    await page.getByText('No bookings found').waitFor();
    await device.close();
  }
  await fresh.close();
});
await step('iPhone: a taken time is refused unless she chooses to double book, and details can be sent', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const { defaultBrowserType, ...iphone } = playwright.devices['iPhone SE'];
  const device = await fresh.newContext({ ...iphone, timezoneId: 'Europe/London', locale: 'en-GB', acceptDownloads: true });
  const phone = await device.newPage();
  phone.setDefaultTimeout(8000);
  phone.on('pageerror', (e) => problems.push(e.message));
  const tap = (name) => phone.getByRole('button', { name, exact: true }).click();
  const form = phone.locator('form');

  await phone.goto(`${BASE}/clients/`);
  await tap('New Client');
  await phone.getByPlaceholder('Jane Smith').fill("Sue O'Brien");
  await phone.getByPlaceholder('JS').fill('SO');
  await phone.locator('form input[type=tel], form input').nth(2).fill('07700 900123');
  await tap('Register Client');
  await phone.getByText("Sue O'Brien").first().waitFor();
  await phone.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Calendar' }).click();
  await tap('Next week');

  // A 90 minute booking at 11:30, so 11:30 to 1:15 with the gap after it. The note has an apostrophe.
  await tap('Book 11:30 AM');
  await form.locator('select').first().selectOption({ label: "Sue O'Brien" });
  await form.locator('input[type=checkbox]').nth(1).check();
  await form.locator('textarea').fill("Doesn't want acetone");
  await phone.getByRole('button', { name: 'Confirm Booking' }).dblclick();
  await form.waitFor({ state: 'detached' });
  const blocks = phone.getByRole('button', { name: /O'Brien/ });
  await blocks.first().waitFor();
  assert.equal(await blocks.count(), 1, 'a double tap must book once');

  // 11:00 would run into it.
  await tap('Book 11:00 AM');
  await form.locator('select').first().selectOption({ label: "Sue O'Brien" });
  await form.locator('input[type=checkbox]').nth(1).check();
  await phone.getByText(/11:00 AM runs into Sue O'Brien’s booking at 11:30 AM/).waitFor();
  assert.ok(await phone.getByRole('button', { name: 'Time taken' }).isDisabled());
  await phone.getByText('Double book anyway').scrollIntoViewIfNeeded();
  await shot(phone, 'clash');
  await phone.getByLabel('Double book anyway').check();
  await tap('Double book');
  await form.waitFor({ state: 'detached' });
  await phone.waitForTimeout(500);
  assert.equal(await blocks.count(), 2);

  await blocks.first().click();
  await tap('Send to client');
  const dialog = phone.getByRole('dialog', { name: 'Send to client' });
  await shot(phone, 'send');
  const message = await dialog.getByLabel('Message').inputValue();
  assert.match(message, /Hi Sue/);
  assert.match(message, /£35\.00/);
  assert.doesNotMatch(message, /acetone/);
  const whatsapp = new URL(await dialog.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'));
  assert.equal(whatsapp.pathname, '/447700900123');
  assert.equal(whatsapp.searchParams.get('text'), message);
  assert.match(await dialog.getByRole('link', { name: 'Text message' }).getAttribute('href'), /^sms:\+447700900123\?&body=Hi%20Sue/);
  await phone.evaluate(() => (navigator.canShare = () => false)); // no share sheet here, so it downloads
  const [file] = await Promise.all([phone.waitForEvent('download'), dialog.getByRole('button', { name: 'Calendar file' }).click()]);
  const ics = join(work, 'client.ics');
  await file.saveAs(ics);
  assert.match(readFileSync(ics, 'utf8'), /DTSTART:\d{8}T110000Z|DTSTART:\d{8}T100000Z|DTSTART:\d{8}T113000Z/);
  await phone.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(await phone.getByRole('button', { name: 'Send to client' }).isVisible(), 'the booking should still be open');

  // A personal event over a client warns first.
  await phone.locator('.sheet button').first().click();
  await tap('Month');
  // The month already showing is the one with the booking; its day has two bookings and a coloured dot.
  await phone.locator('.grid button', { has: phone.locator('.bg-indigo-500') }).first().click();
  await phone.getByText('Add a personal entry').click();
  await phone.locator('form input[type=text], form input:not([type])').first().fill("Kid's dentist");
  await phone.locator('form select').first().selectOption('day_off');
  await phone.locator('form input[type=datetime-local], form input[type=time]').first().waitFor();
  await tap('Save Personal Entry');
  const warning = phone.getByRole('alertdialog');
  await warning.getByText(/O'Brien/).first().waitFor();
  await shot(phone, 'personal-clash');
  await tap('Go back');
  await phone.reload();
  await phone.getByRole('button', { name: 'Next week' }).click();
  await blocks.first().click();

  // On an iPad-sized screen both bookings are drawn, side by side, neither hiding the other.
  await phone.locator('.sheet button').first().click();
  await phone.setViewportSize({ width: 1024, height: 768 });
  const cards = phone.locator('[data-booking-id]');
  await cards.nth(1).waitFor();
  await cards.first().scrollIntoViewIfNeeded();
  await phone.waitForTimeout(300);
  await shot(phone, 'double-ipad');
  assert.equal(await cards.count(), 2);
  const [one, two] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
  assert.ok(one.x + one.width <= two.x || two.x + two.width <= one.x, 'bookings must not cover each other');
  await fresh.close();
});
await step('Checkout, takings, erasing a client, deleting a treatment and a locked backup', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const device = await fresh.newContext({ viewport: { width: 1180, height: 820 }, timezoneId: 'Europe/London', locale: 'en-GB' });
  const page = await device.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(e.message));
  const tap = (name) => page.getByRole('button', { name, exact: true }).click();
  const go = (name) => page.locator('aside').getByRole('link', { name }).click();

  // Two of Jane's bookings: one today, one next week.
  const two = JSON.parse(readFileSync(backup, 'utf8'));
  const today = new Date();
  today.setHours(0, 5, 0, 0);
  const [booking] = two.data.appointments;
  const [line] = two.data.appointment_treatments;
  const later = { ...booking, id: crypto.randomUUID() };
  booking.start_time = today.toISOString();
  two.data.appointments.push(later);
  two.data.appointment_treatments.push({ ...line, id: crypto.randomUUID(), appointment_id: later.id });
  const file = join(work, 'two.json');
  writeFileSync(file, JSON.stringify(two));
  await open(page, '/settings/');
  await Promise.all([page.waitForEvent('load'), restoreFrom(page, file)]);

  await open(page, '/budget/');
  await page.getByText(/1 past booking hasn’t been checked out/).waitFor();
  await go('Bookings');
  await page.locator('h3', { hasText: 'Jane Smith' }).first().click();
  await tap('Complete');
  await tap('Yes, go to checkout');
  assert.ok(await page.getByRole('button', { name: 'Payment Received' }).isDisabled(), 'must say how they paid');
  await page.getByLabel('Discount in pounds').fill('5');
  await tap('Card');
  await shot(page, 'checkout');
  await tap('Payment Received');
  await page.getByText(/Total paid £25\.00/).waitFor();
  await tap('Close');
  await page.getByText('Paid', { exact: true }).waitFor();
  await go('Budget');
  const taken = page.locator('dt', { hasText: 'Taken this month' }).locator('+ dd');
  await page.waitForFunction(() => document.querySelector('dd')?.textContent === '£25.00');
  await shot(page, 'takings');

  // A mistake can be undone, then redone.
  const payAgain = async () => {
    await tap('Complete');
    await tap('Yes, go to checkout');
    await tap('Cash');
    await tap('Payment Received');
    await page.getByText(/Total paid £30\.00/).waitFor();
    await tap('Close');
  };
  await go('Bookings');
  await page.locator('h3', { hasText: 'Jane Smith' }).first().click();
  await page.getByText(/Paid £25\.00 by card/).waitFor();
  await shot(page, 'paid');
  await tap('Undo payment');
  await tap('Yes, undo payment');
  await payAgain();
  await go('Clients');
  await page.getByText('1 Visits').waitFor();

  // Erase her: the paid visit keeps its money but not her name, and next week's booking goes.
  await page.getByText('Jane Smith').first().click();
  await tap('Delete client');
  await tap('Yes, delete client');
  await page.getByText('Jane Smith').first().waitFor({ state: 'detached' });
  await go('Bookings');
  await page.getByText('Deleted client').waitFor();
  assert.equal(await page.locator('main h3').count(), 1);
  await go('Budget');
  await page.waitForFunction(() => document.querySelector('dd')?.textContent === '£30.00');
  assert.equal(await taken.textContent(), '£30.00');

  // Deleting the treatment she had changes the price list, not the takings.
  await go('Treatments');
  await tap(`Delete ${line.name}`);
  await tap('Yes, delete treatment');
  await page.getByRole('button', { name: `Delete ${line.name}`, exact: true }).waitFor({ state: 'detached' });

  // A locked backup opens only with its password.
  await go('Settings');
  await page.getByLabel('Backup password').fill('purple cat eye');
  assert.ok(await page.getByRole('button', { name: 'Make protected backup' }).isDisabled());
  await page.getByLabel('Type it again').fill('purple cat eye');
  await tap('Make protected backup');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save backup file' }).click()]);
  const locked = join(work, 'locked.json');
  await download.saveAs(locked);
  const contents = readFileSync(locked, 'utf8');
  assert.ok(!contents.includes('Brien') && !contents.includes('clients'), 'names must not be readable');
  await page.locator('input[type=file]').setInputFiles(locked);
  const unlock = page.getByLabel(/^Password for/);
  await unlock.fill('wrong password');
  await tap('Restore');
  await tap('Yes, replace it');
  await page.getByText(/doesn’t open this backup/).waitFor();
  await shot(page, 'backup');
  await unlock.fill('purple cat eye');
  await tap('Restore');
  await Promise.all([page.waitForEvent('load'), tap('Yes, replace it')]);
  await go('Budget');
  await page.waitForFunction(() => document.querySelector('dd')?.textContent === '£30.00');
  assert.equal(await page.getByText(/last backup was/).count(), 0);

  // Ten days later she is nagged, and can put it off.
  await page.evaluate(() => localStorage.setItem('no4nails-last-backup', new Date(Date.now() - 10 * 864e5).toISOString()));
  await go('Clients');
  await page.getByText('Your last backup was 10 days ago.').waitFor();
  await shot(page, 'nag');
  await tap('Later');
  await go('Bookings');
  await page.waitForTimeout(300);
  assert.equal(await page.getByText(/last backup was/).count(), 0);
  await fresh.close();
});
await step('A booking moves to another day and time, keeps its notes, and never lands on another client', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const { defaultBrowserType, ...iphone } = playwright.devices['iPhone SE'];
  const device = await fresh.newContext({ ...iphone, timezoneId: 'Europe/London', locale: 'en-GB' });
  const page = await device.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(e.message));
  const tap = (name) => page.getByRole('button', { name, exact: true }).click();

  // Two bookings on the same Wednesday, 10:00 and 13:00, an hour each plus 15 minutes.
  const two = JSON.parse(readFileSync(backup, 'utf8'));
  const day = new Date();
  day.setDate(day.getDate() + 7 + ((3 - day.getDay() + 7) % 7));
  const at = (hours, plusDays = 0) => {
    const date = new Date(day);
    date.setDate(date.getDate() + plusDays);
    date.setHours(hours, 0, 0, 0);
    return date;
  };
  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const [first] = two.data.appointments;
  const [line] = two.data.appointment_treatments;
  Object.assign(first, { start_time: at(10).toISOString(), notes: "Likes 'nude' pink" });
  const second = { ...first, id: crypto.randomUUID(), client_id: two.data.clients.find((c) => c.name === "Sue O'Brien").id, start_time: at(13).toISOString() };
  two.data.appointments = [first, second];
  two.data.appointment_treatments = [line, { ...line, id: crypto.randomUUID(), appointment_id: second.id }];
  const file = join(work, 'move.json');
  writeFileSync(file, JSON.stringify(two));
  await page.goto(`${BASE}/settings/`);
  await page.locator('input[type=file]').waitFor({ state: 'attached' });
  await Promise.all([page.waitForEvent('load'), restoreFrom(page, file)]);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Bookings' }).click();
  await page.locator('h3', { hasText: 'Jane Smith' }).click();
  await tap('Change date or time');
  const dialog = page.getByRole('dialog', { name: 'Change date or time' });
  assert.ok(await dialog.getByRole('button', { name: 'Pick a new date or time' }).isDisabled());
  assert.equal(await dialog.getByRole('button', { name: '12:00 PM', exact: true }).count(), 0, '12:00 would run into 1:00');
  assert.equal(await dialog.getByRole('button', { name: '10:15 AM', exact: true }).count(), 1, 'its own old time is not in the way');
  await dialog.getByLabel('New time').fill('12:30');
  await dialog.getByText(/runs into Sue O'Brien’s booking at 1:00 PM/).waitFor();
  assert.ok(await dialog.getByRole('button', { name: /^Move to/ }).isDisabled());
  await shot(page, 'move-clash');

  await dialog.getByLabel('New date').fill(iso(at(14, 1)));
  await dialog.getByRole('button', { name: '2:00 PM', exact: true }).click();
  await shot(page, 'move');
  await dialog.getByRole('button', { name: /^Move to Thu .*, 2:00 PM/ }).click();
  const tell = page.getByRole('dialog', { name: 'Moved. Let them know?' });
  assert.match(await tell.getByLabel('Message').inputValue(), /has moved[^]*Thursday[^]*2:00 PM/);
  await tell.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.locator('h3', { hasText: 'Jane Smith' }).click();
  await page.getByText(/^Thursday /).first().waitFor();
  assert.equal(await page.locator('.sheet textarea').first().inputValue(), "Likes 'nude' pink");
  await page.locator('.sheet button').first().click();

  // Longer from her History: refused if it runs into the next client.
  await page.locator('h3', { hasText: 'Jane Smith' }).click();
  await tap('Change date or time');
  await dialog.getByLabel('New date').fill(iso(at(10)));
  await dialog.getByRole('button', { name: '11:30 AM', exact: true }).click();
  await dialog.getByRole('button', { name: /^Move to Wed/ }).click();
  await tell.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Clients' }).click();
  await page.getByText('Jane Smith').first().click();
  await page.getByRole('button', { name: 'history' }).click();
  await page.getByText(line.name).first().click();
  await page.getByText("Likes 'nude' pink").last().waitFor();
  await tap('Edit treatments');
  const setMinutes = async (minutes) => {
    await tap(`Edit ${line.name}`);
    await page.getByLabel('Minutes').fill(String(minutes));
    await tap('Save treatment');
  };
  // 11:30 with the 15 minute gap leaves 75 minutes before Sue at 1:00.
  await setMinutes(90);
  await page.getByText('That would run into the next booking').waitFor();
  await shot(page, 'history-edit');
  await setMinutes(75);
  await page.getByText('That would run into the next booking').waitFor({ state: 'detached' });
  await fresh.close();
});
await step('Start again needs the word typed, then clears clients and bookings but not prices', async () => {
  const fresh = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--no-sandbox'] } : {});
  const page = await (await fresh.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(e.message));
  await open(page, '/settings/');
  await Promise.all([page.waitForEvent('load'), restoreFrom(page, backup)]);
  await page.locator('summary', { hasText: 'Start again' }).click();
  const erase = page.getByRole('button', { name: 'Delete all clients and bookings' });
  assert.ok(await erase.isDisabled());
  await page.getByLabel(/Type DELETE/).fill('delete');
  await erase.click();
  await page.getByRole('button', { name: 'Yes, delete it all' }).click();
  await page.getByText('Your diary is empty').waitFor();
  await open(page, '/bookings/');
  await page.getByText('No bookings found').waitFor();
  await open(page, '/clients/');
  assert.equal(await page.getByText('Jane Smith').count(), 0);
  await open(page, '/treatments/');
  await page.getByText('Builder on natural nails').first().waitFor();
  await fresh.close();
});
await step('Nothing was sent to any other website', () => assert.deepEqual([...strangers], []));
await step('No errors in the browser', () => assert.deepEqual([...new Set(problems)], []));

await stopServer();
process.exit();
