import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';
import {
  defaultReviewState,
  isReviewEligible,
  requestAutomaticReview,
  reviewStorage,
} from '../ReviewService';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn().mockResolvedValue(null),
}));

jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  requestReview: jest.fn().mockResolvedValue(undefined),
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;
const available = StoreReview.isAvailableAsync as jest.Mock;
const requestReview = StoreReview.requestReview as jest.Mock;
const now = new Date('2026-01-01T00:00:00.000Z');

const eligibleState = () => ({
  ...defaultReviewState(new Date('2025-12-01T00:00:00.000Z')),
  appSessionCount: 3,
  completedGamesCount: 5,
});

describe('automatic review eligibility and service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getItem.mockResolvedValue(null);
    setItem.mockResolvedValue(null);
    available.mockResolvedValue(true);
    requestReview.mockResolvedValue(undefined);
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
  });

  it('requires a genuine new personal best and all minimum thresholds', () => {
    const state = eligibleState();
    expect(isReviewEligible(state, false, now)).toBe(false);
    expect(
      isReviewEligible({ ...state, completedGamesCount: 4 }, true, now),
    ).toBe(false);
    expect(isReviewEligible({ ...state, appSessionCount: 2 }, true, now)).toBe(
      false,
    );
    expect(
      isReviewEligible(
        { ...state, firstLaunchAt: '2025-12-31T00:00:00.000Z' },
        true,
        now,
      ),
    ).toBe(false);
    expect(isReviewEligible(state, true, now)).toBe(true);
  });

  it('enforces the global cooldown, attempt limit, and in-flight lock', () => {
    const state = eligibleState();
    expect(
      isReviewEligible(
        { ...state, lastAutomaticRequestAt: '2025-11-01T00:00:00.000Z' },
        true,
        now,
      ),
    ).toBe(false);
    expect(
      isReviewEligible({ ...state, automaticRequestAttempts: 2 }, true, now),
    ).toBe(false);
    expect(
      isReviewEligible({ ...state, reviewRequestInProgress: true }, true, now),
    ).toBe(false);
  });

  it('persists a launch session and completed games independently of profiles', async () => {
    await reviewStorage.recordAppSession(now);
    await reviewStorage.recordCompletedGame(now);
    expect(setItem).toHaveBeenCalledWith(
      '@color-rush/review-v1',
      expect.stringContaining('"completedGamesCount":1'),
    );
  });

  it('invokes Play review when eligible and records an attempt without claiming submission', async () => {
    getItem.mockResolvedValue(JSON.stringify(eligibleState()));
    expect(await requestAutomaticReview(true, now)).toEqual({
      attempted: true,
      completed: true,
    });
    expect(requestReview).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith(
      '@color-rush/review-v1',
      expect.stringContaining('"automaticRequestAttempts":1'),
    );
  });

  it('handles an unavailable API, a rejected request, and unsupported platforms', async () => {
    getItem.mockResolvedValue(JSON.stringify(eligibleState()));
    available.mockResolvedValue(false);
    expect(await requestAutomaticReview(true, now)).toEqual({
      attempted: false,
      completed: false,
    });
    available.mockResolvedValue(true);
    requestReview.mockRejectedValue(new Error('native failure'));
    expect(await requestAutomaticReview(true, now)).toEqual({
      attempted: true,
      completed: false,
    });
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'ios',
    });
    expect(await requestAutomaticReview(true, now)).toEqual({
      attempted: false,
      completed: false,
    });
  });

  it('prevents concurrent API calls and clears a persisted interrupted lock on restart', async () => {
    getItem.mockResolvedValue(JSON.stringify(eligibleState()));
    let resolveAvailability!: (available: boolean) => void;
    available.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveAvailability = resolve;
      }),
    );

    const first = requestAutomaticReview(true, now);
    expect(await requestAutomaticReview(true, now)).toEqual({
      attempted: false,
      completed: false,
    });
    resolveAvailability(true);
    expect(await first).toEqual({ attempted: true, completed: true });
    expect(requestReview).toHaveBeenCalledTimes(1);

    getItem.mockResolvedValue(
      JSON.stringify({
        ...eligibleState(),
        reviewRequestInProgress: true,
        automaticRequestAttempts: 1,
      }),
    );
    expect((await reviewStorage.load(now)).reviewRequestInProgress).toBe(false);
  });
});
