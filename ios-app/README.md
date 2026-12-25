# Cheffo Doggo for iPhone

Expo app that shows cheffodoggo.com and sells Premium through StoreKit. Builds 1 and 2 were made from a local copy that never reached GitHub. This folder was rebuilt from `codex/cheffo-ios-preview-20261127` plus build 2's published configuration, so compare it with that local copy before replacing either.

- **Build number:** `app.json`. It also goes into the user agent (`CheffoDoggoIOS/<build>`); the website offers Apple plans from build 3 (`src/utils/distribution.ts`).
- **Checks:** `npm test`, `npm run typecheck`, `npm run export:ios`.
- **Build:** EAS profile `production`, base directory `ios-app`.

## Before Premium can be sold

1. Apply `supabase/migrations/20261225220000_apple_memberships.sql` before deploying the server code that reads it.
2. In App Store Connect, create one subscription group with `com.cheffodoggo.app.premium.monthly` and `com.cheffodoggo.app.premium.yearly`.
3. In Vercel, set `APPLE_IAP_KEY`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER` and `APPLE_ROOTS_BASE64`. Never put them in source or chat.
4. Set both notification URLs (Version 2) to `https://cheffodoggo.com/api/apple/notifications`.
5. Test on TestFlight: buy, cancel, restore after reinstall, wrong account, renewal, refund.
