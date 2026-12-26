export const nextRewardedInterstitialLevel = (runLevel: number): number =>
  runLevel < 15 ? 15 : Math.ceil((runLevel + 1) / 10) * 10 + 5;

export const crossedRewardedInterstitialLevel = (
  previousRunLevel: number,
  currentRunLevel: number,
  nextMilestone: number,
): boolean =>
  previousRunLevel < nextMilestone && currentRunLevel >= nextMilestone;
