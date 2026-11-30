import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Field, PasswordInput } from '../../components/Field.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';
import { extractHashToken } from './authHelpers.js';

export function ResetPasswordPage() {
  const token = useMemo(
    () => extractHashToken(typeof window !== 'undefined' ? window.location.hash : ''),
    []
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [completed, setCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    if (password.length < 10 || password.length > 128) {
      errors.password = 'Password must be between 10 and 128 characters.';
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    if (!token) {
      setErrorMessage('Reset token is missing from this link.');
      return;
    }

    setFieldErrors({});
    setErrorMessage('');
    setSubmitting(true);

    try {
      await apiClient.post(
        '/auth/reset-password',
        { token, password },
        { skipAuthHeader: true, skipRefresh: true }
      );
      setCompleted(true);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'This reset link is invalid or has expired.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="All previous sessions will be signed out when your password changes."
      footer={
        <Link to="/forgot-password" className="text-ink underline">
          Request a new reset link
        </Link>
      }
    >
      {completed ? (
        <div className="flex flex-col gap-3">
          <Banner variant="info">Password updated. Log in with your new password.</Banner>
          <Link to="/login" className="no-underline">
            <Button variant="primary" className="w-full">
              Go to log in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {!token && (
            <Banner variant="error">
              No reset token was found in this link. Request a fresh password reset link.
            </Banner>
          )}
          {errorMessage && <Banner variant="error">{errorMessage}</Banner>}

          <Field
            label="New password"
            help="Use 10 to 128 characters."
            error={fieldErrors.password}
          >
            {({ id, describedBy, invalid }) => (
              <PasswordInput
                id={id}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>

          <Field label="Confirm new password" error={fieldErrors.confirmPassword}>
            {({ id, describedBy, invalid }) => (
              <PasswordInput
                id={id}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={!token}
            className="w-full"
          >
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
