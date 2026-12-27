// GET  /api/apple/account — may this account buy, and which token ties the purchase to it.
// POST /api/apple/account — { signed } from StoreKit after a purchase or restore.
import { appleConfigured, reconcile } from '../_lib/appleStore.js';
import { getSupabaseAdmin, getUserClient } from '../_lib/supabaseAdmin.js';

const respond = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
});

async function userIdFrom(req: Request): Promise<string | null> {
  const header = req.headers.get('authorization');
  if (!header?.toLowerCase().startsWith('bearer ')) return null;
  const { data, error } = await getUserClient(header.slice(7)).auth.getUser();
  return error || !data?.user ? null : data.user.id;
}

export async function GET(req: Request): Promise<Response> {
  try {
    const userId = await userIdFrom(req);
    if (!userId) return respond(401, { error: 'Please sign in again.' });
    if (!appleConfigured()) return respond(503, { error: 'Apple subscriptions are unavailable right now.' });
    const admin = getSupabaseAdmin();
    const created = await admin.from('apple_memberships').upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true });
    const [apple, web] = await Promise.all([
      admin.from('apple_memberships').select('account_token, expires_at').eq('user_id', userId).single(),
      admin.from('subscriptions').select('status, campaign_code').eq('user_id', userId).maybeSingle(),
    ]);
    if (created.error || apple.error || web.error) return respond(503, { error: 'Apple subscriptions are unavailable right now.' });
    // Someone already paying on the website must not be charged twice.
    const paysOnWeb = !web.data?.campaign_code && ['active', 'trialing', 'past_due'].includes(web.data?.status ?? '');
    const appleActive = apple.data.expires_at !== null && Date.parse(apple.data.expires_at) > Date.now();
    return respond(200, { token: apple.data.account_token, canBuy: !paysOnWeb && !appleActive });
  } catch {
    return respond(503, { error: 'Apple subscriptions are unavailable right now.' });
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    const userId = await userIdFrom(req);
    if (!userId) return respond(401, { error: 'Please sign in again.' });
    const raw = await req.text();
    if (raw.length > 32_000) return respond(413, { error: 'Request too large.' });
    let signed: unknown;
    try { signed = (JSON.parse(raw) as { signed?: unknown } | null)?.signed; } catch { signed = null; }
    if (typeof signed !== 'string' || !signed) return respond(400, { error: 'Invalid request.' });
    const result = await reconcile(signed, userId);
    if (result === 'invalid') return respond(400, { error: 'Apple did not recognize this purchase.' });
    if (result === 'wrong-account') return respond(409, { error: 'This Apple subscription belongs to a different Cheffo Doggo account. Sign in with the account you used to subscribe.' });
    return respond(200, result);
  } catch {
    return respond(503, { error: 'Could not check with Apple. Please try Restore Purchases in a moment.' });
  }
}
