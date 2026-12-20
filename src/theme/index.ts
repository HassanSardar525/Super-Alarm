import type { Palette, SystemTones } from './colors';
import { mix, paletteTones, seeds } from './tones';
import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };
export const radius = { sm: 12, md: 16, lg: 28, full: 999 };
export const typography = { clock: 64, title: 30, body: 16, caption: 12 };
export function makeTheme(dark: boolean, palette: Palette = 'mint', system?: SystemTones | null) {
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  if (palette !== 'mint') {
    const { accent1, accent2, accent3, neutral1, neutral2 } =
      palette === 'system' && system
        ? system
        : paletteTones(seeds[palette === 'system' ? 'purple' : palette]);
    const [main, onMain, container, onContainer] = dark ? [4, 10, 9, 3] : [8, 0, 3, 11];
    const surface = neutral1[dark ? 11 : 2];
    const onSurface = neutral1[dark ? 3 : 11];
    const primary = accent1[main];
    return {
      ...base,
      roundness: 5,
      colors: {
        ...base.colors,
        primary,
        onPrimary: accent1[onMain],
        primaryContainer: accent1[container],
        onPrimaryContainer: accent1[onContainer],
        secondary: accent2[main],
        onSecondary: accent2[onMain],
        secondaryContainer: accent2[container],
        onSecondaryContainer: accent2[onContainer],
        tertiary: accent3[main],
        onTertiary: accent3[onMain],
        tertiaryContainer: accent3[container],
        onTertiaryContainer: accent3[onContainer],
        background: surface,
        onBackground: onSurface,
        surface,
        onSurface,
        surfaceVariant: neutral2[dark ? 9 : 3],
        onSurfaceVariant: neutral2[dark ? 4 : 9],
        outline: neutral2[dark ? 5 : 8],
        outlineVariant: neutral2[dark ? 9 : 4],
        inverseSurface: neutral1[dark ? 3 : 10],
        inverseOnSurface: neutral1[dark ? 11 : 2],
        inversePrimary: accent1[dark ? 8 : 4],
        elevation: {
          level0: 'transparent',
          level1: mix(surface, primary, 0.05),
          level2: mix(surface, primary, 0.08),
          level3: mix(surface, primary, 0.11),
          level4: mix(surface, primary, 0.12),
          level5: mix(surface, primary, 0.14),
        },
        surfaceDisabled: onSurface + '1f',
        onSurfaceDisabled: onSurface + '61',
      },
    };
  }
  return {
    ...base,
    roundness: 5,
    colors: {
      ...base.colors,
      primary: dark ? '#a3f2c3' : '#176b43',
      onPrimary: dark ? '#003920' : '#ffffff',
      primaryContainer: dark ? '#1f5136' : '#c0f5d5',
      onPrimaryContainer: dark ? '#a6f3c2' : '#003920',
      secondaryContainer: dark ? '#334b3f' : '#d7eadc',
      onSecondaryContainer: dark ? '#bfe8d0' : '#254b35',
      background: dark ? '#121316' : '#f6f8f5',
      surface: dark ? '#121316' : '#f6f8f5',
      surfaceVariant: dark ? '#282a2f' : '#e9eee8',
      onSurface: dark ? '#e2e2e6' : '#18221b',
      onSurfaceVariant: dark ? '#c4c7c5' : '#526057',
      outlineVariant: dark ? '#444746' : '#c4cfc6',
      elevation: {
        ...base.colors.elevation,
        level1: dark ? '#1a1b1f' : '#edf2eb',
        level2: dark ? '#1e1f24' : '#e6ede4',
        level3: dark ? '#282a2f' : '#dfe8dd',
      },
    },
  };
}
