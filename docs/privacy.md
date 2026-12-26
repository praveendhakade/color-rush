# Privacy draft - review required

Color Rush stores player display names, built-in avatar IDs, individual score records and statistics, and game preferences in application storage on the device. Existing installations migrate saved best scores and available aggregate statistics to a local "Player 1" profile. The app has no account system, analytics SDK, backend, or online leaderboard.

The app includes Google's Google Mobile Ads SDK for a native ad in the Home screen and optional rewarded video ads. Players can choose to request a rewarded video for an extra life at game over or at levels 15, 25, 35, and every ten levels afterward. Google states that the SDK may automatically collect and share IP address, user product interactions, diagnostics, and device/account identifiers for advertising, analytics, and fraud prevention. The app uses Google's User Messaging Platform consent flow before initializing ads; privacy options are available in Settings when required by the consent configuration. Review Google's [Google Play data disclosure](https://developers.google.com/admob/android/privacy/play-data-disclosure) and configure consent and privacy messages in AdMob before release.

Local profiles and scores may be lost if the user clears application data or uninstalls the app. Backup and restore are not currently available.

Before release, review this document against the final app behavior and Google Play's current Data safety requirements. Confirm SDK data practices, consent messages, data retention and sharing details, and applicable privacy choices against the final AdMob configuration. Do not make legal or policy-compliance claims from this draft.
