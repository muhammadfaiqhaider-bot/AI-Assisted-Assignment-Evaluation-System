import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

function roleHome(role) {
  return role === 'Teacher' ? '/teacher' : '/student';
}

export default function ProtectedRoute({ allowedRole, children }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <p className="status-message">Restoring your session...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={roleHome(user.role)} replace />;
  }

  return children;
}
