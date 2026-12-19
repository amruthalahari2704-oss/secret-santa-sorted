import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Crown, LogIn, Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DiamondDivider, SnowCapDecor } from '../components/FestiveIllustrations';
import { isValidEmail } from '../utils/validation';

export default function Login() {
  const [form, setForm] = useState({ email: '', code: '' });
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from || '/dashboard';

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!isValidEmail(form.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!form.code.trim()) {
      setError('Please enter your exchange invitation code.');
      return;
    }

    try {
      login({ email: form.email, code: form.code });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    }
  };

  const handleDemoLogin = (email, code, target) => {
    setError('');
    try {
      login({ email, code });
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Could not start demo session.');
    }
  };

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 920 }}>
        <div className="grid-2" style={{ alignItems: 'start', gap: 28 }}>
          <div className="card" style={{ padding: '30px 28px' }}>
            <span className="badge badge-gold" style={{ marginBottom: 12 }}>
              <LogIn size={13} />
              Participant &amp; Organizer Sign In
            </span>
            <h1 className="page-title" style={{ marginBottom: 6 }}>
              Access Your Exchange
            </h1>
            <p className="page-subtitle" style={{ marginBottom: 22 }}>
              Sign in with the email and exchange code you used when creating or joining.
            </p>

            {error && (
              <div className="alert alert-error" style={{ marginBottom: 18 }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="form-grid" noValidate>
              <div className="form-group">
                <label htmlFor="login-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  className="input"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="login-code" className="form-label">
                  Exchange Code
                </label>
                <input
                  id="login-code"
                  type="text"
                  className="input"
                  placeholder="e.g., XMAS26"
                  style={{ letterSpacing: '0.08em', fontWeight: 600 }}
                  value={form.code}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                  }
                />
              </div>

              <button type="submit" className="btn btn-primary btn-lg">
                <LogIn size={17} />
                Sign In to Exchange
              </button>
            </form>

            <div
              style={{
                marginTop: 20,
                paddingTop: 16,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 14,
                fontSize: '0.88rem',
              }}
            >
              <Link to="/create" style={{ color: 'var(--forest-green)', fontWeight: 600 }}>
                Create new exchange
              </Link>
              <span style={{ color: 'var(--text-muted)' }}>•</span>
              <Link to="/join" style={{ color: 'var(--christmas-red)', fontWeight: 600 }}>
                Join with invite code
              </Link>
            </div>
          </div>

          <div className="card-forest split-festive-panel" style={{ padding: '36px 28px' }}>
            <SnowCapDecor />
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--gold)', fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.08em', marginBottom: 10 }}>
              <Sparkles size={14} />
              INSTANT HACKATHON DEMO
            </div>
            <h2 style={{ fontSize: '1.5rem', marginBottom: 10 }}>
              Try Pre-Seeded <em className="editorial-italic-gold">Exchanges</em>
            </h2>
            <p style={{ color: 'rgba(255, 249, 239, 0.82)', fontSize: '0.93rem', marginBottom: 16 }}>
              Jump straight into realistic demo accounts to test organizer draws, restricted pairs,
              wishlists, and the Secret Santa reveal.
            </p>
            <DiamondDivider light />
            <div style={{ marginBottom: 14 }} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  borderRadius: 16,
                  padding: 18,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Crown size={16} style={{ color: '#E5B85C' }} />
                    Organizer View (XMAS26)
                  </span>
                  <span className="badge badge-gold">Open Draw</span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'rgba(255, 249, 239, 0.78)', marginBottom: 14 }}>
                  Sign in as <strong>Ananya Sharma</strong>. 5 cross-city friends, 1 restricted pair
                  ready—click &ldquo;Generate Secret Santa&rdquo; or test dropout rematching.
                </p>
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  onClick={() => handleDemoLogin('ananya@example.com', 'XMAS26', '/dashboard')}
                >
                  Continue as Organizer
                </button>
              </div>

              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  borderRadius: 16,
                  padding: 18,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <UserCheck size={16} style={{ color: '#E5B85C' }} />
                    Participant View (DEMO26)
                  </span>
                  <span className="badge badge-green">Draw Complete</span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'rgba(255, 249, 239, 0.78)', marginBottom: 14 }}>
                  Sign in as <strong>Sara Fernandes</strong>. Manage your private wishlist and unwrap
                  your Secret Santa match immediately.
                </p>
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm"
                  onClick={() => handleDemoLogin('sara@example.com', 'DEMO26', '/reveal')}
                >
                  Preview Secret Reveal
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
