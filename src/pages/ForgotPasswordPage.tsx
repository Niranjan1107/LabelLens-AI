import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword, confirmPassword }),
      });
      setMessage(res.message);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] flex flex-col">
      <header className="h-16 px-6 lg:px-10 flex items-center justify-between border-b border-[#E3EAE4] bg-white">
        <BrandLogo />
        <Link to="/login" className="text-xs font-semibold text-[#176B45] hover:underline flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Sign In
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E3EAE4] p-7 sm:p-9 shadow-xs">
          <h1 className="font-display text-2xl font-bold text-[#17251E]">Reset your password</h1>
          <p className="mt-1.5 text-sm text-[#52635B]">
            Request a 6-digit verification code to update your password securely.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}

          {message && step !== 'done' && (
            <div className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] px-4 py-3 text-xs font-medium text-[#15803D]">
              {message}
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={(e) => void handleRequest(e)} className="mt-6 space-y-4">
              <div>
                <label htmlFor="fp-email" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  Account Email
                </label>
                <input
                  id="fp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
              >
                {loading ? 'Sending code...' : 'Send Reset Code'}
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={(e) => void handleReset(e)} className="mt-6 space-y-4">
              <div>
                <label htmlFor="fp-code" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  6-Digit Verification Code
                </label>
                <input
                  id="fp-code"
                  type="text"
                  required
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 font-mono text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="fp-new-pass" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  New Password
                </label>
                <input
                  id="fp-new-pass"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="fp-confirm-pass" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  id="fp-confirm-pass"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm text-[#17251E] focus:outline-none focus:ring-2 focus:ring-[#28A66A] min-h-[44px]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="mt-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-[#16A34A] mx-auto" />
              <p className="text-sm text-[#17251E] font-medium">{message}</p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="w-full rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
              >
                Continue to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
