import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { SHORT_VET_DISCLAIMER } from '../../utils/safetyValidator';
import { trackFunnelEvent } from '../../lib/funnelAnalytics';
import { isIosApp } from '../../utils/distribution';

export default function SignupPage() {
  const { signUp, isAuthenticated, isSupabaseEnabled } = useAuth();

  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [campaignCode, setCampaignCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    void trackFunnelEvent('signup_viewed');
  }, []);

  if (isAuthenticated) {
    // A brand-new signup skips Home and lands directly on the dog-profile
    // form — the required first step (dismissible welcome modals weren't
    // enough; new users bounced from Home without creating a profile).
    // Already-signed-in visitors to /signup still go Home.
    let postSignup = false;
    try {
      postSignup = sessionStorage.getItem('cheffo:post-signup') === '1';
    } catch {
      // sessionStorage unavailable — fall back to Home
    }
    return <Navigate to={postSignup ? '/profiles/new' : '/'} replace />;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!adultConfirmed) {
      setError('You must confirm that you are at least 18 years old.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for better security.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    const { error: signUpError, campaignError, needsEmailVerification } = await signUp(
      email.trim(), password, campaignCode, adultConfirmed,
    );

    if (signUpError) {
      setError(signUpError);
      setLoading(false);
      return;
    }

    await trackFunnelEvent('signup_completed');

    if (campaignError) {
      setError(`Account created, but the trial was not activated: ${campaignError}`);
      setLoading(false);
      return;
    }

    setLoading(false);
    if (needsEmailVerification) {
      setMessage('Account created! Please check your email to verify your account before logging in.');
    } else {
      // Auto-confirm is on, so the session lands immediately — flag this as a
      // fresh signup so the authenticated redirect above targets the
      // dog-profile form instead of Home.
      try {
        sessionStorage.setItem('cheffo:post-signup', '1');
      } catch {
        // sessionStorage unavailable — user lands on Home instead
      }
      setMessage('Account created! You can now start using Cheffo Doggo.');
    }
  }

  return (
    <AuthLayout
      title="Create your Cheffo Doggo account"
      subtitle="Unlock exact amounts for a free personalized treat recipe. No card needed."
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#f97316] hover:text-[#ea6a0c]">
            Log in
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Input
          type="email"
          label="Email"
          placeholder="you@doggo.com"
          icon={<Mail size={16} />}
          value={email}
          onChange={event => setEmail(event.target.value)}
          autoComplete="email"
          required
        />

        {/* Apple guideline 3.1.1: an iPhone app may not unlock features with codes. */}
        {!isIosApp() && <Input
          type="text"
          label="Community code (optional)"
          placeholder="Enter code"
          value={campaignCode}
          onChange={event => setCampaignCode(event.target.value.toUpperCase())}
          autoComplete="off"
          hint="Use 3DAYFREE for 3 days of full Premium. No credit card required."
        />}

        {/* Confirm-password removed (conversion killer, Beth-approved — same
            call as Recipe Reborn); the show/hide toggle covers typo safety. */}
        <Input
          type={showPassword ? 'text' : 'password'}
          label="Password"
          placeholder="At least 8 characters"
          icon={<KeyRound size={16} />}
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword(current => !current)}
              className="text-[#78716C] hover:text-[#1C1917]"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
          value={password}
          onChange={event => setPassword(event.target.value)}
          autoComplete="new-password"
          required
          hint="Tip: use a unique password you do not reuse elsewhere."
        />

        <label className="flex items-start gap-3 text-sm text-[#57534e]">
          <input type="checkbox" required checked={adultConfirmed} onChange={event => setAdultConfirmed(event.target.checked)} className="mt-1 h-4 w-4" />
          <span>I confirm that I am at least 18 years old.</span>
        </label>

        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {message && <p className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>}

        {!isSupabaseEnabled && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Supabase is not configured yet. Add env vars before creating an account.
          </p>
        )}

        <Button type="submit" fullWidth size="lg" loading={loading} disabled={!isSupabaseEnabled}>
          Create Account
        </Button>

        <p className="text-center text-xs text-[#78716C]">
          By creating an account you agree to our{' '}
          <Link to="/terms" className="font-semibold text-[#f97316] hover:text-[#ea6a0c]">Terms of Service</Link>
          {' '}and{' '}
          <Link to="/privacy" className="font-semibold text-[#f97316] hover:text-[#ea6a0c]">Privacy Policy</Link>.
        </p>

        <p className="rounded-xl border border-[#e7e5e4] bg-[#fafaf9] px-3 py-2 text-xs leading-relaxed text-[#78716C]">
          {SHORT_VET_DISCLAIMER}
        </p>
      </form>
    </AuthLayout>
  );
}
