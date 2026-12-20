// Browser integration with actual EAN-13 / QR pixels replacing camera hardware.
// Android ringtone picker, native playback and ML Kit are not simulated or validated here.
const { chromium, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const QR = require('qrcode');

const root = path.resolve(process.argv[2] || 'dist/customization-web');
const server = spawn(process.execPath, ['scripts/serve-web-preview.cjs', root], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser, page;
(async () => {
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', (code) => reject(new Error(`Preview server exited: ${code}`)));
    });
    const left = [
      '0001101',
      '0011001',
      '0010011',
      '0111101',
      '0100011',
      '0110001',
      '0101111',
      '0111011',
      '0110111',
      '0001011',
    ];
    const invert = (bits) => bits.replace(/[01]/g, (bit) => (bit === '0' ? '1' : '0'));
    const digits = '5901234123457'; // Valid EAN-13 with leading-digit-5 parity LGGLLG.
    const bars =
      '101' +
      [...digits.slice(1, 7)]
        .map((digit, index) => {
          const bits = left[Number(digit)];
          return 'LGGLLG'[index] === 'L' ? bits : invert([...bits].reverse().join(''));
        })
        .join('') +
      '01010' +
      [...digits.slice(7)].map((digit) => invert(left[Number(digit)])).join('') +
      '101';
    browser = await chromium.launch({
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: 'chrome' }),
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      colorScheme: 'dark',
      permissions: ['camera'],
      timezoneId: 'Asia/Karachi',
    });
    // Use the installed decoder bytes so this check does not depend on CDN latency.
    await context.route('https://fastly.jsdelivr.net/**/zxing_reader.wasm', (route) =>
      route.fulfill({
        path: path.resolve('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'),
        contentType: 'application/wasm',
        headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    );
    await context.addInitScript(
      ({ bars, qr, wrong }) => {
        window.__cameraCode = 'tag';
        window.__activeStreams = 0;
        navigator.mediaDevices.getUserMedia = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 480;
          const paint = canvas.getContext('2d');
          const images = {};
          for (const [key, url] of Object.entries({ qr, wrong })) {
            const image = new Image();
            image.src = url;
            await image.decode();
            images[key] = image;
          }
          const redraw = () => {
            paint.fillStyle = 'white';
            paint.fillRect(0, 0, 640, 480);
            if (window.__cameraCode === 'tag') {
              paint.fillStyle = 'black';
              [...bars].forEach((bit, index) => {
                if (bit === '1') paint.fillRect(177 + index * 3, 150, 3, 150);
              });
            } else paint.drawImage(images[window.__cameraCode], 160, 80, 320, 320);
          };
          redraw();
          const timer = setInterval(redraw, 100);
          const stream = canvas.captureStream(10);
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
      { bars, qr: await QR.toDataURL('wake-up-qr'), wrong: await QR.toDataURL('unassigned-code') },
    );
    page = await context.newPage();
    await page.clock.install({ time: new Date('2026-10-26T06:00:00+05:00') });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().includes('navigator.vibrate'))
        console.error(message.text());
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.goto('http://127.0.0.1:8090');
    await button('Get started').click();
    await button('Explore the app').click();
    await button('QR & Barcodes').click();
    const scanSave = async (name, kind) => {
      await button('Add code').first().click();
      if (await button('Allow camera').isVisible()) await button('Allow camera').click();
      await expect(page.getByText(kind, { exact: true })).toBeVisible({ timeout: 30000 });
      await page.getByRole('textbox').fill(name);
      await button('Save').click();
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    };
    await scanSave('Soap tag', 'Barcode detected');
    await expect(page.getByText('Barcode · EAN13', { exact: true })).toBeVisible();
    await button('Add code').first().click();
    await expect(
      page.getByText('This code is already saved as “Soap tag”.', { exact: true }),
    ).toBeVisible({ timeout: 30000 });
    await button('Close scanner').click();
    await page.evaluate(() => {
      window.__cameraCode = 'qr';
    });
    await scanSave('Mirror QR', 'QR detected');
    await button('Options for Soap tag').click();
    await page.getByRole('menuitem', { name: /Rename/ }).click();
    await expect(page.getByRole('heading', { name: 'Rename code' })).toBeVisible();
    const rename = page.getByRole('textbox').last();
    await expect(rename).toHaveValue('Soap tag');
    await rename.press('ControlOrMeta+a');
    await rename.press('Backspace');
    await rename.fill('Soap bottle');
    await expect(rename).toHaveValue('Soap bottle');
    await button('Save').click();
    await button('Options for Soap bottle').click();
    await page.getByRole('menuitem', { name: /Delete/ }).click();
    await expect(page.getByText('Soap bottle', { exact: true })).not.toBeVisible();
    const toast = page.getByTestId('app-snackbar');
    await expect(toast).toContainText('Code deleted', { timeout: 20000 });
    await toast.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.getByText('Soap bottle', { exact: true })).toBeVisible();
    await expect(page.getByText('Barcode · EAN13', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Soap bottle', { exact: true })).toBeVisible();
    await expect(page.getByText('Mirror QR', { exact: true })).toBeVisible();
    await button('Go back').click();
    await button('Create alarm').first().click();
    await page.getByRole('textbox').fill('Guide draft');
    await page.getByRole('checkbox', { name: 'Soap bottle', exact: true }).click();
    await expect(button('Change')).toBeDisabled();
    await expect(page.getByText('System default', { exact: true })).toBeVisible();
    const faceChoice = () => page.getByRole('radio', { name: 'Face Wash', exact: true });
    for (const exercise of ['Arm Raises', 'Squats', 'Jumping Jacks']) {
      const option = page.getByRole('radio', { name: exercise, exact: true });
      await option.click();
      await expect(page.getByText(exercise + ' Guide', { exact: true })).toBeVisible();
      await expect(page.getByText(/pause for 45 seconds/)).toBeVisible();
      if (exercise === 'Arm Raises') {
        await button('Test Detection').click();
        await expect(page.getByText('Detection Unavailable', { exact: true })).toBeVisible();
      }
      await button('Cancel').click();
      await expect(option).not.toBeChecked();
      await expect(page.getByRole('textbox')).toHaveValue('Guide draft');
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      await faceChoice().click();
      await expect(page.getByText('Face Wash Guide', { exact: true })).toBeVisible();
      await expect(
        page.getByText('1. Scan your assigned code first', { exact: true }),
      ).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__activeStreams)).toBe(0);
      await button('Cancel').click();
      await expect(page.getByRole('textbox')).toHaveValue('Guide draft');
      await expect(faceChoice()).not.toBeChecked();
      await expect(page.getByRole('checkbox', { name: 'Soap bottle', exact: true })).toBeChecked();
    }
    await button('Test Detection').click();
    await expect(page.getByText('Face Wash Guide', { exact: true })).toBeVisible();
    await button('Test Detection').click();
    await expect(page.getByText('Face Wash Detection Unavailable', { exact: true })).toBeVisible();
    await button('Cancel').click();
    await expect(page.getByRole('textbox')).toHaveValue('Guide draft');
    await expect(faceChoice()).not.toBeChecked();
    await button('Save alarm').click();
    await expect(page.getByRole('button', { name: /^Edit Guide draft,/ })).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: /^Edit Guide draft,/ }).click();
    await expect(page.getByRole('checkbox', { name: 'Soap bottle', exact: true })).toBeChecked();
    await expect(page.getByText('System default', { exact: true })).toBeVisible();
    await button('Go back').click();
    await button('Settings').click();
    for (const mode of ['Light', 'Dark']) {
      await button(mode).click();
      await button('View Guide').click();
      await expect(page.getByText('Face Wash Guide', { exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__activeStreams)).toBe(0);
      fs.mkdirSync('dist/customization-qa', { recursive: true });
      await page.screenshot({
        path: `dist/customization-qa/guide-${mode.toLowerCase()}.png`,
        fullPage: true,
      });
      await button('Go back').click();
      await expect(button('View Guide')).toBeVisible();
    }
    // Advance a real scheduled preview alarm; no development-only shortcut is needed.
    await page.evaluate(() => {
      window.__cameraCode = 'wrong';
    });
    await button('Go back').click();
    await page.clock.fastForward(3600000);
    await button('Scan code to stop').click({ timeout: 20000 });
    await expect(page.getByText('Wrong or unavailable code', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await page.evaluate(() => {
      window.__cameraCode = 'tag';
    });
    await expect(button('Settings')).toBeVisible({ timeout: 30000 });
    await expect.poll(() => page.evaluate(() => window.__activeStreams)).toBe(0);
    if (errors.length) throw new Error(errors.join('\n'));
    console.log(
      'PASS: actual EAN-13/QR pixel decoding, duplicate rejection, persistence, barcode assignment, wrong-code rejection and assigned-barcode dismissal, repeated guide cancellation, test navigation, draft retention, no guide camera streams, light/dark guide, and native-picker availability messaging.',
    );
  } catch (error) {
    fs.mkdirSync('dist/customization-qa', { recursive: true });
    await page?.screenshot({ path: 'dist/customization-qa/failure.png' });
    if (page)
      console.error(
        await page.evaluate(() => ({
          streams: window.__activeStreams,
          videos: [...document.querySelectorAll('video')].map((v) => ({
            width: v.videoWidth,
            height: v.videoHeight,
            time: v.currentTime,
            paused: v.paused,
          })),
        })),
      );
    throw error;
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
