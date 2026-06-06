import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useAuthStore } from '@/stores/authStore';

export default function ForgotPasswordPage() {
  const navigate = useAnimatedNavigate();
  const { resetPassword } = useAuthStore();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;

    setError('');
    setSubmitting(true);

    const result = await resetPassword(email);
    if (result.error) {
      setError(result.error);
    } else {
      setSent(true);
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
          {sent ? (
            <div className="flex flex-col gap-4 text-center">
              <h1 className="text-lg font-semibold tracking-tight text-gray-900">Check your email</h1>
              <p className="text-sm font-normal tracking-tight text-gray-500">
                We sent a reset link to <span className="font-medium text-gray-900">{email}</span>
              </p>
              <button
                onClick={() => navigate('/login')}
                className="mt-4 w-full rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all duration-200 hover:bg-zinc-900 active:scale-[0.98]"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              <button
                onClick={() => navigate('/login')}
                className="flex items-center gap-1.5 text-xs font-normal tracking-tight text-gray-400 hover:text-gray-600 transition-colors w-fit"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </button>

              <div className="text-center space-y-1">
                <h1 className="text-lg font-semibold tracking-tight text-gray-900">Reset your password</h1>
                <p className="text-sm font-normal tracking-tight text-gray-400">Enter your email and we'll send you a reset link</p>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <input
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  autoFocus
                  className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-normal tracking-tight outline-none transition-all duration-200 placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-foreground/10"
                />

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
                  disabled={!email.trim() || submitting}
                  className="w-full rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold tracking-tight text-white transition-all duration-200 hover:bg-zinc-900 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none"
                >
                  {submitting ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : 'Send reset link'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
