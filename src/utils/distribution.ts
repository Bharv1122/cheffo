// Presentation policy only. This NEVER grants Premium or changes server auth,
// subscription checks, or RLS. The Android launcher adds distribution=google-play
// to every launch and deep link. Keep the marker across same-tab SPA navigation.
const KEY = 'cheffo:distribution';
let googlePlay = false;
if (typeof window !== 'undefined') {
  const requested = new URLSearchParams(window.location.search).get('distribution') === 'google-play';
  try {
    googlePlay = requested || sessionStorage.getItem(KEY) === 'google-play';
    if (googlePlay) sessionStorage.setItem(KEY, 'google-play');
    // The launch marker is transport metadata. Keep it out of shared links
    // after persisting it, without disturbing OAuth query parameters or hashes.
    if (requested) {
      const url = new URL(window.location.href);
      url.searchParams.delete('distribution');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  } catch {
    googlePlay = requested;
  }
}

// The iPhone app adds CheffoDoggoIOS/<build> to its user agent. Build 2 has no
// purchases. From build 3 the app sells Premium through Apple, so its screens
// may offer plans, but never web checkout. None of this changes entitlements.
const iosBuild = typeof navigator === 'undefined' ? 0 : Number(/\bCheffoDoggoIOS\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0);
export function isIosApp(): boolean { return iosBuild > 0; }
export function sellsThroughApple(): boolean { return iosBuild >= 3; }
export function isStoreApp(): boolean { return googlePlay || isIosApp(); }
export const STORE_ACCESS_MESSAGE = sellsThroughApple()
  ? 'Premium is available as a monthly or yearly subscription through your Apple Account. If your account already includes Premium, sign in to use it here.'
  : 'This version supports free features and access already included with your account. Purchases and payment changes are not available in the app.';

export function requireWebBilling(): void {
  if (isStoreApp()) throw new Error('Purchases and payment changes are not available in this app.');
}
