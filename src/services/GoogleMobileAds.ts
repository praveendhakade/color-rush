import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as GoogleMobileAdsModule from 'react-native-google-mobile-ads';

/** Expo Go does not contain the native Google Mobile Ads module. */
export const isGoogleMobileAdsAvailable =
  process.env.EXPO_PUBLIC_DISABLE_ADS !== '1' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export const GoogleMobileAds = isGoogleMobileAdsAvailable
  ? GoogleMobileAdsModule
  : null;
