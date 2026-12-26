const { withGradleProperties } = require('expo/config-plugins');

const PROPERTY = 'android.r8.optimizedResourceShrinking';

module.exports = function withOptimizedResourceShrinking(config) {
  return withGradleProperties(config, (config) => {
    const existing = config.modResults.find(
      (item) => item.type === 'property' && item.key === PROPERTY,
    );

    if (existing) {
      existing.value = 'true';
    } else {
      config.modResults.push({
        type: 'property',
        key: PROPERTY,
        value: 'true',
      });
    }

    return config;
  });
};
