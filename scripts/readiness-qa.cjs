// Release-bundle browser integration. Native Android checks/playback are not mocked as passing.
const { chromium, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const QR = require('qrcode');
const root = path.resolve(process.argv[2] || 'dist/readiness-web');
const server = spawn(process.execPath, ['scripts/serve-web-preview.cjs', root], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser, page;
(async () => {
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', (code) => reject(new Error(`Preview server exited ${code}`)));
    });
    browser = await chromium.launch({
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: 'chrome' }),
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      colorScheme: 'dark',
      timezoneId: 'Asia/Karachi',
      permissions: ['camera'],
    });
    await context.route('https://fastly.jsdelivr.net/**/zxing_reader.wasm', (route) =>
      route.fulfill({
        path: path.resolve('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'),
        contentType: 'application/wasm',
        headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    );
    await context.addInitScript(
      ({ correct, wrong }) => {
        window.__alarmVolumes = [];
        const volume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
        Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
          ...volume,
          set(value) {
            window.__alarmVolumes.push(value);
            volume.set.call(this, value);
          },
        });
        window.__cameraCode = 'correct';
        window.__activeStreams = 0;
        navigator.mediaDevices.getUserMedia = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 480;
          const paint = canvas.getContext('2d'),
            images = {};
          for (const [key, url] of Object.entries({ correct, wrong })) {
            const image = new Image();
            image.src = url;
            await image.decode();
            images[key] = image;
          }
          const redraw = () => {
            paint.fillStyle = 'white';
            paint.fillRect(0, 0, 640, 480);
            paint.drawImage(images[window.__cameraCode], 160, 80, 320, 320);
          };
          redraw();
          const timer = setInterval(redraw, 100),
            stream = canvas.captureStream(10);
          window.__activeStreams++;
          const track = stream.getVideoTracks()[0],
            stop = track.stop.bind(track);
          let stopped = false;
          track.stop = () => {
            if (!stopped) {
              stopped = true;
              clearInterval(timer);
              window.__activeStreams--;
            }
            stop();
          };
          return stream;
        };
      },
      {
        correct: await QR.toDataURL('readiness-assigned-code'),
        wrong: await QR.toDataURL('readiness-wrong-code'),
      },
    );
    page = await context.newPage();
    await page.clock.install({ time: new Date('2026-10-26T06:00:00+05:00') });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const button = (name) => page.getByRole('button', { name, exact: true });
    const settings = async () => {
      await button('Settings').click();
      await expect(page.locator('[data-testid="readiness-summary"]:visible')).toHaveText(
        'Unavailable',
      );
    };
    const stopTest = async () => {
      await button('Stop Test').click();
      await expect(button('Test alarm now')).toBeVisible();
    };
    const startTest = async () => {
      await button('Test alarm now').click();
      await expect(page.locator('[data-testid="alarm-test-countdown"]:visible')).toContainText(
        'Test starts in',
      );
      await page.clock.fastForward(3500);
      await expect(button('Stop Test')).toBeVisible();
    };
    await page.goto('http://127.0.0.1:8090');
    await button('Get started').click();
    await button('Explore the app').click();
    await expect(page.getByText('Alarm reliability', { exact: true })).not.toBeVisible();
    await settings();
    await expect(button('Create alarm')).toBeVisible();
    await button('Check again').click();
    await expect(page.locator('[data-testid="readiness-summary"]:visible')).toHaveText(
      'Unavailable',
    );
    await button('Create alarm').click();
    await page.getByRole('textbox').fill('Diagnostic source');
    const gradual = () =>
      page.getByRole('switch', { name: 'Gradually increase volume', exact: true });
    const emergency = () =>
      page.getByRole('switch', { name: 'Allow emergency dismissal', exact: true });
    await expect(emergency()).not.toBeChecked();
    await emergency().click();
    await expect(emergency()).toBeChecked();
    await expect(gradual()).not.toBeChecked();
    await gradual().click();
    await expect(page.getByRole('switch', { name: 'Allow snooze', exact: true })).toBeChecked();
    await button('10 min').click();
    await page
      .getByRole('switch', { name: 'Require QR or barcode to dismiss', exact: true })
      .click();
    await button('Save alarm').click();
    await page.getByRole('switch', { name: 'Disable Diagnostic source', exact: true }).click();
    await expect(
      page.getByRole('switch', { name: 'Enable Diagnostic source', exact: true }),
    ).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: /^Edit Diagnostic source,/ }).click();
    await expect(gradual()).toBeChecked();
    await expect(emergency()).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Allow snooze', exact: true })).toBeChecked();
    await button('Go back').click();
    await settings();
    await expect(button('Ring in 10s')).not.toBeVisible(); // Public test exists in production; debug shortcut does not.
    await button('Test alarm now').click();
    await expect(page.locator('[data-testid="alarm-test-countdown"]:visible')).toContainText(
      'Test starts in',
    );
    await expect(button('Test alarm now')).not.toBeVisible();
    await button('Cancel test').click();
    await expect(button('Test alarm now')).toBeVisible();
    await button('Test alarm now').click();
    await expect(page.locator('[data-testid="alarm-test-countdown"]:visible')).toContainText(
      'Test starts in',
    );
    await page.reload();
    await expect(button('Stop Test')).toBeVisible({ timeout: 10000 });
    await stopTest();
    await page.evaluate(() => {
      window.__alarmVolumes = [];
    });
    await startTest();
    await expect
      .poll(() => page.evaluate(() => window.__alarmVolumes.at(-1)))
      .toBeGreaterThanOrEqual(0.2);
    await expect.poll(() => page.evaluate(() => window.__alarmVolumes.at(-1))).toBeLessThan(0.35);
    await page.clock.fastForward(15000);
    await expect
      .poll(() => page.evaluate(() => window.__alarmVolumes.at(-1)))
      .toBeGreaterThan(0.55);
    await expect.poll(() => page.evaluate(() => window.__alarmVolumes.at(-1))).toBeLessThan(0.75);
    await page.clock.fastForward(15000);
    await expect.poll(() => page.evaluate(() => window.__alarmVolumes.at(-1))).toBe(1);
    await expect(
      page.getByText('Test alarm', { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /^Snooze / })).not.toBeVisible();
    await page.reload();
    await expect(button('Stop Test')).toBeVisible();
    await stopTest();
    await button('Go back').click();
    await expect(
      page.getByRole('switch', { name: 'Enable Diagnostic source', exact: true }),
    ).toBeVisible();
    await settings();
    await startTest();
    await page.clock.fastForward(121000);
    await expect(button('Settings')).toBeVisible();
    await expect(button('Stop Test')).not.toBeVisible();
    await expect(
      page.getByRole('switch', { name: 'Enable Diagnostic source', exact: true }),
    ).toBeVisible();
    // Register actual QR pixels, then exercise the challenge test and scanner Stop Test.
    await button('QR & Barcodes').click();
    await button('Add code').first().click();
    if (await button('Allow camera').isVisible()) await button('Allow camera').click();
    await expect(page.getByText('QR detected', { exact: true })).toBeVisible({ timeout: 30000 });
    await page.getByRole('textbox').fill('Assigned tag');
    await button('Save').click();
    await expect(page.getByText('Assigned tag', { exact: true })).toBeVisible();
    await button('Go back').click();
    await button('Create alarm').first().click();
    await page.getByRole('textbox').fill('Scan source');
    await page.getByRole('checkbox', { name: 'Assigned tag', exact: true }).click();
    await button('Save alarm').click();
    await page.getByRole('switch', { name: 'Disable Scan source', exact: true }).click();
    await settings();
    await button('Choose alarm to test').click();
    await page.getByRole('button', { name: /Scan source ·/ }).click();
    await page.evaluate(() => {
      window.__cameraCode = 'wrong';
    });
    await startTest();
    await button('Scan code to stop').click();
    await expect(page.getByText('Wrong or unavailable code', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await stopTest();
    await expect.poll(() => page.evaluate(() => window.__activeStreams)).toBe(0);
    await button('Choose alarm to test').click();
    await page.getByRole('button', { name: /Scan source ·/ }).click();
    await startTest();
    await button('Scan code to stop').click();
    await expect(page.getByText('Wrong or unavailable code', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await page.evaluate(() => {
      window.__cameraCode = 'correct';
    });
    await expect(button('Settings')).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole('switch', { name: 'Enable Scan source', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('switch', { name: 'Enable Diagnostic source', exact: true }),
    ).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__activeStreams)).toBe(0);
    // A due real alarm preempts a test and keeps ordinary dismissal guards.
    await page.clock.setSystemTime(new Date('2026-10-26T06:59:20+05:00'));
    await page.getByRole('switch', { name: 'Enable Diagnostic source', exact: true }).click();
    await settings();
    await startTest();
    await page.clock.fastForward(45000);
    await expect(button('Stop Test')).not.toBeVisible();
    await expect(button('Dismiss alarm')).toBeVisible();
    await button('Emergency dismissal').click();
    const hold = button('Hold for ten seconds to dismiss the alarm');
    const bounds = await hold.boundingBox();
    if (!bounds) throw new Error('Emergency hold was not visible');
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.clock.runFor(9000);
    await expect(hold).toContainText('Keep holding');
    await page.mouse.up();
    await expect(hold).toContainText('Hold to dismiss');
    await page.mouse.down();
    await page.clock.runFor(10200);
    await page.mouse.up();
    await expect(button('Settings')).toBeVisible();
    await settings();
    for (const mode of ['Light', 'Dark']) {
      await button(mode).click();
      await expect(page.locator('[data-testid="readiness-summary"]:visible')).toHaveText(
        'Unavailable',
      );
      await page.getByText('Alarm reliability', { exact: true }).scrollIntoViewIfNeeded();
      fs.mkdirSync('dist/readiness-qa', { recursive: true });
      await page.screenshot({ path: `dist/readiness-qa/settings-${mode.toLowerCase()}.png` });
    }
    if (errors.length) throw new Error(errors.join('\n'));
    console.log(
      'PASS: persisted gradual-volume/snooze settings, foreground audio gain at start/15s/30s, release Test alarm now, settings-only readiness/unavailable status, countdown cancellation, source disabled/schedule preservation, active-test restart, expiry, actual QR matching, wrong-code rejection, scanner Stop Test/camera cleanup, real-alarm preemption, and dark/light settings.',
    );
  } catch (error) {
    fs.mkdirSync('dist/readiness-qa', { recursive: true });
    await page?.screenshot({ path: 'dist/readiness-qa/failure.png' });
    throw error;
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
