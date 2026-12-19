import React, { useState } from 'react';
import { Check, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { Language, User } from '../types';

const CONDITION_OPTIONS = ['Diabetes', 'High blood pressure', 'Heart-related concerns'];
const ALLERGY_OPTIONS = ['Milk', 'Peanut', 'Soy', 'Gluten', 'Tree nuts', 'Egg', 'Sesame'];
const DIETARY_OPTIONS = [
  'Vegetarian',
  'Vegan',
  'Low-Sugar',
  'Low-Sodium',
  'Gluten-Free',
  'Dairy-Free',
  'High-Protein',
];

export const HealthProfilePage: React.FC = () => {
  const { user, language, updateUserLocal } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [age, setAge] = useState(user?.healthProfile.age ? String(user.healthProfile.age) : '');
  const [weight, setWeight] = useState(user?.healthProfile.weight ? String(user.healthProfile.weight) : '');
  const [conditions, setConditions] = useState<string[]>(user?.healthProfile.healthConditions || []);
  const [customCondition, setCustomCondition] = useState('');
  const [allergies, setAllergies] = useState<string[]>(user?.healthProfile.allergies || []);
  const [customAllergy, setCustomAllergy] = useState('');
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>(
    user?.healthProfile.dietaryPreferences || []
  );
  const [prefLang, setPrefLang] = useState<Language>(language);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          preferredLanguage: prefLang,
          age: age ? Number(age) : null,
          weight: weight ? Number(weight) : null,
          healthConditions: conditions,
          allergies,
          dietaryPreferences: dietaryPrefs,
          completeOnboarding: true,
        }),
      });
      updateUserLocal(res.user);
      setSavedMsg('Health profile saved securely. Future scans will reflect these preferences.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">Personal Health Profile</h1>
        <p className="mt-1 text-sm text-[#52635B]">
          Customize your dietary sensitivities, preferences, and health awareness weights. Stored privately for your account.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {savedMsg && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] px-4 py-3 text-xs font-medium text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="rounded-2xl bg-white border border-[#E3EAE4] p-6 sm:p-8 space-y-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sm:col-span-1">
            <label htmlFor="hp-name" className="block text-xs font-semibold text-[#17251E] mb-1.5">
              Full Name
            </label>
            <input
              id="hp-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="hp-age" className="block text-xs font-semibold text-[#17251E] mb-1.5">
              Age (years)
            </label>
            <input
              id="hp-age"
              type="number"
              min={1}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm tabular-nums min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="hp-weight" className="block text-xs font-semibold text-[#17251E] mb-1.5">
              Weight (kg, optional)
            </label>
            <input
              id="hp-weight"
              type="number"
              min={5}
              max={400}
              step="0.5"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm tabular-nums min-h-[44px]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#EEF2EE]">
          <h2 className="text-sm font-bold text-[#17251E] mb-2">Health Conditions</h2>
          <div className="grid sm:grid-cols-3 gap-2.5">
            {CONDITION_OPTIONS.map((c) => {
              const active = conditions.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggle(conditions, setConditions, c)}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold min-h-[44px] ${
                    active ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]' : 'border-[#D4DFD7] text-[#17251E]'
                  }`}
                >
                  <span>{c}</span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={customCondition}
              onChange={(e) => setCustomCondition(e.target.value)}
              placeholder="Other condition (optional)"
              className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2 text-xs min-h-[40px]"
            />
            <button
              type="button"
              onClick={() => {
                if (customCondition.trim() && !conditions.includes(customCondition.trim())) {
                  setConditions([...conditions, customCondition.trim()]);
                  setCustomCondition('');
                }
              }}
              className="rounded-xl border border-[#D4DFD7] px-4 py-2 text-xs font-semibold hover:bg-[#F1F6F1] min-h-[40px]"
            >
              Add
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-[#EEF2EE]">
          <h2 className="text-sm font-bold text-[#17251E] mb-2">Food Allergies</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ALLERGY_OPTIONS.map((a) => {
              const active = allergies.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggle(allergies, setAllergies, a)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-semibold min-h-[44px] ${
                    active ? 'border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]' : 'border-[#D4DFD7] text-[#17251E]'
                  }`}
                >
                  <span>{a}</span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={customAllergy}
              onChange={(e) => setCustomAllergy(e.target.value)}
              placeholder="Other allergy (optional)"
              className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2 text-xs min-h-[40px]"
            />
            <button
              type="button"
              onClick={() => {
                if (customAllergy.trim() && !allergies.includes(customAllergy.trim())) {
                  setAllergies([...allergies, customAllergy.trim()]);
                  setCustomAllergy('');
                }
              }}
              className="rounded-xl border border-[#D4DFD7] px-4 py-2 text-xs font-semibold hover:bg-[#F1F6F1] min-h-[40px]"
            >
              Add
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-[#EEF2EE]">
          <h2 className="text-sm font-bold text-[#17251E] mb-2">Dietary Preferences</h2>
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map((d) => {
              const active = dietaryPrefs.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggle(dietaryPrefs, setDietaryPrefs, d)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[40px] ${
                    active ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]' : 'border-[#D4DFD7] text-[#17251E]'
                  }`}
                >
                  <span>{d}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-[#EEF2EE]">
          <h2 className="text-sm font-bold text-[#17251E] mb-2">Preferred Language</h2>
          <div className="flex gap-3">
            {(['en', 'ta'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setPrefLang(code)}
                className={`rounded-xl border px-4 py-2.5 text-xs font-semibold min-h-[42px] ${
                  prefLang === code ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]' : 'border-[#D4DFD7] text-[#17251E]'
                }`}
              >
                {code === 'en' ? 'English' : 'தமிழ் (Tamil)'}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-[#EEF2EE] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#176B45] hover:bg-[#125537] disabled:opacity-60 text-white font-semibold text-sm px-6 py-2.5 transition-colors min-h-[44px]"
          >
            {saving ? 'Saving...' : 'Save Health Profile'}
          </button>
        </div>
      </form>
    </div>
  );
};
