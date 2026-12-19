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

export const LoginPage: React.FC = () => {
  const { login, loginWithGoogle, language, setLanguage } = useAuth();
  const navigate = useNavigate();
  const copy = t(language);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedInUser = await login(email, password, rememberMe);
      navigate(loggedInUser.onboardingCompleted ? '/dashboard' : '/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      const loggedInUser = await loginWithGoogle();
      navigate(loggedInUser.onboardingCompleted ? '/dashboard' : '/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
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

      <div className="flex-1 grid lg:grid-cols-2 items-stretch">
        {/* Visual Story Column (visible across mobile, tablet, and desktop) */}
        <div className="relative flex flex-col justify-end overflow-hidden bg-[#176B45] min-h-[240px] sm:min-h-[290px] lg:min-h-full">
          <img
            src="/src/assets/images/hero_label_scan_1797091861798.jpg"
            alt="Packaged food label inspection with magnifying lens"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#103824]/92 via-[#103824]/45 to-transparent" />
          <div className="relative z-10 p-6 sm:p-9 lg:p-12 max-w-xl text-white">
            <p className="text-xs font-medium tracking-wide text-[#B8E986] mb-2 lg:mb-3">
              Ingredient Transparency · Tamil & English
            </p>
            <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-bold leading-tight text-balance">
              {copy.tagline}
            </h1>
            <p className="mt-2 sm:mt-4 text-xs sm:text-sm text-white/85 leading-relaxed">
              Spot hidden sugar aliases, position-weighted ingredient splitting, sodium additives, and label inconsistencies before it goes into your cart.
            </p>
            <div className="mt-4 lg:mt-6 hidden sm:flex items-center gap-4 text-xs text-white/80">
              <span>OCR Label Extraction</span>
              <span aria-hidden="true">·</span>
              <span>WHO/ICMR Scoring</span>
              <span aria-hidden="true">·</span>
              <span>Open Food Facts Verification</span>
            </div>
          </div>
        </div>

        {/* Right Login Form Column */}
        <div className="flex items-center justify-center px-4 py-8 sm:px-8 lg:px-14">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E3EAE4] p-7 sm:p-9 shadow-xs">
            <h2 className="font-display text-2xl font-bold text-[#17251E]">{copy.auth.loginTitle}</h2>
            <p className="mt-1.5 text-sm text-[#52635B]">{copy.auth.loginSubtitle}</p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            {/* Sign in with Google button */}
            <div className="mt-6">
              <button
                type="button"
                disabled={googleSubmitting || submitting}
                onClick={() => void handleGoogleLogin()}
                className="w-full flex items-center justify-center gap-3 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F8FAF5] disabled:opacity-60 text-[#17251E] font-medium text-sm py-2.5 px-4 transition-colors min-h-[46px]"
              >
                <GoogleLogoIcon />
                <span>{googleSubmitting ? 'Connecting to Google...' : copy.auth.orGoogle}</span>
              </button>
            </div>

            <div className="relative flex items-center py-4">
              <div className="grow border-t border-[#E3EAE4]" />
              <span className="mx-3 text-xs text-[#52635B]">or sign in with email</span>
              <div className="grow border-t border-[#E3EAE4]" />
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  {copy.auth.email}
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-xs font-semibold text-[#17251E]">
                    {copy.auth.password}
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#176B45] hover:underline"
                  >
                    {copy.auth.forgotPassword}
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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

              <label className="flex items-center gap-2.5 text-xs text-[#52635B] cursor-pointer select-none min-h-[36px]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D4DFD7] text-[#176B45] focus:ring-[#28A66A]"
                />
                <span>{copy.auth.rememberMe}</span>
              </label>

              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
              >
                <span>{submitting ? 'Signing in...' : copy.auth.loginBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[#52635B]">
              {copy.auth.noAccount}{' '}
              <Link to="/register" className="font-semibold text-[#176B45] hover:underline">
                {copy.auth.createOne}
              </Link>
            </p>

            <p className="mt-5 pt-4 border-t border-[#EEF2EE] text-[11px] text-[#52635B] text-center">
              {copy.disclaimerShort}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
