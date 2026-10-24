const { withAndroidManifest } = require('expo/config-plugins');
module.exports = config => withAndroidManifest(config, result => {
  const manifest = result.modResults.manifest;
  const permission = (name, extra = {}) => ({ $: { 'android:name': `android.permission.${name}`, ...extra } });
  const required = [permission('USE_EXACT_ALARM'), permission('SCHEDULE_EXACT_ALARM', { 'android:maxSdkVersion': '32' }), permission('USE_FULL_SCREEN_INTENT'), permission('POST_NOTIFICATIONS'), permission('VIBRATE'), permission('WAKE_LOCK'), permission('RECEIVE_BOOT_COMPLETED'), permission('FOREGROUND_SERVICE'), permission('FOREGROUND_SERVICE_MEDIA_PLAYBACK')];
  manifest['uses-permission'] ??= [];
  for (const item of required) if (!manifest['uses-permission'].some(existing => existing.$['android:name'] === item.$['android:name'])) manifest['uses-permission'].push(item);
  const activity = manifest.application[0].activity.find(a => a.$['android:name'] === '.MainActivity');
  if (activity) { activity.$['android:showWhenLocked'] = 'true'; activity.$['android:turnScreenOn'] = 'true'; }
  return result;
});
