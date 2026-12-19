import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  IndianRupee,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { createExchange } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  DiamondDivider,
  FestiveGiftCluster,
  SnowCapDecor,
} from '../components/FestiveIllustrations';
import { formatDate, formatINR, validateCreateExchange } from '../utils/validation';

const INITIAL_FORM = {
  name: '',
  organizerName: '',
  organizerEmail: '',
  budget: '1500',
  exchangeDate: '2026-12-25',
  description: '',
};

export default function CreateExchange() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [createdExchange, setCreatedExchange] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const { isAwsMode, isCognitoSignedIn, session, setSessionFromExchange } = useAuth();

  useEffect(() => {
    if (isAwsMode && isCognitoSignedIn && session) {
      setForm((prev) => ({
        ...prev,
        organizerName: prev.organizerName || session.name || '',
        organizerEmail: session.email || prev.organizerEmail,
      }));
    }
  }, [isAwsMode, isCognitoSignedIn, session]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (submitError) setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateCreateExchange(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    setSubmitError('');

    try {
      const result = await createExchange(form);
      setSessionFromExchange({
        exchange: result.exchange,
        participant: result.participant,
      });
      setCreatedExchange(result.exchange);
    } catch (err) {
      setSubmitError(err.message || 'Unable to create exchange. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!createdExchange?.code) return;
    try {
      await navigator.clipboard.writeText(createdExchange.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      setCopiedCode(false);
    }
  };

  if (createdExchange) {
    return (
      <section className="page-section">
        <div className="container" style={{ maxWidth: 680 }}>
          <div className="card reveal-result-card" style={{ padding: '38px 32px', textAlign: 'center' }}>
            <div
              style={{
                width: 68,
                height: 68,
                margin: '0 auto 18px',
                borderRadius: 22,
                background: 'var(--success-bg)',
                color: 'var(--success-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={34} />
            </div>

            <span className="badge badge-gold" style={{ marginBottom: 12 }}>
              <Sparkles size={13} />
              Exchange Created Successfully
            </span>

            <h1 className="page-title" style={{ marginBottom: 8 }}>
              {createdExchange.name}
            </h1>
            <p className="page-subtitle" style={{ marginBottom: 26 }}>
              Share this invitation code with your friends so they can join and add their wishlists.
            </p>

            <div
              className="card-cream"
              style={{
                padding: '24px 20px',
                marginBottom: 24,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  letterSpacing: '0.08em',
                }}
              >
                INVITATION CODE
              </span>
              <div
                className="font-display"
                style={{
                  fontSize: '2.1rem',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  color: 'var(--deep-green)',
                }}
              >
                {createdExchange.code}
              </div>

              <button
                type="button"
                className={`btn ${copiedCode ? 'btn-secondary' : 'btn-gold'}`}
                onClick={handleCopyCode}
              >
                {copiedCode ? <Check size={16} /> : <Copy size={16} />}
                {copiedCode ? 'Invitation Code Copied!' : 'Copy Invitation Code'}
              </button>
            </div>

            <div
              className="grid-2"
              style={{
                textAlign: 'left',
                marginBottom: 28,
                padding: '16px 18px',
                borderRadius: 14,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  GIFT BUDGET
                </div>
                <div style={{ fontWeight: 700, color: 'var(--deep-green)', fontSize: '1.05rem' }}>
                  {formatINR(createdExchange.budget)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  EXCHANGE DATE
                </div>
                <div style={{ fontWeight: 700, color: 'var(--deep-green)', fontSize: '1.05rem' }}>
                  {formatDate(createdExchange.exchangeDate)}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <Link to="/dashboard" className="btn btn-primary btn-lg">
                Go to Exchange Dashboard
                <ArrowRight size={17} />
              </Link>
              <Link to="/wishlist" className="btn btn-outline btn-lg">
                <Gift size={17} />
                Add Your Wishlist
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="page-section">
      <div className="container">
        <div className="split-auth-grid">
          {/* Left Festive Illustration Panel */}
          <aside className="split-festive-panel">
            <SnowCapDecor />

            <div style={{ position: 'relative', zIndex: 1 }}>
              <span className="badge badge-gold" style={{ marginBottom: 14 }}>
                <Sparkles size={13} />
                HOST A SECRET SANTA
              </span>
              <h1
                className="font-display"
                style={{ fontSize: 'clamp(1.7rem, 2.8vw, 2.15rem)', color: '#FFFFFF', marginBottom: 12 }}
              >
                Start a Christmas Tradition{' '}
                <em className="editorial-italic-gold">Across Any Distance</em>
              </h1>
              <p style={{ color: 'rgba(255, 249, 239, 0.84)', fontSize: '0.96rem', marginBottom: 18 }}>
                Whether your friends are in different cities or around the same tree, set your budget
                and invite everyone with one festive code.
              </p>

              <div style={{ margin: '10px 0 20px' }}>
                <FestiveGiftCluster />
              </div>

              <DiamondDivider light />

              <div className="festive-checklist" style={{ marginTop: 16 }}>
                <div className="festive-checklist-item">
                  <CheckCircle2 size={17} style={{ color: '#E5B85C', flexShrink: 0 }} />
                  <span>Instant unique invitation code generated</span>
                </div>
                <div className="festive-checklist-item">
                  <ShieldCheck size={17} style={{ color: '#E5B85C', flexShrink: 0 }} />
                  <span>Exclude couples or siblings with restricted pairs</span>
                </div>
                <div className="festive-checklist-item">
                  <Gift size={17} style={{ color: '#E5B85C', flexShrink: 0 }} />
                  <span>Private INR wishlists &amp; spoiler-free reveals</span>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Form Card */}
          <div className="card editorial-form-card" style={{ padding: '32px 30px' }}>
            <div style={{ marginBottom: 22 }}>
              <div className="editorial-micro-kicker" style={{ marginBottom: 6 }}>
                ✦ NEW EXCHANGE COUNCIL
              </div>
              <h2 className="page-title" style={{ fontSize: '1.7rem' }}>
                Create an <em className="editorial-italic-crimson">Exchange</em>
              </h2>
              <p className="page-subtitle">
                Fill in the details below to launch your Secret Santa circle.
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
                <label htmlFor="exchange-name" className="form-label">
                  Exchange Name
                </label>
                <input
                  id="exchange-name"
                  name="name"
                  type="text"
                  className={`input ${errors.name ? 'input-error' : ''}`}
                  placeholder="e.g., Hostel Wing 4 Christmas Swap"
                  value={form.name}
                  onChange={handleChange}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="organizer-name" className="form-label">
                    Organizer Name
                  </label>
                  <input
                    id="organizer-name"
                    name="organizerName"
                    type="text"
                    className={`input ${errors.organizerName ? 'input-error' : ''}`}
                    placeholder="Your full name"
                    value={form.organizerName}
                    onChange={handleChange}
                  />
                  {errors.organizerName && (
                    <span className="field-error">{errors.organizerName}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="organizer-email" className="form-label">
                    Organizer Email
                  </label>
                  <input
                    id="organizer-email"
                    name="organizerEmail"
                    type="email"
                    className={`input ${errors.organizerEmail ? 'input-error' : ''}`}
                    placeholder="you@example.com"
                    value={form.organizerEmail}
                    onChange={handleChange}
                    readOnly={isAwsMode && isCognitoSignedIn && Boolean(session?.email)}
                  />
                  {isAwsMode && isCognitoSignedIn && session?.email && (
                    <span className="form-hint">Verified from your Amazon Cognito session.</span>
                  )}
                  {errors.organizerEmail && (
                    <span className="field-error">{errors.organizerEmail}</span>
                  )}
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="budget" className="form-label">
                    <span>Gift Budget (INR)</span>
                    <span
                      className="form-hint"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    >
                      <IndianRupee size={12} /> INR
                    </span>
                  </label>
                  <div className="input-unit-wrap">
                    <input
                      id="budget"
                      name="budget"
                      type="number"
                      min="100"
                      step="50"
                      className={`input ${errors.budget ? 'input-error' : ''}`}
                      placeholder="1500"
                      value={form.budget}
                      onChange={handleChange}
                    />
                    <span className="input-unit-pill">INR ₹</span>
                  </div>
                  {errors.budget && <span className="field-error">{errors.budget}</span>}
                </div>

                <div className="form-group">
                  <label htmlFor="exchange-date" className="form-label">
                    <span>Exchange Date</span>
                    <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                  </label>
                  <input
                    id="exchange-date"
                    name="exchangeDate"
                    type="date"
                    className={`input ${errors.exchangeDate ? 'input-error' : ''}`}
                    value={form.exchangeDate}
                    onChange={handleChange}
                  />
                  {errors.exchangeDate && (
                    <span className="field-error">{errors.exchangeDate}</span>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="description" className="form-label">
                  <span>Description</span>
                  <span className="form-hint">Optional</span>
                </label>
                <textarea
                  id="description"
                  name="description"
                  rows={3}
                  className="textarea"
                  placeholder="Share shipping deadlines, video-call unwrap time, or theme ideas..."
                  value={form.description}
                  onChange={handleChange}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  paddingTop: 6,
                }}
              >
                <span className="form-hint">
                  You&apos;ll automatically be added as the organizer.
                </span>
                <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
                  {loading ? <span className="spinner" /> : <Gift size={18} />}
                  {loading ? 'Creating Exchange...' : 'Create Exchange'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
