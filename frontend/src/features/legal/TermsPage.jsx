import { LegalLayout } from './LegalLayout.jsx';

const TOC = [
  { id: 'eligibility', label: 'Eligibility and age requirement' },
  { id: 'accounts', label: 'Accounts and security' },
  { id: 'conduct', label: 'Acceptable use and moderation' },
  { id: 'projects', label: 'Projects, matching and peer reviews' },
  { id: 'changes', label: 'Changes to these terms' },
];

export function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      version="1.0"
      lastUpdated="Draft — pending legal review"
      toc={TOC}
    >
      <section id="eligibility" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">1. Eligibility and age requirement</h2>
        <p className="m-0 text-muted">
          AXORA is intended solely for individuals aged 18 years or older. By creating an account,
          you confirm that you are at least 18 years old and legally able to agree to these terms.
        </p>
      </section>

      <section id="accounts" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">2. Accounts and security</h2>
        <p className="m-0 text-muted">
          You are responsible for keeping your password confidential and for activity under your
          account. Email verification is required before creating projects, sending join requests,
          messaging teams, or appearing in teammate recommendations.
        </p>
      </section>

      <section id="conduct" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">3. Acceptable use and moderation</h2>
        <p className="m-0 text-muted">
          Do not post spam, harassment, impersonation, or unlawful content. Users may block other
          accounts or submit reports for moderation review. AXORA may hide reported content or
          suspend accounts that violate these terms.
        </p>
      </section>

      <section id="projects" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">4. Projects, matching and peer reviews</h2>
        <p className="m-0 text-muted">
          Skills listed on AXORA profiles are self-declared and not independently verified. Match
          scores order candidates by profile fit and do not guarantee project outcomes. Peer reviews
          reflect individual teammates&apos; experiences on completed projects.
        </p>
      </section>

      <section id="changes" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">5. Changes to these terms</h2>
        <p className="m-0 text-muted">
          When material changes are published with a new policy version, you will be asked to review
          and accept the updated version before continuing to use protected features.
        </p>
      </section>
    </LegalLayout>
  );
}
