# Cheffo Doggo iOS development preview

This independent Expo / WKWebView shell loads the existing HTTPS website at `https://cheffodoggo.com`. It does not alter the website, backend, Android TWA, or users' accounts. Its provisional bundle ID is `com.cheffodoggo.app.preview`; Apple ownership has not been verified.

## Build and checks

Run `npm ci`, `npm test`, `npm run typecheck`, and `npm run export:ios` here. `ios-simulator-preview` creates a standalone simulator app without Apple distribution signing. `ios-device-preview` requires Apple membership, registered test devices and provisioning. Neither profile submits to the App Store.

For EAS commands in this nested non-workspace project, set `EAS_NO_VCS=1` and `EAS_PROJECT_ROOT` to this directory's absolute path. This confines the upload to the shell; `.easignore` excludes dependencies, environment files and signing files. Do not upload the parent repository's private environment files.

## Behavior and limits

- First-party navigation stays in WKWebView; HTTPS shopping/support links require an explicit user tap to open externally. Insecure HTTP and executable/local URL schemes are blocked.
- The web app uses its normal persisted web storage and account access. The shell does not read, inject or transfer authentication tokens and does not share Safari cookies.
- Back gestures, Back and Reload, loading state and connection failure text are included. No background microphone or automatic media playback.
- The website remains a network dependency. This preview does not add offline recipe storage, native barcode decoding, push notifications or native social sign-in.
- Camera/photo picker, microphone/voice, downloads/printing, keyboard/safe areas, password-reset links and session recovery require actual iOS testing. Browser-only APIs may need native adaptations.
- The live website can expose Stripe subscription controls. This is a development artifact, **not an App Store-ready billing implementation**. Review the iOS purchase experience before distribution; no purchase was tested or performed.
- Production identity, 1024px store icon, Apple signing, privacy declarations, App Review functionality requirements and physical iPhone QA remain separate release gates. The preview icon is the existing Cheffo brand image.

No App Store upload, TestFlight distribution or live deployment is performed by this project.
