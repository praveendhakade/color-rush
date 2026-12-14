import { Platform } from 'react-native';
import { TestIds } from 'react-native-google-mobile-ads';

const productionBannerId = process.env.ADMOB_BANNER_ANDROID_ID;

/** Centralized unit IDs; production inventory is never served from test IDs. */
export const bannerAdUnitId = __DEV__
  ? TestIds.BANNER
  : Platform.OS === 'android'
    ? productionBannerId
    : undefined;

