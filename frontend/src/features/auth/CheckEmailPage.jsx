import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Field, Input } from '../../components/Field.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';

export function CheckEmailPage() {
  const location = useLocation();
  const initialEmail = location.state?.email || '';
  const initialMessage = location.state?.message || 'Check your email to verify.';

  const [email, setEmail] = useState(initialEmail);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [resending, setResending] = useState(false);

  async function handleResend(event) {
    event.preventDefault();
    if (!email.trim()) {
      setErrorMessage('Enter the email address you registered with.');
      return;
    }
    setErrorMessage('');
    setStatusMessage('');
    setResending(true);
    try {
      const res = await apiClient.post(
        '/auth/resend-verification',
        { email: email.trim() },
        { skipAuthHeader: true, skipRefresh: true }
      );
      setStatusMessage(
        res?.data?.message || 'If an unverified account exists for that email, a link has been sent.'
      );
    } catch (err) {
      setErrorMessage(err?.message || 'Could not resend verification email right now.');
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout
      title="Check your email"
      subtitle={initialMessage}
      footer={
        <Link to="/login" className="text-ink font-medium underline">
          Return to log in
        </Link>
      }
    >
      <p className="axora-body text-muted m-0">
        Open the verification link within 24 hours to activate full access to projects, matching, and
        messaging. You can also log in now to start building your profile.
      </p>

      {statusMessage && <Banner variant="info">{statusMessage}</Banner>}
      {errorMessage && <Banner variant="error">{errorMessage}</Banner>}

      <form onSubmit={handleResend} className="flex flex-col gap-3">
        <Field label="Email address">
          {({ id }) => (
            <Input
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          )}
        </Field>
        <Button type="submit" variant="secondary" loading={resending} className="w-full">
          Resend verification email
        </Button>
      </form>
    </AuthLayout>
  );
}
