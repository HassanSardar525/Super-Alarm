const { withGradleProperties } = require('expo/config-plugins');

module.exports = (config) =>
  withGradleProperties(config, (result) => {
    const compactProperties = {
      reactNativeArchitectures: 'arm64-v8a',
      'android.enableMinifyInReleaseBuilds': 'true',
      'android.enableShrinkResourcesInReleaseBuilds': 'true',
    };
    for (const [key, value] of Object.entries(compactProperties)) {
      result.modResults = result.modResults.filter(
        (entry) => entry.type !== 'property' || entry.key !== key,
      );
      result.modResults.push({ type: 'property', key, value });
    }
    return result;
  });
