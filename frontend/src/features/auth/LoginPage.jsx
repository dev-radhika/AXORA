import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Field, Input, PasswordInput } from '../../components/Field.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';
import { GoogleButton } from './GoogleButton.jsx';
import { isSafeInternalPath } from './authHelpers.js';
import { useAuth } from './authContext.js';

const QUERY_ERROR_MESSAGES = Object.freeze({
  suspended: 'Your account is suspended. Contact support if you think this is a mistake.',
  account_exists:
    'An account already exists for this email. Log in with your password, then connect Google in Settings, or use Forgot password if you have not verified yet.',
  google_email_unverified:
    'Your Google account email is not verified. Verify it with Google or sign up with email and password.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in could not be completed. Please try again.',
  google_unavailable:
    'Google sign-in is not configured on this server yet. Use email and password to sign in.',
});

export function LoginPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryErrorCode = searchParams.get('error');
  const fromParam = searchParams.get('from');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState(
    queryErrorCode ? QUERY_ERROR_MESSAGES[queryErrorCode] || 'Sign-in failed. Please try again.' : ''
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setErrorMessage('');
    setSubmitting(true);

    try {
      const res = await apiClient.post(
        '/auth/login',
        { email: email.trim(), password },
        { skipAuthHeader: true, skipRefresh: true }
      );
      const fullUser = await setSession({
        accessToken: res.data.accessToken,
        user: res.data.user,
      });

      if (fromParam && isSafeInternalPath(fromParam)) {
        navigate(fromParam, { replace: true });
      } else if (fullUser && !fullUser.isComplete) {
        navigate('/onboarding', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Log in"
      subtitle="Enter your email and password, or continue with Google."
      footer={
        <>
          New to AXORA?{' '}
          <Link to="/register" className="text-ink font-medium underline">
            Create an account
          </Link>
        </>
      }
    >
      {errorMessage && <Banner variant="error">{errorMessage}</Banner>}

      <GoogleButton label="Continue with Google" />

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="axora-small text-muted">or</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Field label="Email" error={fieldErrors.email}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </Field>

        <Field label="Password" error={fieldErrors.password}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="axora-small text-ink underline">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" variant="primary" loading={submitting} className="w-full">
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}
