const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const adsDisabled = process.env.EXPO_PUBLIC_DISABLE_ADS === '1';
const adsMockPath = path.resolve(
  __dirname,
  'src/services/GoogleMobileAds.mock.ts',
);

if (adsDisabled) {
  const resolveRequest = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (moduleName === 'react-native-google-mobile-ads') {
      return { filePath: adsMockPath, type: 'sourceFile' };
    }
    return resolveRequest
      ? resolveRequest(context, moduleName, platform)
      : context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
