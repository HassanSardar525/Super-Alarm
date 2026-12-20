// Real browser UI + SQLite persistence; no camera/detection results are simulated.
const { chromium, expect } = require('@playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || 'dist/face-wash-settings-web');
const port = 8097;
const server = http.createServer((req, res) => {
  const target = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (target !== root && !target.startsWith(root + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  const file =
    fs.existsSync(target) && fs.statSync(target).isFile() ? target : path.join(root, 'index.html');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  res.setHeader(
    'Content-Type',
    {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.wasm': 'application/wasm',
      '.css': 'text/css',
      '.ttf': 'font/ttf',
    }[path.extname(file)] || 'application/octet-stream',
  );
  fs.createReadStream(file).pipe(res);
});

(async () => {
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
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
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}`);
    await page.getByRole('button', { name: 'Get started', exact: true }).click();
    await page.getByRole('button', { name: 'Explore the app', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Detection settings', exact: true }).click();
    const values = {
      requiredCycles: '3',
      inferenceFps: '10 FPS',
      touchThreshold: '0.42',
      releaseThreshold: '0.65',
      minNearFrames: '2',
      cooldownMs: '0.6s',
    };
    const check = async (expected) => {
      for (const [key, value] of Object.entries(expected))
        await expect(page.getByTestId(`face-wash-value-${key}`)).toHaveText(value);
    };
    await check(values);
    for (const label of [
      'Increase Required motions',
      'Decrease Inference FPS',
      'Increase Touch threshold',
      'Increase Release threshold',
      'Increase Minimum near frames',
      'Increase Cooldown',
    ]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
    }
    const changed = {
      requiredCycles: '4',
      inferenceFps: '9 FPS',
      touchThreshold: '0.43',
      releaseThreshold: '0.66',
      minNearFrames: '3',
      cooldownMs: '0.7s',
    };
    await check(changed);
    await page.reload();
    await check(changed);
    await page.getByRole('button', { name: 'Test Detection', exact: true }).click();
    await expect(page.getByText('Face Wash Guide', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Test Detection', exact: true }).click();
    await expect(page.getByText('Try 4 washing motions', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await check(changed);
    // Exercise bounds and enforce a gap even after many increments.
    for (let i = 0; i < 18; i++) {
      const plus = page.getByRole('button', { name: 'Increase Touch threshold', exact: true });
      if (await plus.isDisabled()) break;
      await plus.click();
      await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
    }
    await expect(
      page.getByRole('button', { name: 'Increase Touch threshold', exact: true }),
    ).toBeDisabled();
    await page.getByRole('button', { name: 'Reset to Defaults', exact: true }).click();
    await check(values);
    await page.reload();
    await check(values);
    await page.getByRole('button', { name: 'Test Detection', exact: true }).click();
    await expect(page.getByText('Face Wash Guide', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Test Detection', exact: true }).click();
    await expect(
      page.getByText(/^(Face Wash Detection Unavailable|Camera Access Required)$/),
    ).toBeVisible();
    await expect(page.getByText('Try 3 washing motions', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await check(values);
    fs.mkdirSync('preview', { recursive: true });
    await page.getByText('Face Wash Detection', { exact: true }).last().scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'preview/face-wash-settings-dark.png', fullPage: true });
    // A reload starts a fresh route stack. Establish a normal push before testing Back.
    await page.goto(`http://127.0.0.1:${port}`);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Detection settings', exact: true }).click();
    for (const [mode, background] of [
      ['Dark', 'rgb(18, 19, 22)'],
      ['Light', 'rgb(246, 248, 245)'],
    ]) {
      await page.getByRole('button', { name: 'Go back', exact: true }).click();
      await page.getByText(mode, { exact: true }).click();
      await page.getByRole('button', { name: 'Detection settings', exact: true }).click();
      await check(values);
      // Sample the exposed root throughout Back. Native animation still needs a phone check.
      await page.evaluate(() => {
        window.__backBackgrounds = [];
        window.__sampleBack = true;
        const sample = () => {
          window.__backBackgrounds.push(getComputedStyle(document.body).backgroundColor);
          if (window.__sampleBack) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await page.getByRole('button', { name: 'Go back', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Detection settings', exact: true }),
      ).toBeVisible();
      const colors = await page.evaluate(() => {
        window.__sampleBack = false;
        return window.__backBackgrounds;
      });
      expect(colors.length).toBeGreaterThan(0);
      expect([...new Set(colors)]).toEqual([background]);
      await page.getByRole('button', { name: 'Detection settings', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Go back', exact: true }).click();
    const palette = (name) => page.getByRole('radio', { name, exact: true });
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await expect(palette('Mint')).toBeChecked();
    await palette('Ocean').click();
    await expect(palette('Ocean')).toBeChecked();
    await expect.poll(background).not.toBe('rgb(246, 248, 245)');
    const ocean = await background();
    await page.reload();
    await expect(palette('Ocean')).toBeChecked();
    await expect.poll(background).toBe(ocean);
    await palette('Purple').click();
    await expect(palette('Purple')).toBeChecked();
    await expect.poll(background).not.toBe(ocean);
    const purple = await background();
    await page.getByText('Dark', { exact: true }).click();
    await expect.poll(background).not.toBe(purple);
    await page.getByText('Light', { exact: true }).click();
    await expect.poll(background).toBe(purple);
    await palette('Material You').click();
    await expect(palette('Material You')).toBeChecked();
    await expect.poll(background).toBe(purple);
    expect(errors).toEqual([]);
    console.log(
      'PASS: all six settings, SQLite reload persistence, bounds, reset persistence, test routing, dark/light Back backgrounds, and palette switching, persistence and fallback.',
    );
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
