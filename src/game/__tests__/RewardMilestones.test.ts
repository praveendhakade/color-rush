import {
  crossedRewardedInterstitialLevel,
  nextRewardedInterstitialLevel,
} from '../RewardMilestones';

describe('rewarded interstitial milestones', () => {
  it('sets the first milestone at 15 and advances every ten run levels', () => {
    expect(nextRewardedInterstitialLevel(1)).toBe(15);
    expect(nextRewardedInterstitialLevel(15)).toBe(25);
    expect(nextRewardedInterstitialLevel(25)).toBe(35);
  });

  it('fires once when run level crosses the next milestone', () => {
    expect(crossedRewardedInterstitialLevel(14, 15, 15)).toBe(true);
    expect(crossedRewardedInterstitialLevel(15, 15, 25)).toBe(false);
    expect(crossedRewardedInterstitialLevel(24, 25, 25)).toBe(true);
  });

  it('does not fire when only timer difficulty resets', () => {
    const runLevelBefore = 25;
    const runLevelAfter = 25;
    const nextMilestone = nextRewardedInterstitialLevel(runLevelBefore);
    expect(
      crossedRewardedInterstitialLevel(
        runLevelBefore,
        runLevelAfter,
        nextMilestone,
      ),
    ).toBe(false);
  });
});
