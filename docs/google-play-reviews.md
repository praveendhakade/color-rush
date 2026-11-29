# Google Play reviews

Color Rush uses Expo SDK 57's `expo-store-review` native module, which delegates
the automatic review UI to Google Play. The dependency is included in the app
binary, so a new EAS development, preview, or production build is required;
Expo Go and binaries built before this dependency was added cannot run the
native flow.

## Eligibility policy

The initial app-wide defaults live in `src/services/ReviewService.ts`:

- At least 5 successfully saved completed games.
- At least 3 cold app sessions (one count per app process launch).
- At least 2 days since the first recorded launch.
- At least 90 days between automatic API attempts.
- At most 2 automatic API attempts per installation.

The request is considered only after a new personal best is saved for the
player who started that run, and when that player returns to Home. Review state
uses its own AsyncStorage key, separate from local player records. These values
are product safeguards; Google Play applies its own quota and decides whether
to show the dialog. The API result cannot establish whether a dialog appeared
or a review was submitted.

The Rate Us option is independent of eligibility and opens the Play Store
listing (`market://`) with an HTTPS fallback.

## What to validate locally

Jest tests mock the review API and cover eligibility thresholds, a new-best
gate, cooldown and attempt limits, failure/unavailable API handling, and the
Rate Us listing fallback. They do not display Google's UI. Android emulators
without Play Store/Play services and local development installs cannot prove
that Google Play will show the review dialog.

## Validate through Google Play

1. Build a new Android binary and upload it to the app's internal test track.
2. Add the tester account to the track and install the app from its Play Store
   opt-in listing. The app must appear in that account's Play library.
3. Use a device with Google Play Store and Google Play services, and make the
   tester account the selected primary Play Store account. The account must
   not already have a review for the app.
4. Satisfy Color Rush's local gates (five saved games, three app launches, two
   days since first launch, and a new personal best), then return Home.
5. Treat a missing dialog as inconclusive: Play can suppress UI independently.
   Internal test tracks do not enforce its normal quota, but eligibility and
   account/device requirements still apply.

Google documents internal app sharing as a way to exercise the integration,
but reviews cannot be submitted from an internal-app-sharing installation. A
Play-installed internal-test build is the clearer end-to-end check. Automated
tests and local builds validate app-side decisions; only a Play-distributed
build can validate the actual Play review surface.

See Google's [In-App Reviews API guide](https://developer.android.com/guide/playcore/in-app-review)
and [testing guide](https://developer.android.com/guide/playcore/in-app-review/test)
for current account, device, and track requirements.
