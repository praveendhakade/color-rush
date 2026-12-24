import { useEffect, useState } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ColorTile } from '@/src/components/ColorTile';
import { PrimaryButton } from '@/src/components/PrimaryButton';
import { COLOR_CONFIG } from '@/src/game/config';
import { DifficultyManager } from '@/src/game/DifficultyManager';
import type { DifficultyMode, GameState } from '@/src/game/types';

export const GameplayScreen = ({
  state,
  difficultyMode,
  scoreScale,
  onTap,
  onPause,
  onResume,
  onRestart,
  onHome,
  onRevive,
  reviveBusy,
  reviveMessage,
  onEndGame,
}: {
  state: GameState;
  difficultyMode: DifficultyMode;
  scoreScale: Animated.Value;
  onTap: (tileId: string) => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
  onRevive: () => void;
  reviveBusy: boolean;
  reviveMessage: string | null;
  onEndGame: () => void;
}) => {
  const [gridSize, setGridSize] = useState({ width: 0, height: 0 });
  const [lifeScale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (state.lives < 3) {
      Animated.sequence([
        Animated.timing(lifeScale, {
          toValue: 1.25,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(lifeScale, {
          toValue: 1,
          duration: 130,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [lifeScale, state.lives]);
  const target = state.targetColor ? COLOR_CONFIG[state.targetColor] : null;
  const columns = Math.min(3, state.tiles.length);
  const rows = Math.ceil(state.tiles.length / columns);
  const roundDuration = new DifficultyManager(
    undefined,
    difficultyMode,
  ).forLevel(state.timerDifficultyLevel).responseTimeMs;
  const tileSize =
    gridSize.width > 0 && gridSize.height > 0
      ? Math.floor(
          Math.min(
            136,
            (gridSize.width - 12 * (columns - 1)) / columns,
            (gridSize.height - 12 * (rows - 1)) / rows,
          ),
        )
      : 96;
  const updateGridSize = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setGridSize((current) =>
      current.width === width && current.height === height
        ? current
        : { width, height },
    );
  };
  const progress =
    `${Math.max(0, Math.round((state.timeRemaining / roundDuration) * 100))}%` as `${number}%`;

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.game}>
        <View style={styles.headerRow}>
          <Animated.View
            accessibilityLabel={`${state.lives} lives remaining`}
            accessibilityRole="text"
            style={[styles.lives, { transform: [{ scale: lifeScale }] }]}
          >
            {[0, 1, 2].map((index) => (
              <Text
                key={index}
                style={index < state.lives ? styles.heart : styles.lostHeart}
              >
                {index < state.lives ? '\u2665' : '\u2661'}
              </Text>
            ))}
          </Animated.View>
          <Text
            accessibilityLabel="Pause game"
            accessibilityRole="button"
            onPress={onPause}
            style={styles.pauseButton}
          >
            {'\u23f8'}
          </Text>
          <Text style={styles.level}>LEVEL {state.runLevel}</Text>
        </View>
        <View style={styles.scoreRow}>
          {state.combo > 0 ? (
            <Text style={styles.combo}>COMBO x{state.combo}</Text>
          ) : (
            <View />
          )}
          <Animated.Text
            style={[styles.score, { transform: [{ scale: scoreScale }] }]}
          >
            SCORE {state.score}
          </Animated.Text>
          <View />
        </View>
        <View
          accessibilityLabel={`Time remaining ${state.timeRemaining} milliseconds`}
          style={styles.timerTrack}
        >
          <View style={[styles.timerFill, { width: progress }]} />
        </View>
        <Text style={styles.instruction}>
          TAP <Text style={{ color: target?.hex }}>{target?.label}</Text>
        </Text>
        <Text style={styles.a11yHint}>
          Choose the tile labeled {target?.label}.
        </Text>
        <View onLayout={updateGridSize} style={styles.grid}>
          {state.tiles.map((tile) => (
            <View key={tile.id} style={{ width: tileSize, height: tileSize }}>
              <ColorTile tile={tile} onPress={onTap} />
            </View>
          ))}
        </View>
      </View>
      {state.status === 'paused' && (
        <View accessibilityViewIsModal style={styles.pauseOverlay}>
          {state.lifeLostPause ? (
            <>
              <Text style={styles.title}>DON&apos;T GIVE UP!</Text>
              <Text style={styles.pauseScore}>
                YOU&apos;VE GOT {state.lives}{' '}
                {state.lives === 1 ? 'LIFE' : 'LIVES'} LEFT
              </Text>
              <PrimaryButton label="TAP TO CONTINUE" onPress={onResume} />
              <PrimaryButton label="RESTART" onPress={onRestart} />
              <PrimaryButton label="HOME" onPress={onHome} />
            </>
          ) : (
            <>
              <Text style={styles.title}>PAUSED</Text>
              <Text style={styles.pauseScore}>SCORE {state.score}</Text>
              <PrimaryButton label="RESUME" onPress={onResume} />
              <PrimaryButton label="RESTART" onPress={onRestart} />
              <PrimaryButton label="HOME" onPress={onHome} />
            </>
          )}
        </View>
      )}
      {state.status === 'reviveOffer' && (
        <View accessibilityViewIsModal style={styles.pauseOverlay}>
          <Text style={styles.title}>DON&apos;T GIVE UP!</Text>
          <Text style={styles.pauseScore}>OUT OF LIVES</Text>
          <Text style={styles.reviveScore}>
            YOUR CURRENT RUN{`\n`}SCORE: {state.score}
          </Text>
          <Text style={styles.adNote}>WATCH AN AD TO GET 1 EXTRA LIFE</Text>
          {reviveMessage && (
            <Text accessibilityRole="alert" style={styles.reviveMessage}>
              {reviveMessage}
            </Text>
          )}
          <PrimaryButton
            testID="rewarded-revive-button"
            label={
              reviveBusy ? 'LOADING REWARDED AD...' : 'WATCH AD - GET +1 LIFE'
            }
            onPress={onRevive}
            disabled={reviveBusy}
          />
          <PrimaryButton label="END GAME" onPress={onEndGame} />
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  page: { backgroundColor: '#17142E', flex: 1 },
  game: { flex: 1, padding: 20 },
  pauseOverlay: {
    alignItems: 'stretch',
    backgroundColor: 'rgba(23, 20, 46, 0.82)',
    gap: 24,
    justifyContent: 'center',
    padding: 28,
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 40,
    fontWeight: '900',
    textAlign: 'center',
  },
  pauseScore: {
    color: '#C4C1E0',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  headerRow: { alignItems: 'center', flexDirection: 'row' },
  scoreRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
    position: 'relative',
  },
  score: {
    color: '#FFFFFF',
    flex: 1,
    fontSize: 23,
    fontWeight: '900',
    textAlign: 'center',
  },
  level: {
    color: '#C4C1E0',
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'right',
  },
  lives: { flex: 1, flexDirection: 'row', gap: 7 },
  heart: { color: '#FB7185', fontSize: 26, fontWeight: '900' },
  lostHeart: { color: '#6B6684', fontSize: 26, fontWeight: '900' },
  pauseButton: {
    backgroundColor: '#353052',
    borderRadius: 22,
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    height: 44,
    lineHeight: 44,
    overflow: 'hidden',
    textAlign: 'center',
    width: 44,
  },
  reviveScore: {
    color: '#FDE047',
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
  },
  adNote: {
    color: '#AAA6C8',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  reviveMessage: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  combo: {
    color: '#FDE047',
    fontSize: 17,
    fontWeight: '900',
    left: 0,
    position: 'absolute',
  },
  timerTrack: {
    backgroundColor: '#353052',
    borderRadius: 6,
    height: 9,
    marginTop: 15,
    overflow: 'hidden',
  },
  timerFill: { backgroundColor: '#FDE047', height: '100%' },
  instruction: {
    color: '#FFFFFF',
    fontSize: 31,
    fontWeight: '900',
    marginTop: 36,
    textAlign: 'center',
  },
  a11yHint: {
    color: '#AAA6C8',
    fontSize: 14,
    marginTop: 7,
    textAlign: 'center',
  },
  grid: {
    alignContent: 'flex-end',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
    marginTop: 28,
    paddingBottom: 8,
  },
});
