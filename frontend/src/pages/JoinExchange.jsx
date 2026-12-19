import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Gift, Sparkles, Ticket } from 'lucide-react';
import { joinExchange } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  DiamondDivider,
  FestiveGiftCluster,
  SnowCapDecor,
} from '../components/FestiveIllustrations';
import { formatDate, formatINR, validateJoinExchange } from '../utils/validation';

export default function JoinExchange() {
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({
    name: '',
    email: '',
    code: searchParams.get('code') || '',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [joinedResult, setJoinedResult] = useState(null);

  const { isAwsMode, isCognitoSignedIn, session, setSessionFromExchange } = useAuth();

  useEffect(() => {
    if (isAwsMode && isCognitoSignedIn && session) {
      setForm((prev) => ({
        ...prev,
        name: prev.name || session.name || '',
        email: session.email || prev.email,
      }));
    }
  }, [isAwsMode, isCognitoSignedIn, session]);

  useEffect(() => {
    const codeParam = searchParams.get('code');
    if (codeParam) {
      setForm((prev) => ({ ...prev, code: codeParam }));
    }
  }, [searchParams]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'code' ? value.toUpperCase() : value,
    }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (submitError) setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateJoinExchange(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    setSubmitError('');

    try {
      const result = await joinExchange(form);
      setSessionFromExchange({
        exchange: result.exchange,
        participant: result.participant,
      });
      setJoinedResult(result);
    } catch (err) {
      setSubmitError(err.message || 'Could not join exchange. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  if (joinedResult) {
    const { exchange, participant } = joinedResult;
    return (
      <section className="page-section">
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="card reveal-result-card" style={{ padding: '34px 30px', textAlign: 'center' }}>
            <div
              style={{
                width: 64,
                height: 64,
                margin: '0 auto 16px',
                borderRadius: 20,
                background: 'var(--success-bg)',
                color: 'var(--success-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={32} />
            </div>

            <span className="badge badge-green" style={{ marginBottom: 10 }}>
              You&apos;re In!
            </span>

            <h1 className="page-title" style={{ marginBottom: 8 }}>
              Welcome to {exchange.name}
            </h1>
            <p className="page-subtitle" style={{ marginBottom: 24 }}>
              Joined as <strong>{participant.name}</strong> ({participant.email}). Add your gift
              wishes now so your Secret Santa knows what will make you smile.
            </p>

            <div
              className="card-cream grid-3"
              style={{
                gap: 12,
                padding: '16px 18px',
                marginBottom: 26,
                textAlign: 'left',
              }}
            >
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  CODE
                </div>
                <div style={{ fontWeight: 700, color: 'var(--deep-green)' }}>{exchange.code}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  BUDGET
                </div>
                <div style={{ fontWeight: 700, color: 'var(--deep-green)' }}>
                  {formatINR(exchange.budget)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  DATE
                </div>
                <div style={{ fontWeight: 700, color: 'var(--deep-green)' }}>
                  {formatDate(exchange.exchangeDate)}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <Link to="/wishlist" className="btn btn-primary btn-lg">
                <Gift size={17} />
                Create My Wishlist
              </Link>
              <Link to="/dashboard" className="btn btn-outline btn-lg">
                Open Dashboard
                <ArrowRight size={17} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="page-section join-festive-bg">
      <div className="container">
        <div className="split-auth-grid">
          {/* Left Festive Invitation Panel */}
          <aside className="split-festive-panel">
            <SnowCapDecor />

            <div style={{ position: 'relative', zIndex: 1 }}>
              <span className="badge badge-gold" style={{ marginBottom: 14 }}>
                <Ticket size={13} />
                ACCEPT YOUR INVITE
              </span>
              <h1
                className="font-display"
                style={{ fontSize: 'clamp(1.7rem, 2.8vw, 2.15rem)', color: '#FFFFFF', marginBottom: 12 }}
              >
                You&apos;re Invited to the{' '}
                <em className="editorial-italic-gold">Gift Circle</em>
              </h1>
              <p style={{ color: 'rgba(255, 249, 239, 0.84)', fontSize: '0.96rem', marginBottom: 18 }}>
                Enter the code your organizer shared, add your favorite gift ideas, and get ready for
                your private Secret Santa match.
              </p>

              <div style={{ margin: '10px 0 20px' }}>
                <FestiveGiftCluster compact />
              </div>

              <DiamondDivider light />

              <div
                style={{
                  marginTop: 16,
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(229, 184, 92, 0.35)',
                  fontSize: '0.88rem',
                  color: 'rgba(255, 249, 239, 0.9)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, color: '#E5B85C', marginBottom: 4 }}>
                  <Sparkles size={14} />
                  <span>Try Demo Code: XMAS26</span>
                </div>
                <span>Test joining the pre-seeded cross-city squad immediately.</span>
              </div>
            </div>
          </aside>

          {/* Right Form Card */}
          <div className="card editorial-form-card" style={{ padding: '32px 30px' }}>
            <div style={{ marginBottom: 22 }}>
              <div className="editorial-micro-kicker" style={{ marginBottom: 6 }}>
                ✦ INVITATION CHECK-IN
              </div>
              <h2 className="page-title" style={{ fontSize: '1.7rem' }}>
                Join an <em className="editorial-italic-crimson">Exchange</em>
              </h2>
              <p className="page-subtitle">
                Enter your details and invitation code to join your friends.
              </p>
            </div>

            {submitError && (
              <div className="alert alert-error" style={{ marginBottom: 20 }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="form-grid" noValidate>
              <div className="form-group">
                <label htmlFor="join-name" className="form-label">
                  Participant Name
                </label>
                <input
                  id="join-name"
                  name="name"
                  type="text"
                  className={`input ${errors.name ? 'input-error' : ''}`}
                  placeholder="Your full name"
                  value={form.name}
                  onChange={handleChange}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="join-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="join-email"
                  name="email"
                  type="email"
                  className={`input ${errors.email ? 'input-error' : ''}`}
                  placeholder="friend@example.com"
                  value={form.email}
                  onChange={handleChange}
                  readOnly={isAwsMode && isCognitoSignedIn && Boolean(session?.email)}
                />
                {isAwsMode && isCognitoSignedIn && session?.email && (
                  <span className="form-hint">Verified from your Amazon Cognito session.</span>
                )}
                {errors.email && <span className="field-error">{errors.email}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="join-code" className="form-label">
                  <span>Exchange Invitation Code</span>
                  <span className="form-hint">e.g., XMAS26</span>
                </label>
                <input
                  id="join-code"
                  name="code"
                  type="text"
                  className={`input ${errors.code ? 'input-error' : ''}`}
                  placeholder="e.g., XMAS26 or SANTA-4K9P"
                  style={{ letterSpacing: '0.08em', fontWeight: 600 }}
                  value={form.code}
                  onChange={handleChange}
                />
                {errors.code && <span className="field-error">{errors.code}</span>}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={loading}
                style={{ marginTop: 6 }}
              >
                {loading ? <span className="spinner" /> : <ArrowRight size={18} />}
                {loading ? 'Joining Exchange...' : 'Join Exchange'}
              </button>
            </form>

            <div
              style={{
                marginTop: 22,
                paddingTop: 18,
                borderTop: '1px solid var(--border-subtle)',
                fontSize: '0.88rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <span>Already joined this exchange?</span>
              <Link to="/login" style={{ color: 'var(--forest-green)', fontWeight: 600 }}>
                Sign in with your email &amp; code →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
