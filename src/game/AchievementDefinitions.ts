export type AchievementCategory =
  'Progression' | 'Precision' | 'Combo & Score' | 'Resilience' | 'Dedication';
export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  target: number;
  points: number;
  icon: string;
}
export const ACHIEVEMENTS: AchievementDefinition[] = [
  ...(
    [
      ['first_rush', 'First Rush', 5, 10],
      ['rising_star', 'Rising Star', 10, 15],
      ['color_pro', 'Color Pro', 15, 20],
      ['high_voltage', 'High Voltage', 25, 25],
      ['legendary_rush', 'Legendary Rush', 40, 30],
    ] as const
  ).map(([id, name, target, points]) => ({
    id,
    name,
    target,
    points,
    category: 'Progression' as const,
    description: `Reach Run Level ${target}.`,
    icon: '⚡',
  })),
  ...(
    [
      ['warm_up', 'Warm Up', 10, 10],
      ['sharp_eyes', 'Sharp Eyes', 25, 15],
      ['flawless', 'Flawless', 50, 20],
    ] as const
  ).map(([id, name, target, points]) => ({
    id,
    name,
    target,
    points,
    category: 'Precision' as const,
    description: `Complete ${target} consecutive correct rounds.`,
    icon: '🎯',
  })),
  {
    id: 'no_mistakes',
    name: 'No Mistakes',
    target: 20,
    points: 25,
    category: 'Precision',
    description: 'Complete 20 rounds without a wrong tap.',
    icon: '✨',
  },
  {
    id: 'lightning_fast',
    name: 'Lightning Fast',
    target: 10,
    points: 30,
    category: 'Precision',
    description: 'Complete 10 rounds with at least half your timer left.',
    icon: '⏱️',
  },
  ...(
    [
      ['combo_starter', 'Combo Starter', 5, 10],
      ['combo_pro', 'Combo Pro', 10, 15],
      ['combo_master', 'Combo Master', 20, 20],
    ] as const
  ).map(([id, name, target, points]) => ({
    id,
    name,
    target,
    points,
    category: 'Combo & Score' as const,
    description: `Reach combo ${target}.`,
    icon: '🔥',
  })),
  ...(
    [
      ['score_chaser', 'Score Chaser', 1000, 25],
      ['score_hunter', 'Score Hunter', 2500, 30],
    ] as const
  ).map(([id, name, target, points]) => ({
    id,
    name,
    target,
    points,
    category: 'Combo & Score' as const,
    description: `Score ${target.toLocaleString()} points in one run.`,
    icon: '🏆',
  })),
  {
    id: 'second_wind',
    name: 'Second Wind',
    target: 5,
    points: 15,
    category: 'Resilience',
    description: 'Complete 5 rounds after using a continue.',
    icon: '💚',
  },
  {
    id: 'comeback_kid',
    name: 'Comeback Kid',
    target: 5,
    points: 20,
    category: 'Resilience',
    description: 'Gain 5 Run Levels after using a continue.',
    icon: '↗️',
  },
  {
    id: 'survivor',
    name: 'Survivor',
    target: 10,
    points: 25,
    category: 'Resilience',
    description: 'Reach Run Level 10 without a rewarded continue.',
    icon: '🛡️',
  },
  {
    id: 'unbroken',
    name: 'Unbroken',
    target: 15,
    points: 30,
    category: 'Resilience',
    description: 'Complete 15 rounds without losing a life.',
    icon: '💎',
  },
  ...(
    [
      ['first_game', 'First Game', 1, 10],
      ['regular_player', 'Regular Player', 10, 15],
      ['veteran', 'Veteran', 50, 20],
    ] as const
  ).map(([id, name, target, points]) => ({
    id,
    name,
    target,
    points,
    category: 'Dedication' as const,
    description: `Start ${target} game${target === 1 ? '' : ' runs'}.`,
    icon: '🎮',
  })),
  ...(
    [
      ['daily_rush', 'Daily Rush', 3, 25],
      ['dedicated', 'Dedicated', 7, 30],
    ] as const
  ).map(([id, name, target, points]) => ({
    id,
    name,
    target,
    points,
    category: 'Dedication' as const,
    description: `Play on ${target} different calendar days.`,
    icon: '📅',
  })),
];
// Local placeholder cosmetics use high contrast solid colors and emoji marks until bespoke artwork is added.
export const COSMETICS = [
  {
    id: 'neon_grid',
    name: 'Neon Grid',
    type: 'background' as const,
    points: 30,
    color: '#18234A',
  },
  {
    id: 'sunset_rush',
    name: 'Sunset Rush',
    type: 'background' as const,
    points: 80,
    color: '#452343',
  },
  {
    id: 'pixel_arcade',
    name: 'Pixel Arcade',
    type: 'background' as const,
    points: 150,
    color: '#173B3D',
  },
  {
    id: 'lightning',
    name: 'Lightning',
    type: 'avatar' as const,
    points: 230,
    color: '#FDE047',
    emoji: '⚡',
  },
  {
    id: 'prism',
    name: 'Prism',
    type: 'avatar' as const,
    points: 330,
    color: '#C4B5FD',
    emoji: '🔮',
  },
  {
    id: 'legend',
    name: 'Legend',
    type: 'avatar' as const,
    points: 450,
    color: '#F9A8D4',
    emoji: '👑',
  },
];
