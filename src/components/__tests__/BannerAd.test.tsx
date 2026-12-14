import { act, render } from '@testing-library/react-native';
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

describe('BannerAd', () => {
  beforeAll(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  });

  afterAll(() => {
    if (platformDescriptor)
      Object.defineProperty(Platform, 'OS', platformDescriptor);
  });

  afterEach(() => {
    act(() => adEntitlementService.updateFromPurchaseProvider(false));
  });

  it('removes its reserved slot when the ad request fails', () => {
    const view = render(<BannerAd />);
    expect(mockBannerAd).toHaveBeenCalled();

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
});
