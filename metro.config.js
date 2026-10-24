const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');
const config = getDefaultConfig(__dirname);
const existing = config.resolver.blockList;
const generated = ['preview', 'dist', 'stitch_qr_alarm_app_ui', 'app-scaffold', 'public/qa'].map(
  (folder) => {
    const pattern = path
      .resolve(__dirname, folder)
      .split(/[\\/]/)
      .map((segment) => segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join(String.raw`[\\/]`);
    return new RegExp('^' + pattern + String.raw`(?:[\\/].*)?$`);
  },
);
config.resolver.blockList = [
  ...(existing ? (Array.isArray(existing) ? existing : [existing]) : []),
  ...generated,
];
// Required by Expo SQLite's web worker for local browser verification.
config.resolver.assetExts.push('wasm');
const enhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, ...args) => {
  const base = enhance ? enhance(middleware, ...args) : middleware;
  return (request, response, next) => {
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    return base(request, response, next);
  };
};
module.exports = config;
