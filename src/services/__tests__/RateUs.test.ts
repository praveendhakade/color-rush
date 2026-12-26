import {
  ANDROID_PACKAGE_ID,
  openPlayStoreListing,
  PLAY_STORE_WEB_URL,
} from '../RateUs';

describe('Rate Us listing link', () => {
  it('opens the HTTPS listing for the configured Android package', async () => {
    const openURL = jest.fn().mockResolvedValue(undefined);
    expect(ANDROID_PACKAGE_ID).toBe('com.alphaprogaming24.colorrush');
    expect(await openPlayStoreListing(openURL, 'android')).toEqual({
      status: 'opened',
    });
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_WEB_URL);
    expect(PLAY_STORE_WEB_URL).toContain(ANDROID_PACKAGE_ID);
  });

  it('reports failure when the listing cannot open', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();
    const failure = jest.fn().mockRejectedValue(new Error('cannot open'));
    expect(await openPlayStoreListing(failure, 'android')).toEqual({
      status: 'failed',
      reason: 'cannot open',
    });
    expect(failure).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      'Failed to open Google Play listing URL',
      expect.objectContaining({
        url: PLAY_STORE_WEB_URL,
        reason: 'cannot open',
      }),
    );
    errorSpy.mockRestore();
  });

  it('opens HTTPS on non-Android platforms', async () => {
    const iosOpenURL = jest.fn().mockResolvedValue(undefined);
    expect(await openPlayStoreListing(iosOpenURL, 'ios')).toEqual({
      status: 'opened',
    });
    expect(iosOpenURL).toHaveBeenCalledTimes(1);
    expect(iosOpenURL).toHaveBeenCalledWith(PLAY_STORE_WEB_URL);
  });
});
