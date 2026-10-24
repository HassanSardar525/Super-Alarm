const QRCode = require('qrcode');
const fs = require('node:fs');
const path = require('node:path');
const url = process.argv[2];
if (!url || !url.startsWith('exp://')) throw new Error('Supply the live Expo Go exp:// URL.');
const output = path.resolve(__dirname, '../preview');
fs.mkdirSync(output, { recursive: true });
Promise.all([
  QRCode.toFile(path.join(output, 'expo-go-qr.png'), url, {
    width: 700,
    margin: 4,
    errorCorrectionLevel: 'M',
  }),
  QRCode.toFile(path.join(output, 'bathroom-qr.png'), 'super-alarm:physical-qr:bathroom:v1', {
    width: 700,
    margin: 4,
  }),
  QRCode.toFile(path.join(output, 'kitchen-qr.png'), 'super-alarm:physical-qr:kitchen:v1', {
    width: 700,
    margin: 4,
  }),
  QRCode.toFile(path.join(output, 'wrong-qr.png'), 'super-alarm:physical-qr:unassigned:v1', {
    width: 700,
    margin: 4,
  }),
]).then(() => {
  fs.writeFileSync(path.join(output, 'expo-url.txt'), url + '\n');
  console.log('Expo preview and physical test QRs generated at ' + output);
});
