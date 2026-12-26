import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACHIEVEMENTS, COSMETICS } from '../../game/AchievementDefinitions';
import {
  achievementStorage,
  emptyAchievementRecord,
  evaluateAchievements,
  lightningFastRound,
  newAchievementRun,
  recordCorrectRound,
  recordLifeLoss,
  recordRewardedContinue,
  recordWrongTap,
  type AchievementRun,
} from '../AchievementService';
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(null),
}));

describe('achievement definitions and evaluation', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    jest.clearAllMocks();
    (AsyncStorage.getItem as jest.Mock).mockImplementation(
      async (key: string) => store.get(key) ?? null,
    );
    (AsyncStorage.setItem as jest.Mock).mockImplementation(
      async (key: string, value: string) => {
        store.set(key, value);
      },
    );
  });
  it('defines the 24 stable achievements and a 490 point maximum', () => {
    expect(ACHIEVEMENTS).toHaveLength(24);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(24);
    expect(ACHIEVEMENTS.reduce((total, a) => total + a.points, 0)).toBe(490);
    expect(new Set(ACHIEVEMENTS.map((a) => a.category))).toEqual(
      new Set([
        'Progression',
        'Precision',
        'Combo & Score',
        'Resilience',
        'Dedication',
      ]),
    );
  });
  it('unlocks run level achievements from Run Level and awards their points once', () => {
    const record = emptyAchievementRecord('p1');
    const run = { ...newAchievementRun(), runLevel: 10 };
    const first = evaluateAchievements(record, run);
    expect(first.achievements.map((a) => a.id)).toEqual([
      'first_rush',
      'rising_star',
      'survivor',
    ]);
    expect(first.pointsEarned).toBe(50);
    const second = evaluateAchievements(first.record, run);
    expect(second.achievements).toEqual([]);
    expect(second.record.points).toBe(50);
  });
  it('can earn every defined achievement with the exact run and lifetime thresholds', () => {
    const base = emptyAchievementRecord('all');
    const survivor = evaluateAchievements(base, {
      ...newAchievementRun(),
      runLevel: 10,
    });
    const record = {
      ...survivor.record,
      gamesStarted: 50,
      uniqueDates: ['1', '2', '3', '4', '5', '6', '7'],
      highestCombo: 20,
    };
    const run = {
      ...newAchievementRun(),
      runLevel: 40,
      score: 2500,
      correctStreak: 50,
      noMistakes: 20,
      fastRounds: 10,
      usedContinue: true,
      continueLevel: 1,
      roundsAfterContinue: 5,
      unbroken: 15,
    };
    const rest = evaluateAchievements(record, run);
    expect(rest.record.unlockedIds).toHaveLength(24);
    expect(rest.record.points).toBe(490);
    expect(rest.record.unlockedCosmetics).toEqual(COSMETICS.map((c) => c.id));
  });
  it('tracks current run score, continued rounds and fast rounds', () => {
    const record = emptyAchievementRecord('p1');
    const run = {
      ...newAchievementRun(),
      score: 2500,
      fastRounds: 10,
      usedContinue: true,
      continueLevel: 5,
      runLevel: 10,
      roundsAfterContinue: 5,
    };
    const ids = evaluateAchievements(record, run).achievements.map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'score_chaser',
        'score_hunter',
        'lightning_fast',
        'second_wind',
        'comeback_kid',
      ]),
    );
    expect(ids).not.toContain('survivor');
  });
  it('uses engine timer values and resets the right streaks on wrong taps and life loss', () => {
    expect(lightningFastRound(1000, 500)).toBe(true);
    expect(lightningFastRound(1000, 499)).toBe(false);
    let run: AchievementRun = {
      ...newAchievementRun(),
      usedContinue: true,
      continueLevel: 4,
    };
    run = recordCorrectRound(run, {
      score: 20,
      runLevel: 4,
      combo: 2,
      startingMs: 1000,
      remainingMs: 600,
    });
    expect(run).toMatchObject({
      correctStreak: 1,
      noMistakes: 1,
      unbroken: 1,
      fastRounds: 1,
      roundsAfterContinue: 1,
    });
    expect(recordWrongTap(run, false)).toMatchObject({
      correctStreak: 0,
      noMistakes: 0,
      unbroken: 1,
    });
    expect(recordWrongTap(run, true).unbroken).toBe(0);
    expect(recordLifeLoss(run)).toMatchObject({
      correctStreak: 0,
      unbroken: 0,
      noMistakes: 1,
    });
    expect(recordRewardedContinue(run, 4)).toMatchObject({
      usedContinue: true,
      continueLevel: 4,
      roundsAfterContinue: 0,
    });
  });
  it('unlocks cosmetics at point thresholds and does not unlock them twice', () => {
    const rec = { ...emptyAchievementRecord('p'), points: 30 };
    const batch = evaluateAchievements(rec, newAchievementRun());
    expect(batch.cosmetics.map((c) => c.id)).toEqual(['neon_grid']);
    expect(
      evaluateAchievements(batch.record, newAchievementRun()).cosmetics,
    ).toEqual([]);
    expect(COSMETICS.map((c) => c.points)).toEqual([
      30, 80, 150, 230, 330, 450,
    ]);
  });
  it('stores records independently for each player and tolerates corrupt records', async () => {
    await achievementStorage.save({
      ...emptyAchievementRecord('one'),
      points: 80,
    });
    await achievementStorage.save({
      ...emptyAchievementRecord('two'),
      points: 10,
    });
    expect((await achievementStorage.load('one')).points).toBe(80);
    expect((await achievementStorage.load('two')).points).toBe(10);
    await AsyncStorage.setItem('@color-rush/achievements-v1/broken', '{');
    expect((await achievementStorage.load('broken')).points).toBe(0);
  });
  it('reports a storage failure without throwing', async () => {
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
      new Error('disk full'),
    );
    expect(
      await achievementStorage.save(emptyAchievementRecord('failed')),
    ).toBe(false);
  });
});
