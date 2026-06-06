import { useState, useMemo, type FormEvent } from 'react';
import { Loader2, Eye, EyeOff, Check, X } from 'lucide-react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useAuthStore } from '@/stores/authStore';

const PASSWORD_RULES = [
  { key: 'length', label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { key: 'upper', label: 'One uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower', label: 'One lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { key: 'number', label: 'One number', test: (p: string) => /\d/.test(p) },
] as const;

export default function ResetPasswordPage() {
  const navigate = useAnimatedNavigate();
  const { updatePassword } = useAuthStore();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const passwordChecks = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) })),
    [password],
  );

  const allPassed = passwordChecks.every((c) => c.passed);
  const showRequirements = password.length > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!allPassed || submitting) return;

    setError('');
    setSubmitting(true);

    const result = await updatePassword(password);
    if (result.error) {
      setError(result.error);
    } else {
      setDone(true);
    }

    setSubmitting(false);
  };

  return (
    <div className="page-transition flex min-h-screen flex-col">
      <header className="flex items-center justify-between px-6 py-3.5 border-b border-gray-200">
        <span className="text-xs font-semibold tracking-tight uppercase text-gray-900">Design Claw</span>
        <span className="text-xs font-normal tracking-tight text-gray-500">Beta</span>
      </header>

      <main className="flex flex-1 items-center justify-center px-4">
        <div className="w-full max-w-sm">
          {done ? (
            <div className="flex flex-col gap-4 text-center">
              <h1 className="text-lg font-semibold tracking-tight text-gray-900">Password updated</h1>
              <p className="text-sm font-normal tracking-tight text-gray-500">
                Your password has been changed. You can now sign in with your new password.
              </p>
              <button
                onClick={() => navigate('/')}
                className="mt-4 w-full rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all duration-200 hover:bg-zinc-900 active:scale-[0.98]"
              >
                Continue
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              <div className="text-center space-y-1">
                <h1 className="text-lg font-semibold tracking-tight text-gray-900">Set new password</h1>
                <p className="text-sm font-normal tracking-tight text-gray-400">Choose a new password for your account</p>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="New password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    autoFocus
                    className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 pr-10 text-sm font-normal tracking-tight outline-none transition-all duration-200 placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-foreground/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors duration-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <div
                  className="grid transition-all duration-300 ease-out"
                  style={{ gridTemplateRows: showRequirements ? '1fr' : '0fr', opacity: showRequirements ? 1 : 0 }}
                >
                  <div className="overflow-hidden">
                    <div className="flex flex-col gap-1.5 pb-1">
                      {passwordChecks.map((check) => (
                        <div key={check.key} className="flex items-center gap-2">
                          <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${check.passed ? 'bg-emerald-500 scale-100' : 'bg-gray-200 scale-90'}`}>
                            {check.passed ? <Check className="h-2.5 w-2.5 text-white" /> : <X className="h-2.5 w-2.5 text-gray-400" />}
                          </div>
                          <span className={`text-xs tracking-tight transition-colors duration-200 ${check.passed ? 'text-emerald-600 font-medium' : 'text-gray-500 font-normal'}`}>
                            {check.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div
                  className="grid transition-all duration-300 ease-out"
                  style={{ gridTemplateRows: error ? '1fr' : '0fr', opacity: error ? 1 : 0 }}
                >
                  <div className="overflow-hidden">
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-normal tracking-tight text-red-600">{error}</p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!allPassed || submitting}
                  className="w-full rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all duration-200 hover:bg-zinc-900 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none"
                >
                  {submitting ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : 'Update password'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
