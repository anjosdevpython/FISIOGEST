import { Navigate, Outlet } from 'react-router-dom';
import { LoadingState } from '@/components/shared/FeedbackStates';
import { useAuth } from '@/modules/auth/AuthContext';

export function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <LoadingState label="Validando sessao segura..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
