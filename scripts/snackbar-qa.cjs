const { chromium, expect } = require('@playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || 'dist/snackbar-web');
const port = 8098;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const target =
    url.pathname === '/qa/bathroom.png'
      ? path.resolve('preview/bathroom-qr.png')
      : path.resolve(root, '.' + url.pathname);
  if (
    url.pathname !== '/qa/bathroom.png' &&
    target !== root &&
    !target.startsWith(root + path.sep)
  ) {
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
      '.css': 'text/css',
      '.wasm': 'application/wasm',
      '.ttf': 'font/ttf',
      '.wav': 'audio/wav',
      '.png': 'image/png',
    }[path.extname(file)] || 'application/octet-stream',
  );
  fs.createReadStream(file).pipe(res);
});

(async () => {
  let browser, page;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
    browser = await chromium.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      colorScheme: 'dark',
      permissions: ['camera'],
      timezoneId: 'Asia/Karachi',
    });
    await context.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const image = new Image();
        image.src = '/qa/bathroom.png';
        await image.decode();
        const paint = canvas.getContext('2d');
        paint.fillStyle = 'white';
        paint.fillRect(0, 0, 640, 480);
        paint.drawImage(image, 160, 80, 320, 320);
        return canvas.captureStream(10);
      };
    });
    page = await context.newPage();
    const errors = [],
      dialogs = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await page.clock.install({ time: new Date('2026-10-22T06:58:00+05:00') });
    await page.goto(`http://127.0.0.1:${port}`);
    await page.getByRole('button', { name: 'Get started', exact: true }).click();
    await page.getByRole('button', { name: 'Explore the app', exact: true }).click();
    const toast = page.getByTestId('app-snackbar');
    const notice = async (text) => {
      await expect(toast).toBeVisible();
      await expect(toast).toContainText(text);
      await expect(toast).toHaveCSS('opacity', '1');
    };
    const dismiss = async () => {
      await toast.getByRole('button', { name: 'Dismiss message', exact: true }).click();
      await expect(toast).not.toBeVisible();
    };
    const createAlarm = async (qr = false) => {
      await page.getByRole('button', { name: 'Create alarm', exact: true }).first().click();
      if (!qr)
        await page
          .getByRole('switch', { name: 'Require QR or barcode to dismiss', exact: true })
          .click();
      else await page.getByRole('checkbox', { name: 'Bathroom', exact: true }).click();
      await page.getByRole('button', { name: 'Save alarm', exact: true }).click();
      await notice('Alarm created');
    };
    await createAlarm();
    fs.mkdirSync('preview', { recursive: true });
    await page.screenshot({ path: 'preview/snackbar-created-dark.png' });
    await expect(toast).not.toBeVisible({ timeout: 6500 }); // Actual auto-dismiss.
    await page.getByRole('button', { name: /^Edit Morning,/ }).click();
    await page.getByRole('textbox').fill('Updated morning');
    await page.getByRole('button', { name: 'Save alarm', exact: true }).click();
    await notice('Alarm updated');
    await dismiss();
    await page.getByRole('switch', { name: 'Disable Updated morning', exact: true }).click();
    await notice('Alarm disabled');
    await dismiss();
    await page.getByRole('switch', { name: 'Enable Updated morning', exact: true }).click();
    await notice('Alarm enabled');
    await dismiss();
    await page.getByRole('button', { name: /^Edit Updated morning,/ }).click();
    await page.getByRole('button', { name: 'Delete alarm', exact: true }).click();
    await notice('Alarm deleted');
    await expect(page.getByRole('button', { name: /^Edit Updated morning,/ })).not.toBeVisible();
    await page.screenshot({ path: 'preview/snackbar-undo-dark.png' });
    await toast.getByRole('button', { name: 'Undo', exact: true }).click();
    await notice('Alarm restored');
    await dismiss();
    await expect(
      page.getByRole('switch', { name: 'Disable Updated morning', exact: true }),
    ).toBeVisible();
    // Advance the clock; the restored schedule must really fire through the preview engine.
    await page.clock.fastForward(120000);
    await expect(page.getByRole('button', { name: 'Dismiss alarm', exact: true })).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole('button', { name: 'Dismiss alarm', exact: true }).click();
    await notice('Alarm dismissed');
    await dismiss();
    await page.getByRole('button', { name: /^Edit Updated morning,/ }).click();
    await page.getByRole('button', { name: 'Delete alarm', exact: true }).click();
    await notice('Alarm deleted');
    await expect(toast).not.toBeVisible({ timeout: 10000 }); // No Undo after expiry.
    await page.reload();
    await expect(page.getByText('No alarms yet', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'QR & Barcodes', exact: true }).click();
    await page.getByRole('button', { name: 'Add code', exact: true }).first().click();
    const allow = page.getByRole('button', { name: 'Allow camera', exact: true });
    if (await allow.isVisible()) await allow.click();
    await expect(page.getByText('QR detected', { exact: true })).toBeVisible({ timeout: 30000 });
    await page.getByRole('textbox').fill('Bathroom');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await notice('Code saved');
    await dismiss();
    await page.getByRole('button', { name: 'Options for Bathroom', exact: true }).click();
    await page.getByRole('menuitem', { name: /Rename/ }).click();
    await page.getByRole('textbox').last().fill('Sink');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await notice('Code renamed');
    await dismiss();
    await page.getByRole('button', { name: 'Options for Sink', exact: true }).click();
    await page.getByRole('menuitem', { name: /Delete/ }).click();
    await notice('Code deleted');
    await toast.getByRole('button', { name: 'Undo', exact: true }).click();
    await notice('Code restored');
    await dismiss();
    await expect(page.getByText('Sink', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Sink', { exact: true })).toBeVisible();
    // Light mode uses its own surface and text colors on the same global host.
    await page.goto(`http://127.0.0.1:${port}`);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByText('Light', { exact: true }).click();
    await page.getByRole('button', { name: 'Go back', exact: true }).click();
    await createAlarm();
    await page.screenshot({ path: 'preview/snackbar-created-light.png' });
    await expect(toast).toHaveCSS('background-color', 'rgb(223, 232, 221)');
    expect(dialogs).toEqual([]);
    expect(errors).toEqual([]);
    console.log(
      'PASS: themed snackbars, creation/update/toggle/delete, auto-dismiss, alarm Undo with real schedule firing, expiry persistence, QR save/rename/delete/Undo, and no blocking success dialogs.',
    );
  } catch (error) {
    if (page) {
      console.error(await page.locator('body').innerText());
      await page.screenshot({ path: 'preview/snackbar-qa-error.png' });
    }
    throw error;
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
