import { act, cleanup, render, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { BannerAd } from '@/src/components/BannerAd';
import { adEntitlementService } from '@/src/services/AdEntitlementService';

const platformDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');
const mockBannerAd = jest.fn();

jest.mock('react-native-google-mobile-ads', () => {
  return {
    BannerAd: (props: { onAdFailedToLoad: () => void }) => {
      mockBannerAd(props);
      return null;
    },
    BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: 'ANCHORED_ADAPTIVE_BANNER' },
    TestIds: { BANNER: 'test-banner' },
  };
});

jest.mock('@/src/services/RewardedAdService', () => ({
  rewardedAdService: { initializeAds: jest.fn().mockResolvedValue(true) },
}));

describe('BannerAd', () => {
  beforeAll(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
  });

  afterAll(() => {
    if (platformDescriptor)
      Object.defineProperty(Platform, 'OS', platformDescriptor);
  });

  afterEach(() => {
    cleanup();
    act(() => adEntitlementService.updateFromPurchaseProvider(false));
    mockBannerAd.mockClear();
    const service = jest.requireMock('@/src/services/RewardedAdService') as {
      rewardedAdService: { initializeAds: jest.Mock };
    };
    service.rewardedAdService.initializeAds.mockReset().mockResolvedValue(true);
  });

  it('waits for SDK initialization, then removes its slot if the ad fails', async () => {
    const view = render(<BannerAd />);
    expect(mockBannerAd).not.toHaveBeenCalled();
    await waitFor(() => expect(mockBannerAd).toHaveBeenCalled());

    act(() => mockBannerAd.mock.lastCall?.[0].onAdFailedToLoad());

    expect(view.getByTestId('banner-slot').props.style).toContainEqual({
      height: 0,
    });
  });

  it('does not request a banner when Remove Ads is owned', () => {
    adEntitlementService.updateFromPurchaseProvider(true);

    const view = render(<BannerAd />);

    expect(view.queryByTestId('google-banner')).toBeNull();
  });

  it('does not mount a banner if consent or SDK initialization is unavailable', async () => {
    const service = jest.requireMock('@/src/services/RewardedAdService') as {
      rewardedAdService: { initializeAds: jest.Mock };
    };
    service.rewardedAdService.initializeAds.mockResolvedValue(false);

    const view = render(<BannerAd />);

    await waitFor(() =>
      expect(view.getByTestId('banner-slot').props.style).toContainEqual({
        height: 0,
      }),
    );
    expect(mockBannerAd).not.toHaveBeenCalled();
  });
});
