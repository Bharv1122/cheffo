import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Real reconcile logic with Apple and the database replaced by fakes.
const apple = `
export const Environment = {PRODUCTION:'Production',SANDBOX:'Sandbox'};
export const Status = {ACTIVE:1,EXPIRED:2,BILLING_RETRY:3,BILLING_GRACE_PERIOD:4,REVOKED:5};
export class SignedDataVerifier {
  constructor(_r,_o,env){this.env=env}
  async #open(signed){const v=globalThis.__apple.signed[signed];if(!v||v.env!==this.env)throw Error('bad signature');return v;}
  verifyAndDecodeTransaction(s){return this.#open(s)}
  verifyAndDecodeRenewalInfo(s){return this.#open(s)}
  verifyAndDecodeNotification(s){return this.#open(s)}
}
export class AppStoreServerAPIClient {
  constructor(_k,_i,_s,_b,env){this.env=env}
  async getAllSubscriptionStatuses(){const t=globalThis.__apple;t.asked=this.env;if(t.outage)throw Error('outage');return {data:[{lastTransactions:t.latest}]};}
}`;
const db = `
export function getSupabaseAdmin(){const t=globalThis.__apple;return {from(){return {
  select(){return {eq(_k,token){return {async maybeSingle(){return {data:t.row&&t.row.account_token===token?t.row:null,error:null}}}}}},
  update(values){const q={eq(){return q},or(){t.writes.push(values);return Promise.resolve({error:null})}};return q},
}}}}`;
registerHooks({ resolve(specifier, context, next) {
  const source = specifier === '@apple/app-store-server-library' ? apple : specifier === './supabaseAdmin.js' ? db : null;
  return source ? { url: 'data:text/javascript,' + encodeURIComponent(source), shortCircuit: true } : next(specifier, context);
} });
Object.assign(process.env, { APPLE_IAP_KEY: 'test', APPLE_IAP_KEY_ID: 'test', APPLE_IAP_ISSUER: 'test', APPLE_ROOTS_BASE64: 'AA==' });
const { reconcile } = await import('../api/_lib/appleStore.ts');

const later = Date.now() + 86_400_000, earlier = Date.now() - 86_400_000;
const token = '11111111-1111-4111-8111-111111111111';
const tx = (changes = {}) => ({ env: 'Production', appAccountToken: token, originalTransactionId: 'o1', transactionId: 't1', productId: 'com.cheffodoggo.app.premium.monthly', expiresDate: later, ...changes });
let count = 0;
async function check(name, expected, { sent = {}, latest = {}, status = 1, row = {}, user = 'u1', wrote = true, extra = {}, ...state } = {}) {
  globalThis.__apple = {
    signed: { sent: tx(sent), latest: tx({ ...sent, ...latest }), ...extra },
    latest: [{ originalTransactionId: 'o1', status, signedTransactionInfo: 'latest', signedRenewalInfo: 'renewal' }],
    row: row && { user_id: 'u1', account_token: token, original_transaction_id: null, expires_at: null, ...row },
    writes: [], ...state,
  };
  if (expected instanceof Error) await assert.rejects(reconcile('sent', user), name);
  else assert.deepEqual(await reconcile('sent', user), expected, name);
  assert.equal(globalThis.__apple.writes.length, wrote ? 1 : 0, name);
  count++;
  return globalThis.__apple;
}
const bought = await check('running subscription unlocks', { active: true });
assert.equal(bought.writes[0].expires_at, new Date(later).toISOString());
assert.equal((await check('App Review sandbox purchase unlocks', { active: true }, { sent: { env: 'Sandbox' } })).writes[0].environment, 'Sandbox');
assert.equal((await check('stale receipt follows Apple, not the device', { active: false }, { status: 2, latest: { expiresDate: earlier } })).writes[0].expires_at, null);
await check('refund removes access', { active: false }, { latest: { revocationDate: earlier } });
await check('billing retry has no access', { active: false }, { status: 3 });
await check('grace period keeps access', { active: true }, { status: 4, latest: { expiresDate: earlier }, extra: { renewal: { env: 'Production', originalTransactionId: 'o1', gracePeriodExpiresDate: later } } });
await check('another account cannot claim it', 'wrong-account', { user: 'u2', wrote: false });
await check('unknown account token', 'wrong-account', { row: null, wrote: false });
await check('other product rejected', 'invalid', { sent: { productId: 'com.other.app' }, wrote: false });
await check('receipt without our token rejected', 'invalid', { sent: { appAccountToken: undefined }, wrote: false });
await check('forged receipt rejected', 'invalid', { sent: { env: 'Xcode' }, wrote: false });
await check('Apple outage changes nothing', new Error(), { outage: true, wrote: false });
await check('old ended subscription keeps the newer one', { active: true }, { status: 2, row: { original_transaction_id: 'o2', expires_at: new Date(later).toISOString() }, wrote: false });
await check('new subscription replaces an ended one', { active: true }, { row: { original_transaction_id: 'o0', expires_at: new Date(earlier).toISOString() } });
console.log(`Apple subscriptions: ${count} purchase, refund, account and outage cases passed.`);
