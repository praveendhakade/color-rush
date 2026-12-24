import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState } from 'react-native';
import { GameOverScreen } from '@/src/screens/GameOverScreen';
import { GameplayScreen } from '@/src/screens/GameplayScreen';
import { HomeScreen } from '@/src/screens/HomeScreen';
import { SettingsScreen } from '@/src/screens/SettingsScreen';
import { ProfilesScreen } from '@/src/screens/ProfilesScreen';
import { LeaderboardScreen } from '@/src/screens/LeaderboardScreen';
import { GameEngine } from '@/src/game/GameEngine';
import {
  crossedRewardedInterstitialLevel,
  nextRewardedInterstitialLevel,
} from '@/src/game/RewardMilestones';
import type { DifficultyMode, GameResult, GameState } from '@/src/game/types';
import { useGameTimer } from '@/src/hooks/useGameTimer';
import { feedback } from '@/src/services/Feedback';
import { rewardedAdService } from '@/src/services/RewardedAdService';
import { rewardedInterstitialService } from '@/src/services/RewardedInterstitialService';
import {
  requestAutomaticReview,
  reviewStorage,
} from '@/src/services/ReviewService';
import { openPlayStoreListing } from '@/src/services/RateUs';
import {
  DEFAULT_STORED_DATA,
  gameStorage,
  createPlayer,
  createScoreRecord,
  gameSessionStorage,
  SAVED_SESSION_VERSION,
  type SavedGameSession,
  type PlayerProfile,
  type StoredGameData,
} from '@/src/services/Persistence';

type Screen =
  'home' | 'settings' | 'game' | 'gameOver' | 'profiles' | 'leaderboard';

export default function Index() {
  const [engine] = useState(() => new GameEngine());
  const [screen, setScreen] = useState<Screen>('home');
  const [state, setState] = useState<GameState>(() => engine.getState());
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [stored, setStored] = useState<StoredGameData>(DEFAULT_STORED_DATA);
  const [loaded, setLoaded] = useState(false);
  const [savedSession, setSavedSession] = useState<SavedGameSession | null>(
    null,
  );
  const sessionPlayerId = useRef<string | null>(null);
  const [sessionPlayerIdForDisplay, setSessionPlayerIdForDisplay] = useState<
    string | null
  >(null);
  const sessionCorrect = useRef(0);
  const sessionWrong = useRef(0);
  const [difficultyMode, setDifficultyMode] =
    useState<DifficultyMode>('medium');
  const [leaderboardDifficulty, setLeaderboardDifficulty] =
    useState<DifficultyMode>('medium');
  const [scoreScale] = useState(() => new Animated.Value(1));
  const handledRewards = useRef(new Set<string>());
  const rewardPending = useRef(false);
  const nextRewardedAdLevel = useRef(15);
  const level15AdPending = useRef(false);
  const mounted = useRef(true);
  const [reviveBusy, setReviveBusy] = useState(false);
  const [reviveMessage, setReviveMessage] = useState<string | null>(null);
  const [privacyOptionsRequired, setPrivacyOptionsRequired] = useState(false);
  const [privacyOptionsError, setPrivacyOptionsError] = useState<string | null>(
    null,
  );
  const resultSave = useRef<Promise<{
    saved: boolean;
    isPersonalBest: boolean;
  }> | null>(null);
  const gameGeneration = useRef(0);
  const sessionRecorded = useRef(false);
  const sessionId = useRef<string | null>(null);
  const sessionSaveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSessionRef = useRef<
    (state: GameState, immediate?: boolean) => void
  >(() => undefined);
  const lastTimerSave = useRef(0);
  const timerControls = useRef<{
    start: (durationMs: number) => void;
    stop: () => void;
  }>({ start: () => undefined, stop: () => undefined });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    Promise.all([gameStorage.load(), gameSessionStorage.load()]).then(
      ([data, candidate]) => {
        setStored(data);
        setDifficultyMode(data.difficultyMode);
        feedback.setSoundEnabled(data.soundEnabled);
        feedback.setHapticsEnabled(data.hapticsEnabled);
        engine.setDifficultyMode(data.difficultyMode);
        setState(engine.setBestScore(data.bestScore));
        if (data.activeProfileId) {
          const active = data.profiles.find(
            (profile) => profile.id === data.activeProfileId,
          );
          if (active)
            setState(engine.loadBestScore(active.statistics.bestScore));
        }
        const resumable =
          candidate && data.profiles.some((p) => p.id === candidate.playerId)
            ? candidate
            : null;
        if (candidate && !resumable) void gameSessionStorage.clear();
        setSavedSession(resumable);
        setLoaded(true);
        void rewardedAdService.prepare().then(() => {
          setPrivacyOptionsRequired(
            rewardedAdService.isPrivacyOptionsRequired(),
          );
        });
        void rewardedInterstitialService.prepare();
        if (!sessionRecorded.current) {
          sessionRecorded.current = true;
          void reviewStorage.recordAppSession();
        }
      },
    );
  }, [engine]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void rewardedAdService.prepare();
        void rewardedInterstitialService.prepare();
      }
    });
    return () => subscription.remove();
  }, []);

  const chooseDifficulty = useCallback(
    (mode: DifficultyMode) => {
      setDifficultyMode(mode);
      setState(engine.setDifficultyMode(mode));
      const next = { ...stored, difficultyMode: mode };
      setStored(next);
      void gameStorage.save(next);
    },
    [engine, stored],
  );

  const showPrivacyOptions = useCallback(async () => {
    setPrivacyOptionsError(null);
    try {
      await rewardedAdService.showPrivacyOptions();
      if (!mounted.current) return;
      setPrivacyOptionsRequired(rewardedAdService.isPrivacyOptionsRequired());
      void rewardedAdService.prepare();
    } catch {
      if (mounted.current) {
        setPrivacyOptionsError(
          'Privacy options could not be opened. Try again.',
        );
      }
    }
  }, []);

  const toggleSound = useCallback(() => {
    const next = { ...stored, soundEnabled: !stored.soundEnabled };
    setStored(next);
    feedback.setSoundEnabled(next.soundEnabled);
    void gameStorage.save(next);
  }, [stored]);

  const toggleHaptics = useCallback(() => {
    const next = { ...stored, hapticsEnabled: !stored.hapticsEnabled };
    setStored(next);
    feedback.setHapticsEnabled(next.hapticsEnabled);
    void gameStorage.save(next);
  }, [stored]);

  const persistResult = useCallback(
    async (result: GameState) => {
      const ownerId = sessionPlayerId.current;
      const owner = stored.profiles.find((profile) => profile.id === ownerId);
      if (!owner) return { saved: false, isPersonalBest: false };
      const isPersonalBest = result.score > owner.statistics.bestScore;
      const playedAt = new Date().toISOString();
      const updated: PlayerProfile = {
        ...owner,
        lastPlayedAt: playedAt,
        statistics: {
          ...owner.statistics,
          gamesPlayed: owner.statistics.gamesPlayed + 1,
          bestScore: Math.max(owner.statistics.bestScore, result.score),
          highestLevel: Math.max(
            owner.statistics.highestLevel,
            result.runLevel,
          ),
          highestCombo: Math.max(
            owner.statistics.highestCombo,
            result.highestCombo,
          ),
          totalCorrect: owner.statistics.totalCorrect + sessionCorrect.current,
          totalWrong: owner.statistics.totalWrong + sessionWrong.current,
        },
      };
      const records = [
        ...stored.scoreRecords,
        createScoreRecord(
          owner.id,
          result.score,
          result.runLevel,
          result.highestCombo,
          difficultyMode,
        ),
      ];
      const next = {
        ...stored,
        bestScore: Math.max(stored.bestScore, updated.statistics.bestScore),
        gamesPlayed: stored.gamesPlayed + 1,
        highestCombo: Math.max(stored.highestCombo, result.highestCombo),
        profiles: stored.profiles.map((profile) =>
          profile.id === owner.id ? updated : profile,
        ),
        scoreRecords: records,
      };
      setStored(next);
      const saved = await gameStorage.save(next);
      if (saved) {
        await reviewStorage.recordCompletedGame();
      }
      return { saved, isPersonalBest };
    },
    [difficultyMode, stored],
  );

  const finishGame = useCallback(() => {
    sessionSaveQueue.current = sessionSaveQueue.current.then(() =>
      gameSessionStorage.clear(),
    );
    setSavedSession(null);
    sessionId.current = null;
    const result = engine.getResult();
    const finalState = engine.endGame();
    setState(finalState);
    setGameResult(result);
    resultSave.current = persistResult(finalState);
    feedback.haptic('gameover');
    feedback.sound('gameover');
    setScreen('gameOver');
  }, [engine, persistResult]);

  const loseLife = useCallback(() => {
    const livesBefore = engine.getState().lives;
    const result = engine.handleWrongAnswer();
    if (result.state.lives === livesBefore) return;
    sessionWrong.current += 1;
    setState(result.state);
    feedback.haptic('wrong');
    feedback.sound('wrong');
    if (result.state.status === 'playing')
      timerControls.current.start(result.state.timeRemaining);
    else {
      timerControls.current.stop();
      setState(result.state);
      if (result.state.status === 'gameOver') finishGame();
    }
  }, [engine, finishGame]);

  const {
    start: startTimer,
    stop: stopTimer,
    pause: pauseTimer,
  } = useGameTimer(loseLife, (milliseconds) =>
    (() => {
      const next = engine.setTimeRemaining(milliseconds);
      setState(next);
      if (Date.now() - lastTimerSave.current >= 1000) {
        lastTimerSave.current = Date.now();
        saveSessionRef.current(next, true);
      }
    })(),
  );
  useEffect(() => {
    timerControls.current = { start: startTimer, stop: stopTimer };
  }, [startTimer, stopTimer]);

  const saveSession = useCallback(
    (gameState: GameState, immediate = false) => {
      if (
        !sessionId.current ||
        !sessionPlayerId.current ||
        !['playing', 'paused', 'reviveOffer'].includes(gameState.status)
      )
        return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const write = () => {
        const snapshot: SavedGameSession = {
          version: SAVED_SESSION_VERSION,
          sessionId: sessionId.current!,
          playerId: sessionPlayerId.current!,
          difficultyMode,
          state: {
            ...gameState,
            timeRemaining: Math.max(0, gameState.timeRemaining),
          },
          correct: sessionCorrect.current,
          wrong: sessionWrong.current,
        };
        sessionSaveQueue.current = sessionSaveQueue.current.then(() =>
          gameSessionStorage.save(snapshot),
        );
        setSavedSession(snapshot);
      };
      if (immediate) write();
      else saveTimer.current = setTimeout(write, 350);
    },
    [difficultyMode],
  );
  useEffect(() => {
    saveSessionRef.current = saveSession;
  }, [saveSession]);

  const beginNewGame = useCallback(() => {
    stopTimer();
    sessionSaveQueue.current = sessionSaveQueue.current.then(() =>
      gameSessionStorage.clear(),
    );
    setSavedSession(null);
    void rewardedAdService.prepare();
    void rewardedInterstitialService.prepare();
    sessionPlayerId.current = stored.activeProfileId;
    setSessionPlayerIdForDisplay(stored.activeProfileId);
    sessionCorrect.current = 0;
    sessionWrong.current = 0;
    sessionId.current = `game-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    gameGeneration.current += 1;
    handledRewards.current.clear();
    nextRewardedAdLevel.current = 15;
    setReviveMessage(null);
    resultSave.current = null;
    const next = engine.startGame();
    setState(next);
    saveSession(next, true);
    setGameResult(null);
    setScreen('game');
    startTimer(next.timeRemaining);
  }, [engine, saveSession, startTimer, stopTimer, stored.activeProfileId]);

  const startGame = useCallback(() => {
    if (savedSession) {
      Alert.alert(
        'Replace unfinished game?',
        'Starting a new game will replace your previous unfinished game. Continue?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Start New Game',
            style: 'destructive',
            onPress: beginNewGame,
          },
        ],
      );
      return;
    }
    beginNewGame();
  }, [beginNewGame, savedSession]);

  const resumeSavedGame = useCallback(() => {
    if (!savedSession) return;
    stopTimer();
    sessionId.current = savedSession.sessionId;
    sessionPlayerId.current = savedSession.playerId;
    setSessionPlayerIdForDisplay(savedSession.playerId);
    sessionCorrect.current = savedSession.correct;
    sessionWrong.current = savedSession.wrong;
    setDifficultyMode(savedSession.difficultyMode);
    engine.setDifficultyMode(savedSession.difficultyMode);
    const restored = engine.restoreGame(savedSession.state);
    nextRewardedAdLevel.current = nextRewardedInterstitialLevel(
      restored.runLevel,
    );
    setState(restored);
    setGameResult(null);
    setScreen('game');
    if (restored.status === 'playing') startTimer(restored.timeRemaining);
    void rewardedAdService.prepare();
  }, [engine, savedSession, startTimer, stopTimer]);

  const pauseGame = useCallback(() => {
    const remaining = pauseTimer();
    const next = engine.pauseGame(remaining);
    setState(next);
    saveSession(next, true);
  }, [engine, pauseTimer, saveSession]);

  const resumeGame = useCallback(() => {
    const next = engine.resumeGame();
    setState(next);
    startTimer(next.timeRemaining);
  }, [engine, startTimer]);

  const backgroundPaused = useRef(false);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        if (engine.getState().status === 'playing') {
          const remaining = pauseTimer();
          const paused = engine.pauseGame(remaining);
          backgroundPaused.current = true;
          setState(paused);
          saveSession(paused, true);
        }
      } else if (backgroundPaused.current) {
        backgroundPaused.current = false;
        const resumed = engine.resumeGame();
        setState(resumed);
        startTimer(resumed.timeRemaining);
      }
    });
    return () => subscription.remove();
  }, [engine, pauseTimer, saveSession, startTimer]);

  const tapTile = useCallback(
    (tileId: string) => {
      feedback.sound('tap');
      const livesBefore = engine.getState().lives;
      const runLevelBefore = engine.getState().runLevel;
      const result = engine.handleTap(tileId);
      setState(result.state);
      if (!result.correct) {
        if (result.state.lives === livesBefore) return;
        sessionWrong.current += 1;
        saveSession(result.state, true);
        feedback.haptic('wrong');
        feedback.sound('wrong');
        if (result.state.status === 'playing')
          startTimer(result.state.timeRemaining);
        else {
          stopTimer();
          setState(result.state);
          if (result.state.status === 'gameOver') finishGame();
        }
        return;
      }
      sessionCorrect.current += 1;
      const reachedRewardLevel = crossedRewardedInterstitialLevel(
        runLevelBefore,
        result.state.runLevel,
        nextRewardedAdLevel.current,
      );
      saveSession(result.state, true);
      feedback.haptic(result.state.combo >= 5 ? 'combo' : 'correct');
      feedback.sound(result.state.combo >= 5 ? 'combo' : 'correct');
      Animated.sequence([
        Animated.timing(scoreScale, {
          toValue: 1.15,
          duration: 90,
          useNativeDriver: true,
        }),
        Animated.timing(scoreScale, {
          toValue: 1,
          duration: 90,
          useNativeDriver: true,
        }),
      ]).start();
      startTimer(result.state.timeRemaining);
      if (reachedRewardLevel) {
        nextRewardedAdLevel.current = nextRewardedInterstitialLevel(
          result.state.runLevel,
        );
        const remaining = pauseTimer();
        const paused = engine.pauseGame(remaining);
        setState(paused);
        saveSession(paused, true);
        Alert.alert(
          `Level ${result.state.runLevel} reached!`,
          'Watch a short ad to earn one extra life?',
          [
            {
              text: 'Continue',
              style: 'cancel',
              onPress: () => {
                const resumed = engine.resumeGame();
                setState(resumed);
                saveSession(resumed, true);
                startTimer(resumed.timeRemaining);
              },
            },
            {
              text: 'Watch ad',
              onPress: () => {
                if (level15AdPending.current) return;
                level15AdPending.current = true;
                void rewardedInterstitialService
                  .showAd()
                  .then((outcome) => {
                    if (!mounted.current) return;
                    let next = engine.getState();
                    if (outcome.status === 'rewarded') {
                      next = engine.grantBonusLife();
                    } else {
                      Alert.alert(
                        'Reward unavailable',
                        outcome.status === 'cancelled'
                          ? 'The ad ended before the reward was earned.'
                          : 'The ad could not be shown. You can continue without the extra life.',
                      );
                    }
                    next = engine.resumeGame();
                    setState(next);
                    saveSession(next, true);
                    startTimer(next.timeRemaining);
                  })
                  .finally(() => {
                    level15AdPending.current = false;
                  });
              },
            },
          ],
          { cancelable: false },
        );
      }
    },
    [
      engine,
      finishGame,
      pauseTimer,
      saveSession,
      scoreScale,
      startTimer,
      stopTimer,
    ],
  );

  const revive = useCallback(async () => {
    if (rewardPending.current || engine.getState().status !== 'reviveOffer')
      return;
    rewardPending.current = true;
    setReviveBusy(true);
    setReviveMessage(null);
    try {
      const outcome = await rewardedAdService.showRewardedAd();
      if (!mounted.current) return;
      if (outcome.status !== 'rewarded') {
        setReviveMessage(
          outcome.status === 'cancelled'
            ? 'No extra life was earned. You can try again.'
            : outcome.status === 'failed'
              ? 'The ad could not be shown. Please try again.'
              : 'A rewarded ad is not available right now. Please try again later.',
        );
        return;
      }
      if (handledRewards.current.has(outcome.transactionId)) return;
      handledRewards.current.add(outcome.transactionId);
      const next = engine.grantRevive();
      if (next.status !== 'playing') return;
      setState(next);
      saveSession(next, true);
      startTimer(next.timeRemaining);
    } catch {
      setReviveMessage('The ad could not be shown. Please try again.');
    } finally {
      rewardPending.current = false;
      if (mounted.current) setReviveBusy(false);
    }
  }, [engine, saveSession, startTimer]);

  const endRun = useCallback(() => {
    if (engine.getState().status !== 'reviveOffer') return;
    stopTimer();
    finishGame();
  }, [engine, finishGame, stopTimer]);

  const goHome = useCallback(() => {
    stopTimer();
    setState(engine.resetGame());
    setGameResult(null);
    setScreen('home');
    const pendingSave = resultSave.current;
    const generation = gameGeneration.current;
    if (pendingSave) {
      void pendingSave.then(({ saved, isPersonalBest }) => {
        if (saved && isPersonalBest && generation === gameGeneration.current) {
          requestIdleCallback(
            () => {
              void requestAutomaticReview(true);
            },
            { timeout: 1000 },
          );
        }
      });
    }
  }, [engine, stopTimer]);

  const activeProfile = stored.profiles.find(
    (profile) => profile.id === stored.activeProfileId,
  );
  const saveProfile = (
    profile: PlayerProfile | null,
    name: string,
    avatarId: string,
  ) => {
    const nextProfile = profile
      ? { ...profile, name, avatarId }
      : createPlayer(name, avatarId);
    const profiles = profile
      ? stored.profiles.map((item) =>
          item.id === profile.id ? nextProfile : item,
        )
      : [...stored.profiles, nextProfile];
    const next = {
      ...stored,
      bestScore: Math.max(
        0,
        ...profiles.map((item) => item.statistics.bestScore),
      ),
      gamesPlayed: profiles.reduce(
        (total, item) => total + item.statistics.gamesPlayed,
        0,
      ),
      highestCombo: Math.max(
        0,
        ...profiles.map((item) => item.statistics.highestCombo),
      ),
      profiles,
      activeProfileId: stored.activeProfileId ?? nextProfile.id,
    };
    setStored(next);
    void gameStorage.save(next);
    if (!stored.activeProfileId) {
      setState(engine.loadBestScore(nextProfile.statistics.bestScore));
      setScreen('home');
    }
  };
  const switchProfile = (id: string) => {
    if (
      screen === 'game' ||
      engine.getState().status === 'playing' ||
      engine.getState().status === 'paused' ||
      engine.getState().status === 'reviveOffer'
    )
      return;
    const selected = stored.profiles.find((profile) => profile.id === id);
    if (!selected) return;
    const next = { ...stored, activeProfileId: id };
    setStored(next);
    void gameStorage.save(next);
    setState(engine.loadBestScore(selected.statistics.bestScore));
  };
  const deleteProfile = (profile: PlayerProfile) => {
    const profiles = stored.profiles.filter((item) => item.id !== profile.id);
    const activeProfileId =
      stored.activeProfileId === profile.id
        ? (profiles[0]?.id ?? null)
        : stored.activeProfileId;
    const next = {
      ...stored,
      bestScore: Math.max(
        0,
        ...profiles.map((item) => item.statistics.bestScore),
      ),
      gamesPlayed: profiles.reduce(
        (total, item) => total + item.statistics.gamesPlayed,
        0,
      ),
      highestCombo: Math.max(
        0,
        ...profiles.map((item) => item.statistics.highestCombo),
      ),
      profiles,
      activeProfileId,
      scoreRecords: stored.scoreRecords.filter(
        (score) => score.playerId !== profile.id,
      ),
    };
    setStored(next);
    void gameStorage.save(next);
    if (activeProfileId) {
      const active = profiles.find((item) => item.id === activeProfileId)!;
      setState(engine.loadBestScore(active.statistics.bestScore));
    } else setScreen('profiles');
  };

  if (!loaded) return null;
  if (stored.profiles.length === 0)
    return (
      <ProfilesScreen
        profiles={[]}
        activeProfileId={null}
        onboarding
        onBack={() => undefined}
        onActivate={switchProfile}
        onSave={saveProfile}
        onDelete={deleteProfile}
      />
    );
  if (screen === 'profiles')
    return (
      <ProfilesScreen
        profiles={stored.profiles}
        activeProfileId={stored.activeProfileId}
        onBack={() => setScreen('home')}
        onActivate={(id) => {
          switchProfile(id);
          setScreen('home');
        }}
        onSave={saveProfile}
        onDelete={deleteProfile}
      />
    );
  if (screen === 'leaderboard')
    return (
      <LeaderboardScreen
        profiles={stored.profiles}
        activeProfileId={stored.activeProfileId}
        difficulty={leaderboardDifficulty}
        records={stored.scoreRecords}
        onDifficulty={setLeaderboardDifficulty}
        onBack={() => setScreen('home')}
      />
    );
  if (screen === 'home')
    return (
      <HomeScreen
        bestScore={activeProfile?.statistics.bestScore ?? 0}
        activeProfile={activeProfile!}
        onProfiles={() => setScreen('profiles')}
        onLeaderboard={() => {
          setLeaderboardDifficulty(difficultyMode);
          setScreen('leaderboard');
        }}
        onSettings={() => setScreen('settings')}
        onPlay={startGame}
        onResume={savedSession ? resumeSavedGame : undefined}
        resumeSummary={
          savedSession
            ? `${stored.profiles.find((p) => p.id === savedSession.playerId)?.name ?? 'Player'}  •  LEVEL ${savedSession.state.runLevel}  •  SCORE ${savedSession.state.score}`
            : null
        }
      />
    );
  if (screen === 'settings')
    return (
      <SettingsScreen
        difficultyMode={difficultyMode}
        soundEnabled={stored.soundEnabled}
        hapticsEnabled={stored.hapticsEnabled}
        onChooseDifficulty={chooseDifficulty}
        onToggleSound={toggleSound}
        onToggleHaptics={toggleHaptics}
        onRateUs={() => {
          void openPlayStoreListing().then((opened) => {
            if (opened.status === 'failed') {
              Alert.alert(
                'Google Play is unavailable',
                opened.reason ||
                  'Please try opening the Play Store listing again later.',
              );
            }
          });
        }}
        privacyOptionsRequired={privacyOptionsRequired}
        privacyOptionsError={privacyOptionsError}
        onPrivacyOptions={() => void showPrivacyOptions()}
        onBack={() => setScreen('home')}
      />
    );
  if (screen === 'gameOver')
    return (
      <GameOverScreen
        state={state}
        result={gameResult}
        player={
          stored.profiles.find(
            (profile) => profile.id === sessionPlayerIdForDisplay,
          ) ?? activeProfile!
        }
        onReplay={startGame}
        onHome={goHome}
      />
    );
  return (
    <GameplayScreen
      state={state}
      difficultyMode={difficultyMode}
      scoreScale={scoreScale}
      onTap={tapTile}
      onPause={pauseGame}
      onResume={resumeGame}
      onRestart={startGame}
      onHome={goHome}
      onRevive={revive}
      reviveBusy={reviveBusy}
      reviveMessage={reviveMessage}
      onEndGame={endRun}
    />
  );
}
