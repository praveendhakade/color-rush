import { Platform } from 'react-native';
import {
  GoogleMobileAds,
  isGoogleMobileAdsAvailable,
} from '@/src/services/GoogleMobileAds';
import { productionRewardedInterstitialAdUnitId } from '@/src/services/AdMobConfig';
import { rewardedAdService } from '@/src/services/RewardedAdService';

export type RewardedInterstitialResult =
  | { status: 'rewarded'; transactionId: string }
  | { status: 'cancelled' | 'failed' | 'unavailable' };

const adUnitId = __DEV__
  ? 'ca-app-pub-3940256099942544/5354046379'
  : productionRewardedInterstitialAdUnitId;
const isSupported =
  isGoogleMobileAdsAvailable &&
  Boolean(adUnitId) &&
  (Platform.OS === 'android' || process.env.NODE_ENV === 'test');

type AdInstance = ReturnType<
  NonNullable<
    typeof GoogleMobileAds
  >['RewardedInterstitialAd']['createForAdRequest']
>;

class GoogleRewardedInterstitialService {
  private ad: AdInstance | null = null;
  private loadPromise: Promise<boolean> | null = null;
  private transactionSequence = 0;

  async prepare(): Promise<boolean> {
    if (!isSupported || !adUnitId || !GoogleMobileAds) return false;
    if (this.ad?.loaded) return true;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this.loadAd();
    try {
      return await this.loadPromise;
    } finally {
      this.loadPromise = null;
    }
  }

  async showAd(): Promise<RewardedInterstitialResult> {
    if (!(await this.prepare()) || !this.ad) return { status: 'unavailable' };

    const ad = this.ad;
    this.ad = null;
    return new Promise<RewardedInterstitialResult>((resolve) => {
      let earnedReward = false;
      let settled = false;
      const subscriptions: (() => void)[] = [];
      const finish = (result: RewardedInterstitialResult) => {
        if (settled) return;
        settled = true;
        subscriptions.forEach((unsubscribe) => unsubscribe());
        ad.destroy();
        resolve(result);
        void this.prepare();
      };

      subscriptions.push(
        ad.addAdEventListener(
          GoogleMobileAds!.RewardedAdEventType.EARNED_REWARD,
          () => {
            earnedReward = true;
          },
        ),
        ad.addAdEventListener(GoogleMobileAds!.AdEventType.CLOSED, () =>
          finish(
            earnedReward
              ? {
                  status: 'rewarded',
                  transactionId: `admob-level-${Date.now()}-${this.transactionSequence++}`,
                }
              : { status: 'cancelled' },
          ),
        ),
        ad.addAdEventListener(GoogleMobileAds!.AdEventType.ERROR, () =>
          finish({ status: 'failed' }),
        ),
      );

      void ad.show().catch(() => finish({ status: 'failed' }));
    });
  }

  private async loadAd(): Promise<boolean> {
    if (
      !isSupported ||
      !adUnitId ||
      !GoogleMobileAds ||
      !(await rewardedAdService.initializeAds())
    )
      return false;

    const googleMobileAds = GoogleMobileAds;
    if (!googleMobileAds) return false;
    const ad =
      googleMobileAds.RewardedInterstitialAd.createForAdRequest(adUnitId);
    this.ad = ad;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const subscriptions: (() => void)[] = [];
      const finish = (loaded: boolean) => {
        if (settled) return;
        settled = true;
        if (timeout) clearTimeout(timeout);
        subscriptions.forEach((unsubscribe) => unsubscribe());
        if (!loaded) {
          ad.destroy();
          if (this.ad === ad) this.ad = null;
        }
        resolve(loaded);
      };

      subscriptions.push(
        ad.addAdEventListener(googleMobileAds.RewardedAdEventType.LOADED, () =>
          finish(true),
        ),
        ad.addAdEventListener(googleMobileAds.AdEventType.ERROR, () =>
          finish(false),
        ),
      );
      timeout = setTimeout(() => finish(false), 20000);
      ad.load();
    });
  }
}

export const rewardedInterstitialService =
  new GoogleRewardedInterstitialService();
