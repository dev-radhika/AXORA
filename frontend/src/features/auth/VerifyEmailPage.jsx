import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';
import { extractHashToken } from './authHelpers.js';

/**
 * Reads the verification token from the URL fragment (#token=...) and requires an
 * explicit button click to POST /auth/verify-email so mail link scanners never
 * consume single-use tokens automatically.
 */
export function VerifyEmailPage() {
  const token = useMemo(
    () => extractHashToken(typeof window !== 'undefined' ? window.location.hash : ''),
    []
  );
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleVerify() {
    if (!token) {
      setErrorMessage('Verification token is missing from this link.');
      return;
    }
    setSubmitting(true);
    setErrorMessage('');
    try {
      await apiClient.post(
        '/auth/verify-email',
        { token },
        { skipAuthHeader: true, skipRefresh: true }
      );
      setVerified(true);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'This verification link is invalid or has expired.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle={
        verified
          ? 'Your email address has been verified.'
          : 'Confirm below to complete email verification for your AXORA account.'
      }
      footer={
        <Link to="/check-email" className="text-ink underline">
          Need a new verification link?
        </Link>
      }
    >
      {errorMessage && <Banner variant="error">{errorMessage}</Banner>}

      {verified ? (
        <div className="flex flex-col gap-3">
          <Banner variant="info">
            Email verified. You now have access to projects, matching, and team messaging.
          </Banner>
          <Link to="/login" className="no-underline">
            <Button variant="primary" className="w-full">
              Continue to log in
            </Button>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {!token && (
            <Banner variant="error">
              No verification token was found in this link. Request a fresh link to continue.
            </Banner>
          )}
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            disabled={!token}
            onClick={handleVerify}
            className="w-full"
          >
            Verify email
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
