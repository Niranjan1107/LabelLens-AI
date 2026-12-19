import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCircle2,
  HelpCircle,
  Info,
  Languages,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, setAuthToken } from '../lib/api';
import { t } from '../i18n/translations';
import { PWAInstallButton } from '../components/PWAInstallPrompt';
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

export const SettingsPage: React.FC = () => {
  const { user, language, setLanguage, updateUserLocal, logout } = useAuth();
  const navigate = useNavigate();
  const copy = t(language);

  // Section 2: Personal Information
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth || '');
  const [gender, setGender] = useState(user?.gender || '');
  const [location, setLocation] = useState(user?.location || '');

  // Section 3: Health Profile
  const [editingHealth, setEditingHealth] = useState(false);
  const [weight, setWeight] = useState(user?.healthProfile.weight ? String(user.healthProfile.weight) : '');
  const [conditions, setConditions] = useState<string[]>(user?.healthProfile.healthConditions || []);
  const [allergies, setAllergies] = useState<string[]>(user?.healthProfile.allergies || []);
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>(
    user?.healthProfile.dietaryPreferences || []
  );

  // Section 4: Password & Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [adminPasscode, setAdminPasscode] = useState('');

  // Section 5: Notifications
  const [notifPrefs, setNotifPrefs] = useState(
    user?.notificationPrefs || {
      scanCompleted: true,
      allergenAlert: true,
      weeklySummary: true,
      reportAvailable: true,
    }
  );

  // Section 7: Privacy
  const [privacyPrefs, setPrivacyPrefs] = useState(
    user?.privacyPrefs || {
      storeScanHistory: true,
      analyticsOptIn: true,
      showRecommendations: true,
    }
  );

  // Section 8: Delete Account
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    apiRequest<{ adminStatus: { envConfigured: boolean; claimed: boolean } }>('/api/auth/config')
      .then((cfg) => setAdminClaimed(cfg.adminStatus.claimed || cfg.adminStatus.envConfigured))
      .catch(() => {});
  }, []);

  const showStatus = (okMsg: string) => {
    setErrorMsg('');
    setSuccessMsg(okMsg);
  };

  const showError = (err: unknown, fallback: string) => {
    setSuccessMsg('');
    setErrorMsg(err instanceof Error ? err.message : fallback);
  };

  const savePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('personal');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, username, phone, dateOfBirth, gender, location }),
      });
      updateUserLocal(res.user);
      setEditingPersonal(false);
      showStatus('Personal information saved.');
    } catch (err) {
      showError(err, 'Unable to update personal information.');
    } finally {
      setSavingSection(null);
    }
  };

  const saveHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('health');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          weight: weight ? Number(weight) : null,
          healthConditions: conditions,
          allergies,
          dietaryPreferences: dietaryPrefs,
        }),
      });
      updateUserLocal(res.user);
      setEditingHealth(false);
      showStatus('Health profile updated.');
    } catch (err) {
      showError(err, 'Unable to update health profile.');
    } finally {
      setSavingSection(null);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('password');
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showStatus('Account password updated securely.');
    } catch (err) {
      showError(err, 'Unable to change password.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveNotifications = async (next: typeof notifPrefs) => {
    setNotifPrefs(next);
    setSavingSection('notifications');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ notificationPrefs: next }),
      });
      updateUserLocal(res.user);
      showStatus('Notification preferences saved.');
    } catch (err) {
      showError(err, 'Unable to update notification preferences.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleSavePrivacy = async (next: typeof privacyPrefs) => {
    setPrivacyPrefs(next);
    setSavingSection('privacy');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ privacyPrefs: next }),
      });
      updateUserLocal(res.user);
      showStatus('Privacy preferences saved.');
    } catch (err) {
      showError(err, 'Unable to update privacy preferences.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleAdminAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('admin');
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode: adminPasscode }),
      });
      setAuthToken(res.token);
      updateUserLocal(res.user);
      navigate('/admin');
    } catch (err) {
      showError(err, 'Admin verification failed.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('delete');
    try {
      await apiRequest('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirmText: deleteConfirm }),
      });
      setAuthToken(null);
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      showError(err, 'Unable to delete account.');
      setSavingSection(null);
    }
  };

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const sectionLinks = [
    { id: 'sec-account', label: '1. My Account' },
    { id: 'sec-personal', label: '2. Personal Info' },
    { id: 'sec-health', label: '3. Health Profile' },
    { id: 'sec-security', label: '4. Password & Security' },
    { id: 'sec-notifications', label: '5. Notifications' },
    { id: 'sec-language', label: '6. Language' },
    { id: 'sec-privacy', label: '7. Privacy' },
    { id: 'sec-delete', label: '8. Delete Account' },
    { id: 'sec-help', label: '9. Help & Support' },
    { id: 'sec-about', label: '10. About LabelLens' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.settings.title}</h1>
        <p className="mt-1 text-sm text-[#52635B]">{copy.settings.subtitle}</p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] px-4 py-3 text-xs font-medium text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Sticky 10-section Directory */}
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-[#E3EAE4] p-3 lg:sticky lg:top-20">
          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#788880]">
            Settings Sections
          </p>
          <nav className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-1 gap-1 text-xs">
            {sectionLinks.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="px-3 py-2 rounded-xl text-[#52635B] hover:text-[#176B45] hover:bg-[#EEF5F0] font-medium transition-colors truncate"
              >
                {s.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* 10 Settings Sections */}
        <div className="lg:col-span-9 space-y-5">
          {/* 1. My Account */}
          <section id="sec-account" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <UserCog className="w-4 h-4 text-[#176B45]" />
                <h2 className="font-display text-base font-bold text-[#17251E]">1. My Account</h2>
              </div>
              <Link to="/account" className="text-xs font-semibold text-[#176B45] hover:underline">
                Open Full Account Manager →
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3.5">
                <UserAvatar avatarUrl={user?.avatarUrl} name={user?.name} size="lg" />
                <div>
                  <p className="text-sm font-bold text-[#17251E]">{user?.name}</p>
                  <p className="text-xs text-[#52635B]">{user?.email}</p>
                  <p className="text-[11px] text-[#788880]">
                    {user?.username ? `@${user.username} · ` : ''}Role: {user?.role}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout().then(() => navigate('/login'))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD7] px-3.5 py-2 text-xs font-semibold text-[#17251E] hover:bg-[#F1F6F1]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </section>

          {/* 2. Personal Information */}
          <section id="sec-personal" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-base font-bold text-[#17251E]">2. Personal Information</h2>
              {!editingPersonal && (
                <button
                  type="button"
                  onClick={() => setEditingPersonal(true)}
                  className="rounded-xl border border-[#D4DFD7] px-3.5 py-1.5 text-xs font-semibold hover:bg-[#F1F6F1]"
                >
                  Edit
                </button>
              )}
            </div>
            <form onSubmit={(e) => void savePersonal(e)} className="grid sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#17251E] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  disabled={!editingPersonal}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#17251E] mb-1">Username</label>
                <input
                  type="text"
                  disabled={!editingPersonal}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#17251E] mb-1">Phone (optional)</label>
                <input
                  type="tel"
                  disabled={!editingPersonal}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#17251E] mb-1">
                  Date of Birth {user?.healthProfile.age ? `(Age ${user.healthProfile.age})` : ''}
                </label>
                <input
                  type="date"
                  disabled={!editingPersonal}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#17251E] mb-1">Gender</label>
                <select
                  disabled={!editingPersonal}
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm"
                >
                  <option value="">Prefer not to say</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#17251E] mb-1">Location</label>
                <input
                  type="text"
                  disabled={!editingPersonal}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm"
                />
              </div>
              {editingPersonal && (
                <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setName(user?.name || '');
                      setUsername(user?.username || '');
                      setPhone(user?.phone || '');
                      setDateOfBirth(user?.dateOfBirth || '');
                      setGender(user?.gender || '');
                      setLocation(user?.location || '');
                      setEditingPersonal(false);
                    }}
                    className="rounded-xl border border-[#D4DFD7] px-4 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSection === 'personal'}
                    className="rounded-xl bg-[#176B45] text-white px-5 py-2 font-semibold"
                  >
                    {savingSection === 'personal' ? 'Saving...' : 'Save Personal Info'}
                  </button>
                </div>
              )}
            </form>
          </section>

          {/* 3. Health Profile */}
          <section id="sec-health" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#176B45]" />
                <h2 className="font-display text-base font-bold text-[#17251E]">3. Health Profile</h2>
              </div>
              {!editingHealth && (
                <button
                  type="button"
                  onClick={() => setEditingHealth(true)}
                  className="rounded-xl border border-[#D4DFD7] px-3.5 py-1.5 text-xs font-semibold hover:bg-[#F1F6F1]"
                >
                  Edit
                </button>
              )}
            </div>

            <form onSubmit={(e) => void saveHealth(e)} className="space-y-4 text-xs">
              <div className="max-w-xs">
                <label className="block font-semibold text-[#17251E] mb-1">Weight (kg, optional)</label>
                <input
                  type="number"
                  min={5}
                  max={400}
                  step="0.5"
                  disabled={!editingHealth}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] disabled:bg-[#F5F8F4] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <p className="font-semibold text-[#17251E] mb-1.5">Health Conditions</p>
                <div className="flex flex-wrap gap-2">
                  {CONDITION_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={!editingHealth}
                      onClick={() => toggle(conditions, setConditions, c)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-semibold ${
                        conditions.includes(c)
                          ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                          : 'border-[#D4DFD7] text-[#52635B]'
                      }`}
                    >
                      <span>{c}</span>
                      {conditions.includes(c) && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-semibold text-[#17251E] mb-1.5">Food Allergies</p>
                <div className="flex flex-wrap gap-2">
                  {ALLERGY_OPTIONS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      disabled={!editingHealth}
                      onClick={() => toggle(allergies, setAllergies, a)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-semibold ${
                        allergies.includes(a)
                          ? 'border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]'
                          : 'border-[#D4DFD7] text-[#52635B]'
                      }`}
                    >
                      <span>{a}</span>
                      {allergies.includes(a) && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-semibold text-[#17251E] mb-1.5">Dietary Preferences</p>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={!editingHealth}
                      onClick={() => toggle(dietaryPrefs, setDietaryPrefs, d)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-semibold ${
                        dietaryPrefs.includes(d)
                          ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                          : 'border-[#D4DFD7] text-[#52635B]'
                      }`}
                    >
                      <span>{d}</span>
                      {dietaryPrefs.includes(d) && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>

              {editingHealth && (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWeight(user?.healthProfile.weight ? String(user.healthProfile.weight) : '');
                      setConditions(user?.healthProfile.healthConditions || []);
                      setAllergies(user?.healthProfile.allergies || []);
                      setDietaryPrefs(user?.healthProfile.dietaryPreferences || []);
                      setEditingHealth(false);
                    }}
                    className="rounded-xl border border-[#D4DFD7] px-4 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSection === 'health'}
                    className="rounded-xl bg-[#176B45] text-white px-5 py-2 font-semibold"
                  >
                    {savingSection === 'health' ? 'Saving...' : 'Save Health Profile'}
                  </button>
                </div>
              )}
            </form>
          </section>

          {/* 4. Password & Security */}
          <section id="sec-security" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#176B45]" />
              <h2 className="font-display text-base font-bold text-[#17251E]">4. Password & Security</h2>
            </div>

            <form onSubmit={(e) => void handlePasswordChange(e)} className="grid sm:grid-cols-3 gap-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[42px]"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8)"
                className="rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[42px]"
              />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[42px]"
              />
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={savingSection === 'password'}
                  className="rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-xs px-5 py-2.5"
                >
                  {savingSection === 'password' ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-[#EEF2EE]">
              <div className="flex items-center gap-2 mb-2">
                <ShieldCheck className="w-4 h-4 text-[#176B45]" />
                <h3 className="text-xs font-bold text-[#17251E]">Administrator & Model Evaluation Area</h3>
              </div>
              {user?.role === 'admin' ? (
                <div className="flex items-center justify-between gap-4">
                  <p className="text-xs text-[#52635B]">Your account currently has administrator access.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/admin')}
                    className="rounded-xl bg-[#176B45] text-white text-xs font-semibold px-4 py-2"
                  >
                    Open Admin Dashboard
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleAdminAccess(e)} className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder={adminClaimed ? 'Enter admin passcode' : 'Set initial admin passcode'}
                    className="flex-1 min-w-[200px] rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl border border-[#176B45] text-[#176B45] hover:bg-[#EEF5F0] font-semibold text-xs px-4 py-2"
                  >
                    {adminClaimed ? 'Unlock Admin' : 'Claim Admin Access'}
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* 5. Notifications */}
          <section id="sec-notifications" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#176B45]" />
              <h2 className="font-display text-base font-bold text-[#17251E]">5. Notifications</h2>
            </div>
            <div className="divide-y divide-[#EEF2EE] text-xs">
              {[
                {
                  key: 'scanCompleted' as const,
                  title: 'Scan Analysis Completed',
                  desc: 'Receive an in-app notification as soon as OCR and risk scoring finish.',
                },
                {
                  key: 'allergenAlert' as const,
                  title: 'Personal Allergen Alerts',
                  desc: 'Highlight critical allergen matches detected on packaged labels.',
                },
                {
                  key: 'reportAvailable' as const,
                  title: 'Full & PDF Report Ready',
                  desc: 'Notify when detailed authenticity and splitting reports are generated.',
                },
                {
                  key: 'weeklySummary' as const,
                  title: 'Weekly Awareness Summary',
                  desc: 'Periodic weekly rollup of your scan averages and safer swaps.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="py-3 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <p className="font-semibold text-[#17251E]">{item.title}</p>
                    <p className="text-[#52635B] mt-0.5">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPrefs[item.key]}
                    onChange={(e) =>
                      void handleSaveNotifications({ ...notifPrefs, [item.key]: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#176B45]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* 6. Language */}
          <section id="sec-language" className="rounded-2xl bg-white border border-[#E3EAE4] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4 text-[#176B45]" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#17251E]">6. Language</h2>
                  <p className="text-xs text-[#52635B]">
                    Switch all menus, alerts, reports, and speech explanations between English and Tamil.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLanguage('en');
                    showStatus('Language updated to English.');
                  }}
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
                    language === 'en' ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]' : 'border-[#D4DFD7]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLanguage('ta');
                    showStatus('மொழி தமிழ் என மாற்றப்பட்டது.');
                  }}
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
                    language === 'ta' ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]' : 'border-[#D4DFD7]'
                  }`}
                >
                  தமிழ்
                </button>
              </div>
            </div>
          </section>

          {/* 7. Privacy */}
          <section id="sec-privacy" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#176B45]" />
              <h2 className="font-display text-base font-bold text-[#17251E]">7. Privacy</h2>
            </div>
            <div className="divide-y divide-[#EEF2EE] text-xs">
              {[
                {
                  key: 'storeScanHistory' as const,
                  title: 'Save Scanned Label Reports Privately',
                  desc: 'Keep your uploaded label scans and nutrition breakdowns strictly under your account.',
                },
                {
                  key: 'analyticsOptIn' as const,
                  title: 'Include Scans in Personal Insights',
                  desc: 'Compute weekly and monthly sugar, sodium, and risk trends from your scan log.',
                },
                {
                  key: 'showRecommendations' as const,
                  title: 'Personalized Open Food Facts Recommendations',
                  desc: 'Pair healthier packaged alternatives to your scanned categories.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="py-3 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <p className="font-semibold text-[#17251E]">{item.title}</p>
                    <p className="text-[#52635B] mt-0.5">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={privacyPrefs[item.key]}
                    onChange={(e) =>
                      void handleSavePrivacy({ ...privacyPrefs, [item.key]: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#176B45]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* 8. Delete Account */}
          <section
            id="sec-delete"
            className="rounded-2xl bg-white border border-[#FECACA] p-6 space-y-3"
          >
            <div className="flex items-center gap-2 text-[#B91C1C]">
              <Trash2 className="w-4 h-4" />
              <h2 className="font-display text-base font-bold">8. Delete Account</h2>
            </div>
            <p className="text-xs text-[#52635B]">
              Permanently erase your LabelLens profile, uploaded images, scan reports, favorites, and notifications. Type <strong>DELETE</strong> below to confirm.
            </p>
            <form onSubmit={(e) => void handleDeleteAccount(e)} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder="Type DELETE to confirm"
                className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2]/40 px-3.5 py-2 text-sm min-h-[42px]"
              />
              <button
                type="submit"
                disabled={savingSection === 'delete' || deleteConfirm !== 'DELETE'}
                className="rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs font-semibold px-4 py-2 min-h-[42px]"
              >
                {savingSection === 'delete' ? 'Deleting...' : 'Delete My Account'}
              </button>
            </form>
          </section>

          {/* 9. Help & Support */}
          <section id="sec-help" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#176B45]" />
              <h2 className="font-display text-base font-bold text-[#17251E]">9. Help & Support</h2>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F8FAF5] border border-[#EEF2EE] p-4 space-y-1">
                <p className="font-bold text-[#17251E]">How do I get accurate OCR?</p>
                <p className="text-[#52635B] leading-relaxed">
                  Flatten curved wrappers, shoot in bright diffused light without flash glare, and use Crop & Rotate on the Scanner preview to isolate the Ingredients & Nutrition panel.
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF5] border border-[#EEF2EE] p-4 space-y-1">
                <p className="font-bold text-[#17251E]">What is Ingredient Splitting?</p>
                <p className="text-[#52635B] leading-relaxed">
                  Manufacturers may list multiple sugar aliases (like dextrose, maltodextrin, and corn syrup) separately so sugar appears lower down the list. LabelLens groups their combined weight.
                </p>
              </div>
            </div>
          </section>

          {/* 10. About LabelLens */}
          <section id="sec-about" className="rounded-2xl bg-white border border-[#E3EAE4] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#176B45]" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#17251E]">10. About LabelLens</h2>
                  <p className="text-xs text-[#52635B]">
                    AI-Powered Packaged Food Label Transparency Platform · Bilingual EN / தமிழ்
                  </p>
                </div>
              </div>
              <PWAInstallButton variant="full" />
            </div>

            <div className="rounded-xl bg-[#F1F6F1] border border-[#DCE6DC] p-4 text-xs text-[#52635B] leading-relaxed">
              <p className="font-semibold text-[#17251E] mb-1">Medical & Regulatory Awareness Disclaimer</p>
              LabelLens is an educational packaged-food awareness tool designed to highlight hidden ingredient aliases, splitting patterns, nutrition thresholds, and label math checks. Scores and verdicts do not constitute medical diagnosis or clinical advice.
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
