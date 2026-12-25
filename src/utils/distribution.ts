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

// Native iOS build 2 supplies this identifier on every first-party navigation.
// This only restricts web checkout. It never changes subscription entitlements.
const iosApp = typeof navigator !== 'undefined' && /\bCheffoDoggoIOS\/\d+/.test(navigator.userAgent);
export function isIosApp(): boolean { return iosApp; }
export function isStoreApp(): boolean { return googlePlay || iosApp; }
export const STORE_ACCESS_MESSAGE = 'This version supports free features and access already included with your account. Purchases and payment changes are not available in the app.';

export function requireWebBilling(): void {
  if (isStoreApp()) throw new Error('Purchases and payment changes are not available in this app.');
}
