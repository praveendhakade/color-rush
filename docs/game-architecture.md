# Game architecture: lives and rewarded revive

`GameEngine` remains the source of truth for the run. Its explicit status covers idle, countdown, playing, paused, revive offer, and game over. Session state adds lives and revives used; neither value is persisted. New games receive `LIVES_CONFIG.initialLives` and zero revives.

An incorrect tile or expired round uses the same life-loss transition. Each round accepts one answer, then locks stale callbacks. A surviving mistake resets combo and generates a safe round at the current level while preserving score. At zero lives, the engine enters `reviveOffer` when the player is eligible. The timer is stopped while paused or offering a revive, and restarted with the generated round after a successful revive.

`RewardedAdService` is the UI-facing AdMob boundary. It requests consent through Google's UMP flow before initializing Mobile Ads, preloads an Android rewarded ad before a run, and waits for the SDK reward callback and ad dismissal before returning a reward. Closing without the reward callback, a load/show error, missing production configuration, or unavailable consent cannot grant a life. `GameEngine.grantRevive()` independently checks eligibility and the one-revive limit; the app also ignores duplicate transaction IDs.

`RewardedInterstitialService` uses the same consent-initialized SDK and a separate rewarded-interstitial unit. When a run reaches level 15 and every ten levels afterward, the game pauses and offers the player one extra life for watching the ad. The bonus life is added only after the SDK reward callback and ad dismissal; skipping or failing to load resumes the run without changing lives.

Development and preview builds use Google's test app and rewarded-ad IDs. Production builds require `ADMOB_ANDROID_APP_ID`, `ADMOB_REWARDED_ANDROID_ID`, and `ADMOB_REWARDED_INTERSTITIAL_ANDROID_ID` in the EAS production environment; test IDs are never selected for production. Native config changes require a new development build. Review AdMob Privacy & messaging, the privacy policy, and Play Console Data safety declarations before shipping the SDK.

The app persists best score, games played, and highest combo when a run ends, using the existing local settings store. Active lives and revive count reset on every new game.
