// Talks to StoreKit in the iPhone app. The app answers each request with a
// `cheffo-store` event carrying the same id. See ios-app/App.tsx.
import { supabase } from '../lib/supabase';
import { PREMIUM_CHANGED_EVENT } from '../hooks/useSubscription';

export interface Receipt { signed: string; id: string }
export interface ApplePlan { id: string; price: string; period: string; intro: string | null }
type BuyResult = Receipt | { state: 'pending' | 'cancelled' };

interface NativeWindow { ReactNativeWebView?: { postMessage(message: string): void } }
interface Reply { id?: string; ok?: boolean; value?: unknown; event?: string }

let counter = 0;
function call<T>(action: string, args: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<T> {
  const native = (window as unknown as NativeWindow).ReactNativeWebView;
  if (!native) return Promise.reject(new Error('Store unavailable'));
  const id = `${Date.now()}-${++counter}`;
  return new Promise<T>((resolve, reject) => {
    const done = (event: Event) => {
      const reply = (event as CustomEvent<Reply>).detail;
      if (reply?.id !== id) return;
      cleanup();
      if (reply.ok) resolve(reply.value as T); else reject(new Error('Store request failed'));
    };
    // Apple's own purchase sheet can stay open for minutes, so buying has no limit.
    const timer = timeoutMs ? window.setTimeout(() => { cleanup(); reject(new Error('Store timed out')); }, timeoutMs) : 0;
    const cleanup = () => { window.removeEventListener('cheffo-store', done); window.clearTimeout(timer); };
    window.addEventListener('cheffo-store', done);
    native.postMessage(JSON.stringify({ source: 'cheffo-store', id, action, ...args }));
  });
}

async function api(method: 'GET' | 'POST', body?: object): Promise<Response> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (!token) throw new Error('Please sign in first.');
  return fetch('/api/apple/account', {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export const applePlans = () => call<ApplePlan[]>('plans');
export const manageAppleSubscription = () => call<null>('manage');

export async function appleEligibility(): Promise<{ token: string; canBuy: boolean }> {
  const response = await api('GET');
  if (!response.ok) throw new Error('Apple subscriptions are unavailable right now.');
  return response.json() as Promise<{ token: string; canBuy: boolean }>;
}

// The purchase is finished with Apple only after our server has recorded it, so
// an interrupted purchase is offered again on the next launch.
export async function confirmReceipt(receipt: Receipt): Promise<boolean> {
  const response = await api('POST', { signed: receipt.signed });
  const body = await response.json().catch(() => null) as { active?: boolean; error?: string } | null;
  if (!response.ok) throw new Error(body?.error ?? 'Could not check with Apple. Please try again.');
  await call('finish', { transaction: receipt.id }).catch(() => undefined);
  window.dispatchEvent(new Event(PREMIUM_CHANGED_EVENT));
  return body?.active === true;
}

export async function buyApplePlan(plan: string): Promise<'active' | 'inactive' | 'pending' | 'cancelled' | 'has-premium'> {
  const { token, canBuy } = await appleEligibility();
  if (!canBuy) return 'has-premium';
  const result = await call<BuyResult>('buy', { plan, account: token }, 0);
  if ('state' in result) return result.state;
  return await confirmReceipt(result) ? 'active' : 'inactive';
}

// restore=true asks Apple to refresh and may show an Apple sign-in. Use it only from a tap.
export async function syncApplePurchases(restore: boolean): Promise<boolean> {
  const receipts = await call<Receipt[]>('transactions', { restore }, restore ? 0 : 30_000);
  let active = false;
  let failure: unknown = null;
  for (const receipt of receipts) {
    try { active = await confirmReceipt(receipt) || active; } catch (error) { failure = error; }
  }
  if (!active && failure) throw failure;
  return active;
}

export function onApplePurchase(callback: (receipt: Receipt) => void): () => void {
  const listener = (event: Event) => {
    const reply = (event as CustomEvent<Reply>).detail;
    if (reply?.event === 'transaction') callback(reply.value as Receipt);
  };
  window.addEventListener('cheffo-store', listener);
  return () => window.removeEventListener('cheffo-store', listener);
}
