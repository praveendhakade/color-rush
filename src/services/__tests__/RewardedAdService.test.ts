jest.mock('react-native-google-mobile-ads', () => {
  const listeners = new Map<string, Set<(payload?: unknown) => void>>();
  let scenario: 'rewarded' | 'cancelled' | 'load-failed' = 'rewarded';
  const emit = (event: string, payload?: unknown) => {
    listeners.get(event)?.forEach((listener) => listener(payload));
  };

  class MockRewardedAd {
    loaded = false;
    destroyed = false;

    addAdEventListener(event: string, listener: (payload?: unknown) => void) {
      const eventListeners = listeners.get(event) ?? new Set();
      eventListeners.add(listener);
      listeners.set(event, eventListeners);
      return () => eventListeners.delete(listener);
    }

    load() {
      if (scenario === 'load-failed') emit('error');
      else {
        this.loaded = true;
        emit('rewarded_loaded');
      }
    }

    async show() {
      if (scenario === 'rewarded') {
        emit('rewarded_earned_reward', { amount: 1, type: 'life' });
        emit('rewarded_earned_reward', { amount: 1, type: 'life' });
      }
      emit('closed');
    }

    destroy() {
      this.destroyed = true;
      listeners.clear();
    }
  }

  return {
    __setScenario: (next: typeof scenario) => {
      scenario = next;
    },
    AdEventType: { CLOSED: 'closed', ERROR: 'error' },
    AdsConsent: {
      requestInfoUpdate: jest.fn().mockResolvedValue({
        canRequestAds: true,
        privacyOptionsRequirementStatus: 'NOT_REQUIRED',
      }),
      loadAndShowConsentFormIfRequired: jest.fn().mockResolvedValue({
        canRequestAds: true,
        privacyOptionsRequirementStatus: 'NOT_REQUIRED',
      }),
      showPrivacyOptionsForm: jest.fn().mockResolvedValue({
        canRequestAds: true,
        privacyOptionsRequirementStatus: 'NOT_REQUIRED',
      }),
    },
    MobileAds: () => ({ initialize: jest.fn().mockResolvedValue([]) }),
    RewardedAd: {
      createForAdRequest: jest.fn(() => new MockRewardedAd()),
    },
    RewardedAdEventType: {
      EARNED_REWARD: 'rewarded_earned_reward',
      LOADED: 'rewarded_loaded',
    },
    AdsConsentPrivacyOptionsRequirementStatus: {
      REQUIRED: 'REQUIRED',
      NOT_REQUIRED: 'NOT_REQUIRED',
      UNKNOWN: 'UNKNOWN',
    },
    TestIds: { REWARDED: 'google-test-rewarded-id' },
  };
});

const setScenario = (
  jest.requireMock('react-native-google-mobile-ads') as {
    __setScenario: (scenario: 'rewarded' | 'cancelled' | 'load-failed') => void;
  }
).__setScenario;
const { Platform } = require('react-native') as typeof import('react-native');
Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
const { rewardedAdService } =
  require('../RewardedAdService') as typeof import('../RewardedAdService');

describe('RewardedAdService', () => {
  beforeEach(() => setScenario('rewarded'));

  it('grants a reward only after the SDK reward callback and ad close', async () => {
    const result = await rewardedAdService.showRewardedAd();
    expect(result.status).toBe('rewarded');
    if (result.status === 'rewarded')
      expect(result.transactionId).toMatch(/^admob-/);
  });

  it('does not grant a reward when the ad closes without the reward callback', async () => {
    setScenario('cancelled');
    await expect(rewardedAdService.showRewardedAd()).resolves.toEqual({
      status: 'cancelled',
    });
  });

  it('reports an unavailable ad when loading fails', async () => {
    setScenario('load-failed');
    await expect(rewardedAdService.showRewardedAd()).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
