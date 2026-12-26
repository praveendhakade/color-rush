import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import App from '@/app/index';

jest.mock('react-native-google-mobile-ads', () => ({
  BannerAd: () => null,
  BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: 'ANCHORED_ADAPTIVE_BANNER' },
  TestIds: { BANNER: 'test-banner' },
}));

jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({
    play: jest.fn(),
    seekTo: jest.fn().mockResolvedValue(undefined),
  }),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/src/hooks/useReducedMotion', () => ({
  useReducedMotion: () => true,
}));

jest.mock('@/src/services/RewardedAdService', () => ({
  rewardedAdService: {
    isAvailable: jest.fn().mockResolvedValue(true),
    initializeAds: jest.fn().mockResolvedValue(true),
    prepare: jest.fn().mockResolvedValue(true),
    isPrivacyOptionsRequired: jest.fn().mockReturnValue(false),
    showPrivacyOptions: jest.fn().mockResolvedValue(undefined),
    showRewardedAd: jest.fn().mockResolvedValue({
      status: 'rewarded',
      transactionId: 'gameplay-test-reward',
    }),
  },
}));

jest.mock('@/src/services/RewardedInterstitialService', () => ({
  rewardedInterstitialService: {
    prepare: jest.fn().mockResolvedValue(false),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(null),
}));

const COLORS = ['RED', 'BLUE', 'GREEN', 'YELLOW', 'PURPLE', 'ORANGE'] as const;

const getTarget = (
  view: ReturnType<typeof render>,
): (typeof COLORS)[number] => {
  const hint = view.UNSAFE_root.findAllByType(Text).find((node) => {
    const children = node.props.children;
    return (
      Array.isArray(children) && children[0] === 'Choose the tile labeled '
    );
  });
  if (!hint) throw new Error('The game target was not rendered.');
  const children = hint.props.children as unknown[];
  const target = children.find(
    (child): child is (typeof COLORS)[number] =>
      typeof child === 'string' &&
      COLORS.includes(child as (typeof COLORS)[number]),
  );
  if (!target) throw new Error('The game target was not rendered.');
  return target;
};

const getWrongTarget = (
  view: ReturnType<typeof render>,
  target: (typeof COLORS)[number],
): (typeof COLORS)[number] => {
  const wrongTarget = COLORS.find(
    (color) =>
      color !== target &&
      view.UNSAFE_root.findAllByProps({ accessibilityLabel: `${color} tile` })
        .length > 0,
  );
  if (!wrongTarget) throw new Error('The game did not render a decoy tile.');
  return wrongTarget;
};

const makeMistakes = async (view: ReturnType<typeof render>, count: number) => {
  for (let life = 0; life < count; life += 1) {
    await waitFor(() => expect(getTarget(view)).toBeTruthy());
    let wrongTarget: (typeof COLORS)[number] | undefined;
    await waitFor(() => {
      wrongTarget = getWrongTarget(view, getTarget(view));
      expect(wrongTarget).toBeTruthy();
    });
    fireEvent.press(
      view.UNSAFE_root.findAllByProps({
        accessibilityLabel: `${wrongTarget} tile`,
      })[0]!,
    );
    const continueButton = view.queryByLabelText('TAP TO CONTINUE');
    if (continueButton) {
      fireEvent.press(continueButton);
      await waitFor(() => expect(getTarget(view)).toBeTruthy());
    }
  }
};

const createFirstPlayer = async (view: ReturnType<typeof render>) => {
  await waitFor(() => expect(view.getByLabelText('Player name')).toBeTruthy());
  fireEvent.changeText(view.getByLabelText('Player name'), 'Player One');
  fireEvent.press(view.getByLabelText('CREATE PLAYER'));
  await waitFor(() => expect(view.getByText('COLOR RUSH')).toBeTruthy());
};

describe('complete gameplay loop', () => {
  it('shows arcade shortcuts and switches between local player cards', async () => {
    const view = render(<App />);
    await createFirstPlayer(view);
    expect(view.getByText('PERSONAL CHALLENGE')).toBeTruthy();
    fireEvent.press(view.getByLabelText('LEADERBOARD'));
    expect(view.getByText('It’s a clean slate!')).toBeTruthy();
    fireEvent.press(view.getByLabelText('BACK TO ARCADE'));

    fireEvent.press(view.getByLabelText('Switch player'));
    fireEvent.press(view.getByLabelText('ADD PLAYER'));
    fireEvent.changeText(view.getByLabelText('Player name'), 'Sam');
    fireEvent.press(view.getByLabelText('Avatar fox'));
    fireEvent.press(view.getByLabelText('SAVE'));
    fireEvent.press(view.getByLabelText('Switch to Sam'));
    expect(view.getByText('Sam')).toBeTruthy();
    expect(view.getByLabelText('PLAY NOW')).toBeTruthy();
  });

  it('moves from home through a scored game to game over, replay, and home', async () => {
    const view = render(<App />);
    await createFirstPlayer(view);

    fireEvent.press(view.getByTestId('play-button'));
    const target = getTarget(view);
    fireEvent.press(view.getAllByLabelText(`${target} tile`)[0]!);
    expect(view.getByText('COMBO x1')).toBeTruthy();
    expect(view.getByText(/SCORE [1-9]/)).toBeTruthy();

    await makeMistakes(view, 3);
    expect(view.getByText("DON'T GIVE UP!")).toBeTruthy();
    expect(view.getByText(/SCORE:/)).toBeTruthy();
    fireEvent.press(view.getByLabelText('END GAME'));
    expect(view.getByText('GAME OVER')).toBeTruthy();

    fireEvent.press(view.getByLabelText('PLAY AGAIN'));
    expect(view.getByText(/TAP/)).toBeTruthy();

    await makeMistakes(view, 3);
    fireEvent.press(view.getByLabelText('END GAME'));
    fireEvent.press(view.getByLabelText('HOME'));
    expect(view.getByText('COLOR RUSH')).toBeTruthy();
    expect(view.getByLabelText('PLAY NOW')).toBeTruthy();
  });

  it('resumes the same run with exactly one life after a confirmed reward', async () => {
    const view = render(<App />);
    await createFirstPlayer(view);
    fireEvent.press(view.getByTestId('play-button'));
    expect(view.getByLabelText('3 lives remaining')).toBeTruthy();
    const target = getTarget(view);
    fireEvent.press(view.getAllByLabelText(`${target} tile`)[0]!);
    expect(
      view.UNSAFE_root.findAllByType(Text).some((node) => {
        const children = node.props.children;
        return (
          Array.isArray(children) &&
          children[0] === 'SCORE ' &&
          children[1] === 200
        );
      }),
    ).toBe(true);
    await makeMistakes(view, 3);
    expect(view.getByText('WATCH AN AD TO GET 1 EXTRA LIFE')).toBeTruthy();
    fireEvent.press(view.getByTestId('rewarded-revive-button'));
    await waitFor(() =>
      expect(
        view.UNSAFE_root.findAllByProps({
          accessibilityLabel: '1 lives remaining',
        }).length,
      ).toBeGreaterThan(0),
    );
    expect(
      view.UNSAFE_root.findAllByType(Text).some((node) => {
        const children = node.props.children;
        return (
          Array.isArray(children) &&
          children[0] === 'SCORE ' &&
          children[1] === 200
        );
      }),
    ).toBe(true);
    expect(
      view.UNSAFE_root.findAllByType(Text).some((node) =>
        node.props.children?.includes?.("DON'T GIVE UP!"),
      ),
    ).toBe(false);

    await makeMistakes(view, 1);
    expect(view.getByText('GAME OVER')).toBeTruthy();
  });

  it('saves difficulty and sound choices from settings', async () => {
    const view = render(<App />);
    await createFirstPlayer(view);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.press(view.getByLabelText('SETTINGS'));

    const soundSwitch = view.getByRole('switch', { name: 'SOUND' });
    expect(soundSwitch.props.accessibilityState.checked).toBe(true);
    fireEvent.press(view.getByRole('button', { name: 'HARD' }));
    fireEvent.press(soundSwitch);
    expect(
      view.getByRole('switch', { name: 'SOUND' }).props.accessibilityState
        .checked,
    ).toBe(false);
    expect(
      view.getByRole('switch', { name: 'HAPTICS' }).props.accessibilityState
        .checked,
    ).toBe(true);
    expect(
      view.getByRole('button', { name: 'HARD' }).props.accessibilityState
        .selected,
    ).toBe(true);

    fireEvent.press(view.getByLabelText('BACK TO ARCADE'));
    fireEvent.press(view.getByTestId('play-button'));
    expect(view.getByText(/TAP/)).toBeTruthy();
  });
});
