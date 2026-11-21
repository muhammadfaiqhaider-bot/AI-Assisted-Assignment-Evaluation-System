import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import RoleLandingPage from './components/RoleLandingPage.jsx';
import { useAuth } from './context/AuthContext.jsx';
import ClassroomsPage from './pages/ClassroomsPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';

function RoleRedirect() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <p className="status-message">Restoring your session...</p>;
  }

  return <Navigate to={user ? (user.role === 'Teacher' ? '/teacher' : '/student') : '/login'} replace />;
}

export default function App() {
  const { bootstrapError } = useAuth();

  return (
    <div className="app-shell">
      {bootstrapError && <p className="connection-error" role="alert">{bootstrapError}</p>}
      <Routes>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/teacher"
          element={(
            <ProtectedRoute allowedRole="Teacher">
              <RoleLandingPage role="Teacher" />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/teacher/classrooms"
          element={(
            <ProtectedRoute allowedRole="Teacher">
              <ClassroomsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/student"
          element={(
            <ProtectedRoute allowedRole="Student">
              <RoleLandingPage role="Student" />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/student/classrooms"
          element={(
            <ProtectedRoute allowedRole="Student">
              <ClassroomsPage />
            </ProtectedRoute>
          )}
        />
        <Route path="*" element={<RoleRedirect />} />
      </Routes>
    </div>
  );
}
