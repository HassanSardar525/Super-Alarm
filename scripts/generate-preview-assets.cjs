const fs = require('node:fs');
const path = require('node:path');
const sampleRate = 22050,
  seconds = 3,
  samples = sampleRate * seconds;
const buffer = Buffer.alloc(44 + samples * 2);
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + samples * 2, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(1, 22);
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(sampleRate * 2, 28);
buffer.writeUInt16LE(2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i++) {
  const t = i / sampleRate,
    beat = t % 0.75,
    envelope = Math.max(0, 1 - beat / 0.55) * Math.min(1, beat / 0.015);
  const frequency = Math.floor(t / 0.75) % 2 ? 880 : 659.25;
  buffer.writeInt16LE(
    Math.round(Math.sin(2 * Math.PI * frequency * t) * envelope * 10500),
    44 + i * 2,
  );
}
fs.writeFileSync(path.join(__dirname, '../assets/preview-alarm.wav'), buffer);
