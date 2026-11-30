import { Navigate } from 'react-router';
import { useAuth } from '../../hook/useAuth.js';

export function RequireAuth({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}
