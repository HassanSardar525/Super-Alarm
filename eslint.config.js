const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
module.exports = defineConfig([
  expo,
  {
    ignores: [
      '.expo/**',
      'stitch_qr_alarm_app_ui/**',
      'app-scaffold/**',
      'android/**',
      'ios/**',
      'dist/**',
      'preview/**',
    ],
  },
  {
    files: ['scripts/*.cjs'],
    languageOptions: {
      globals: {
        __dirname: 'readonly',
        Buffer: 'readonly',
        process: 'readonly',
        console: 'readonly',
      },
    },
  },
]);
