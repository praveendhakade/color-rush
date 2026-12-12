import {
  ANDROID_PACKAGE_ID,
  openPlayStoreListing,
  PLAY_STORE_WEB_URL,
} from '../RateUs';

describe('Rate Us listing link', () => {
  it('uses the configured Android package in both listing URLs', async () => {
    const openURL = jest.fn().mockResolvedValue(undefined);
    expect(ANDROID_PACKAGE_ID).toBe('com.alphaprogaming24.colorrush');
    expect(await openPlayStoreListing(openURL, 'android')).toBe(true);
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_WEB_URL);
    expect(PLAY_STORE_WEB_URL).toContain(ANDROID_PACKAGE_ID);
  });

  it('opens HTTPS and reports link failures', async () => {
    const openURL = jest.fn().mockResolvedValue(undefined);
    expect(await openPlayStoreListing(openURL, 'android')).toBe(true);
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_WEB_URL);

    const failure = jest.fn().mockRejectedValue(new Error('cannot open'));
    expect(await openPlayStoreListing(failure, 'android')).toBe(false);
    expect(failure).toHaveBeenCalledTimes(1);
  });

  it('opens the HTTPS listing on non-Android platforms', async () => {
    const openURL = jest.fn().mockResolvedValue(undefined);
    expect(await openPlayStoreListing(openURL, 'ios')).toBe(true);
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_WEB_URL);
  });
});
