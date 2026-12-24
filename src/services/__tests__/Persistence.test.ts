import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createPlayer,
  gameSessionStorage,
  gameStorage,
  SAVED_SESSION_VERSION,
} from '../Persistence';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(null),
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;

describe('profile persistence and migration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getItem.mockResolvedValue(null);
  });

  it('migrates legacy progress and preserves settings in a single default profile', async () => {
    getItem.mockImplementation((key: string) =>
      Promise.resolve(
        key.endsWith('preferences-v1')
          ? JSON.stringify({
              bestScore: 275,
              gamesPlayed: 8,
              highestCombo: 6,
              soundEnabled: false,
              hapticsEnabled: true,
              difficultyMode: 'hard',
            })
          : null,
      ),
    );
    const migrated = await gameStorage.load();
    expect(migrated.profiles).toHaveLength(1);
    expect(migrated.profiles[0]).toMatchObject({
      name: 'Player 1',
      statistics: { bestScore: 275, gamesPlayed: 8, highestCombo: 6 },
    });
    expect(migrated.activeProfileId).toBe(migrated.profiles[0]?.id);
    expect(migrated).toMatchObject({
      soundEnabled: false,
      hapticsEnabled: true,
      difficultyMode: 'hard',
    });
    expect(migrated.scoreRecords[0]).toMatchObject({
      playerId: migrated.activeProfileId,
      score: 275,
    });
    expect(setItem).toHaveBeenCalledWith(
      '@color-rush/profiles-v2',
      expect.any(String),
    );
  });

  it('does not recreate a migrated profile after the versioned record exists', async () => {
    const first = await gameStorage.load();
    const profile = createPlayer('Alex', 'fox');
    await gameStorage.save({
      ...first,
      profiles: [profile],
      activeProfileId: profile.id,
    });
    const serialized = (setItem.mock.calls[0]?.[1] as string) ?? '';
    getItem.mockImplementation((key: string) =>
      Promise.resolve(
        key.endsWith('profiles-v2')
          ? serialized
          : JSON.stringify({ bestScore: 999 }),
      ),
    );
    expect((await gameStorage.load()).profiles).toHaveLength(1);
    expect((await gameStorage.load()).profiles[0]?.name).toBe('Alex');
  });

  it('validates and normalizes names when creating profiles', () => {
    expect(createPlayer('  Alex  ', 'fox').name).toBe('Alex');
    expect(() => createPlayer('   ', 'sunny')).toThrow('Enter a player name.');
  });

  it('keeps fresh installs empty for onboarding and tolerates malformed old data', async () => {
    expect((await gameStorage.load()).profiles).toHaveLength(0);
    getItem.mockImplementation((key: string) =>
      Promise.resolve(key.endsWith('preferences-v1') ? '{bad json' : null),
    );
    expect((await gameStorage.load()).profiles).toHaveLength(0);
  });

  it('round trips a versioned unfinished session and clears invalid data', async () => {
    const session = {
      version: SAVED_SESSION_VERSION as typeof SAVED_SESSION_VERSION,
      sessionId: 'game-a',
      playerId: 'player-a',
      difficultyMode: 'hard' as const,
      correct: 4,
      wrong: 1,
      state: {
        status: 'playing' as const,
        score: 800,
        bestScore: 900,
        combo: 2,
        runLevel: 4,
        timerDifficultyLevel: 2,
        timerDifficultyScore: 650,
        targetColor: 'blue' as const,
        tiles: [{ id: 'tile-a', color: 'blue' as const }],
        timeRemaining: 4123,
        gamesPlayed: 1,
        highestCombo: 2,
        lives: 2,
        revivesUsed: 0,
      },
    };
    expect(await gameSessionStorage.save(session)).toBe(true);
    const serialized = setItem.mock.calls.at(-1)?.[1] as string;
    getItem.mockResolvedValue(serialized);
    expect(await gameSessionStorage.load()).toEqual(session);
    expect((await gameSessionStorage.load())?.state).toMatchObject({
      runLevel: 4,
      timerDifficultyLevel: 2,
      timerDifficultyScore: 650,
    });

    getItem.mockResolvedValue('{broken');
    expect(await gameSessionStorage.load()).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(
      '@color-rush/unfinished-session-v2',
    );
  });

  it('clears current and legacy saved sessions when a game ends', async () => {
    await gameSessionStorage.clear();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(
      '@color-rush/unfinished-session-v2',
    );
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(
      '@color-rush/unfinished-session-v1',
    );
  });

  it('migrates a valid older session without dropping run progress', async () => {
    const oldSession = {
      version: 1,
      sessionId: 'game-old',
      playerId: 'player-old',
      difficultyMode: 'medium',
      correct: 8,
      wrong: 2,
      state: {
        status: 'paused',
        score: 1800,
        bestScore: 2000,
        combo: 0,
        level: 1,
        targetColor: 'green',
        tiles: [{ id: 'tile-old', color: 'green' }],
        timeRemaining: 1500,
        gamesPlayed: 2,
        highestCombo: 5,
        lives: 1,
        revivesUsed: 0,
        lifeLostPause: true,
      },
    };
    getItem.mockImplementation((key: string) =>
      Promise.resolve(
        key.endsWith('unfinished-session-v1')
          ? JSON.stringify(oldSession)
          : null,
      ),
    );

    const migrated = await gameSessionStorage.load();
    expect(migrated?.state).toMatchObject({
      runLevel: 4,
      timerDifficultyLevel: 1,
      timerDifficultyScore: 0,
      score: 1800,
    });
    expect(setItem).toHaveBeenCalledWith(
      '@color-rush/unfinished-session-v2',
      expect.stringContaining('"timerDifficultyLevel":1'),
    );
  });
});
