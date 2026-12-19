import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import { BrandLogo } from '../components/BrandLogo';
import type { Language, User } from '../types';

const CONDITION_OPTIONS = [
  'Diabetes',
  'High blood pressure',
  'Heart-related concerns',
];

const ALLERGY_OPTIONS = [
  'Milk',
  'Peanut',
  'Soy',
  'Gluten',
  'Tree nuts',
  'Egg',
  'Sesame',
];

export const OnboardingPage: React.FC = () => {
  const { user, language, setLanguage, updateUserLocal } = useAuth();
  const navigate = useNavigate();
  const copy = t(language);

  const [step, setStep] = useState(1);
  const [age, setAge] = useState<string>(user?.healthProfile.age ? String(user.healthProfile.age) : '');
  const [weight, setWeight] = useState<string>(
    user?.healthProfile.weight ? String(user.healthProfile.weight) : ''
  );
  const [conditions, setConditions] = useState<string[]>(user?.healthProfile.healthConditions || []);
  const [otherCondition, setOtherCondition] = useState('');
  const [allergies, setAllergies] = useState<string[]>(user?.healthProfile.allergies || []);
  const [otherAllergy, setOtherAllergy] = useState('');
  const [preferredLang, setPreferredLang] = useState<Language>(language);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleItem = (list: string[], setList: (v: string[]) => void, value: string) => {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const addCustomCondition = () => {
    const trimmed = otherCondition.trim();
    if (trimmed && !conditions.includes(trimmed)) {
      setConditions([...conditions, trimmed]);
      setOtherCondition('');
    }
  };

  const addCustomAllergy = () => {
    const trimmed = otherAllergy.trim();
    if (trimmed && !allergies.includes(trimmed)) {
      setAllergies([...allergies, trimmed]);
      setOtherAllergy('');
    }
  };

  const handleComplete = async (skip = false) => {
    setError('');
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          preferredLanguage: preferredLang,
          age: skip || !age ? null : Number(age),
          weight: skip || !weight ? null : Number(weight),
          healthConditions: skip ? [] : conditions,
          allergies: skip ? [] : allergies,
          completeOnboarding: true,
        }),
      });
      updateUserLocal(res.user);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const steps = [copy.onboarding.step1, copy.onboarding.step2, copy.onboarding.step3, copy.onboarding.step4];

  return (
    <div className="min-h-screen bg-[#F8FAF5] flex flex-col">
      <header className="h-16 px-6 lg:px-10 flex items-center justify-between border-b border-[#E3EAE4] bg-white">
        <BrandLogo />
        <button
          type="button"
          onClick={() => void handleComplete(true)}
          className="text-xs font-medium text-[#52635B] hover:text-[#17251E] min-h-[36px] px-2"
        >
          {copy.onboarding.skip}
        </button>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E3EAE4] p-6 sm:p-10 shadow-xs">
          {/* Progress steps */}
          <div className="grid grid-cols-4 gap-2 mb-8">
            {steps.map((label, idx) => {
              const stepNum = idx + 1;
              const active = step === stepNum;
              const done = step > stepNum;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(stepNum)}
                  className="space-y-1.5 text-left group focus:outline-none"
                >
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      done ? 'bg-[#28A66A]' : active ? 'bg-[#176B45]' : 'bg-[#E3EAE4] group-hover:bg-[#C6D5CA]'
                    }`}
                  />
                  <p
                    className={`text-[11px] font-medium truncate ${
                      active || done ? 'text-[#17251E]' : 'text-[#52635B]'
                    }`}
                  >
                    {stepNum}. {label}
                  </p>
                </button>
              );
            })}
          </div>

          <h1 className="font-display text-2xl font-bold text-[#17251E]">{copy.onboarding.title}</h1>
          <p className="mt-1.5 text-sm text-[#52635B]">{copy.onboarding.subtitle}</p>

          {error && (
            <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}

          {/* Step 1: Age & Weight */}
          {step === 1 && (
            <div className="mt-7 grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-age" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  {copy.onboarding.ageLabel}
                </label>
                <input
                  id="onb-age"
                  type="number"
                  min={1}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g., 24"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="onb-weight" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  {copy.onboarding.weightLabel}
                </label>
                <input
                  id="onb-weight"
                  type="number"
                  min={5}
                  max={400}
                  step="0.5"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="e.g., 65"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px] tabular-nums"
                />
              </div>
            </div>
          )}

          {/* Step 2: Health Conditions */}
          {step === 2 && (
            <div className="mt-6 space-y-4">
              <p className="text-xs text-[#52635B]">{copy.onboarding.conditionsHint}</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {CONDITION_OPTIONS.map((cond) => {
                  const selected = conditions.includes(cond);
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => toggleItem(conditions, setConditions, cond)}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium text-left transition-colors min-h-[48px] ${
                        selected
                          ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                          : 'border-[#D4DFD7] bg-white text-[#17251E] hover:bg-[#F8FAF5]'
                      }`}
                    >
                      <span>{cond}</span>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={otherCondition}
                  onChange={(e) => setOtherCondition(e.target.value)}
                  placeholder="Add other condition (optional)"
                  className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2 text-sm min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={addCustomCondition}
                  className="rounded-xl border border-[#D4DFD7] bg-white px-4 py-2 text-xs font-semibold text-[#17251E] hover:bg-[#F1F6F1] min-h-[44px]"
                >
                  Add
                </button>
              </div>
              {conditions.filter((c) => !CONDITION_OPTIONS.includes(c)).length > 0 && (
                <p className="text-xs text-[#52635B]">
                  Custom added: {conditions.filter((c) => !CONDITION_OPTIONS.includes(c)).join(', ')}
                </p>
              )}
            </div>
          )}

          {/* Step 3: Allergies */}
          {step === 3 && (
            <div className="mt-6 space-y-4">
              <p className="text-xs text-[#52635B]">{copy.onboarding.allergiesHint}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {ALLERGY_OPTIONS.map((allergy) => {
                  const selected = allergies.includes(allergy);
                  return (
                    <button
                      key={allergy}
                      type="button"
                      onClick={() => toggleItem(allergies, setAllergies, allergy)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
                        selected
                          ? 'border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]'
                          : 'border-[#D4DFD7] bg-white text-[#17251E] hover:bg-[#F8FAF5]'
                      }`}
                    >
                      <span>{allergy}</span>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={otherAllergy}
                  onChange={(e) => setOtherAllergy(e.target.value)}
                  placeholder="Add other allergy (e.g., Mustard, Sulfites)"
                  className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2 text-sm min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={addCustomAllergy}
                  className="rounded-xl border border-[#D4DFD7] bg-white px-4 py-2 text-xs font-semibold text-[#17251E] hover:bg-[#F1F6F1] min-h-[44px]"
                >
                  Add
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Language */}
          {step === 4 && (
            <div className="mt-6 space-y-4">
              <p className="text-xs font-semibold text-[#17251E]">{copy.onboarding.preferredLang}</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { code: 'en' as Language, title: 'English', sub: 'Default English interface & explanations' },
                  { code: 'ta' as Language, title: 'தமிழ் (Tamil)', sub: 'தமிழ் இடைமுகம் மற்றும் எளிய விளக்கங்கள்' },
                ].map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setPreferredLang(opt.code);
                      setLanguage(opt.code, false);
                    }}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      preferredLang === opt.code
                        ? 'border-[#176B45] bg-[#EEF5F0]'
                        : 'border-[#D4DFD7] bg-white hover:bg-[#F8FAF5]'
                    }`}
                  >
                    <p className="text-sm font-bold text-[#17251E]">{opt.title}</p>
                    <p className="text-xs text-[#52635B] mt-1">{opt.sub}</p>
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#52635B] pt-2">
                Your health preferences are stored privately and used only to personalize ingredient scoring.
              </p>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 pt-6 border-t border-[#E3EAE4] flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white px-4 py-2.5 text-sm font-medium text-[#17251E] hover:bg-[#F1F6F1] min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{copy.onboarding.back}</span>
              </button>
            ) : (
              <div />
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white px-5 py-2.5 text-sm font-semibold transition-colors min-h-[44px]"
              >
                <span>{copy.onboarding.next}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleComplete(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] disabled:opacity-60 text-white px-6 py-2.5 text-sm font-semibold transition-colors min-h-[44px]"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Saving...' : copy.onboarding.finish}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
