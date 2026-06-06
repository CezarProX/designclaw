import { useState, useMemo, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2, ArrowRight, Eye, EyeOff, Check, X } from 'lucide-react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useAuthStore } from '@/stores/authStore';

const PASSWORD_RULES = [
  { key: 'length', label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { key: 'upper', label: 'One uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower', label: 'One lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { key: 'number', label: 'One number', test: (p: string) => /\d/.test(p) },
] as const;

export default function SignupPage() {
  const { user, loading, signInWithGoogle, signInWithGithub, signUpWithEmail } = useAuthStore();
  const navigate = useAnimatedNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user && !loading) {
    return <Navigate to="/" replace />;
  }

  const passwordChecks = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) })),
    [password],
  );

  const allPasswordChecksPassed = passwordChecks.every((c) => c.passed);
  const showPasswordRequirements = password.length > 0;

  const canSubmit =
    fullName.trim().length > 0 &&
    email.trim().length > 0 &&
    allPasswordChecksPassed &&
    !submitting;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setError('');
    setSuccess('');
    setSubmitting(true);

    const result = await signUpWithEmail(email, password, fullName.trim());
    if (result.error) {
      setError(result.error);
    } else if (result.needsConfirmation) {
      setSuccess('Check your email for a confirmation link.');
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
          <div className="flex flex-col gap-6">
            {/* Heading */}
            <div className="text-center space-y-3">
              <h1 className="font-serif text-2xl tracking-tight text-gray-900">Start extracting</h1>
              <p className="text-sm font-normal tracking-tight text-gray-500 max-w-xs mx-auto">
                Create an account to extract design systems from any website.
              </p>
            </div>

            {/* OAuth */}
            <div className="flex flex-col gap-2.5">
              <button
                onClick={signInWithGoogle}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium tracking-tight text-gray-700 transition-all duration-200 hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Continue with Google
              </button>
              <button
                onClick={signInWithGithub}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium tracking-tight text-gray-700 transition-all duration-200 hover:bg-gray-50 hover:border-gray-300 active:scale-[0.98]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                </svg>
                Continue with GitHub
              </button>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-200" />
              <span className="text-xs font-normal tracking-tight text-gray-400">or</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="text"
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal tracking-tight outline-none transition-all duration-200 placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-foreground/10"
              />
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal tracking-tight outline-none transition-all duration-200 placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-foreground/10"
              />
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Create a password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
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

              {/* Password requirements — animated */}
              <div
                className="grid transition-all duration-300 ease-out"
                style={{
                  gridTemplateRows: showPasswordRequirements ? '1fr' : '0fr',
                  opacity: showPasswordRequirements ? 1 : 0,
                }}
              >
                <div className="overflow-hidden">
                  <div className="flex flex-col gap-1.5 pb-1">
                    {passwordChecks.map((check) => (
                      <div key={check.key} className="flex items-center gap-2">
                        <div
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
                            check.passed ? 'bg-emerald-500 scale-100' : 'bg-gray-200 scale-90'
                          }`}
                        >
                          {check.passed ? (
                            <Check className="h-2.5 w-2.5 text-white" />
                          ) : (
                            <X className="h-2.5 w-2.5 text-gray-400" />
                          )}
                        </div>
                        <span
                          className={`text-xs tracking-tight transition-colors duration-200 ${
                            check.passed ? 'text-emerald-600 font-medium' : 'text-gray-500 font-normal'
                          }`}
                        >
                          {check.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Error */}
              <div
                className="grid transition-all duration-300 ease-out"
                style={{ gridTemplateRows: error ? '1fr' : '0fr', opacity: error ? 1 : 0 }}
              >
                <div className="overflow-hidden">
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-normal tracking-tight text-red-600">{error}</p>
                </div>
              </div>

              {/* Success */}
              <div
                className="grid transition-all duration-300 ease-out"
                style={{ gridTemplateRows: success ? '1fr' : '0fr', opacity: success ? 1 : 0 }}
              >
                <div className="overflow-hidden">
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-normal tracking-tight text-emerald-600">{success}</p>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all duration-200 hover:bg-zinc-900 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Get started
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </form>

            <p className="text-center text-xs font-normal tracking-tight text-gray-500">
              Already have an account?{' '}
              <button onClick={() => navigate('/login')} className="font-medium text-gray-900 hover:underline transition-colors">
                Sign in
              </button>
            </p>

            <p className="text-center text-[10px] font-normal tracking-tight text-gray-400 leading-relaxed">
              By creating an account, you agree to our Terms of Service and Privacy Policy.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
