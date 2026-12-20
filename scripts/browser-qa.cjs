const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

let browser, page;
(async () => {
  const qaAssets = path.resolve(process.argv[2] || path.join(__dirname, '../dist/web'), 'qa');
  const baseURL = process.env.QA_URL || 'http://127.0.0.1:8090';
  fs.mkdirSync(qaAssets, { recursive: true });
  for (const name of ['bathroom', 'kitchen', 'wrong'])
    fs.copyFileSync(
      path.resolve(__dirname, `../preview/${name}-qr.png`),
      path.join(qaAssets, `${name}.png`),
    );
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    colorScheme: 'dark',
    permissions: ['camera'],
  });
  // Substitute camera hardware with a video stream of actual QR pixels. The app's
  // scanner, hashing, matching, repositories and actions execute unchanged.
  await context.addInitScript(() => {
    window.__cameraCode = 'bathroom';
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const paint = canvas.getContext('2d');
      const redraw = async () => {
        const image = new Image();
        image.src = `/qa/${window.__cameraCode}.png`;
        await image.decode();
        paint.fillStyle = '#ffffff';
        paint.fillRect(0, 0, 640, 480);
        paint.drawImage(image, 160, 80, 320, 320);
      };
      await redraw();
      const interval = setInterval(() => {
        void redraw();
      }, 250);
      const stream = canvas.captureStream(10);
      stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(interval));
      return stream;
    };
  });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) =>
    console.error('Request failed:', request.url(), request.failure()?.errorText),
  );
  page.on('console', (message) => {
    if (message.text().startsWith('NAV_QA')) console.log(message.text());
    if (message.type() === 'error' && !message.text().includes('navigator.vibrate'))
      errors.push(message.text());
  });
  await page.goto(baseURL);
  await page.getByRole('button', { name: 'Get started', exact: true }).click();
  await page.getByRole('button', { name: 'Explore the app', exact: true }).click();
  await expect(page.getByText('No alarms yet', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'QR & Barcodes', exact: true }).click();
  await expect(page.getByText('No saved codes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add code', exact: true }).first().click();
  const allow = page.getByRole('button', { name: 'Allow camera', exact: true });
  if (await allow.isVisible()) await allow.click();
  await expect(page.getByText('QR detected', { exact: true })).toBeVisible({ timeout: 30000 });
  await page.getByRole('textbox').fill('Bathroom');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Bathroom', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.__cameraCode = 'kitchen';
  });
  await page.getByRole('button', { name: 'Add code', exact: true }).first().click();
  await expect(page.getByText('QR detected', { exact: true })).toBeVisible({ timeout: 30000 });
  await page.getByRole('textbox').fill('Kitchen');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Kitchen', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'preview/qr-library-dark.png' });
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await page.getByRole('button', { name: 'Create alarm', exact: true }).first().click();
  await page.getByRole('checkbox', { name: 'Bathroom', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Kitchen', exact: true }).click();
  await page.screenshot({ path: 'preview/alarm-editor-dark.png', fullPage: true });
  await page.getByRole('button', { name: 'Save alarm', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Edit Morning,/ })).toBeVisible();
  await page.screenshot({ path: 'preview/alarm-home-dark.png' });
  await page.reload();
  await expect(page.getByRole('button', { name: /^Edit Morning,/ })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Test alarm now', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Scan code to stop', exact: true })).toBeVisible({
    timeout: 15000,
  });
  await page.evaluate(() => {
    window.__cameraCode = 'wrong';
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'preview/ringing-dark.png' });
  await page.getByRole('button', { name: 'Scan code to stop', exact: true }).click();
  await expect(page.getByText('Wrong or unavailable code', { exact: true })).toBeVisible({
    timeout: 30000,
  });
  await page.evaluate(() => {
    window.__cameraCode = 'kitchen';
  });
  await expect(page.getByRole('button', { name: /^Edit Morning,/ })).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByText('SCAN REQUIRED', { exact: true })).not.toBeVisible();
  await page.getByRole('tab', { name: /Timer/ }).click();
  await page.screenshot({ path: 'preview/timer-dark.png' });
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('tab', { name: /Stopwatch/ }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Lap', exact: true }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByText('Lap 01', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'preview/stopwatch-dark.png' });
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(
    'PASS: onboarding, real pixel QR detection, two named codes, assignments, SQLite reload, wrong QR rejection, assigned QR dismissal, timer controls and stopwatch laps.',
  );
  await browser.close();
})().catch(async (error) => {
  console.error(error);
  if (page) {
    console.log(await page.locator('body').innerText());
    console.log(
      await page.evaluate(() => ({
        camera: [...document.querySelectorAll('video')].map((video) => ({
          readyState: video.readyState,
          width: video.videoWidth,
          height: video.videoHeight,
        })),
        detectorRequests: performance
          .getEntriesByType('resource')
          .filter((entry) => /zxing|barcode-detector/.test(entry.name))
          .map((entry) => ({ url: entry.name, duration: entry.duration })),
      })),
    );
    await page.screenshot({ path: 'preview/qa-error.png' });
  }
  if (browser) await browser.close();
  process.exitCode = 1;
});
