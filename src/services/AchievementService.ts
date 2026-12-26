import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ACHIEVEMENTS,
  COSMETICS,
  type AchievementDefinition,
} from '../game/AchievementDefinitions';

export interface AchievementRun {
  score: number;
  runLevel: number;
  correctStreak: number;
  noMistakes: number;
  unbroken: number;
  fastRounds: number;
  usedContinue: boolean;
  continueLevel: number | null;
  roundsAfterContinue: number;
}
export interface AchievementRecord {
  version: 1;
  playerId: string;
  gamesStarted: number;
  totalCompletedRounds: number;
  highestRunLevel: number;
  highestCombo: number;
  highestSingleRunScore: number;
  uniqueDates: string[];
  points: number;
  unlockedIds: string[];
  unlockedCosmetics: string[];
  equippedBackground: string;
  equippedAvatar: string;
}
export const newAchievementRun = (): AchievementRun => ({
  score: 0,
  runLevel: 1,
  correctStreak: 0,
  noMistakes: 0,
  unbroken: 0,
  fastRounds: 0,
  usedContinue: false,
  continueLevel: null,
  roundsAfterContinue: 0,
});
export const lightningFastRound = (startingMs: number, remainingMs: number) =>
  startingMs > 0 && remainingMs >= startingMs * 0.5;
export const recordCorrectRound = (
  run: AchievementRun,
  event: {
    score: number;
    runLevel: number;
    combo: number;
    startingMs: number;
    remainingMs: number;
  },
): AchievementRun => ({
  ...run,
  score: event.score,
  runLevel: event.runLevel,
  correctStreak: run.correctStreak + 1,
  noMistakes: run.noMistakes + 1,
  unbroken: run.unbroken + 1,
  fastRounds:
    run.fastRounds +
    (lightningFastRound(event.startingMs, event.remainingMs) ? 1 : 0),
  roundsAfterContinue: run.usedContinue
    ? run.roundsAfterContinue + 1
    : run.roundsAfterContinue,
});
export const recordWrongTap = (
  run: AchievementRun,
  lifeLost: boolean,
): AchievementRun => ({
  ...run,
  correctStreak: 0,
  noMistakes: 0,
  unbroken: lifeLost ? 0 : run.unbroken,
});
export const recordLifeLoss = (run: AchievementRun): AchievementRun => ({
  ...run,
  correctStreak: 0,
  unbroken: 0,
});
export const recordRewardedContinue = (
  run: AchievementRun,
  runLevel: number,
): AchievementRun => ({
  ...run,
  usedContinue: true,
  continueLevel: runLevel,
  roundsAfterContinue: 0,
});
export const emptyAchievementRecord = (
  playerId: string,
): AchievementRecord => ({
  version: 1,
  playerId,
  gamesStarted: 0,
  totalCompletedRounds: 0,
  highestRunLevel: 1,
  highestCombo: 0,
  highestSingleRunScore: 0,
  uniqueDates: [],
  points: 0,
  unlockedIds: [],
  unlockedCosmetics: [],
  equippedBackground: 'default',
  equippedAvatar: 'sunny',
});
const key = (id: string) => `@color-rush/achievements-v1/${id}`;
const safeRecord = (id: string, value: unknown): AchievementRecord => {
  const d = emptyAchievementRecord(id);
  if (!value || typeof value !== 'object') return d;
  const v = value as Partial<AchievementRecord>;
  return {
    ...d,
    ...v,
    version: 1,
    playerId: id,
    gamesStarted: n(v.gamesStarted),
    totalCompletedRounds: n(v.totalCompletedRounds),
    highestRunLevel: Math.max(1, n(v.highestRunLevel, 1)),
    highestCombo: n(v.highestCombo),
    highestSingleRunScore: n(v.highestSingleRunScore),
    uniqueDates: Array.isArray(v.uniqueDates)
      ? [...new Set(v.uniqueDates.filter((x) => typeof x === 'string'))]
      : [],
    points: n(v.points),
    unlockedIds: Array.isArray(v.unlockedIds)
      ? v.unlockedIds.filter((x) => ACHIEVEMENTS.some((a) => a.id === x))
      : [],
    unlockedCosmetics: Array.isArray(v.unlockedCosmetics)
      ? v.unlockedCosmetics.filter((x) => COSMETICS.some((c) => c.id === x))
      : [],
    equippedBackground:
      typeof v.equippedBackground === 'string'
        ? v.equippedBackground
        : 'default',
    equippedAvatar:
      typeof v.equippedAvatar === 'string' ? v.equippedAvatar : 'sunny',
  };
};
const n = (x: unknown, f = 0) =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : f;
export const progressFor = (
  a: AchievementDefinition,
  r: AchievementRecord,
  run: AchievementRun,
) => {
  const v: Record<string, number> = {
    first_rush: run.runLevel,
    rising_star: run.runLevel,
    color_pro: run.runLevel,
    high_voltage: run.runLevel,
    legendary_rush: run.runLevel,
    warm_up: run.correctStreak,
    sharp_eyes: run.correctStreak,
    flawless: run.correctStreak,
    no_mistakes: run.noMistakes,
    lightning_fast: run.fastRounds,
    combo_starter: r.highestCombo,
    combo_pro: r.highestCombo,
    combo_master: r.highestCombo,
    score_chaser: run.score,
    score_hunter: run.score,
    second_wind: run.roundsAfterContinue,
    comeback_kid: run.usedContinue
      ? Math.max(0, run.runLevel - (run.continueLevel ?? run.runLevel))
      : 0,
    survivor: run.usedContinue ? 0 : run.runLevel,
    unbroken: run.unbroken,
    first_game: r.gamesStarted,
    regular_player: r.gamesStarted,
    veteran: r.gamesStarted,
    daily_rush: r.uniqueDates.length,
    dedicated: r.uniqueDates.length,
  };
  return Math.min(a.target, v[a.id] ?? 0);
};
export interface UnlockBatch {
  record: AchievementRecord;
  achievements: AchievementDefinition[];
  cosmetics: (typeof COSMETICS)[number][];
  pointsEarned: number;
}
export const evaluateAchievements = (
  record: AchievementRecord,
  run: AchievementRun,
): UnlockBatch => {
  const achievements = ACHIEVEMENTS.filter(
    (a) =>
      !record.unlockedIds.includes(a.id) &&
      progressFor(a, record, run) >= a.target,
  );
  const pointsEarned = achievements.reduce((sum, a) => sum + a.points, 0);
  const points = record.points + pointsEarned;
  const newly = COSMETICS.filter(
    (c) => points >= c.points && !record.unlockedCosmetics.includes(c.id),
  );
  return {
    record: {
      ...record,
      points,
      unlockedIds: [...record.unlockedIds, ...achievements.map((a) => a.id)],
      unlockedCosmetics: [
        ...record.unlockedCosmetics,
        ...newly.map((c) => c.id),
      ],
    },
    achievements,
    cosmetics: newly,
    pointsEarned,
  };
};
const writes = new Map<string, Promise<unknown>>();
export const achievementStorage = {
  async load(playerId: string): Promise<AchievementRecord> {
    try {
      const raw = await AsyncStorage.getItem(key(playerId));
      if (!raw) return emptyAchievementRecord(playerId);
      try {
        return safeRecord(playerId, JSON.parse(raw));
      } catch {
        return emptyAchievementRecord(playerId);
      }
    } catch {
      return emptyAchievementRecord(playerId);
    }
  },
  async save(record: AchievementRecord): Promise<boolean> {
    const id = record.playerId;
    const previous = writes.get(id) ?? Promise.resolve();
    const current = previous
      .then(() => AsyncStorage.setItem(key(id), JSON.stringify(record)))
      .then(
        () => true,
        () => false,
      );
    writes.set(id, current);
    return current as Promise<boolean>;
  },
  async remove(playerId: string) {
    try {
      await AsyncStorage.removeItem(key(playerId));
    } catch {
      /* best effort */
    }
  },
};
export const localDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
