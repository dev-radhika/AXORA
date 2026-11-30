import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoadingState } from '../../components/Skeleton.jsx';
import { ConsentGateModal } from './ConsentGateModal.jsx';
import { useAuth } from './authContext.js';
import { isSafeInternalPath } from './authHelpers.js';

export function ProtectedRoute({ children }) {
  const { loading, isAuthenticated, consentRequired } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-page p-6">
        <div className="mx-auto max-w-[880px]">
          <LoadingState label="Checking your session" rows={2} />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const target = `${location.pathname}${location.search || ''}`;
    const fromParam = isSafeInternalPath(target) ? `?from=${encodeURIComponent(target)}` : '';
    return <Navigate to={`/login${fromParam}`} replace />;
  }

  return (
    <>
      {consentRequired && <ConsentGateModal />}
      {children || <Outlet />}
    </>
  );
}
