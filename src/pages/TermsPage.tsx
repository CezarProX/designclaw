import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function TermsPage() {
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
        <h1 className="text-lg font-semibold tracking-tight text-gray-900 mb-8">Terms of Service</h1>

        <div className="flex flex-col gap-6 text-sm font-normal tracking-tight leading-relaxed text-gray-500">
          <p>Last updated: April 2026</p>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">1. Service</h2>
            <p>Design Claw extracts design system data from publicly accessible websites and generates structured documentation using AI. By using this service, you agree to these terms.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">2. Acceptable Use</h2>
            <p>You may use Design Claw to extract design data from websites you own or have permission to analyze. You must not use the service to extract data from websites that block automated access, or for any purpose that violates applicable law. Bulk automated extraction without a corresponding plan is prohibited.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">3. Accounts</h2>
            <p>You are responsible for maintaining the security of your account credentials. You must provide accurate information when creating an account. We reserve the right to suspend accounts that violate these terms.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">4. Intellectual Property</h2>
            <p>The extracted design data and generated SKILL.md files are derived from publicly visible website styles. Design Claw does not claim ownership of the source website's design. The generated output is provided for your use in development workflows.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">5. Data Retention</h2>
            <p>Extraction results and screenshots are stored in your account for your convenience. You can delete any extraction at any time. When you delete your account, all associated data is removed within 30 days.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">6. Limitation of Liability</h2>
            <p>Design Claw is provided "as is" without warranty of any kind. We do not guarantee the accuracy or completeness of extracted design data. We are not liable for any damages arising from your use of the service.</p>
          </div>

          <div>
            <h2 className="text-sm font-medium tracking-tight text-gray-900 mb-2">7. Changes</h2>
            <p>We may update these terms at any time. Continued use of the service after changes constitutes acceptance of the updated terms.</p>
          </div>

          <p className="text-gray-400">
            Questions? Contact us at support@designclaw.com
          </p>
        </div>
      </main>
    </div>
  );
}
