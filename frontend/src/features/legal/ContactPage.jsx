import { Card } from '../../components/Card.jsx';
import { LegalLayout } from './LegalLayout.jsx';

export function ContactPage() {
  return (
    <LegalLayout
      title="Contact and Grievance Redressal"
      lastUpdated="Draft — pending legal review"
    >
      <section className="flex flex-col gap-2">
        <h2 className="axora-h2 text-ink m-0">Support and privacy enquiries</h2>
        <p className="m-0 text-muted">
          Use the contact details below for privacy requests, data protection concerns, account
          appeals, or safety grievances. Replace the draft contact details with the appointed
          grievance officer&apos;s verified details prior to public launch.
        </p>
      </section>

      <Card className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="axora-small text-muted">Grievance officer (DRAFT placeholder)</span>
          <span className="axora-label text-ink">AXORA Privacy and Safety Team</span>
        </div>
        <div className="h-px bg-line" />
        <div className="flex flex-col gap-0.5">
          <span className="axora-small text-muted">Email</span>
          <span className="axora-body text-ink">grievance@example.com</span>
        </div>
        <div className="h-px bg-line" />
        <div className="flex flex-col gap-0.5">
          <span className="axora-small text-muted">Response target</span>
          <span className="axora-body text-muted">
            Acknowledgement within 72 hours; resolution within 30 days (subject to final legal review).
          </span>
        </div>
      </Card>
    </LegalLayout>
  );
}
