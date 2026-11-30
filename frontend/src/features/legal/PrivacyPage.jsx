import { LegalLayout } from './LegalLayout.jsx';

const TOC = [
  { id: 'data-collected', label: 'Data we collect' },
  { id: 'how-used', label: 'How we use your data' },
  { id: 'visibility', label: 'What other users can see' },
  { id: 'cookies', label: 'Cookies and sessions' },
  { id: 'rights', label: 'Your rights: export and deletion' },
];

export function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      version="1.0"
      lastUpdated="Draft — pending legal review"
      toc={TOC}
    >
      <section id="data-collected" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">1. Data we collect</h2>
        <p className="m-0 text-muted">
          We store your account name, email address, hashed password or Google subject identifier,
          consent records, self-declared profile details (skills, interests, experience level,
          weekly hours, links), project memberships, tasks, project chat messages, and peer reviews.
          We do not collect gender or college fields.
        </p>
      </section>

      <section id="how-used" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">2. How we use your data</h2>
        <p className="m-0 text-muted">
          Your profile fields are used to compute teammate and project match scores when your
          profile is complete, verified, available, and discoverable. Name, email, and reputation
          are excluded from matching calculations.
        </p>
      </section>

      <section id="visibility" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">3. What other users can see</h2>
        <p className="m-0 text-muted">
          Verified signed-in users can view your public profile unless either account has blocked
          the other. Your email address, password hash, security lock state, and moderation history
          are never shown on your public profile.
        </p>
      </section>

      <section id="cookies" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">4. Cookies and sessions</h2>
        <p className="m-0 text-muted">
          AXORA uses strictly necessary HttpOnly cookies to keep you signed in and to protect
          server-side Google sign-in flows against cross-site request forgery. No advertising or
          third-party tracking cookies are used.
        </p>
      </section>

      <section id="rights" className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">5. Your rights: export and deletion</h2>
        <p className="m-0 text-muted">
          You can update your profile, turn off recommendation discoverability, request an export of
          your personal data, or delete your account from Settings. Contact our grievance officer
          for privacy requests using the Contact page.
        </p>
      </section>
    </LegalLayout>
  );
}
