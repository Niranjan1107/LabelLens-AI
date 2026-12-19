import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Languages, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { BrandLogo } from '../components/BrandLogo';

const GoogleLogoIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const RegisterPage: React.FC = () => {
  const { register, loginWithGoogle, language, setLanguage } = useAuth();
  const navigate = useNavigate();
  const copy = t(language);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms and Food-Awareness Disclaimer.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name, email, password, confirmPassword, acceptedTerms });
      navigate('/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      const user = await loginWithGoogle();
      navigate(user.onboardingCompleted ? '/dashboard' : '/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] flex flex-col">
      <header className="h-16 px-6 lg:px-10 flex items-center justify-between border-b border-[#E3EAE4] bg-white">
        <BrandLogo />
        <button
          type="button"
          onClick={() => setLanguage(language === 'en' ? 'ta' : 'en')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DFD7] bg-white px-3 py-1.5 text-xs font-medium text-[#17251E] hover:bg-[#F1F6F1] transition-colors min-h-[36px] whitespace-nowrap"
        >
          <Languages className="w-3.5 h-3.5 text-[#176B45]" />
          <span>{language === 'en' ? 'தமிழ்' : 'English'}</span>
        </button>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E3EAE4] p-7 sm:p-9 shadow-xs">
          <h1 className="font-display text-2xl font-bold text-[#17251E]">{copy.auth.registerTitle}</h1>
          <p className="mt-1.5 text-sm text-[#52635B]">{copy.auth.registerSubtitle}</p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <div className="mt-6">
            <button
              type="button"
              disabled={googleSubmitting || submitting}
              onClick={() => void handleGoogleSignUp()}
              className="w-full flex items-center justify-center gap-3 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F8FAF5] disabled:opacity-60 text-[#17251E] font-medium text-sm py-2.5 px-4 transition-colors min-h-[46px]"
            >
              <GoogleLogoIcon />
              <span>{googleSubmitting ? 'Connecting to Google...' : copy.auth.orGoogle}</span>
            </button>
          </div>

          <div className="relative flex items-center py-4">
            <div className="grow border-t border-[#E3EAE4]" />
            <span className="mx-3 text-xs text-[#52635B]">or register with email</span>
            <div className="grow border-t border-[#E3EAE4]" />
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                {copy.auth.fullName}
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Ramanathan"
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                {copy.auth.email}
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="reg-pass" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                {copy.auth.password}
              </label>
              <div className="relative">
                <input
                  id="reg-pass"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 pr-11 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-[#52635B] hover:text-[#17251E] min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                {copy.auth.confirmPassword}
              </label>
              <input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#52635B] cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-[#D4DFD7] text-[#176B45] focus:ring-[#28A66A]"
              />
              <span className="leading-relaxed">{copy.auth.termsLabel}</span>
            </label>

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
            >
              <span>{submitting ? 'Creating account...' : copy.auth.registerBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#52635B]">
            {copy.auth.haveAccount}{' '}
            <Link to="/login" className="font-semibold text-[#176B45] hover:underline">
              {copy.auth.signInHere}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
