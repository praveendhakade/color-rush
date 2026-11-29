import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';

const REVIEW_STORAGE_KEY = '@color-rush/review-v1';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Product safeguards, independent of Google Play's own review quota. */
export const REVIEW_CONFIG = {
  minimumCompletedGames: 5,
  minimumAppSessions: 3,
  minimumDaysBetweenRequests: 90,
  minimumDaysAfterFirstLaunch: 2,
  maximumAutomaticRequests: 2,
} as const;

export interface ReviewState {
  firstLaunchAt: string;
  appSessionCount: number;
  completedGamesCount: number;
  automaticRequestAttempts: number;
  lastAutomaticRequestAt?: string;
  lastEligibleHighScoreAt?: string;
  reviewRequestInProgress: boolean;
}

export interface ReviewServiceResult {
  /** Whether the native review API was invoked. */
  attempted: boolean;
  /** Whether the API call resolved; this does not mean a review was submitted. */
  completed: boolean;
}

export const defaultReviewState = (now = new Date()): ReviewState => ({
  firstLaunchAt: now.toISOString(),
  appSessionCount: 0,
  completedGamesCount: 0,
  automaticRequestAttempts: 0,
  reviewRequestInProgress: false,
});

export const isReviewEligible = (
  state: ReviewState,
  isNewPersonalBest: boolean,
  now = new Date(),
): boolean => {
  if (!isNewPersonalBest || state.reviewRequestInProgress) return false;
  if (state.completedGamesCount < REVIEW_CONFIG.minimumCompletedGames)
    return false;
  if (state.appSessionCount < REVIEW_CONFIG.minimumAppSessions) return false;
  if (state.automaticRequestAttempts >= REVIEW_CONFIG.maximumAutomaticRequests)
    return false;

  const firstLaunch = Date.parse(state.firstLaunchAt);
  if (!Number.isFinite(firstLaunch)) return false;
  if (
    now.getTime() - firstLaunch <
    REVIEW_CONFIG.minimumDaysAfterFirstLaunch * DAY_MS
  )
    return false;

  if (state.lastAutomaticRequestAt) {
    const lastRequest = Date.parse(state.lastAutomaticRequestAt);
    if (!Number.isFinite(lastRequest)) return false;
    if (
      now.getTime() - lastRequest <
      REVIEW_CONFIG.minimumDaysBetweenRequests * DAY_MS
    )
      return false;
  }
  return true;
};

let requestInFlight = false;

export const reviewStorage = {
  async load(now = new Date()): Promise<ReviewState> {
    try {
      const serialized = await AsyncStorage.getItem(REVIEW_STORAGE_KEY);
      if (!serialized) return defaultReviewState(now);
      const value = JSON.parse(serialized) as Partial<ReviewState>;
      return {
        ...defaultReviewState(now),
        ...value,
        firstLaunchAt:
          typeof value.firstLaunchAt === 'string'
            ? value.firstLaunchAt
            : now.toISOString(),
        appSessionCount: count(value.appSessionCount),
        completedGamesCount: count(value.completedGamesCount),
        automaticRequestAttempts: count(value.automaticRequestAttempts),
        // A process restart clears an interrupted request lock.
        reviewRequestInProgress: false,
      };
    } catch {
      return defaultReviewState(now);
    }
  },

  async save(state: ReviewState): Promise<void> {
    try {
      await AsyncStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Eligibility storage must never block gameplay.
    }
  },

  async recordAppSession(now = new Date()): Promise<void> {
    const state = await this.load(now);
    state.appSessionCount += 1;
    await this.save(state);
  },

  async recordCompletedGame(now = new Date()): Promise<void> {
    const state = await this.load(now);
    state.completedGamesCount += 1;
    await this.save(state);
  },
};

const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;

/** Attempts the native Play review flow. Google does not expose submission status. */
export const requestAutomaticReview = async (
  isNewPersonalBest: boolean,
  now = new Date(),
): Promise<ReviewServiceResult> => {
  if (requestInFlight) return { attempted: false, completed: false };
  requestInFlight = true;
  try {
    if (Platform.OS !== 'android')
      return { attempted: false, completed: false };
    const state = await reviewStorage.load(now);
    if (!isReviewEligible(state, isNewPersonalBest, now))
      return { attempted: false, completed: false };

    state.reviewRequestInProgress = true;
    state.automaticRequestAttempts += 1;
    state.lastAutomaticRequestAt = now.toISOString();
    state.lastEligibleHighScoreAt = now.toISOString();
    await reviewStorage.save(state);

    try {
      if (!(await StoreReview.isAvailableAsync()))
        return { attempted: false, completed: false };
      await StoreReview.requestReview();
      return { attempted: true, completed: true };
    } catch {
      return { attempted: true, completed: false };
    } finally {
      state.reviewRequestInProgress = false;
      await reviewStorage.save(state);
    }
  } catch {
    return { attempted: false, completed: false };
  } finally {
    requestInFlight = false;
  }
};
