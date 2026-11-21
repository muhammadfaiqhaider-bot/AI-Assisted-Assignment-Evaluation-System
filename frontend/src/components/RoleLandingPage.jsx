import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function RoleLandingPage({ role }) {
  const { user, logout } = useAuth();
  const [error, setError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setError('');
    setIsLoggingOut(true);

    try {
      await logout();
    } catch (logoutError) {
      setError(logoutError.message);
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <main className="landing-card">
      <p className="eyebrow">{role} account</p>
      <h1>Welcome</h1>
      <p className="muted">Signed in as {user.email}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="dashboard-link">
        <Link to={`/${role.toLowerCase()}/classrooms`}>Manage classrooms</Link>
      </p>
      <button className="button button-secondary" onClick={handleLogout} disabled={isLoggingOut}>
        {isLoggingOut ? 'Signing out...' : 'Log out'}
      </button>
    </main>
  );
}
