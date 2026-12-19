import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  Eye,
  EyeOff,
  Gift,
  IndianRupee,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { getMyAssignment } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import SnowfallLayer from '../components/SnowfallLayer';
import {
  DiamondDivider,
  MagicRevealGiftBox,
  SnowCapDecor,
  WinterSnowglobe,
} from '../components/FestiveIllustrations';
import GiftCard from '../components/GiftCard';
import { formatDate, formatINR } from '../utils/validation';

export default function Reveal() {
  const { session } = useAuth();
  const [assignment, setAssignment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const loadAssignment = useCallback(async () => {
    if (!session?.exchangeCode || !session?.participantId) return;
    setLoading(true);
    setError('');
    try {
      const data = await getMyAssignment(session.exchangeCode, session.participantId);
      setAssignment(data);
    } catch (err) {
      setError(err.message || 'Unable to check your Secret Santa assignment.');
    } finally {
      setLoading(false);
    }
  }, [session?.exchangeCode, session?.participantId]);

  useEffect(() => {
    loadAssignment();
  }, [loadAssignment]);

  const handleTriggerReveal = () => {
    if (opening || revealed) return;
    setOpening(true);
    setTimeout(() => {
      setOpening(false);
      setRevealed(true);
    }, 560);
  };

  if (loading) {
    return (
      <AppShell darkStage>
        <div className="reveal-magic-stage">
          <SnowfallLayer variant="reveal" />
          <div style={{ position: 'relative', zIndex: 1, padding: '64px 20px', textAlign: 'center' }}>
            <div
              className="spinner"
              style={{ margin: '0 auto 14px', color: 'var(--gold)', width: 30, height: 30 }}
            />
            <p style={{ color: 'rgba(255, 249, 239, 0.84)' }}>Checking the North Pole ledger...</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell darkStage>
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      </AppShell>
    );
  }

  if (!assignment?.ready) {
    return (
      <AppShell darkStage>
        <div className="reveal-magic-stage" style={{ textAlign: 'center' }}>
          <SnowCapDecor />
          <SnowfallLayer variant="reveal" />
          <div style={{ position: 'relative', zIndex: 1, padding: '44px 24px' }}>
            <div
              className="empty-state-icon"
              style={{ background: 'rgba(229, 184, 92, 0.2)', color: '#FBE29D' }}
            >
              <Clock size={26} />
            </div>
            <h1 className="page-title" style={{ color: '#FFFFFF', marginBottom: 10 }}>
              The Draw Hasn&apos;t Happened Yet
            </h1>
            <p style={{ color: 'rgba(255, 249, 239, 0.82)', maxWidth: 460, margin: '0 auto 24px' }}>
              Once the organizer runs the Secret Santa match for{' '}
              <strong>{assignment?.exchangeName}</strong>, your private gift reveal will unlock right
              here.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <Link to="/wishlist" className="btn btn-primary">
                <Gift size={16} />
                Update My Wishlist Meanwhile
              </Link>
              <Link to="/dashboard" className="btn btn-outline-light">
                <ArrowLeft size={16} />
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const wishlistCount = assignment.wishlist?.length || 0;

  return (
    <AppShell darkStage>
      <div className="reveal-magic-stage">
        <SnowCapDecor />
        <SnowfallLayer variant="reveal" />

        <div className="reveal-stage" style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ marginBottom: 24 }}>
            <span className="badge badge-gold" style={{ marginBottom: 12 }}>
              <Sparkles size={13} />
              {assignment.exchangeName}
            </span>
            <h1 className="page-title" style={{ color: '#FFFFFF' }}>
              Your Secret Santa <em className="editorial-italic-gold">Reveal</em>
            </h1>
            <p style={{ color: 'rgba(255, 249, 239, 0.82)', fontSize: '0.97rem' }}>
              Private to <strong>{session.name}</strong>. Nobody else can see who you drew.
            </p>
          </div>

          {!revealed ? (
            <div className="reveal-box-card">
              <div className="editorial-micro-kicker-gold" style={{ marginBottom: 8 }}>
                ✦ THE NORTH POLE LEDGER
              </div>

              <div
                className="gift-box-stage"
                role="button"
                tabIndex={0}
                onClick={handleTriggerReveal}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleTriggerReveal();
                  }
                }}
                aria-label="Unwrap your Secret Santa match"
              >
                <MagicRevealGiftBox opening={opening} />
              </div>

              <DiamondDivider light />

              <h2
                className="font-display"
                style={{ fontSize: '1.5rem', color: '#FBE29D', margin: '16px 0 10px' }}
              >
                Your Christmas surprise is waiting!
              </h2>

              <p
                style={{
                  fontSize: '0.98rem',
                  color: 'rgba(255, 249, 239, 0.82)',
                  maxWidth: 460,
                  margin: '0 auto 26px',
                }}
              >
                Make sure no friends are peeking over your shoulder, then unwrap your Secret Santa
                assignment.
              </p>

              <button
                type="button"
                className="btn btn-primary btn-lg btn-hero-glow"
                onClick={handleTriggerReveal}
                disabled={opening}
              >
                <Eye size={18} />
                {opening ? 'Unwrapping the magic...' : 'Reveal My Secret Santa'}
              </button>
            </div>
          ) : (
            <div className="reveal-result-card" style={{ textAlign: 'left' }}>
              {/* 3-Zone Editorial Verdict Hero Card */}
              <div className="verdict-hero-card">
                <DiamondDivider light />

                <div className="verdict-hero-grid">
                  {/* Left: Glowing Winter Snowglobe */}
                  <div className="verdict-globe-col">
                    <WinterSnowglobe />
                  </div>

                  {/* Center: Match Announcement & Holiday Blessing */}
                  <div className="verdict-center-col">
                    <div className="editorial-micro-kicker-gold" style={{ marginBottom: 8 }}>
                      ✦ SANTA HAS MADE YOUR MATCH
                    </div>
                    <h2 className="verdict-recipient-heading">
                      A Gift for{' '}
                      <em className="editorial-italic-gold">{assignment.recipient.name}</em>
                    </h2>
                    <p className="editorial-blessing" style={{ marginBottom: 16 }}>
                      &ldquo;May your thoughtful gift bring warmth across the miles.&rdquo;
                    </p>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      {assignment.recipient.city && (
                        <span className="badge badge-gold">
                          <MapPin size={13} />
                          {assignment.recipient.city}
                        </span>
                      )}
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(255, 255, 255, 0.14)',
                          color: '#FFFFFF',
                        }}
                      >
                        <Calendar size={13} />
                        Exchange {formatDate(assignment.exchangeDate)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Frosted Selection Box + Winner Pill */}
                  <div className="verdict-selection-col">
                    <div className="verdict-selection-box">
                      <div className="editorial-micro-kicker-gold" style={{ fontSize: '0.68rem' }}>
                        SECRET ASSIGNMENT
                      </div>
                      <div
                        className="font-display"
                        style={{ fontSize: '1.18rem', fontWeight: 700, color: '#FFFFFF', margin: '6px 0 8px' }}
                      >
                        {assignment.recipient.name}
                      </div>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: '0.84rem',
                          color: '#FBE29D',
                          fontWeight: 600,
                        }}
                      >
                        <IndianRupee size={13} />
                        Budget: {formatINR(assignment.budget)}
                      </div>
                    </div>

                    <div className="verdict-winner-pill">THE RECIPIENT ★</div>

                    <button
                      type="button"
                      className="btn btn-outline-light btn-sm"
                      onClick={() => setRevealed(false)}
                    >
                      <EyeOff size={15} />
                      Hide Assignment
                    </button>
                  </div>
                </div>

                <DiamondDivider light />
              </div>

              {/* Recipient Wishlist Showcase */}
              <div className="card" style={{ marginTop: 22 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    marginBottom: 20,
                  }}
                >
                  <div>
                    <div className="editorial-micro-kicker" style={{ marginBottom: 4 }}>
                      CURATED FOR {assignment.recipient.name.toUpperCase()}
                    </div>
                    <h3 style={{ fontSize: '1.3rem', color: 'var(--deep-green)' }}>
                      Their Private{' '}
                      <em className="editorial-italic-crimson">Wishlist</em>
                    </h3>
                  </div>
                  <span className="badge badge-green">
                    {wishlistCount} {wishlistCount === 1 ? 'gift considered' : 'gifts considered'}
                  </span>
                </div>

                {wishlistCount === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <Gift size={24} />
                    </div>
                    <h4 style={{ fontSize: '1.05rem', color: 'var(--deep-green)', marginBottom: 6 }}>
                      No wishlist items added yet
                    </h4>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      {assignment.recipient.name} hasn&apos;t added gifts yet—check back soon or
                      surprise them with something thoughtful under {formatINR(assignment.budget)}!
                    </p>
                  </div>
                ) : (
                  <div className="grid-2">
                    {assignment.wishlist.map((item, idx) => (
                      <GiftCard
                        key={item.id}
                        item={item}
                        index={idx}
                        budget={assignment.budget}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
