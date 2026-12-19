import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  CheckCircle2,
  Edit3,
  LogOut,
  Mail,
  Settings,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, setAuthToken } from '../lib/api';
import { t } from '../i18n/translations';
import { UserAvatar } from '../components/UserAvatar';
import type { User } from '../types';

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

function calcAgePreview(dobStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return null;
  const dob = new Date(`${dobStr}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 1 && age <= 120 ? age : null;
}

export const AccountPage: React.FC = () => {
  const { user, language, updateUserLocal, logout } = useAuth();
  const navigate = useNavigate();
  const copy = t(language);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [editingPersonal, setEditingPersonal] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth || '');
  const [gender, setGender] = useState(user?.gender || '');
  const [location, setLocation] = useState(user?.location || '');

  // Health profile edit state
  const [editingHealth, setEditingHealth] = useState(false);
  const [conditions, setConditions] = useState<string[]>(user?.healthProfile.healthConditions || []);
  const [allergies, setAllergies] = useState<string[]>(user?.healthProfile.allergies || []);
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>(
    user?.healthProfile.dietaryPreferences || []
  );
  const [customCondition, setCustomCondition] = useState('');
  const [customAllergy, setCustomAllergy] = useState('');

  // Email change verification flow
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailStep, setEmailStep] = useState<'request' | 'verify'>('request');
  const [verifyCode, setVerifyCode] = useState('');
  const [codePreview, setCodePreview] = useState('');

  // Delete account state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const liveCalculatedAge = dateOfBirth
    ? calcAgePreview(dateOfBirth)
    : user?.healthProfile.age ?? null;

  const resetPersonalForm = () => {
    setName(user?.name || '');
    setUsername(user?.username || '');
    setPhone(user?.phone || '');
    setDateOfBirth(user?.dateOfBirth || '');
    setGender(user?.gender || '');
    setLocation(user?.location || '');
    setEditingPersonal(false);
  };

  const resetHealthForm = () => {
    setConditions(user?.healthProfile.healthConditions || []);
    setAllergies(user?.healthProfile.allergies || []);
    setDietaryPrefs(user?.healthProfile.dietaryPreferences || []);
    setEditingHealth(false);
  };

  const handleAvatarSelected = async (file: File) => {
    setError('');
    setFeedback('');
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await apiRequest<{ user: User }>('/api/auth/avatar', {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      updateUserLocal(res.user);
      setFeedback('Profile picture updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload profile picture.');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setError('');
    setFeedback('');
    setUploadingAvatar(true);
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/avatar', { method: 'DELETE' });
      updateUserLocal(res.user);
      setFeedback('Profile picture removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          username,
          phone,
          dateOfBirth,
          gender,
          location,
        }),
      });
      updateUserLocal(res.user);
      setEditingPersonal(false);
      setFeedback('Personal information saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save personal information.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          healthConditions: conditions,
          allergies,
          dietaryPreferences: dietaryPrefs,
        }),
      });
      updateUserLocal(res.user);
      setEditingHealth(false);
      setFeedback('Health information & dietary preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update health profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{
        message: string;
        pendingEmail: string;
        verificationCodePreview?: string;
      }>('/api/auth/email-change/request', {
        method: 'POST',
        body: JSON.stringify({ newEmail }),
      });
      setCodePreview(res.verificationCodePreview || '');
      setEmailStep('verify');
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request email verification.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ token: string; user: User; message: string }>(
        '/api/auth/email-change/verify',
        {
          method: 'POST',
          body: JSON.stringify({ code: verifyCode }),
        }
      );
      setAuthToken(res.token);
      updateUserLocal(res.user);
      setEmailModalOpen(false);
      setNewEmail('');
      setVerifyCode('');
      setCodePreview('');
      setEmailStep('request');
      setFeedback(res.message || 'Email verified and updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirmText: deleteConfirm }),
      });
      setAuthToken(null);
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account deletion failed.');
      setSaving(false);
    }
  };

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.account.title}</h1>
          <p className="mt-1 text-sm text-[#52635B]">{copy.account.subtitle}</p>
        </div>
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-xs font-semibold px-4 py-2.5 self-start"
        >
          <Settings className="w-3.5 h-3.5 text-[#176B45]" />
          <span>Full Settings</span>
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] px-4 py-3 text-xs font-medium text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Profile Header & Avatar Upload */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <UserAvatar avatarUrl={user?.avatarUrl} name={user?.name} size="xl" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#17251E]">{user?.name}</h2>
            <p className="text-xs text-[#52635B]">
              {user?.username ? `@${user.username} · ` : ''}
              {user?.email}
            </p>
            <p className="text-[11px] text-[#788880] mt-1 tabular-nums">
              Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'recently'}
              {liveCalculatedAge ? ` · Age ${liveCalculatedAge}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleAvatarSelected(f);
            }}
          />
          <button
            type="button"
            disabled={uploadingAvatar}
            onClick={() => avatarInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white text-xs font-semibold px-4 py-2.5 min-h-[40px]"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{uploadingAvatar ? 'Uploading...' : 'Change Photo'}</span>
          </button>
          {user?.avatarUrl && (
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => void handleRemoveAvatar()}
              className="rounded-xl border border-[#D4DFD7] text-xs font-semibold text-[#52635B] hover:text-[#B91C1C] px-3 py-2.5 min-h-[40px]"
            >
              Remove
            </button>
          )}
        </div>
      </section>

      {/* A. Personal Information */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#17251E]">Personal Information</h2>
            <p className="text-xs text-[#52635B]">
              Manage your full name, username, contact details, date of birth, and verified email.
            </p>
          </div>
          {!editingPersonal && (
            <button
              type="button"
              onClick={() => setEditingPersonal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-xs font-semibold px-3.5 py-2"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#176B45]" />
              <span>Edit</span>
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSavePersonal(e)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="acc-name" className="block text-xs font-semibold text-[#17251E] mb-1">
                Full Name
              </label>
              <input
                id="acc-name"
                type="text"
                required
                disabled={!editingPersonal}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3.5 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label htmlFor="acc-username" className="block text-xs font-semibold text-[#17251E] mb-1">
                Username
              </label>
              <input
                id="acc-username"
                type="text"
                disabled={!editingPersonal}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g., priya_health"
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3.5 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17251E] mb-1">Email Address</label>
              <div className="flex gap-2">
                <input
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#F5F8F4] px-3.5 py-2.5 text-sm min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setEmailModalOpen(true);
                    setEmailStep('request');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#176B45] text-[#176B45] hover:bg-[#EEF5F0] text-xs font-semibold px-3 min-h-[42px] whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Change</span>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="acc-phone" className="block text-xs font-semibold text-[#17251E] mb-1">
                Phone Number (optional)
              </label>
              <input
                id="acc-phone"
                type="tel"
                disabled={!editingPersonal}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3.5 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label htmlFor="acc-dob" className="block text-xs font-semibold text-[#17251E] mb-1">
                Date of Birth {liveCalculatedAge !== null ? `· Auto-calculated Age: ${liveCalculatedAge}` : ''}
              </label>
              <input
                id="acc-dob"
                type="date"
                disabled={!editingPersonal}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3.5 py-2.5 text-sm min-h-[42px] tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="acc-gender" className="block text-xs font-semibold text-[#17251E] mb-1">
                  Gender (optional)
                </label>
                <select
                  id="acc-gender"
                  disabled={!editingPersonal}
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2.5 text-sm min-h-[42px]"
                >
                  <option value="">Prefer not to say</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                </select>
              </div>
              <div>
                <label htmlFor="acc-loc" className="block text-xs font-semibold text-[#17251E] mb-1">
                  Location (optional)
                </label>
                <input
                  id="acc-loc"
                  type="text"
                  disabled={!editingPersonal}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City / Region"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3.5 py-2.5 text-sm min-h-[42px]"
                />
              </div>
            </div>
          </div>

          {editingPersonal && (
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetPersonalForm}
                className="rounded-xl border border-[#D4DFD7] bg-white px-4 py-2 text-xs font-semibold text-[#52635B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#176B45] hover:bg-[#125537] text-white px-5 py-2 text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* B. Health Information & Dietary Preferences */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#17251E]">
              Health Information & Dietary Preferences
            </h2>
            <p className="text-xs text-[#52635B]">
              Used strictly for your personalized risk score and allergy warnings.
            </p>
          </div>
          {!editingHealth && (
            <button
              type="button"
              onClick={() => setEditingHealth(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-xs font-semibold px-3.5 py-2"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#176B45]" />
              <span>Edit</span>
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSaveHealth(e)} className="space-y-5">
          <div>
            <p className="text-xs font-semibold text-[#17251E] mb-2">Health Conditions</p>
            <div className="flex flex-wrap gap-2">
              {CONDITION_OPTIONS.map((c) => {
                const active = conditions.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={!editingHealth}
                    onClick={() => toggleItem(conditions, setConditions, c)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      active
                        ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                        : 'border-[#D4DFD7] text-[#52635B]'
                    }`}
                  >
                    <span>{c}</span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
              {conditions
                .filter((c) => !CONDITION_OPTIONS.includes(c))
                .map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={!editingHealth}
                    onClick={() => toggleItem(conditions, setConditions, c)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#176B45] bg-[#EEF5F0] text-[#176B45] px-3 py-2 text-xs font-semibold"
                  >
                    <span>{c}</span>
                    {editingHealth && <X className="w-3 h-3" />}
                  </button>
                ))}
            </div>
            {editingHealth && (
              <div className="mt-2.5 flex gap-2 max-w-md">
                <input
                  type="text"
                  value={customCondition}
                  onChange={(e) => setCustomCondition(e.target.value)}
                  placeholder="Other condition..."
                  className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customCondition.trim() && !conditions.includes(customCondition.trim())) {
                      setConditions([...conditions, customCondition.trim()]);
                      setCustomCondition('');
                    }
                  }}
                  className="rounded-xl border border-[#D4DFD7] px-3 py-2 text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-[#17251E] mb-2">Food Allergies</p>
            <div className="flex flex-wrap gap-2">
              {ALLERGY_OPTIONS.map((a) => {
                const active = allergies.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    disabled={!editingHealth}
                    onClick={() => toggleItem(allergies, setAllergies, a)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      active
                        ? 'border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]'
                        : 'border-[#D4DFD7] text-[#52635B]'
                    }`}
                  >
                    <span>{a}</span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
              {allergies
                .filter((a) => !ALLERGY_OPTIONS.includes(a))
                .map((a) => (
                  <button
                    key={a}
                    type="button"
                    disabled={!editingHealth}
                    onClick={() => toggleItem(allergies, setAllergies, a)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C] px-3 py-2 text-xs font-semibold"
                  >
                    <span>{a}</span>
                    {editingHealth && <X className="w-3 h-3" />}
                  </button>
                ))}
            </div>
            {editingHealth && (
              <div className="mt-2.5 flex gap-2 max-w-md">
                <input
                  type="text"
                  value={customAllergy}
                  onChange={(e) => setCustomAllergy(e.target.value)}
                  placeholder="Other allergy..."
                  className="flex-1 rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customAllergy.trim() && !allergies.includes(customAllergy.trim())) {
                      setAllergies([...allergies, customAllergy.trim()]);
                      setCustomAllergy('');
                    }
                  }}
                  className="rounded-xl border border-[#D4DFD7] px-3 py-2 text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-[#17251E] mb-2">Dietary Preferences</p>
            <div className="flex flex-wrap gap-2">
              {DIETARY_OPTIONS.map((d) => {
                const active = dietaryPrefs.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!editingHealth}
                    onClick={() => toggleItem(dietaryPrefs, setDietaryPrefs, d)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      active
                        ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                        : 'border-[#D4DFD7] text-[#52635B]'
                    }`}
                  >
                    <span>{d}</span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {editingHealth && (
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetHealthForm}
                className="rounded-xl border border-[#D4DFD7] bg-white px-4 py-2 text-xs font-semibold text-[#52635B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#176B45] hover:bg-[#125537] text-white px-5 py-2 text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Health Info'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* D. Account Security & Actions */}
      <section className="rounded-2xl bg-white border border-[#E3EAE4] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#17251E]">Security & Account Actions</h2>
          <p className="text-xs text-[#52635B]">
            Update your password in Settings, sign out of this session, or permanently remove your account.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/login'))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-xs font-semibold px-4 py-2.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold px-4 py-2.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
      </section>

      {deleteOpen && (
        <section className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
            <ShieldAlert className="w-4 h-4" />
            <span>Confirm Permanent Account Deletion</span>
          </div>
          <p className="text-xs text-[#7F1D1D]">
            This removes your account, uploaded label images, health profile, favorites, notifications, and scan history permanently. Type <strong>DELETE</strong> to confirm.
          </p>
          <form onSubmit={(e) => void handleDeleteAccount(e)} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="Type DELETE"
              className="rounded-xl border border-[#FCA5A5] bg-white px-3.5 py-2 text-sm min-h-[42px]"
            />
            <button
              type="submit"
              disabled={saving || deleteConfirm !== 'DELETE'}
              className="rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs font-semibold px-4 py-2 min-h-[42px]"
            >
              Permanently Delete
            </button>
          </form>
        </section>
      )}

      {/* Email Verification Modal */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#17251E]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#DCE6DE] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#17251E]">
                Change & Verify Email Address
              </h3>
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="p-1.5 rounded-lg text-[#52635B] hover:bg-[#F1F6F1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {emailStep === 'request' ? (
              <form onSubmit={(e) => void handleRequestEmailChange(e)} className="space-y-4">
                <p className="text-xs text-[#52635B]">
                  Current email: <strong>{user?.email}</strong>. Enter your new email to generate a 6-digit verification code.
                </p>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new.email@example.com"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[44px]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailModalOpen(false)}
                    className="rounded-xl border border-[#D4DFD7] px-4 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#176B45] text-white px-4 py-2 text-xs font-semibold"
                  >
                    {saving ? 'Sending...' : 'Send Verification Code'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={(e) => void handleVerifyEmailChange(e)} className="space-y-4">
                <p className="text-xs text-[#52635B]">
                  Enter the 6-digit code generated for <strong>{newEmail}</strong>.
                </p>
                {codePreview && (
                  <div className="rounded-xl bg-[#EEF5F0] border border-[#BBF7D0] px-3.5 py-2.5 text-xs text-[#176B45]">
                    Verification code (preview mode): <strong className="font-mono">{codePreview}</strong>
                  </div>
                )}
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 font-mono text-sm min-h-[44px]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailStep('request')}
                    className="rounded-xl border border-[#D4DFD7] px-4 py-2 text-xs font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#176B45] text-white px-4 py-2 text-xs font-semibold"
                  >
                    {saving ? 'Verifying...' : 'Verify & Update Email'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
