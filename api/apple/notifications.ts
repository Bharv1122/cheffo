// POST /api/apple/notifications — App Store Server Notifications V2 (renewals,
// refunds, expiry). Apple signs each one, so no other authentication is used.
// A non-2xx answer makes Apple retry later.
import { decodeNotification, reconcile } from '../_lib/appleStore.js';

export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  if (raw.length > 100_000) return new Response(null, { status: 413 });
  let signedPayload: unknown;
  try { signedPayload = (JSON.parse(raw) as { signedPayload?: unknown } | null)?.signedPayload; } catch { signedPayload = null; }
  if (typeof signedPayload !== 'string') return new Response(null, { status: 400 });
  try {
    const event = await decodeNotification(signedPayload);
    if (!event) return new Response(null, { status: 400 });
    if (event.data?.signedTransactionInfo) await reconcile(event.data.signedTransactionInfo);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
