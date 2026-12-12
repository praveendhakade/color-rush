import { Linking, Platform } from 'react-native';

export const ANDROID_PACKAGE_ID = 'com.alphaprogaming24.colorrush';
export const PLAY_STORE_MARKET_URL = `market://details?id=${ANDROID_PACKAGE_ID}`;
export const PLAY_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_ID}`;

/** Open the Play listing through its HTTPS URL, which Android can route to Play. */
export const openPlayStoreListing = async (
  openURL = Linking.openURL,
  platform = Platform.OS,
): Promise<boolean> => {
  // Keep the platform argument for callers and tests; the HTTPS listing also
  // works on Android devices that do not expose a market:// handler.
  void platform;
  try {
    await openURL(PLAY_STORE_WEB_URL);
    return true;
  } catch {
    return false;
  }
};
