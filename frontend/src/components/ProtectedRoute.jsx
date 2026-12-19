import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requireOrganizer = false }) {
  const { authReady, isAuthenticated, isOrganizer } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <section className="page-section">
        <div className="container" style={{ maxWidth: 480, textAlign: 'center' }}>
          <div className="card" style={{ padding: '36px 24px' }}>
            <div className="spinner" style={{ margin: '0 auto 10px', color: 'var(--forest-green)' }} />
            <p style={{ color: 'var(--text-secondary)' }}>Checking session...</p>
          </div>
        </div>
      </section>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requireOrganizer && !isOrganizer) {
    return (
      <section className="page-section">
        <div className="container" style={{ maxWidth: 580 }}>
          <div className="card" style={{ textAlign: 'center', padding: '40px 28px' }}>
            <div className="empty-state-icon" style={{ background: 'var(--error-bg)', color: 'var(--christmas-red)' }}>
              <ShieldAlert size={26} />
            </div>
            <h1 style={{ fontSize: '1.5rem', marginBottom: 10, color: 'var(--deep-green)' }}>
              Organizer Access Only
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>
              Only the exchange organizer can manage participants, restrictions, and draw generation.
            </p>
            <Link to="/dashboard" className="btn btn-secondary">
              Return to Dashboard
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return children;
}
