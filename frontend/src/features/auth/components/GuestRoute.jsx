
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getPostLoginRoute } from '../utils/postLoginRoute';

export default function GuestRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="state" role="status">
        Checking your session...
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={getPostLoginRoute(location.state?.returnTo)} replace />;
  }

  return <Outlet />;
}
