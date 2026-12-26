import { Platform } from 'react-native';
import {
  GoogleMobileAds,
  isGoogleMobileAdsAvailable,
} from '@/src/services/GoogleMobileAds';
import { productionRewardedAdUnitId } from '@/src/services/AdMobConfig';

export type RewardedAdResult =
  | { status: 'rewarded'; transactionId: string }
  | { status: 'cancelled' | 'failed' | 'unavailable' };

export interface RewardedAdService {
  isAvailable(): Promise<boolean>;
  initializeAds(): Promise<boolean>;
  prepare(): Promise<boolean>;
  showRewardedAd(): Promise<RewardedAdResult>;
  isPrivacyOptionsRequired(): boolean;
  showPrivacyOptions(): Promise<void>;
}

const adUnitId = __DEV__
  ? 'ca-app-pub-3940256099942544/5224354917'
  : productionRewardedAdUnitId;
const isSupported =
  isGoogleMobileAdsAvailable &&
  Boolean(adUnitId) &&
  (Platform.OS === 'android' || process.env.NODE_ENV === 'test');

type AdInstance = ReturnType<
  NonNullable<typeof GoogleMobileAds>['RewardedAd']['createForAdRequest']
>;

class GoogleRewardedAdService implements RewardedAdService {
  private ad: AdInstance | null = null;
  private loadPromise: Promise<boolean> | null = null;
  private initialized = false;
  private initializing: Promise<boolean> | null = null;
  private transactionSequence = 0;
  private privacyOptionsRequired = false;

  async isAvailable(): Promise<boolean> {
    return isSupported;
  }

  async initializeAds(): Promise<boolean> {
    if (!isSupported) return false;
    return this.initialize();
  }

  isPrivacyOptionsRequired(): boolean {
    return this.privacyOptionsRequired;
  }

  async showPrivacyOptions(): Promise<void> {
    if (!GoogleMobileAds) return;
    const info = await GoogleMobileAds.AdsConsent.showPrivacyOptionsForm();
    this.privacyOptionsRequired =
      info.privacyOptionsRequirementStatus ===
      GoogleMobileAds.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
    this.ad?.destroy();
    this.ad = null;
    this.initialized = false;
  }

  async prepare(): Promise<boolean> {
    if (!isSupported) {
      if (__DEV__)
        console.warn('Rewarded ads are unavailable on this platform or build.');
      return false;
    }
    if (this.ad?.loaded) return true;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this.loadAd();
    try {
      return await this.loadPromise;
    } catch {
      return false;
    } finally {
      this.loadPromise = null;
    }
  }

  async showRewardedAd(): Promise<RewardedAdResult> {
    if (!(await this.prepare()) || !this.ad) return { status: 'unavailable' };

    const ad = this.ad;
    this.ad = null;
    return new Promise<RewardedAdResult>((resolve) => {
      let earnedReward = false;
      let settled = false;
      const subscriptions: (() => void)[] = [];
      const finish = (result: RewardedAdResult) => {
        if (settled) return;
        settled = true;
        subscriptions.forEach((unsubscribe) => unsubscribe());
        ad.destroy();
        resolve(result);
      };

      subscriptions.push(
        ad.addAdEventListener(
          GoogleMobileAds!.RewardedAdEventType.EARNED_REWARD,
          () => {
            earnedReward = true;
          },
        ),
        ad.addAdEventListener(GoogleMobileAds!.AdEventType.CLOSED, () => {
          finish(
            earnedReward
              ? {
                  status: 'rewarded',
                  transactionId: `admob-${Date.now()}-${this.transactionSequence++}`,
                }
              : { status: 'cancelled' },
          );
        }),
        ad.addAdEventListener(GoogleMobileAds!.AdEventType.ERROR, () => {
          finish({ status: 'failed' });
        }),
      );

      void ad.show().catch(() => finish({ status: 'failed' }));
    });
  }

  private async loadAd(): Promise<boolean> {
    if (!isSupported || !adUnitId) return false;
    if (!(await this.initialize())) return false;

    const ad = GoogleMobileAds!.RewardedAd.createForAdRequest(adUnitId);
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
        ad.addAdEventListener(GoogleMobileAds!.RewardedAdEventType.LOADED, () =>
          finish(true),
        ),
        ad.addAdEventListener(GoogleMobileAds!.AdEventType.ERROR, (error) => {
          if (__DEV__) console.warn('Rewarded ad request failed', error);
          finish(false);
        }),
      );
      timeout = setTimeout(() => {
        if (__DEV__) console.warn('Rewarded ad request timed out.');
        finish(false);
      }, 20000);
      ad.load();
    });
  }

  private async initialize(): Promise<boolean> {
    if (this.initialized) return true;
    if (this.initializing) return this.initializing;

    this.initializing = (async () => {
      try {
        if (!GoogleMobileAds) return false;
        const consentInfo =
          await GoogleMobileAds.AdsConsent.requestInfoUpdate();
        const updatedConsent =
          await GoogleMobileAds.AdsConsent.loadAndShowConsentFormIfRequired();
        this.privacyOptionsRequired =
          updatedConsent.privacyOptionsRequirementStatus ===
          GoogleMobileAds.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
        if (!consentInfo.canRequestAds && !updatedConsent.canRequestAds) {
          if (__DEV__)
            console.warn('Ad requests blocked by UMP consent state.');
          return false;
        }
        await GoogleMobileAds.MobileAds().initialize();
        this.initialized = true;
        return true;
      } catch (error) {
        if (__DEV__) console.error('Ad SDK initialization failed', error);
        return false;
      }
    })();

    try {
      return await this.initializing;
    } finally {
      this.initializing = null;
    }
  }
}

export const rewardedAdService: RewardedAdService =
  new GoogleRewardedAdService();
