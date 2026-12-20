import type { SystemTones } from './colors';

export const seeds = {
  purple: '#7050a0',
  ocean: '#146888',
  rose: '#9a4165',
  sunset: '#a34712',
  monochrome: '#606060',
};
export function mix(a: string, b: string, weight: number) {
  const channels = [1, 3, 5].map((i) => {
    const left = parseInt(a.slice(i, i + 2), 16);
    const right = parseInt(b.slice(i, i + 2), 16);
    return Math.round(left * (1 - weight) + right * weight)
      .toString(16)
      .padStart(2, '0');
  });
  return '#' + channels.join('');
}

// Android resource suffixes, from lightest to darkest.
const toneSteps = [0, 10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
export function paletteTones(seed: string): SystemTones {
  const ramp = (color: string) =>
    toneSteps.map((step) =>
      step <= 600 ? mix('#ffffff', color, step / 600) : mix(color, '#000000', (step - 600) / 400),
    );
  return {
    accent1: ramp(seed),
    accent2: ramp(mix(seed, '#606060', 0.55)),
    accent3: ramp(mix(seed, '#837686', 0.4)),
    neutral1: ramp(mix(seed, '#606060', 0.68)),
    neutral2: ramp(mix(seed, '#606060', 0.55)),
  };
}
