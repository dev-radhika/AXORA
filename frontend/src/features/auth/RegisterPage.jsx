import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Field, Input, PasswordInput } from '../../components/Field.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.jsx';
import { GoogleButton } from './GoogleButton.jsx';
import { useAuth } from './authContext.js';

export function RegisterPage() {
  const { policies } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [policiesAccepted, setPoliciesAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    if (name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
    if (!email.trim()) errors.email = 'Enter a valid email address.';
    if (password.length < 10 || password.length > 128) {
      errors.password = 'Password must be between 10 and 128 characters.';
    }
    if (!ageConfirmed) errors.ageConfirmed = 'Confirm that you are at least 18 years old.';
    if (!policiesAccepted) {
      errors.policiesAccepted = 'Accept the Terms of Service and Privacy Policy.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setFormError('');
    setSubmitting(true);

    try {
      const res = await apiClient.post(
        '/auth/register',
        {
          name: name.trim(),
          email: email.trim(),
          password,
          ageConfirmed: true,
          termsVersion: policies.termsVersion,
          privacyVersion: policies.privacyVersion,
        },
        { skipAuthHeader: true, skipRefresh: true }
      );

      navigate('/check-email', {
        replace: true,
        state: {
          email: email.trim(),
          message: res?.data?.message || 'Check your email to verify.',
        },
      });
    } catch (err) {
      if (Array.isArray(err?.details)) {
        const mapped = {};
        for (const item of err.details) {
          if (item.field) mapped[item.field] = item.issue;
        }
        setFieldErrors(mapped);
      }
      setFormError(err?.message || 'Could not create your account. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create account"
      subtitle="AXORA is for users aged 18 and over."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-ink font-medium underline">
            Log in
          </Link>
        </>
      }
    >
      {formError && <Banner variant="error">{formError}</Banner>}

      <GoogleButton label="Continue with Google" />

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="axora-small text-muted">or</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Field label="Name" error={fieldErrors.name}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </Field>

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

        <Field
          label="Password"
          help="Use 10 to 128 characters. Passphrases are supported."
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

        <div className="flex flex-col gap-2.5 pt-1">
          <div className="flex flex-col gap-1">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={ageConfirmed}
                onChange={(e) => setAgeConfirmed(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#111111]"
              />
              <span className="axora-small text-ink">I confirm that I am at least 18 years old.</span>
            </label>
            {fieldErrors.ageConfirmed && (
              <span role="alert" className="axora-small text-danger">
                {fieldErrors.ageConfirmed}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1">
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
            {fieldErrors.policiesAccepted && (
              <span role="alert" className="axora-small text-danger">
                {fieldErrors.policiesAccepted}
              </span>
            )}
          </div>
        </div>

        <Button type="submit" variant="primary" loading={submitting} className="w-full">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
