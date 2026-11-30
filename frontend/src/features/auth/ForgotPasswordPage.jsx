import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Field, Input } from '../../components/Field.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim()) {
      setErrorMessage('Enter your email address.');
      return;
    }

    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await apiClient.post(
        '/auth/forgot-password',
        { email: email.trim() },
        { skipAuthHeader: true, skipRefresh: true }
      );
      setSubmittedMessage(
        res?.data?.message ||
          'If an account exists for that email, a password reset link has been sent.'
      );
    } catch (err) {
      setErrorMessage(err?.message || 'Could not process your request right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Enter your email to receive a single-use reset link valid for 30 minutes. Google-only accounts can also use this to set a password."
      footer={
        <Link to="/login" className="text-ink underline">
          Return to log in
        </Link>
      }
    >
      {submittedMessage ? (
        <Banner variant="info">{submittedMessage}</Banner>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {errorMessage && <Banner variant="error">{errorMessage}</Banner>}
          <Field label="Email">
            {({ id }) => (
              <Input
                id={id}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
