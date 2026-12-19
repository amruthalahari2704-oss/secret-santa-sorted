import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  IndianRupee,
  LayoutGrid,
  List,
  Plus,
  Settings,
  ShieldBan,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  addRestriction,
  generateAssignments,
  getExchange,
  removeRestriction,
} from '../services/api';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import NotificationsPanel from '../components/NotificationsPanel';
import ParticipantCard from '../components/ParticipantCard';
import { formatDate, formatINR } from '../utils/validation';

export default function Dashboard() {
  const { session, isOrganizer } = useAuth();
  const [exchange, setExchange] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState('cards');

  const [participantAId, setParticipantAId] = useState('');
  const [participantBId, setParticipantBId] = useState('');
  const [restrictionReason, setRestrictionReason] = useState('');
  const [restrictionLoading, setRestrictionLoading] = useState(false);
  const [drawLoading, setDrawLoading] = useState(false);
  const [notifRefreshKey, setNotifRefreshKey] = useState(0);

  const exchangeRef = session?.exchangeId || session?.exchangeCode;

  const loadExchange = useCallback(async () => {
    if (!exchangeRef) return;
    setLoading(true);
    setError('');
    try {
      const data = await getExchange(exchangeRef);
      setExchange(data);
    } catch (err) {
      setError(err.message || 'Failed to load exchange details.');
    } finally {
      setLoading(false);
    }
  }, [exchangeRef]);

  useEffect(() => {
    loadExchange();
  }, [loadExchange]);

  const handleCopyCode = async () => {
    if (!exchange?.code) return;
    try {
      await navigator.clipboard.writeText(exchange.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleAddRestriction = async (e) => {
    e.preventDefault();
    setNotice(null);
    if (!participantAId || !participantBId) {
      setNotice({ type: 'error', text: 'Select two participants to restrict from matching.' });
      return;
    }

    setRestrictionLoading(true);
    try {
      await addRestriction(exchangeRef, {
        participantAId,
        participantBId,
        reason: restrictionReason,
      });
      setParticipantAId('');
      setParticipantBId('');
      setRestrictionReason('');
      await loadExchange();
      setNotifRefreshKey((k) => k + 1);
      setNotice({ type: 'success', text: 'Restricted pair added.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setRestrictionLoading(false);
    }
  };

  const handleRemoveRestriction = async (restrictionId) => {
    setNotice(null);
    try {
      await removeRestriction(exchangeRef, restrictionId);
      await loadExchange();
      setNotifRefreshKey((k) => k + 1);
      setNotice({ type: 'success', text: 'Restriction removed.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const handleGenerateSecretSanta = async () => {
    setNotice(null);
    setDrawLoading(true);
    try {
      await generateAssignments(exchangeRef);
      await loadExchange();
      setNotifRefreshKey((k) => k + 1);
      setNotice({
        type: 'success',
        text: 'Secret Santa assignments generated! Every participant can now privately reveal their match.',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setDrawLoading(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="card" style={{ padding: 44, textAlign: 'center' }}>
          <div
            className="spinner"
            style={{ margin: '0 auto 12px', color: 'var(--forest-green)', width: 28, height: 28 }}
          />
          <p style={{ color: 'var(--text-secondary)' }}>Loading exchange dashboard...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !exchange) {
    return (
      <AppShell>
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error || 'Exchange not found.'}</span>
        </div>
      </AppShell>
    );
  }

  const getParticipantName = (id) =>
    exchange.participants.find((p) => p.id === id)?.name || 'Removed participant';

  const isAssigned = exchange.status === 'assigned';
  const wishlistReadyCount = exchange.participants.filter(
    (p) => (exchange.wishlistCounts?.[p.id] || 0) > 0
  ).length;
  const readinessPercent = exchange.participants.length
    ? Math.round((wishlistReadyCount / exchange.participants.length) * 100)
    : 0;

  return (
    <AppShell>
      {/* Exchange Overview Banner */}
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <span className={`badge ${isAssigned ? 'badge-green' : 'badge-gold'}`}>
              {isAssigned ? 'Draw Complete' : 'Open for Joining'}
            </span>
            <button
              type="button"
              className="invite-code-chip"
              onClick={handleCopyCode}
              style={{ cursor: 'pointer', fontSize: '0.84rem', padding: '5px 12px' }}
              title="Copy invitation code"
            >
              <span>CODE: {exchange.code}</span>
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <h1 className="page-title">{exchange.name}</h1>
          {exchange.description && <p className="page-subtitle">{exchange.description}</p>}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/wishlist" className="btn btn-outline">
            <Gift size={16} />
            My Wishlist
          </Link>

          {isAssigned && (
            <Link to="/reveal" className="btn btn-primary">
              <Sparkles size={16} />
              Reveal My Secret Santa
            </Link>
          )}

          {isOrganizer && !isAssigned && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerateSecretSanta}
              disabled={drawLoading}
            >
              {drawLoading ? <span className="spinner" /> : <Sparkles size={16} />}
              {drawLoading ? 'Generating Match...' : 'Generate Secret Santa'}
            </button>
          )}

          {isOrganizer && (
            <Link to="/organizer" className="btn btn-secondary">
              <Settings size={16} />
              Organizer Console
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`alert ${notice.type === 'success' ? 'alert-success' : 'alert-error'}`}
          style={{ marginBottom: 22 }}
        >
          {notice.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Modern Statistics Cards */}
      <div className="stats-grid">
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <IndianRupee size={16} />
          </div>
          <div>
            <div className="stat-label">Gift Budget</div>
            <div className="stat-value">{formatINR(exchange.budget)}</div>
          </div>
        </div>
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <Calendar size={16} />
          </div>
          <div>
            <div className="stat-label">Exchange Date</div>
            <div className="stat-value">{formatDate(exchange.exchangeDate)}</div>
          </div>
        </div>
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <Users size={16} />
          </div>
          <div>
            <div className="stat-label">Participants</div>
            <div className="stat-value">{exchange.participants.length}</div>
          </div>
        </div>
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="stat-label">Exchange Status</div>
            <div className="stat-value" style={{ fontSize: '1.08rem' }}>
              {isAssigned ? 'Matched & Ready' : 'Collecting Wishes'}
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-columns">
        {/* Participants Section (Cards + Table Toggle) */}
        <div className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 18,
            }}
          >
            <div>
              <h2
                style={{
                  fontSize: '1.2rem',
                  color: 'var(--deep-green)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Users size={19} />
                Participants ({exchange.participants.length})
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                Share invite code <strong>{exchange.code}</strong> with friends across cities.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="view-toggle-group" role="group" aria-label="View format">
                <button
                  type="button"
                  className={`view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setViewMode('cards')}
                  title="Card view"
                >
                  <LayoutGrid size={14} />
                </button>
                <button
                  type="button"
                  className={`view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Table view"
                >
                  <List size={14} />
                </button>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleCopyCode}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          </div>

          {viewMode === 'cards' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="readiness-bar-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 600, color: 'var(--deep-green)', marginBottom: 6 }}>
                  <span>Wishlist Readiness</span>
                  <span>
                    {wishlistReadyCount} of {exchange.participants.length} ready ({readinessPercent}%)
                  </span>
                </div>
                <div className="readiness-track">
                  <div className="readiness-fill" style={{ width: `${readinessPercent}%` }} />
                </div>
              </div>
              {exchange.participants.map((participant) => (
                <ParticipantCard
                  key={participant.id}
                  participant={participant}
                  isOrganizer={participant.id === exchange.organizerId}
                  isCurrentUser={participant.id === session.participantId}
                  wishlistCount={exchange.wishlistCounts?.[participant.id] || 0}
                />
              ))}
            </div>
          ) : (
            <div className="table-scroll-wrap">
              <table className="saas-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Role</th>
                    <th>Wishlist</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {exchange.participants.map((p) => {
                    const count = exchange.wishlistCounts?.[p.id] || 0;
                    const isOrg = p.id === exchange.organizerId;
                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--deep-green)' }}>{p.name}</div>
                          {p.city && (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {p.city}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${isOrg ? 'badge-gold' : 'badge-neutral'}`}>
                            {isOrg ? 'Organizer' : 'Participant'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${count > 0 ? 'badge-green' : 'badge-neutral'}`}>
                            {count > 0 ? `${count} items` : 'Pending'}
                          </span>
                        </td>
                        <td style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                          {formatDate(p.joinedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Restricted Pairs Section */}
        <div className="card">
          <div style={{ marginBottom: 16 }}>
            <h2
              style={{
                fontSize: '1.2rem',
                color: 'var(--deep-green)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <ShieldBan size={19} style={{ color: 'var(--christmas-red)' }} />
              Restricted Pairs
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              People in a restricted pair will never be matched with each other.
            </p>
          </div>

          {exchange.restrictions.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px', marginBottom: 18 }}>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                No restricted pairs configured yet.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              {exchange.restrictions.map((pair) => (
                <div
                  key={pair.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'var(--warm-cream)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--deep-green)' }}>
                      {getParticipantName(pair.participantAId)} ↔{' '}
                      {getParticipantName(pair.participantBId)}
                    </div>
                    {pair.reason && (
                      <div style={{ fontSize: '0.79rem', color: 'var(--text-muted)' }}>
                        {pair.reason}
                      </div>
                    )}
                  </div>
                  {isOrganizer && !isAssigned && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleRemoveRestriction(pair.id)}
                      aria-label="Remove restriction"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isOrganizer ? (
            isAssigned ? (
              <div className="alert alert-info">
                <Settings size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Draw is already complete. To adjust restrictions or handle dropouts, visit{' '}
                  <Link to="/organizer" style={{ fontWeight: 700, textDecoration: 'underline' }}>
                    Organizer Management
                  </Link>
                  .
                </span>
              </div>
            ) : (
              <form
                onSubmit={handleAddRestriction}
                className="form-grid"
                style={{
                  paddingTop: 16,
                  borderTop: '1px solid var(--border-subtle)',
                  gap: 12,
                }}
              >
                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--deep-green)' }}>
                  Add Restricted Pair
                </div>
                <select
                  className="select"
                  value={participantAId}
                  onChange={(e) => setParticipantAId(e.target.value)}
                  aria-label="First participant"
                >
                  <option value="">Select first person...</option>
                  {exchange.participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <select
                  className="select"
                  value={participantBId}
                  onChange={(e) => setParticipantBId(e.target.value)}
                  aria-label="Second participant"
                >
                  <option value="">Select second person...</option>
                  {exchange.participants
                    .filter((p) => p.id !== participantAId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>

                <input
                  type="text"
                  className="input"
                  placeholder="Optional note (e.g., Partners, Siblings)"
                  value={restrictionReason}
                  onChange={(e) => setRestrictionReason(e.target.value)}
                />

                <button
                  type="submit"
                  className="btn btn-secondary"
                  disabled={restrictionLoading || exchange.participants.length < 2}
                >
                  {restrictionLoading ? <span className="spinner" /> : <Plus size={16} />}
                  Add Restriction
                </button>
              </form>
            )
          ) : (
            <div className="alert alert-info">
              <ShieldBan size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Only the organizer ({exchange.organizerName}) can edit restricted pairs or run the
                draw.
              </span>
            </div>
          )}
        </div>
      </div>

      <NotificationsPanel exchangeRef={exchangeRef} refreshKey={notifRefreshKey} />
    </AppShell>
  );
}
