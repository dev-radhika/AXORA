import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';
import { useAuth } from './authContext.js';

/**
 * First-time Google sign-up completion screen (AUTH-7 / AC-AUTH-7.1).
 * Loads pending Google identity from the HttpOnly sign-up cookie, then requires
 * explicit 18+ confirmation and policy acceptance before creating the account.
 */
export function GoogleCompletePage() {
  const { policies, setSession } = useAuth();
  const navigate = useNavigate();

  const [pending, setPending] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [policiesAccepted, setPoliciesAccepted] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .get('/auth/google/pending', { skipAuthHeader: true, skipRefresh: true })
      .then((res) => {
        if (!active) return;
        setPending(res.data);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err?.message || 'Your Google sign-up session has expired. Start again from Log in.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!ageConfirmed || !policiesAccepted) {
      setFormError('Confirm that you are 18 or older and accept the Terms and Privacy Policy.');
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const res = await apiClient.post(
        '/auth/google/complete',
        {
          ageConfirmed: true,
          termsVersion: policies.termsVersion,
          privacyVersion: policies.privacyVersion,
        },
        { csrf: true, skipAuthHeader: true, skipRefresh: true }
      );

      await setSession({
        accessToken: res.data.accessToken,
        user: res.data.user,
      });

      navigate('/onboarding', { replace: true });
    } catch (err) {
      setFormError(err?.message || 'Could not complete sign-up. Please start again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Finish creating your account"
      subtitle="Confirm your age and policies to finish signing up with Google."
      footer={
        <Link to="/login" className="text-ink underline">
          Cancel and return to log in
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading your Google account details" rows={1} />
      ) : loadError ? (
        <div className="flex flex-col gap-3">
          <Banner variant="error">{loadError}</Banner>
          <Link to="/register" className="no-underline">
            <Button variant="primary" className="w-full">
              Start sign-up again
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="bg-sidebar border border-line rounded-[var(--radius-control)] p-3 flex flex-col gap-0.5">
            <span className="axora-label text-ink">{pending?.name}</span>
            <span className="axora-small text-muted">{pending?.email}</span>
          </div>

          {formError && <Banner variant="error">{formError}</Banner>}

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={ageConfirmed}
              onChange={(e) => setAgeConfirmed(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#111111]"
            />
            <span className="axora-small text-ink">I confirm that I am at least 18 years old.</span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={policiesAccepted}
              onChange={(e) => setPoliciesAccepted(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#111111]"
            />
            <span className="axora-small text-ink">
              I agree to the{' '}
              <Link to="/terms" target="_blank" rel="noreferrer" className="text-ink underline">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link to="/privacy" target="_blank" rel="noreferrer" className="text-ink underline">
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            Create account
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
