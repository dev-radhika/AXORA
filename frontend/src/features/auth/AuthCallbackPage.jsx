import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { useAuth } from './authContext.js';

/**
 * Landing page after a returning Google sign-in callback sets the HttpOnly refresh cookie.
 * Calls POST /auth/refresh via AuthContext and sends the user to onboarding or dashboard.
 */
export function AuthCallbackPage() {
  const { refreshSession, user } = useAuth();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    refreshSession().then((ok) => {
      if (!active) return;
      if (!ok) {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [refreshSession]);

  useEffect(() => {
    if (!user) return;
    if (!user.isComplete) {
      navigate('/onboarding', { replace: true });
    } else {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  return (
    <AuthLayout title="Signing you in">
      {failed ? (
        <div className="flex flex-col gap-3">
          <Banner variant="error">
            We could not complete your sign-in session. Please try logging in again.
          </Banner>
          <Link to="/login" className="axora-label text-ink underline">
            Return to log in
          </Link>
        </div>
      ) : (
        <LoadingState label="Completing sign-in" rows={1} />
      )}
    </AuthLayout>
  );
}
