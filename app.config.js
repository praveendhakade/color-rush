const { expo } = require('./app.json');

const testAndroidAppId = 'ca-app-pub-3940256099942544~3347511713';
const isProduction =
  process.env.APP_ENV === 'production' ||
  process.env.EAS_BUILD_PROFILE === 'production';
const androidAppId = process.env.ADMOB_ANDROID_APP_ID || testAndroidAppId;

if (isProduction && !process.env.ADMOB_ANDROID_APP_ID) {
  throw new Error(
    'Set ADMOB_ANDROID_APP_ID for production builds. The Google test app ID is development-only.',
  );
}

if (isProduction && !process.env.ADMOB_BANNER_ANDROID_ID) {
  throw new Error(
    'Set ADMOB_BANNER_ANDROID_ID for production builds. Configure a real AdMob banner unit ID.',
  );
}

module.exports = {
  ...expo,
  platforms: ['android', 'web'],
  plugins: [
    ...expo.plugins,
    [
      'react-native-google-mobile-ads',
      {
        androidAppId,
        delayAppMeasurementInit: true,
      },
    ],
  ],
};
