import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState } from 'react-native';
import type { ArcadeDialogConfig } from '@/src/components/ArcadeDialog';
import { GameOverScreen } from '@/src/screens/GameOverScreen';
import { GameplayScreen } from '@/src/screens/GameplayScreen';
import { HomeScreen } from '@/src/screens/HomeScreen';
import { SettingsScreen } from '@/src/screens/SettingsScreen';
import { ProfilesScreen } from '@/src/screens/ProfilesScreen';
import { LeaderboardScreen } from '@/src/screens/LeaderboardScreen';
import { AchievementScreen } from '@/src/screens/AchievementScreen';
import { DifficultyManager } from '@/src/game/DifficultyManager';
import { ACHIEVEMENTS, COSMETICS } from '@/src/game/AchievementDefinitions';
import {
  achievementStorage,
  emptyAchievementRecord,
  evaluateAchievements,
  localDateKey,
  newAchievementRun,
  recordCorrectRound,
  recordLifeLoss,
  recordRewardedContinue,
  recordWrongTap,
  type AchievementRecord,
  type AchievementRun,
} from '@/src/services/AchievementService';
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
  | 'home'
  | 'settings'
  | 'game'
  | 'gameOver'
  | 'profiles'
  | 'leaderboard'
  | 'achievements';

export default function Index() {
  const [engine] = useState(() => new GameEngine());
  const [screen, setScreen] = useState<Screen>('home');
  const [appDialog, setAppDialog] = useState<ArcadeDialogConfig | null>(null);
  const [state, setState] = useState<GameState>(() => engine.getState());
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [stored, setStored] = useState<StoredGameData>(DEFAULT_STORED_DATA);
  const [achievementRecord, setAchievementRecord] = useState<AchievementRecord>(
    emptyAchievementRecord(''),
  );
  const achievementRecordRef = useRef(achievementRecord);
  const [achievementRun, setAchievementRun] =
    useState<AchievementRun>(newAchievementRun());
  const [unlockedAvatarsByPlayer, setUnlockedAvatarsByPlayer] = useState<
    Record<string, string[]>
  >({});
  const achievementRunRef = useRef(achievementRun);
  const [achievementNotice, setAchievementNotice] = useState<
    (typeof ACHIEVEMENTS)[number] | null
  >(null);
  const noticeQueue = useRef<(typeof ACHIEVEMENTS)[number][]>([]);
  const [runUnlocks, setRunUnlocks] = useState<(typeof ACHIEVEMENTS)[number][]>(
    [],
  );
  const [runCosmetics, setRunCosmetics] = useState<
    (typeof COSMETICS)[number][]
  >([]);
  const runUnlocksRef = useRef<(typeof ACHIEVEMENTS)[number][]>([]);
  const runCosmeticsRef = useRef<(typeof COSMETICS)[number][]>([]);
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
  const [continueCountdown, setContinueCountdown] = useState<number | null>(null);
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

  const publishAchievementData = useCallback(
    (record: AchievementRecord, run: AchievementRun) => {
      achievementRecordRef.current = record;
      achievementRunRef.current = run;
      setAchievementRecord(record);
      setAchievementRun(run);
      return achievementStorage.save(record);
    },
    [],
  );
  const processAchievement = useCallback(
    (
      mutate: (
        record: AchievementRecord,
        run: AchievementRun,
      ) => { record: AchievementRecord; run: AchievementRun },
    ) => {
      const changed = mutate(
        achievementRecordRef.current,
        achievementRunRef.current,
      );
      const batch = evaluateAchievements(changed.record, changed.run);
      const saved = publishAchievementData(batch.record, changed.run);
      if (batch.achievements.length) {
        runUnlocksRef.current = [
          ...runUnlocksRef.current,
          ...batch.achievements,
        ];
        setRunUnlocks(runUnlocksRef.current);
        void saved.then((ok) => {
          if (!ok) return;
          noticeQueue.current.push(...batch.achievements);
          setAchievementNotice(
            (current) => current ?? noticeQueue.current.shift() ?? null,
          );
        });
      }
      if (batch.cosmetics.length) {
        runCosmeticsRef.current = [
          ...runCosmeticsRef.current,
          ...batch.cosmetics,
        ];
        setRunCosmetics(runCosmeticsRef.current);
      }
    },
    [publishAchievementData],
  );
  useEffect(() => {
    if (!achievementNotice) return;
    const timer = setTimeout(
      () => setAchievementNotice(noticeQueue.current.shift() ?? null),
      2600,
    );
    return () => clearTimeout(timer);
  }, [achievementNotice]);

  useEffect(() => {
    const id = stored.activeProfileId;
    if (!id) return;
    void achievementStorage.load(id).then((record) => {
      if (screen !== 'game' || sessionPlayerId.current === id) {
        achievementRecordRef.current = record;
        setAchievementRecord(record);
      }
    });
  }, [screen, stored.activeProfileId]);
  useEffect(() => {
    let alive = true;
    void Promise.all(
      stored.profiles.map(
        async (p) =>
          [
            p.id,
            (await achievementStorage.load(p.id)).unlockedCosmetics,
          ] as const,
      ),
    ).then((rows) => {
      if (alive) setUnlockedAvatarsByPlayer(Object.fromEntries(rows));
    });
    return () => {
      alive = false;
    };
  }, [stored.profiles]);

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
    processAchievement((record, run) => ({
      record: {
        ...record,
        highestRunLevel: Math.max(record.highestRunLevel, finalState.runLevel),
        highestSingleRunScore: Math.max(
          record.highestSingleRunScore,
          finalState.score,
        ),
      },
      run: { ...run, score: finalState.score, runLevel: finalState.runLevel },
    }));
    resultSave.current = persistResult(finalState);
    feedback.haptic('gameover');
    feedback.sound('gameover');
    setScreen('gameOver');
  }, [engine, persistResult, processAchievement]);

  const loseLife = useCallback(() => {
    const livesBefore = engine.getState().lives;
    const result = engine.handleWrongAnswer();
    if (result.state.lives === livesBefore) return;
    sessionWrong.current += 1;
    processAchievement((record, run) => ({ record, run: recordLifeLoss(run) }));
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
  }, [engine, finishGame, processAchievement]);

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
          achievementRun: achievementRunRef.current,
          runUnlockedIds: runUnlocksRef.current.map((item) => item.id),
          runCosmeticIds: runCosmeticsRef.current.map((item) => item.id),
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
    runUnlocksRef.current = [];
    runCosmeticsRef.current = [];
    setRunUnlocks([]);
    setRunCosmetics([]);
    const freshRun = newAchievementRun();
    achievementRunRef.current = freshRun;
    setAchievementRun(freshRun);
    processAchievement((record, run) => {
      const dates = record.uniqueDates.includes(localDateKey())
        ? record.uniqueDates
        : [...record.uniqueDates, localDateKey()];
      return {
        record: {
          ...record,
          gamesStarted: record.gamesStarted + 1,
          uniqueDates: dates,
        },
        run,
      };
    });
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
  }, [
    engine,
    processAchievement,
    saveSession,
    startTimer,
    stopTimer,
    stored.activeProfileId,
  ]);

  const startGame = useCallback(() => {
    if (savedSession) {
      setAppDialog({
        eyebrow: 'SAVE SLOT',
        title: 'Replace unfinished game?',
        message:
          'Starting a new game will replace your previous unfinished game. Continue?',
        actions: [
          {
            label: 'CANCEL',
            variant: 'secondary',
            onPress: () => setAppDialog(null),
          },
          {
            label: 'START NEW GAME',
            variant: 'pink',
            onPress: () => {
              setAppDialog(null);
              beginNewGame();
            },
          },
        ],
      });
      return;
    }
    beginNewGame();
  }, [beginNewGame, savedSession]);

  const resumeSavedGame = useCallback(async () => {
    if (!savedSession) return;
    stopTimer();
    sessionId.current = savedSession.sessionId;
    sessionPlayerId.current = savedSession.playerId;
    const ownerAchievementRecord = await achievementStorage.load(
      savedSession.playerId,
    );
    achievementRecordRef.current = ownerAchievementRecord;
    setAchievementRecord(ownerAchievementRecord);
    setSessionPlayerIdForDisplay(savedSession.playerId);
    sessionCorrect.current = savedSession.correct;
    sessionWrong.current = savedSession.wrong;
    const restoredRun = savedSession.achievementRun ?? newAchievementRun();
    achievementRunRef.current = restoredRun;
    setAchievementRun(restoredRun);
    runUnlocksRef.current = (savedSession.runUnlockedIds ?? []).flatMap(
      (id) => {
        const a = ACHIEVEMENTS.find((x) => x.id === id);
        return a ? [a] : [];
      },
    );
    runCosmeticsRef.current = (savedSession.runCosmeticIds ?? []).flatMap(
      (id) => {
        const c = COSMETICS.find((x) => x.id === id);
        return c ? [c] : [];
      },
    );
    setRunUnlocks(runUnlocksRef.current);
    setRunCosmetics(runCosmeticsRef.current);
    setDifficultyMode(savedSession.difficultyMode);
    engine.setDifficultyMode(savedSession.difficultyMode);
    const restored = engine.restoreGame(savedSession.state);
    nextRewardedAdLevel.current = nextRewardedInterstitialLevel(
      restored.runLevel,
    );
    setState(restored);
    setGameResult(null);
    setScreen('game');
    if (restored.status === 'playing') setContinueCountdown(3);
    void rewardedAdService.prepare();
  }, [engine, savedSession, stopTimer]);

  const pauseGame = useCallback(() => {
    const remaining = pauseTimer();
    const next = engine.pauseGame(remaining);
    setState(next);
    saveSession(next, true);
  }, [engine, pauseTimer, saveSession]);

  const resumeGame = useCallback(() => {
    const next = engine.resumeGame();
    setState(next);
    setContinueCountdown(3);
  }, [engine]);

  useEffect(() => {
    if (continueCountdown === null) return;
    const timeout = setTimeout(() => {
      if (continueCountdown <= 1) {
        setContinueCountdown(null);
        if (engine.getState().status === 'playing') {
          startTimer(engine.getState().timeRemaining);
        }
      } else {
        setContinueCountdown(continueCountdown - 1);
      }
    }, 1000);
    return () => clearTimeout(timeout);
  }, [continueCountdown, engine, startTimer]);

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
      const roundRemaining = engine.getState().timeRemaining;
      const roundTimerStart = new DifficultyManager(
        undefined,
        difficultyMode,
      ).forLevel(engine.getState().timerDifficultyLevel).responseTimeMs;
      const result = engine.handleTap(tileId);
      if (result.correct || result.state.status !== 'playing') {
        setContinueCountdown(null);
      }
      setState(result.state);
      if (!result.correct) {
        if (result.state.lives === livesBefore) return;
        sessionWrong.current += 1;
        processAchievement((record, run) => ({
          record,
          run: recordWrongTap(run, result.state.lives < livesBefore),
        }));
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
      processAchievement((record, run) => ({
        record: {
          ...record,
          totalCompletedRounds: record.totalCompletedRounds + 1,
          highestRunLevel: Math.max(
            record.highestRunLevel,
            result.state.runLevel,
          ),
          highestCombo: Math.max(record.highestCombo, result.state.combo),
          highestSingleRunScore: Math.max(
            record.highestSingleRunScore,
            result.state.score,
          ),
        },
        run: recordCorrectRound(run, {
          score: result.state.score,
          runLevel: result.state.runLevel,
          combo: result.state.combo,
          startingMs: roundTimerStart,
          remainingMs: roundRemaining,
        }),
      }));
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
        setAppDialog({
          eyebrow: 'LEVEL MILESTONE',
          title: `LEVEL ${result.state.runLevel} REACHED!`,
          message: 'Watch a short ad to earn one extra life?',
          dismissible: false,
          actions: [
            {
              label: 'KEEP PLAYING',
              variant: 'secondary',
              onPress: () => {
                setAppDialog(null);
                const resumed = engine.resumeGame();
                setState(resumed);
                saveSession(resumed, true);
                setContinueCountdown(3);
              },
            },
            {
              label: 'WATCH AD · GET +1 LIFE',
              onPress: () => {
                if (level15AdPending.current) return;
                setAppDialog(null);
                level15AdPending.current = true;
                void rewardedInterstitialService
                  .showAd()
                  .then((outcome) => {
                    if (!mounted.current) return;
                    if (outcome.status !== 'rewarded') {
                      setAppDialog({
                        eyebrow: 'BONUS LIFE',
                        title: 'REWARD UNAVAILABLE',
                        message:
                          outcome.status === 'cancelled'
                            ? 'The ad ended before the reward was earned.'
                            : 'The ad could not be shown. Keep playing without the extra life.',
                        actions: [
                          {
                            label: 'CONTINUE PLAYING',
                            onPress: () => {
                              setAppDialog(null);
                              const resumed = engine.resumeGame();
                              setState(resumed);
                              saveSession(resumed, true);
                              setContinueCountdown(3);
                            },
                          },
                        ],
                      });
                      return;
                    }
                    engine.grantBonusLife();
                    const next = engine.resumeGame();
                    setState(next);
                    saveSession(next, true);
                    setContinueCountdown(3);
                  })
                  .finally(() => {
                    level15AdPending.current = false;
                  });
              },
            },
          ],
        });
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
      processAchievement,
      difficultyMode,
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
      // Discard the previous round's deadline before creating the revive round.
      stopTimer();
      const next = engine.grantRevive();
      if (next.status !== 'playing') return;
      processAchievement((record, run) => ({
        record,
        run: recordRewardedContinue(run, next.runLevel),
      }));
      setState(next);
      saveSession(next, true);
      setContinueCountdown(3);
    } catch {
      setReviveMessage('The ad could not be shown. Please try again.');
    } finally {
      rewardPending.current = false;
      if (mounted.current) setReviveBusy(false);
    }
  }, [engine, processAchievement, saveSession, startTimer, stopTimer]);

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
        unlockedAvatars={achievementRecord.unlockedCosmetics}
        unlockedAvatarsByPlayer={unlockedAvatarsByPlayer}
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
        unlockedAvatars={achievementRecord.unlockedCosmetics}
        unlockedAvatarsByPlayer={unlockedAvatarsByPlayer}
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
  if (screen === 'achievements')
    return (
      <AchievementScreen
        record={achievementRecord}
        run={achievementRun}
        onBack={() => setScreen('home')}
        onEquipBackground={(id) => {
          const next = { ...achievementRecord, equippedBackground: id };
          publishAchievementData(next, achievementRun);
        }}
        onEquipAvatar={(id) => {
          const next = { ...achievementRecord, equippedAvatar: id };
          publishAchievementData(next, achievementRun);
          const active = stored.profiles.find(
            (p) => p.id === stored.activeProfileId,
          );
          if (active) {
            const profiles = stored.profiles.map((p) =>
              p.id === active.id ? { ...p, avatarId: id } : p,
            );
            const data = { ...stored, profiles };
            setStored(data);
            void gameStorage.save(data);
          }
        }}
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
        onAchievements={() => setScreen('achievements')}
        onSettings={() => setScreen('settings')}
        onPlay={startGame}
        onResume={savedSession ? resumeSavedGame : undefined}
        dialog={appDialog}
        onDismissDialog={() => setAppDialog(null)}
        resumeSummary={
          savedSession
            ? `${stored.profiles.find((p) => p.id === savedSession.playerId)?.name ?? 'Player'}  •  LEVEL ${savedSession.state.runLevel}  •  SCORE ${savedSession.state.score}`
            : null
        }
        cosmeticId={achievementRecord.equippedBackground}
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
        achievements={runUnlocks}
        pointsEarned={runUnlocks.reduce((sum, a) => sum + a.points, 0)}
        cosmetics={runCosmetics}
        totalPoints={achievementRecord.points}
        nextReward={
          COSMETICS.find(
            (c) => !achievementRecord.unlockedCosmetics.includes(c.id),
          ) ?? null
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
      achievementNotice={screen === 'game' ? achievementNotice : null}
      dialog={appDialog}
      onDismissDialog={() => setAppDialog(null)}
      continueCountdown={continueCountdown}
      cosmeticBackgroundColor={
        COSMETICS.find((c) => c.id === achievementRecord.equippedBackground)
          ?.color
      }
    />
  );
}
