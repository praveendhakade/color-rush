import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { TestIds } from 'react-native-google-mobile-ads';

const admobExtra = Constants.expoConfig?.extra?.admob as
  | {
      androidBannerUnitId?: string | null;
      androidRewardedUnitId?: string | null;
      androidRewardedInterstitialUnitId?: string | null;
    }
  | undefined;

export const productionBannerAdUnitId =
  admobExtra?.androidBannerUnitId ?? undefined;
export const productionRewardedAdUnitId =
  admobExtra?.androidRewardedUnitId ?? undefined;
export const productionRewardedInterstitialAdUnitId =
  admobExtra?.androidRewardedInterstitialUnitId ?? undefined;

/** Centralized unit IDs; production inventory is never served from test IDs. */
export const bannerAdUnitId = __DEV__
  ? TestIds.BANNER
  : Platform.OS === 'android'
    ? productionBannerAdUnitId
    : undefined;

