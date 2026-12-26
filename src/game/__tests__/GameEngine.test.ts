import { ColorGenerator } from '../ColorGenerator';
import { GameEngine } from '../GameEngine';
import { SeededRandom } from '../random';

const createEngine = (bestScore = 0) =>
  new GameEngine(
    new ColorGenerator(new SeededRandom(4)),
    undefined,
    undefined,
    bestScore,
  );

describe('GameEngine', () => {
  it('starts with a valid target round', () => {
    const state = createEngine().startGame();
    expect(state.status).toBe('playing');
    expect(state).toMatchObject({ runLevel: 1, timerDifficultyLevel: 1 });
    expect(state.tiles.some((tile) => tile.color === state.targetColor)).toBe(
      true,
    );
  });

  it('restores the exact saved round without generating new tiles', () => {
    const original = createEngine();
    const saved = {
      ...original.startGame(),
      score: 420,
      runLevel: 2,
      timerDifficultyLevel: 2,
      timerDifficultyScore: 420,
      timeRemaining: 3210,
    };
    const restored = createEngine().restoreGame(saved);
    expect(restored).toEqual(saved);
    const correct = restored.tiles.find(
      (tile) => tile.color === restored.targetColor,
    )!;
    expect(createEngine().restoreGame(saved).tiles).toEqual(saved.tiles);
    expect(
      original.getState().tiles.some((tile) => tile.id === correct.id),
    ).toBe(true);
  });

  it('increments score and combo for a correct tap', () => {
    const engine = createEngine();
    const state = engine.startGame();
    const correctTile = state.tiles.find(
      (tile) => tile.color === state.targetColor,
    )!;
    const result = engine.handleTap(correctTile.id, state.timeRemaining);
    expect(result.correct).toBe(true);
    expect(result.state.score).toBeGreaterThan(0);
    expect(result.state.combo).toBe(1);
    expect(result.state.lives).toBe(3);
  });

  it('starts each game with three lives and rejects stale tile callbacks', () => {
    const engine = createEngine();
    expect(engine.startGame().lives).toBe(3);
    const before = engine.getState();
    const wrong = before.tiles.find(
      (tile) => tile.color !== before.targetColor,
    )!;
    const first = engine.handleTap(wrong.id);
    expect(first.state.lives).toBe(2);
    expect(first.state.status).toBe('paused');
    expect(first.state.lifeLostPause).toBe(true);
    engine.resumeGame();
    expect(engine.handleTap(wrong.id).state.lives).toBe(2);
  });

  it('opens the revive offer after three mistakes and resets combo', () => {
    const engine = createEngine();
    const state = engine.startGame();
    const correctTile = state.tiles.find(
      (tile) => tile.color === state.targetColor,
    )!;
    engine.handleTap(correctTile.id, state.timeRemaining);
    expect(engine.handleWrongAnswer().state.status).toBe('paused');
    engine.resumeGame();
    expect(engine.handleWrongAnswer().state.status).toBe('paused');
    engine.resumeGame();
    const result = engine.handleWrongAnswer();
    expect(result.state.status).toBe('reviveOffer');
    expect(result.state.lives).toBe(0);
    expect(result.state.combo).toBe(0);
    expect(result.state.highestCombo).toBe(1);
  });

  it('freezes round time while the revive offer is active', () => {
    const engine = createEngine();
    engine.startGame();
    engine.handleWrongAnswer();
    engine.resumeGame();
    engine.handleWrongAnswer();
    engine.resumeGame();
    const offer = engine.handleWrongAnswer().state;
    expect(engine.setTimeRemaining(0)).toMatchObject({
      status: 'reviveOffer',
      timeRemaining: offer.timeRemaining,
    });
    expect(engine.grantRevive().timeRemaining).toBeGreaterThan(0);
  });

  it('revives once after a verified reward and preserves score and level', () => {
    const engine = createEngine();
    let state = engine.startGame();
    const right = state.tiles.find((tile) => tile.color === state.targetColor)!;
    state = engine.handleTap(right.id, state.timeRemaining).state;
    const score = state.score;
    const runLevel = state.runLevel;
    const gamesPlayed = state.gamesPlayed;
    engine.handleWrongAnswer();
    engine.resumeGame();
    engine.handleWrongAnswer();
    engine.resumeGame();
    engine.handleWrongAnswer();
    state = engine.grantRevive();
    expect(state).toMatchObject({
      status: 'playing',
      lives: 1,
      revivesUsed: 1,
      score,
      runLevel,
      gamesPlayed,
    });
    expect(engine.grantRevive()).toMatchObject({ lives: 1, revivesUsed: 1 });
    engine.handleWrongAnswer();
    expect(engine.handleWrongAnswer().state.status).toBe('gameOver');
  });

  it('does not grant a revive unless an offer is active and resets session lives', () => {
    const engine = createEngine();
    expect(engine.grantRevive().lives).toBe(3);
    engine.startGame();
    engine.handleWrongAnswer();
    engine.handleWrongAnswer();
    engine.handleWrongAnswer();
    expect(engine.startGame()).toMatchObject({ lives: 3, revivesUsed: 0 });
  });

  it('preserves run level and resets timer difficulty on a lost life', () => {
    const engine = createEngine();
    let state = engine.startGame();
    for (let answer = 0; answer < 5; answer += 1) {
      const right = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(right.id, state.timeRemaining).state;
    }
    const { score, runLevel } = state;
    expect(state.timerDifficultyLevel).toBeGreaterThan(1);
    state = engine.handleWrongAnswer().state;
    expect(state).toMatchObject({
      score,
      runLevel,
      timerDifficultyLevel: 1,
      timerDifficultyScore: 0,
      timeRemaining: 1500,
      lives: 2,
      combo: 0,
    });
    engine.endGame();
    expect(engine.getResult()).toMatchObject({ score, bestScore: score });
  });

  it('continues run progression independently after multiple life losses', () => {
    const engine = createEngine();
    let state = engine.startGame();
    for (let answer = 0; answer < 7; answer += 1) {
      const right = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(right.id, state.timeRemaining).state;
    }
    const firstRunLevel = state.runLevel;
    expect(firstRunLevel).toBeGreaterThan(1);

    state = engine.handleWrongAnswer().state;
    expect(state).toMatchObject({
      runLevel: firstRunLevel,
      timerDifficultyLevel: 1,
    });
    state = engine.resumeGame();
    for (let answer = 0; answer < 6; answer += 1) {
      const right = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(right.id, state.timeRemaining).state;
    }
    const secondRunLevel = state.runLevel;
    expect(secondRunLevel).toBeGreaterThan(firstRunLevel);
    expect(state.timerDifficultyLevel).toBeGreaterThan(1);

    state = engine.handleWrongAnswer().state;
    expect(state).toMatchObject({
      runLevel: secondRunLevel,
      timerDifficultyLevel: 1,
    });
  });

  it('resets timer difficulty after a rewarded continue while preserving run level and score', () => {
    const engine = createEngine();
    let state = engine.startGame();
    for (let answer = 0; answer < 7; answer += 1) {
      const right = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(right.id, state.timeRemaining).state;
    }
    const { runLevel, score } = state;
    engine.handleWrongAnswer();
    engine.resumeGame();
    engine.handleWrongAnswer();
    engine.resumeGame();
    state = engine.handleWrongAnswer().state;
    expect(state.status).toBe('reviveOffer');
    state = engine.grantRevive();
    expect(state).toMatchObject({
      runLevel,
      timerDifficultyLevel: 1,
      timerDifficultyScore: 0,
      timeRemaining: 1500,
      score,
      lives: 1,
    });
  });

  it('updates the high score when a game ends', () => {
    const engine = createEngine(50);
    const state = engine.startGame();
    const correctTile = state.tiles.find(
      (tile) => tile.color === state.targetColor,
    )!;
    engine.handleTap(correctTile.id, state.timeRemaining);
    const finalState = engine.endGame();
    expect(finalState.bestScore).toBe(finalState.score);
  });

  it('retains a persisted best score', () => {
    const engine = createEngine();
    expect(engine.setBestScore(900).bestScore).toBe(900);
  });

  it('has no timers in its pure logic', () => {
    const engine = createEngine();
    const state = engine.startGame();
    expect(engine.getState().timeRemaining).toBe(state.timeRemaining);
  });

  it('increases difficulty and generates a new valid round after scoring', () => {
    const engine = createEngine();
    let state = engine.startGame();
    for (let answer = 0; answer < 5; answer += 1) {
      const correctTile = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(correctTile.id, state.timeRemaining).state;
    }
    expect(state.runLevel).toBeGreaterThan(1);
    expect(state.timerDifficultyLevel).toBeGreaterThan(1);
    expect(state.tiles).toHaveLength(6);
    expect(state.tiles.some((tile) => tile.color === state.targetColor)).toBe(
      true,
    );
  });

  it('uses timer difficulty level to set round duration', () => {
    const engine = createEngine();
    let state = engine.startGame();
    for (let answer = 0; answer < 5; answer += 1) {
      const right = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(right.id, state.timeRemaining).state;
    }
    expect(state.timerDifficultyLevel).toBe(3);
    expect(state.timeRemaining).toBe(1200);
  });

  it('resets both progression values only when a new game starts', () => {
    const engine = createEngine();
    let state = engine.startGame();
    for (let answer = 0; answer < 7; answer += 1) {
      const right = state.tiles.find(
        (tile) => tile.color === state.targetColor,
      )!;
      state = engine.handleTap(right.id, state.timeRemaining).state;
    }
    expect(state.runLevel).toBeGreaterThan(1);
    state = engine.startGame();
    expect(state).toMatchObject({
      score: 0,
      runLevel: 1,
      timerDifficultyLevel: 1,
      timerDifficultyScore: 0,
      lives: 3,
    });
  });
});
