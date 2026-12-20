export const PALETTES = {
  mint: 'Mint',
  system: 'Material You',
  purple: 'Purple',
  ocean: 'Ocean',
  rose: 'Rose',
  sunset: 'Sunset',
  monochrome: 'Monochrome',
} as const;

export type Palette = keyof typeof PALETTES;
export type SystemTones = {
  accent1: string[];
  accent2: string[];
  accent3: string[];
  neutral1: string[];
  neutral2: string[];
};
export function readPalette(value: unknown): Palette {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PALETTES, value)
    ? (value as Palette)
    : 'mint';
}
