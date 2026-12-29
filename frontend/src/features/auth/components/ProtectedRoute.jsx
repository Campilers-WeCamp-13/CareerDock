
import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const [hasAuthenticated, setHasAuthenticated] = useState(isAuthenticated);

  // Distinguish arriving as a guest from leaving an authenticated session.
  // Remember a guest deep link, but don't reopen an old account's page after logout.
  if (isAuthenticated && !hasAuthenticated) setHasAuthenticated(true);

  if (isLoading) {
    return (
      <div className="state" role="status">
        Checking your session...
      </div>
    );
  }

  if (!isAuthenticated) {
    const returnTo = hasAuthenticated ? null : {
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
    };
    return <Navigate to="/login" replace state={returnTo ? { returnTo } : null} />;
  }

  return <Outlet />;
}
