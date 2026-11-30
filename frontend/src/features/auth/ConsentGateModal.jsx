import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { useAuth } from './authContext.js';

export function ConsentGateModal() {
  const { policies, reloadUser, logout } = useAuth();
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleAccept(event) {
    event.preventDefault();
    if (!checked) {
      setError('Confirm that you accept the updated Terms of Service and Privacy Policy.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiClient.post('/me/consents', {
        termsVersion: policies.termsVersion,
        privacyVersion: policies.privacyVersion,
      });
      await reloadUser();
    } catch (err) {
      setError(err?.message || 'Could not record consent. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-gate-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
    >
      <Card className="w-full max-w-[480px] flex flex-col gap-4 shadow-[var(--shadow-overlay)]">
        <div className="flex flex-col gap-1">
          <h2 id="consent-gate-title" className="axora-h2 text-ink m-0">
            Updated policies require your consent
          </h2>
          <p className="axora-body text-muted m-0">
            Before continuing on AXORA, review and accept Terms of Service (v{policies.termsVersion})
            and Privacy Policy (v{policies.privacyVersion}).
          </p>
        </div>

        <div className="flex flex-wrap gap-4 axora-label">
          <Link to="/terms" target="_blank" rel="noreferrer" className="text-ink underline">
            Read Terms of Service
          </Link>
          <Link to="/privacy" target="_blank" rel="noreferrer" className="text-ink underline">
            Read Privacy Policy
          </Link>
        </div>

        {error && <Banner variant="error">{error}</Banner>}

        <form onSubmit={handleAccept} className="flex flex-col gap-4">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => {
                setChecked(e.target.checked);
                if (error) setError('');
              }}
              className="mt-1 w-4 h-4 accent-[#111111]"
            />
            <span className="axora-body text-ink">
              I accept the updated Terms of Service and Privacy Policy.
            </span>
          </label>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={logout}>
              Log out
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Accept and continue
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
