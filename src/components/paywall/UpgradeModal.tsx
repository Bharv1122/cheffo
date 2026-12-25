import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Check } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { isStoreApp, sellsThroughApple, STORE_ACCESS_MESSAGE } from '../../utils/distribution';
import type { PaywallFeature } from '../../hooks/usePaywall';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  feature: PaywallFeature | null;
}

const FEATURE_HEADLINES: Record<PaywallFeature, string> = {
  full_meal: 'Unlock unlimited full-meal recipes',
  batch_week: 'Unlock weekly batch recipes',
  topper: 'Unlock topper recipes',
  pantry: 'Unlock Pantry Mode',
  treat: "You've used your free treat recipe",
  assistant: 'Unlock Ask Cheffo Doggo',
  vet_export: 'Unlock Vet Export',
};

// Android (Google Play) build: describe access without purchase calls to action.
const ANDROID_FEATURE_NAMES: Record<PaywallFeature, string> = {
  full_meal: 'Full-meal recipes',
  batch_week: 'Weekly batch recipes',
  topper: 'Topper recipes',
  pantry: 'Pantry Mode',
  treat: 'More treat recipes',
  assistant: 'Ask Cheffo Doggo',
  vet_export: 'Vet Export',
};

const HIGHLIGHTS = [
  'Unlimited personalized full-meal & batch recipes',
  'AI ingredient swaps and pantry-mode generation',
  'Ask Cheffo Doggo — your AI canine-nutrition assistant',
  'Vet Export PDFs + distributed vet-approval flow',
];

export function UpgradeModal({ open, onClose, feature }: UpgradeModalProps) {
  const navigate = useNavigate();
  const android = isStoreApp();
  const accessOnly = android && !sellsThroughApple();
  const headline = accessOnly
    ? `${feature ? ANDROID_FEATURE_NAMES[feature] : 'This feature'} ${feature === 'treat' ? 'are' : 'is'} included with Premium accounts`
    : feature ? FEATURE_HEADLINES[feature] : 'Upgrade to Cheffo Doggo Premium';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cheffo Doggo Premium"
      size="md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Maybe later
          </Button>
          <Button
            icon={<Sparkles size={16} />}
            onClick={() => {
              onClose();
              navigate('/pricing');
            }}
          >
            {accessOnly ? 'View account access' : 'See plans'}
          </Button>
        </div>
      }
    >
      <p className="text-base font-semibold text-[#2b2118]">{headline}</p>
      <p className="mt-2 text-sm text-[#6f6459]">
        Real food first, with personalized portion math, ingredient checks, and tools for your own veterinarian to review.
      </p>
      <ul className="mt-4 space-y-2 text-sm text-[#3a302a]">
        {HIGHLIGHTS.map(h => (
          <li key={h} className="flex items-start gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#43a365]" aria-hidden="true" />
            <span>{h}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-xl border border-[#e7e5e4] bg-[#fafaf9] px-3 py-2 text-xs text-[#78716C]">
        {android ? STORE_ACCESS_MESSAGE : '$8/mo or $59/yr · 14-day money-back guarantee · cancel anytime'}
      </p>
    </Modal>
  );
}
