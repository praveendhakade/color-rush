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

if (isProduction && !process.env.ADMOB_REWARDED_ANDROID_ID) {
  throw new Error(
    'Set ADMOB_REWARDED_ANDROID_ID for production builds. Configure a real AdMob rewarded unit ID.',
  );
}

if (isProduction && !process.env.ADMOB_REWARDED_INTERSTITIAL_ANDROID_ID) {
  throw new Error(
    'Set ADMOB_REWARDED_INTERSTITIAL_ANDROID_ID for production builds. Configure a real AdMob rewarded interstitial unit ID.',
  );
}

if (isProduction && !process.env.ADMOB_NATIVE_ADVANCED_ANDROID_ID) {
  throw new Error(
    'Set ADMOB_NATIVE_ADVANCED_ANDROID_ID for production builds. Configure a real AdMob native advanced unit ID.',
  );
}

module.exports = {
  ...expo,
  platforms: ['android', 'web'],
  extra: {
    ...expo.extra,
    admob: {
      androidBannerUnitId: process.env.ADMOB_BANNER_ANDROID_ID || null,
      androidRewardedUnitId: process.env.ADMOB_REWARDED_ANDROID_ID || null,
      androidRewardedInterstitialUnitId:
        process.env.ADMOB_REWARDED_INTERSTITIAL_ANDROID_ID || null,
      androidNativeAdvancedUnitId:
        process.env.ADMOB_NATIVE_ADVANCED_ANDROID_ID || null,
    },
  },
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
