import { Linking, Platform } from 'react-native';

export const ANDROID_PACKAGE_ID = 'com.alphaprogaming24.colorrush';
export const PLAY_STORE_MARKET_URL = `market://details?id=${ANDROID_PACKAGE_ID}`;
export const PLAY_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_ID}`;

export type PlayStoreListingResult =
  { status: 'opened' } | { status: 'failed'; reason: string };

/** Open the Play listing with the HTTPS URL supported by the installed device. */
export const openPlayStoreListing = async (
  openURL = (url: string) => Linking.openURL(url),
  _platform = Platform.OS,
): Promise<PlayStoreListingResult> => {
  try {
    if (__DEV__)
      console.info('Opening Google Play listing', PLAY_STORE_WEB_URL);
    await openURL(PLAY_STORE_WEB_URL);
    if (__DEV__) console.info('Google Play listing intent completed');
    return { status: 'opened' };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if (__DEV__) {
      console.error('Failed to open Google Play listing URL', {
        url: PLAY_STORE_WEB_URL,
        reason,
      });
    }
    return { status: 'failed', reason };
  }
};
