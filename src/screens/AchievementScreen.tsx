import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArcadeBackground } from '../components/ArcadeBackground';
import {
  ACHIEVEMENTS,
  COSMETICS,
  type AchievementCategory,
} from '../game/AchievementDefinitions';
import {
  progressFor,
  type AchievementRecord,
  type AchievementRun,
} from '../services/AchievementService';
import { PrimaryButton } from '../components/PrimaryButton';
const CATEGORIES = [
  'All',
  'Progression',
  'Precision',
  'Combo & Score',
  'Resilience',
  'Dedication',
] as const;
export const AchievementScreen = ({
  record,
  run,
  onBack,
  onEquipBackground,
  onEquipAvatar,
}: {
  record: AchievementRecord;
  run: AchievementRun;
  onBack: () => void;
  onEquipBackground: (id: string) => void;
  onEquipAvatar: (id: string) => void;
}) => {
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const ordered = useMemo(
    () =>
      ACHIEVEMENTS.filter(
        (a) =>
          filter === 'All' || a.category === (filter as AchievementCategory),
      ).sort(
        (a, b) =>
          Number(record.unlockedIds.includes(b.id)) -
            Number(record.unlockedIds.includes(a.id)) ||
          ACHIEVEMENTS.indexOf(a) - ACHIEVEMENTS.indexOf(b),
      ),
    [filter, record.unlockedIds],
  );
  const unlocked = record.unlockedIds.length;
  const next = COSMETICS.find((c) => !record.unlockedCosmetics.includes(c.id));
  const prev = [...COSMETICS]
    .reverse()
    .find((c) => record.unlockedCosmetics.includes(c.id));
  const pct = next
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((record.points - (prev?.points ?? 0)) /
              (next.points - (prev?.points ?? 0))) *
              100,
          ),
        ),
      )
    : 100;
  return (
    <ArcadeBackground>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>ACHIEVEMENTS</Text>
        <Text style={s.subtitle}>Your rush. Your milestones.</Text>
        <View style={s.summary}>
          <Text style={s.points}>{record.points} POINTS</Text>
          <Text style={s.info}>
            {unlocked} / 24 unlocked · {Math.round((unlocked / 24) * 100)}%
            complete
          </Text>
          <View style={s.track}>
            <View style={[s.fill, { width: `${pct}%` }]} />
          </View>
          <View style={s.row}>
            <Text style={s.info}>
              {next
                ? `${next.name} at ${next.points} points · ${Math.max(0, next.points - record.points)} to go`
                : 'All cosmetics unlocked!'}
            </Text>
            {next && (
              <Text style={{ fontSize: 22, color: next.color }}>
                {next.emoji ?? '▦'}
              </Text>
            )}
          </View>
        </View>
        <Text style={s.heading}>COSMETICS</Text>
        <View style={s.cosmetics}>
          {COSMETICS.map((c) => {
            const got = record.unlockedCosmetics.includes(c.id);
            return (
              <View key={c.id} style={s.cosmetic}>
                <Text style={{ fontSize: 20 }}>{c.emoji ?? '▦'}</Text>
                <Text style={s.cardTitle}>{c.name}</Text>
                <Text style={s.info}>
                  {got ? 'UNLOCKED' : `${c.points} points`}
                </Text>
                {got && (
                  <Pressable
                    onPress={() =>
                      c.type === 'avatar'
                        ? onEquipAvatar(c.id)
                        : onEquipBackground(c.id)
                    }
                  >
                    <Text style={s.action}>
                      {(c.type === 'avatar'
                        ? record.equippedAvatar
                        : record.equippedBackground) === c.id
                        ? 'EQUIPPED'
                        : 'EQUIP'}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.filters}
        >
          {CATEGORIES.map((c) => (
            <Pressable
              key={c}
              onPress={() => setFilter(c)}
              style={[s.filter, filter === c && s.selected]}
            >
              <Text style={s.filterText}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {ordered.map((a) => {
          const got = record.unlockedIds.includes(a.id);
          const value = got ? a.target : progressFor(a, record, run);
          return (
            <View key={a.id} style={[s.card, got && s.cardWon]}>
              <View style={s.row}>
                <Text style={s.icon}>{a.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardTitle}>{a.name}</Text>
                  <Text style={s.info}>{a.description}</Text>
                </View>
                <Text style={s.reward}>{a.points} PTS</Text>
              </View>
              <View style={s.track}>
                <View
                  style={[
                    s.fill,
                    got && s.wonFill,
                    { width: `${Math.min(100, (value / a.target) * 100)}%` },
                  ]}
                />
              </View>
              <View style={s.row}>
                <Text style={s.info}>
                  {value} / {a.target}
                </Text>
                <Text style={[s.info, got && s.earned]}>
                  {got ? 'REWARD EARNED' : 'LOCKED'}
                </Text>
              </View>
            </View>
          );
        })}
        <PrimaryButton label="BACK" onPress={onBack} />
      </ScrollView>
    </ArcadeBackground>
  );
};
const s = StyleSheet.create({
  content: { gap: 12, padding: 18, paddingBottom: 28 },
  title: {
    color: '#FFF',
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 12,
  },
  subtitle: { color: '#AAA4C5', textAlign: 'center', marginBottom: 4 },
  summary: {
    backgroundColor: '#211B3B',
    borderColor: '#51476F',
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 9,
  },
  points: { color: '#FDE047', fontSize: 22, fontWeight: '900' },
  info: { color: '#B8B2CC', fontSize: 11 },
  track: {
    height: 7,
    backgroundColor: '#393153',
    borderRadius: 6,
    overflow: 'hidden',
    marginVertical: 5,
  },
  fill: { height: '100%', backgroundColor: '#4DEBFF', borderRadius: 6 },
  heading: {
    color: '#A78BFA',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginTop: 5,
  },
  cosmetics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cosmetic: {
    width: '31%',
    minWidth: 95,
    flexGrow: 1,
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1C1933',
    borderColor: '#352E53',
    borderWidth: 1,
    borderRadius: 13,
    padding: 8,
  },
  card: {
    backgroundColor: '#1C1933',
    borderColor: '#352E53',
    borderWidth: 1,
    borderRadius: 15,
    padding: 12,
    gap: 5,
  },
  cardWon: { borderColor: '#39766D' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  icon: { fontSize: 22, width: 30 },
  cardTitle: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  reward: { color: '#FDE047', fontSize: 10, fontWeight: '900' },
  earned: { color: '#4DEBFF', fontWeight: '900' },
  wonFill: { backgroundColor: '#4ADE80' },
  filters: { gap: 7, paddingVertical: 4 },
  filter: {
    backgroundColor: '#211B3B',
    borderColor: '#403958',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selected: { backgroundColor: '#453879', borderColor: '#A78BFA' },
  filterText: { color: '#EEE9FF', fontSize: 11, fontWeight: '700' },
  action: { color: '#4DEBFF', fontWeight: '900', fontSize: 10, marginTop: 3 },
});
