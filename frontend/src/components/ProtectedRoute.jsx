import { Link, Navigate, useLocation } from 'react-router-dom';
import { Gift, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({
  children,
  requireOrganizer = false,
  requireCognitoOnly = false,
}) {
  const { authReady, isAwsMode, isCognitoSignedIn, isAuthenticated, isOrganizer } = useAuth();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;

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

  // In AWS Cognito mode, /create and /join require a verified Cognito user session.
  // In Local Mock Mode, they stay open so testers can create/join without Cognito.
  if (requireCognitoOnly) {
    if (isAwsMode && !isCognitoSignedIn) {
      return <Navigate to="/login" replace state={{ from: returnTo }} />;
    }
    return children;
  }

  if (isAwsMode && !isCognitoSignedIn) {
    return <Navigate to="/login" replace state={{ from: returnTo }} />;
  }

  if (!isAuthenticated) {
    if (isAwsMode && isCognitoSignedIn) {
      return (
        <section className="page-section">
          <div className="container" style={{ maxWidth: 580 }}>
            <div className="card" style={{ textAlign: 'center', padding: '40px 28px' }}>
              <div className="empty-state-icon">
                <Gift size={26} />
              </div>
              <h1 style={{ fontSize: '1.5rem', marginBottom: 10, color: 'var(--deep-green)' }}>
                Select or Start an Exchange
              </h1>
              <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>
                You&apos;re signed in with Amazon Cognito. Create a new Secret Santa exchange or join an existing one with an invite code to open this page.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
                <Link to="/create" className="btn btn-primary">
                  Create Exchange
                </Link>
                <Link to="/join" className="btn btn-outline">
                  Join with Code
                </Link>
              </div>
            </div>
          </div>
        </section>
      );
    }
    return <Navigate to="/login" replace state={{ from: returnTo }} />;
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
