import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Lock, Sparkles } from 'lucide-react';
import type { LifeStage } from '../../types/dog';
import type { Recipe } from '../../types/recipe';
import {
  generateGuestTreat,
  stashGuestDogForSignup,
} from '../../utils/guestTreat';
import { trackFunnelEvent } from '../../lib/funnelAnalytics';

const LIFE_STAGES: Array<{ value: LifeStage; label: string }> = [
  { value: 'puppy', label: 'Puppy (under 1)' },
  { value: 'adult', label: 'Adult (1–7)' },
  { value: 'senior', label: 'Senior (7+)' },
];

/**
 * The logged-out funnel: a personalized treat preview with no account.
 *
 * Everything here runs in the browser — Cheffo generates treat text from vetted
 * templates client-side. Guests see an idea, ingredient names and an example
 * step. A free account lets them create one complete personalized treat recipe
 * using their completed dog profile; it may differ from the preview.
 */
export function GuestTreat({ recipe, onRecipeChange }: {
  recipe: Recipe | null;
  onRecipeChange: (recipe: Recipe | null) => void;
}) {
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('');
  const [lifeStage, setLifeStage] = useState<LifeStage>('adult');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const weightNum = Number(weight);
  const weightValid = Number.isFinite(weightNum) && weightNum >= 2 && weightNum <= 250;
  const dogLabel = name.trim() || 'your dog';

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    if (!weightValid) {
      setError('Enter a weight between 2 and 250 lbs.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const generated = await generateGuestTreat({
        name: name.trim(),
        weightLbs: weightNum,
        lifeStage,
      });
      onRecipeChange(generated);
      void trackFunnelEvent('preview_started');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build a treat. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleUnlock() {
    stashGuestDogForSignup({ name: name.trim(), weightLbs: weightNum, lifeStage });
  }

  if (recipe) {
    const visibleStep = recipe.instructions[0];

    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-[#eadfce] bg-white p-5 text-left shadow-xl sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#97602f]">
          {dogLabel}&rsquo;s treat preview
        </p>
        <h3 className="mt-2 text-2xl font-bold text-[#2b2118]">{recipe.name}</h3>
        <p className="mt-2 text-sm text-[#5f564d]">
          {recipe.ingredients.length}{' '}
          {recipe.ingredients.length === 1 ? 'ingredient' : 'ingredients'} in this recipe idea
        </p>
        <ul className="mt-3 space-y-1">
          {recipe.ingredients.map(ingredient => (
            <li key={ingredient.ingredientId} className="flex items-start gap-2 text-[#3a302a]">
              <span className="mt-1 text-[#f97316]" aria-hidden="true">
                •
              </span>
              <span>{ingredient.name}</span>
            </li>
          ))}
        </ul>

        {visibleStep && (
          <div className="mt-4 rounded-2xl border border-[#eadfce] bg-[#fffaf3] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#9c8568]">Example preparation step</p>
            <p className="mt-2 text-sm text-[#3a302a]">{visibleStep.instruction}</p>
          </div>
        )}

        <div className="mt-4 rounded-2xl border-2 border-[#f4ddc1] bg-[#fff6ec] p-5 text-center">
          <Lock size={24} className="mx-auto text-[#f97316]" aria-hidden="true" />
          <div id="guest-treat-account-note">
            <p className="mt-2 font-semibold text-[#2b2118]">
              A free account is required for a complete recipe
            </p>
            <p className="mt-1 text-sm text-[#7e6b54]">
              Create one free personalized treat recipe with exact amounts, portions, steps, and a shopping
              list. Your recipe is generated from your completed dog profile and may differ from this
              preview. No card needed.
            </p>
          </div>
          <Link
            to="/signup?src=guest-treat"
            onClick={handleUnlock}
            aria-describedby="guest-treat-account-note"
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#f97316] px-6 py-3 font-semibold text-white shadow-sm hover:bg-[#ea6a0c]"
          >
            <Sparkles size={16} aria-hidden="true" />
            Create a free account
          </Link>
        </div>

        <button
          type="button"
          onClick={() => onRecipeChange(null)}
          className="mt-3 w-full text-sm text-[#9c9288] hover:text-[#5f564d]"
        >
          ← Try a different dog
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleGenerate}
      className="mx-auto max-w-2xl rounded-3xl border border-[#eadfce] bg-white p-5 text-left shadow-xl sm:p-7"
    >
      <h2 className="text-center text-xl font-bold text-[#2b2118]">
        Preview a personalized treat idea — no signup
      </h2>
      <p id="guest-preview-account-note" className="mt-1 text-center text-sm text-[#7f7469]">
        See an idea and its ingredients now. A free account is required to create one complete personalized treat recipe.
      </p>

      {/* Side by side even on phones — stacking these pushed the submit button
          below the fold on a 375x812 screen. */}
      <div className="mt-4 grid grid-cols-[1.2fr_0.8fr] gap-3">
        <label className="block">
          <span className="text-sm font-medium text-[#3a302a]">
            Dog&rsquo;s name <span className="font-normal text-[#9c9288]">(optional)</span>
          </span>
          <input
            type="text"
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="Rosco"
            maxLength={30}
            className="mt-1 w-full rounded-xl border border-[#eadfce] bg-white px-3 py-2.5 text-[#2b2118] placeholder:text-[#c4bcb2] focus:border-[#f97316] focus:outline-none focus:ring-1 focus:ring-[#f97316]"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#3a302a]">Weight (lbs)</span>
          <input
            type="number"
            inputMode="numeric"
            value={weight}
            onChange={event => setWeight(event.target.value)}
            placeholder="45"
            min={2}
            max={250}
            required
            className="mt-1 w-full rounded-xl border border-[#eadfce] bg-white px-3 py-2.5 text-[#2b2118] placeholder:text-[#c4bcb2] focus:border-[#f97316] focus:outline-none focus:ring-1 focus:ring-[#f97316]"
          />
        </label>
      </div>

      <fieldset className="mt-3">
        <legend className="text-sm font-medium text-[#3a302a]">Life stage</legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {LIFE_STAGES.map(stage => (
            <button
              key={stage.value}
              type="button"
              onClick={() => setLifeStage(stage.value)}
              aria-pressed={lifeStage === stage.value}
              className={
                lifeStage === stage.value
                  ? 'rounded-xl border-2 border-[#f97316] bg-[#fff6ec] px-2 py-2 text-sm font-semibold text-[#2b2118]'
                  : 'rounded-xl border border-[#eadfce] bg-white px-2 py-2 text-sm text-[#5f564d] hover:bg-[#fff6ec]'
              }
            >
              {stage.label}
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        aria-describedby="guest-preview-account-note"
        disabled={loading || !weightValid}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f97316] px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-[#ea6a0c] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? (
          'Building the preview…'
        ) : (
          <>
            <ChefHat size={18} aria-hidden="true" />
            Preview {dogLabel}&rsquo;s treat
          </>
        )}
      </button>
      <p className="mt-2 text-center text-xs text-[#9c9288]">
        No account or card needed for the preview. Your dog&rsquo;s details stay in this browser.
      </p>
    </form>
  );
}
