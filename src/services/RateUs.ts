import { Linking, Platform } from 'react-native';

export const ANDROID_PACKAGE_ID = 'com.alphaprogaming24.colorrush';
export const PLAY_STORE_MARKET_URL = `market://details?id=${ANDROID_PACKAGE_ID}`;
export const PLAY_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_ID}`;

/** Try the Play Store app first, then its web listing. */
export const openPlayStoreListing = async (
  openURL = Linking.openURL,
  platform = Platform.OS,
): Promise<boolean> => {
  if (platform === 'android') {
    try {
      await openURL(PLAY_STORE_MARKET_URL);
      return true;
    } catch {
      // Fall back to the web listing when the Play Store handler is unavailable.
    }
  }
  try {
    await openURL(PLAY_STORE_WEB_URL);
    return true;
  } catch {
    return false;
  }
};
