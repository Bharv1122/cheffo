import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useSubscription } from '../../hooks/useSubscription';
import { applePlans, buyApplePlan, manageAppleSubscription, syncApplePurchases, type ApplePlan } from '../../utils/appleBridge';

const FEATURES = [
  'Unlimited personalized full-meal, batch, topper and pantry recipes',
  'Ask Cheffo Doggo, the AI dog-food assistant',
  'AI ingredient swaps and recipe pictures',
  'Vet packets and review requests to your own veterinarian',
];

export function ApplePlans() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { isPremium, isApplePremium, loading } = useSubscription();
  const [plans, setPlans] = useState<ApplePlan[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    applePlans()
      .then(items => { if (alive) setPlans(items); })
      .catch(() => { if (alive) setPlans([]); });
    return () => { alive = false; };
  }, []);

  async function run(name: string, action: () => Promise<string>) {
    if (busy) return;
    setBusy(name);
    setMessage('');
    try { setMessage(await action()); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(null); }
  }

  const buy = (plan: ApplePlan) => {
    if (!isAuthenticated) { navigate('/signup'); return; }
    void run(plan.id, async () => ({
      active: 'Premium is on. Enjoy cooking!',
      inactive: 'Apple has not confirmed this subscription yet. Try Restore Purchases in a moment.',
      pending: 'Waiting for approval. Premium turns on once Apple approves the purchase.',
      cancelled: '',
      'has-premium': 'Your account already includes Premium.',
    })[await buyApplePlan(plan.id)]);
  };
  const restore = () => {
    if (!isAuthenticated) { navigate('/login'); return; }
    void run('restore', async () => await syncApplePurchases(true) ? 'Premium is restored.' : 'No active Apple subscription found for this account.');
  };

  return (
    <section className="mx-auto max-w-xl">
      <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-[#7f7469]"><ArrowLeft size={14} aria-hidden="true" /> Back</Link>
      <h1 className="mt-2 text-2xl font-semibold text-[#2b2118]">Cheffo Doggo Premium</h1>
      <ul className="mt-4 space-y-2 text-sm text-[#3a302a]">
        {FEATURES.map(feature => <li key={feature} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-[#43a365]" aria-hidden="true" /><span>{feature}</span></li>)}
      </ul>

      {loading && isAuthenticated ? <p className="mt-6 text-sm text-[#6f6459]" role="status">Checking your plan…</p>
        : isPremium ? <p className="doggo-card mt-6 p-5 text-sm text-[#2b2118]">Your account has Premium.</p>
        : plans === null ? <p className="mt-6 text-sm text-[#6f6459]" role="status">Loading plans…</p>
        : plans.length === 0 ? <p className="doggo-card mt-6 p-5 text-sm text-[#6f6459]">Plans can't be loaded right now. Check your connection and open this screen again.</p>
        : <div className="mt-6 space-y-3">
            {plans.map(plan => (
              <div key={plan.id} className="doggo-card p-5">
                <p className="text-sm font-semibold text-[#7f7469]">Premium {plan.period === 'year' ? 'Yearly' : 'Monthly'}</p>
                <p className="mt-1 text-3xl font-bold text-[#2b2118]">{plan.price}<span className="ml-1 text-base font-medium text-[#7f7469]">per {plan.period}</span></p>
                {plan.intro && <p className="mt-1 text-sm text-[#6f6459]">{plan.intro}, then {plan.price} per {plan.period}</p>}
                <Button fullWidth size="lg" className="mt-4" loading={busy === plan.id} disabled={busy !== null} onClick={() => buy(plan)}>{isAuthenticated ? 'Subscribe' : 'Create an account to subscribe'}</Button>
              </div>
            ))}
            <p className="text-xs leading-relaxed text-[#6f6459]">
              Payment is charged to your Apple Account when you confirm. The subscription renews automatically at the same price
              unless you cancel at least 24 hours before the period ends. Manage or cancel any time in Subscriptions in your Apple Account.
            </p>
          </div>}

      {message && <p className="mt-4 rounded-xl border border-[#eadfce] bg-white px-3 py-2 text-sm text-[#2b2118]" role="status">{message}</p>}

      <div className="mt-5 space-y-2">
        <Button variant="secondary" fullWidth loading={busy === 'restore'} disabled={busy !== null} onClick={restore}>Restore Purchases</Button>
        {isApplePremium && <Button variant="secondary" fullWidth disabled={busy !== null} onClick={() => { void manageAppleSubscription().catch(() => setMessage('Open Settings on your iPhone, tap your name, then Subscriptions.')); }}>Manage Apple subscription</Button>}
      </div>
      <p className="mt-4 text-center text-sm text-[#a34c11]">
        <Link to="/terms" className="underline">Terms of Use</Link>{' · '}<Link to="/privacy" className="underline">Privacy Policy</Link>
      </p>
    </section>
  );
}
