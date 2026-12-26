import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLOR_IDS, type DifficultyMode, type GameState } from '../game/types';

const STORAGE_KEY = '@color-rush/profiles-v2';
const LEGACY_STORAGE_KEY = '@color-rush/preferences-v1';
const SESSION_STORAGE_KEY = '@color-rush/unfinished-session-v2';
const LEGACY_SESSION_STORAGE_KEY = '@color-rush/unfinished-session-v1';
export const SAVED_SESSION_VERSION = 3;
export const MAX_PLAYER_NAME_LENGTH = 20;

export interface PlayerStatistics {
  gamesPlayed: number;
  bestScore: number;
  highestLevel: number;
  highestCombo: number;
  totalCorrect: number;
  totalWrong: number;
}

export interface PlayerProfile {
  id: string;
  name: string;
  avatarId: string;
  createdAt: string;
  lastPlayedAt: string;
  statistics: PlayerStatistics;
  accountId?: string;
  syncEnabled?: boolean;
}

export interface ScoreRecord {
  id: string;
  playerId: string;
  score: number;
  level: number;
  combo: number;
  difficulty: DifficultyMode;
  playedAt: string;
}

export interface StoredGameData {
  bestScore: number;
  gamesPlayed: number;
  highestCombo: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  difficultyMode: DifficultyMode;
  schemaVersion: 2;
  profiles: PlayerProfile[];
  activeProfileId: string | null;
  scoreRecords: ScoreRecord[];
}

export interface SavedGameSession {
  version: typeof SAVED_SESSION_VERSION;
  sessionId: string;
  playerId: string;
  difficultyMode: DifficultyMode;
  state: GameState;
  correct: number;
  wrong: number;
  achievementRun?: import('./AchievementService').AchievementRun;
  runUnlockedIds?: string[];
  runCosmeticIds?: string[];
}

const validSession = (value: unknown): value is SavedGameSession => {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<SavedGameSession>;
  const state = session.state;
  return (
    session.version === SAVED_SESSION_VERSION &&
    typeof session.sessionId === 'string' &&
    typeof session.playerId === 'string' &&
    validMode(session.difficultyMode) &&
    typeof session.correct === 'number' &&
    typeof session.wrong === 'number' &&
    (session.achievementRun === undefined ||
      (typeof session.achievementRun === 'object' &&
        session.achievementRun !== null)) &&
    !!state &&
    typeof state === 'object' &&
    ['playing', 'paused', 'reviveOffer'].includes(state.status) &&
    Number.isFinite(state.score) &&
    Number.isFinite(state.runLevel) &&
    Number.isFinite(state.timerDifficultyLevel) &&
    Number.isFinite(state.timerDifficultyScore) &&
    Number.isFinite(state.timeRemaining) &&
    Number.isFinite(state.lives) &&
    Number.isFinite(state.combo) &&
    Number.isFinite(state.highestCombo) &&
    (state.targetColor === null || COLOR_IDS.includes(state.targetColor)) &&
    Array.isArray(state.tiles) &&
    state.tiles.length > 0 &&
    state.tiles.every(
      (tile) =>
        !!tile && typeof tile.id === 'string' && COLOR_IDS.includes(tile.color),
    )
  );
};

const migrateLegacySession = (value: unknown): SavedGameSession | null => {
  if (!value || typeof value !== 'object') return null;
  const legacy = value as Record<string, unknown>;
  const legacyState = legacy.state;
  if (
    (legacy.version !== 1 && legacy.version !== 2) ||
    typeof legacyState !== 'object' ||
    legacyState === null
  )
    return null;

  const state = legacyState as Record<string, unknown>;
  const score = asCount(state.score);
  if (legacy.version === 2) {
    const migrated = {
      ...legacy,
      version: SAVED_SESSION_VERSION,
      achievementRun: undefined,
    };
    delete (migrated as Record<string, unknown>).achievementRun;
    return validSession(migrated) ? (migrated as SavedGameSession) : null;
  }
  const oldLevel = Math.max(1, asCount(state.level, 1));
  const scoreBasedRunLevel = Math.floor(score / 500) + 1;
  const restoredState = { ...state };
  delete restoredState.level;
  const migrated = {
    ...legacy,
    version: SAVED_SESSION_VERSION,
    state: {
      ...restoredState,
      runLevel: Math.max(oldLevel, scoreBasedRunLevel),
      timerDifficultyLevel: oldLevel,
      timerDifficultyScore: oldLevel >= scoreBasedRunLevel ? score : 0,
    },
  };
  return validSession(migrated) ? (migrated as SavedGameSession) : null;
};

export const gameSessionStorage = {
  async load(): Promise<SavedGameSession | null> {
    try {
      const serialized = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
      if (serialized) {
        try {
          const value: unknown = JSON.parse(serialized);
          if (validSession(value)) return value;
        } catch {
          /* Try to restore a valid v1 session below. */
        }
        try {
          await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          /* The valid legacy session can still be migrated. */
        }
      }
      const legacySerialized = await AsyncStorage.getItem(
        LEGACY_SESSION_STORAGE_KEY,
      );
      if (!legacySerialized) return null;
      const migrated = migrateLegacySession(JSON.parse(legacySerialized));
      if (!migrated) {
        await AsyncStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
        return null;
      }
      try {
        await AsyncStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify(migrated),
        );
        await AsyncStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      } catch {
        /* Keep the valid legacy record for another migration attempt. */
      }
      return migrated;
    } catch {
      return null;
    }
  },
  async save(session: SavedGameSession): Promise<boolean> {
    try {
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      return true;
    } catch {
      return false;
    }
  },
  async clear(): Promise<void> {
    try {
      await Promise.allSettled([
        AsyncStorage.removeItem(SESSION_STORAGE_KEY),
        AsyncStorage.removeItem(LEGACY_SESSION_STORAGE_KEY),
      ]);
    } catch {
      /* Storage is best effort. */
    }
  },
};

type LegacyGameData = Partial<
  Pick<
    StoredGameData,
    | 'bestScore'
    | 'gamesPlayed'
    | 'highestCombo'
    | 'soundEnabled'
    | 'hapticsEnabled'
    | 'difficultyMode'
  >
> & { highestLevel?: number };

const emptyStats = (): PlayerStatistics => ({
  gamesPlayed: 0,
  bestScore: 0,
  highestLevel: 1,
  highestCombo: 0,
  totalCorrect: 0,
  totalWrong: 0,
});

export const DEFAULT_STORED_DATA: StoredGameData = {
  bestScore: 0,
  gamesPlayed: 0,
  highestCombo: 0,
  soundEnabled: true,
  hapticsEnabled: true,
  difficultyMode: 'medium',
  schemaVersion: 2,
  profiles: [],
  activeProfileId: null,
  scoreRecords: [],
};

const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const validMode = (value: unknown): value is DifficultyMode =>
  value === 'easy' || value === 'medium' || value === 'hard';

const asCount = (value: unknown, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;

const makeProfile = (name: string, avatarId = 'sunny'): PlayerProfile => {
  const now = new Date().toISOString();
  return {
    id: newId('player'),
    name,
    avatarId,
    createdAt: now,
    lastPlayedAt: now,
    statistics: emptyStats(),
  };
};

const parseLegacy = (serialized: string): LegacyGameData | null => {
  try {
    const value: unknown = JSON.parse(serialized);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return null;
    return value as LegacyGameData;
  } catch {
    return null;
  }
};

const migrateLegacy = (legacy: LegacyGameData): StoredGameData => {
  const bestScore = asCount(legacy.bestScore);
  const gamesPlayed = asCount(legacy.gamesPlayed);
  const highestCombo = asCount(legacy.highestCombo);
  const profile = makeProfile('Player 1');
  profile.statistics = {
    ...emptyStats(),
    bestScore,
    gamesPlayed,
    highestCombo,
    highestLevel: asCount(legacy.highestLevel, 1) || 1,
  };
  return {
    ...DEFAULT_STORED_DATA,
    bestScore,
    gamesPlayed,
    highestCombo,
    soundEnabled:
      typeof legacy.soundEnabled === 'boolean' ? legacy.soundEnabled : true,
    hapticsEnabled:
      typeof legacy.hapticsEnabled === 'boolean' ? legacy.hapticsEnabled : true,
    difficultyMode: validMode(legacy.difficultyMode)
      ? legacy.difficultyMode
      : 'medium',
    profiles: [profile],
    activeProfileId: profile.id,
    scoreRecords:
      bestScore > 0
        ? [
            {
              id: newId('score'),
              playerId: profile.id,
              score: bestScore,
              level: profile.statistics.highestLevel,
              combo: highestCombo,
              difficulty: validMode(legacy.difficultyMode)
                ? legacy.difficultyMode
                : 'medium',
              playedAt: profile.lastPlayedAt,
            },
          ]
        : [],
  };
};

const sanitize = (value: unknown): StoredGameData => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return DEFAULT_STORED_DATA;
  const data = value as Partial<StoredGameData>;
  const profiles = Array.isArray(data.profiles)
    ? data.profiles.flatMap((candidate): PlayerProfile[] => {
        if (!candidate || typeof candidate !== 'object') return [];
        const p = candidate as Partial<PlayerProfile>;
        if (typeof p.id !== 'string' || typeof p.name !== 'string') return [];
        const stats =
          p.statistics && typeof p.statistics === 'object'
            ? p.statistics
            : emptyStats();
        return [
          {
            id: p.id,
            name: p.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH) || 'Player',
            avatarId: typeof p.avatarId === 'string' ? p.avatarId : 'sunny',
            createdAt:
              typeof p.createdAt === 'string'
                ? p.createdAt
                : new Date(0).toISOString(),
            lastPlayedAt:
              typeof p.lastPlayedAt === 'string'
                ? p.lastPlayedAt
                : new Date(0).toISOString(),
            statistics: {
              gamesPlayed: asCount(stats.gamesPlayed),
              bestScore: asCount(stats.bestScore),
              highestLevel: Math.max(1, asCount(stats.highestLevel, 1)),
              highestCombo: asCount(stats.highestCombo),
              totalCorrect: asCount(stats.totalCorrect),
              totalWrong: asCount(stats.totalWrong),
            },
            ...(typeof p.accountId === 'string'
              ? { accountId: p.accountId }
              : {}),
            ...(typeof p.syncEnabled === 'boolean'
              ? { syncEnabled: p.syncEnabled }
              : {}),
          },
        ];
      })
    : [];
  const activeProfileId = profiles.some((p) => p.id === data.activeProfileId)
    ? data.activeProfileId!
    : (profiles[0]?.id ?? null);
  const scores = Array.isArray(data.scoreRecords)
    ? data.scoreRecords.filter(
        (s): s is ScoreRecord =>
          !!s &&
          typeof s.id === 'string' &&
          typeof s.playerId === 'string' &&
          profiles.some((p) => p.id === s.playerId) &&
          typeof s.score === 'number' &&
          validMode(s.difficulty),
      )
    : [];
  return {
    ...DEFAULT_STORED_DATA,
    ...data,
    bestScore: asCount(data.bestScore),
    gamesPlayed: asCount(data.gamesPlayed),
    highestCombo: asCount(data.highestCombo),
    difficultyMode: validMode(data.difficultyMode)
      ? data.difficultyMode
      : 'medium',
    profiles,
    activeProfileId,
    scoreRecords: scores,
  };
};

export const gameStorage = {
  async load(): Promise<StoredGameData> {
    try {
      const current = await AsyncStorage.getItem(STORAGE_KEY);
      if (current) return sanitize(JSON.parse(current));
      const previous = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
      if (!previous) return DEFAULT_STORED_DATA;
      const legacy = parseLegacy(previous);
      if (!legacy) return DEFAULT_STORED_DATA;
      const migrated = migrateLegacy(legacy);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      return DEFAULT_STORED_DATA;
    }
  },
  async save(data: StoredGameData): Promise<boolean> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      /* Core gameplay remains available offline. */
      return false;
    }
  },
};

export const createPlayer = (name: string, avatarId: string): PlayerProfile => {
  const cleaned = name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!cleaned) throw new Error('Enter a player name.');
  return makeProfile(cleaned, avatarId);
};

export const createScoreRecord = (
  playerId: string,
  score: number,
  level: number,
  combo: number,
  difficulty: DifficultyMode,
): ScoreRecord => ({
  id: newId('score'),
  playerId,
  score,
  level,
  combo,
  difficulty,
  playedAt: new Date().toISOString(),
});

export const emptyPlayerStatistics = emptyStats;
