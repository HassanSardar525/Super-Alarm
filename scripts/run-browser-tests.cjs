const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const QR = require('qrcode');

const root = path.resolve('dist/web');

async function runSuite(name) {
  const child = spawn(process.execPath, ['scripts/' + name + '-qa.cjs', root], {
    stdio: 'inherit',
    env: { ...process.env, QA_URL: 'http://127.0.0.1:8090' },
  });
  const [code, signal] = await once(child, 'exit');
  if (code !== 0) throw new Error(name + ' failed with ' + (signal || code));
}

async function main() {
  if (!fs.existsSync(path.join(root, 'index.html')))
    throw new Error('Run npx expo export --platform web --output-dir dist/web first.');
  fs.mkdirSync('preview', { recursive: true });
  for (const tag of ['bathroom', 'kitchen', 'wrong']) {
    const file = path.join('preview', tag + '-qr.png');
    if (!fs.existsSync(file))
      await QR.toFile(file, 'super-alarm:physical-qr:' + tag + ':v1', { width: 700, margin: 4 });
  }
  for (const suite of ['customization', 'readiness', 'face-wash-settings', 'snackbar'])
    await runSuite(suite);

  const server = spawn(process.execPath, ['scripts/serve-web-preview.cjs', root], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', () => reject(new Error('Could not start preview on port 8090.')));
    });
    await runSuite('browser');
  } finally {
    server.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
