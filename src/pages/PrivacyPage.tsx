import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <div className="page-transition flex min-h-screen flex-col">
      <header className="flex items-center justify-between px-6 py-3.5 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-gray-400 hover:text-gray-600 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="text-xs font-semibold tracking-tight uppercase text-gray-900">Design Claw</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-lg font-semibold tracking-tight text-gray-900 mb-8">Privacy Policy</h1>

        <div className="flex flex-col gap-6 text-sm font-normal tracking-tight leading-relaxed text-gray-500">
          <p>Last updated: April 2026</p>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">What we collect</h2>
            <p>When you create an account, we store your email address, display name, and avatar (if provided via OAuth). When you run an extraction, we store the target URL, extracted design data, generated SKILL.md, and screenshots.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">How we use it</h2>
            <p>Your data is used to provide the extraction service, display your history, and improve the quality of extractions. We do not sell your data to third parties. We do not use your data for advertising.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">Third parties</h2>
            <p>We use the following services to operate Design Claw:</p>
            <ul className="mt-2 flex flex-col gap-1">
              <li className="flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-gray-300" /> Supabase -- database, authentication, file storage</li>
              <li className="flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-gray-300" /> Anthropic -- AI processing (Claude API)</li>
              <li className="flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-gray-300" /> Sentry -- error tracking (no personal data)</li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">Cookies</h2>
            <p>We use essential cookies only for authentication session management. No tracking cookies or third-party analytics cookies are used.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">Your rights</h2>
            <p>You can request access to, correction of, or deletion of your personal data at any time. Deleting your account removes all associated data within 30 days. You can export your extraction data from your account settings.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">Crawled websites</h2>
            <p>When you submit a URL, we access only publicly visible content (HTML, CSS, screenshots). We do not store the full page content -- only the extracted design properties. We respect robots.txt directives and identify our crawler with a transparent user agent.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">Security</h2>
            <p>All data is encrypted in transit (TLS) and at rest. Authentication tokens are handled by Supabase Auth. We apply row-level security policies to ensure users can only access their own data.</p>
          </div>

          <p className="text-gray-400">
            Questions? Contact us at privacy@designclaw.com
          </p>
        </div>
      </main>
    </div>
  );
}
