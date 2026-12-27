// Verifies Apple subscriptions. Runs on the Node runtime (Apple's library needs it).
//
// Server-only env vars: APPLE_IAP_KEY, APPLE_IAP_KEY_ID, APPLE_IAP_ISSUER,
// APPLE_ROOTS_BASE64 (comma-separated base64 DER roots from Apple PKI).
//
// App Review and TestFlight buy in Apple's sandbox while using the live app, so
// both environments are accepted. The environment is saved with each membership.
import { AppStoreServerAPIClient, Environment, SignedDataVerifier, Status } from '@apple/app-store-server-library';
import type { JWSTransactionDecodedPayload, ResponseBodyV2DecodedPayload } from '@apple/app-store-server-library';
import { getSupabaseAdmin } from './supabaseAdmin.js';

declare const process: { env: Record<string, string | undefined> };

const BUNDLE_ID = 'com.cheffodoggo.app';
const APP_APPLE_ID = 6845344395;
export const APPLE_PRODUCTS = ['com.cheffodoggo.app.premium.monthly', 'com.cheffodoggo.app.premium.yearly'];

type AppleEnv = Environment.PRODUCTION | Environment.SANDBOX;
interface Store { env: AppleEnv; verifier: SignedDataVerifier; client: AppStoreServerAPIClient }

function stores(): Store[] {
  const { APPLE_IAP_KEY, APPLE_IAP_KEY_ID, APPLE_IAP_ISSUER, APPLE_ROOTS_BASE64 } = process.env;
  if (!APPLE_IAP_KEY || !APPLE_IAP_KEY_ID || !APPLE_IAP_ISSUER || !APPLE_ROOTS_BASE64) throw new Error('Apple billing is not configured');
  const roots = APPLE_ROOTS_BASE64.split(',').map(value => Buffer.from(value.trim(), 'base64'));
  const key = APPLE_IAP_KEY.replace(/\\n/g, '\n');
  return ([Environment.PRODUCTION, Environment.SANDBOX] as const).map(env => ({
    env,
    verifier: new SignedDataVerifier(roots, true, env, BUNDLE_ID, APP_APPLE_ID),
    client: new AppStoreServerAPIClient(key, APPLE_IAP_KEY_ID, APPLE_IAP_ISSUER, BUNDLE_ID, env),
  }));
}

export function appleConfigured(): boolean {
  try { stores(); return true; } catch { return false; }
}

// Signed data names its own environment, so exactly one verifier accepts it.
async function firstVerified<T>(verify: (store: Store) => Promise<T>): Promise<{ store: Store; value: T } | null> {
  for (const store of stores()) {
    try { return { store, value: await verify(store) }; } catch { /* try the other environment */ }
  }
  return null;
}

export async function decodeNotification(signedPayload: string): Promise<ResponseBodyV2DecodedPayload | null> {
  return (await firstVerified(store => store.verifier.verifyAndDecodeNotification(signedPayload)))?.value ?? null;
}

export type Reconciled = { active: boolean } | 'wrong-account' | 'invalid';

// The device's word is never enough: every purchase, restore and notification
// asks Apple for the subscription's current state before access changes.
export async function reconcile(signed: string, userId?: string): Promise<Reconciled> {
  const first = await firstVerified(store => store.verifier.verifyAndDecodeTransaction(signed));
  if (!first) return 'invalid';
  const { store, value: tx } = first;
  const token = tx.appAccountToken?.toLowerCase();
  const original = tx.originalTransactionId;
  if (!token || !original || !tx.transactionId || !APPLE_PRODUCTS.includes(tx.productId ?? '')) return 'invalid';

  const admin = getSupabaseAdmin();
  const { data: row, error } = await admin.from('apple_memberships').select('*').eq('account_token', token).maybeSingle();
  if (error) throw new Error('Membership lookup failed');
  if (!row || (userId && row.user_id !== userId)) return 'wrong-account';

  const checkedAt = new Date();
  const current = await currentState(store, tx.transactionId, original, token);
  if (!current) throw new Error('Apple returned no current status');
  const active = current.end > Date.now();

  // An older, ended subscription must not replace a newer one that is running.
  const other = row.original_transaction_id !== null && row.original_transaction_id !== original;
  const otherRunning = other && row.expires_at !== null && Date.parse(row.expires_at) > Date.now();
  if (other && (!active || otherRunning)) return { active: otherRunning };

  let update = admin.from('apple_memberships').update({
    original_transaction_id: original,
    product_id: current.tx.productId ?? null,
    environment: store.env,
    expires_at: current.end > 0 ? new Date(current.end).toISOString() : null,
    checked_at: checkedAt.toISOString(),
  }).eq('user_id', row.user_id);
  // Two checks can overlap. Only the one that started later may write last.
  update = update.or(`checked_at.is.null,checked_at.lt.${checkedAt.toISOString()}`);
  const { error: updateError } = await update;
  if (updateError) throw new Error('Membership update failed');
  return { active };
}

async function currentState(store: Store, transactionId: string, original: string, token: string): Promise<{ end: number; tx: JWSTransactionDecodedPayload } | null> {
  const statuses = await store.client.getAllSubscriptionStatuses(transactionId);
  for (const entry of (statuses.data ?? []).flatMap(group => group.lastTransactions ?? [])) {
    if (entry.originalTransactionId !== original || !entry.signedTransactionInfo) continue;
    const tx = await store.verifier.verifyAndDecodeTransaction(entry.signedTransactionInfo);
    if (tx.originalTransactionId !== original || tx.appAccountToken?.toLowerCase() !== token || !APPLE_PRODUCTS.includes(tx.productId ?? '')) return null;
    let end = entry.status === Status.ACTIVE ? tx.expiresDate ?? 0 : 0;
    if (entry.status === Status.BILLING_GRACE_PERIOD && entry.signedRenewalInfo) {
      const renewal = await store.verifier.verifyAndDecodeRenewalInfo(entry.signedRenewalInfo);
      if (renewal.originalTransactionId === original) end = renewal.gracePeriodExpiresDate ?? 0;
    }
    if (tx.revocationDate || tx.isUpgraded) end = 0;
    return { end, tx };
  }
  return null;
}
