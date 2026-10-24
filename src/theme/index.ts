import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };
export const radius = { sm: 12, md: 16, lg: 28, full: 999 };
export const typography = { clock: 64, title: 30, body: 16, caption: 12 };
export function makeTheme(dark: boolean) {
  const base = dark ? MD3DarkTheme : MD3LightTheme;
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
