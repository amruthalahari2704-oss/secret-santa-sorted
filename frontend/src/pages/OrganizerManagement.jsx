import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldBan,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  addRestriction,
  generateAssignments,
  getExchange,
  removeParticipant,
  removeRestriction,
  updateExchange,
} from '../services/api';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import ParticipantCard from '../components/ParticipantCard';
import { formatDate, formatINR } from '../utils/validation';

export default function OrganizerManagement() {
  const { session } = useAuth();
  const [exchange, setExchange] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const [participantAId, setParticipantAId] = useState('');
  const [participantBId, setParticipantBId] = useState('');
  const [reason, setReason] = useState('');
  const [settingsForm, setSettingsForm] = useState({ name: '', budget: '' });
  const [confirmModal, setConfirmModal] = useState(null);

  const exchangeRef = session?.exchangeId || session?.exchangeCode;

  const loadExchange = useCallback(async () => {
    if (!exchangeRef) return;
    setLoading(true);
    try {
      const data = await getExchange(exchangeRef);
      setExchange(data);
      setSettingsForm({
        name: data.name || '',
        budget: data.budget !== undefined ? String(data.budget) : '',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Unable to load exchange.' });
    } finally {
      setLoading(false);
    }
  }, [exchangeRef]);

  useEffect(() => {
    loadExchange();
  }, [loadExchange]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setNotice(null);
    const trimmedName = settingsForm.name.trim();
    const numericBudget = Number(settingsForm.budget);
    if (!trimmedName) {
      setNotice({ type: 'error', text: 'Exchange name cannot be empty.' });
      return;
    }
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setNotice({ type: 'error', text: 'Budget must be a positive number.' });
      return;
    }

    setBusy(true);
    try {
      await updateExchange(exchangeRef, { name: trimmedName, budget: numericBudget });
      await loadExchange();
      setNotice({
        type: 'success',
        text: 'Exchange settings updated! Participants have been notified privately.',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Unable to update exchange settings.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddRestriction = async (e) => {
    e.preventDefault();
    setNotice(null);
    if (!participantAId || !participantBId) {
      setNotice({ type: 'error', text: 'Please select two participants for the restriction.' });
      return;
    }
    setBusy(true);
    try {
      await addRestriction(exchangeRef, {
        participantAId,
        participantBId,
        reason,
      });
      setParticipantAId('');
      setParticipantBId('');
      setReason('');
      await loadExchange();
      setNotice({ type: 'success', text: 'Restricted pair saved.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveRestriction = async (restrictionId) => {
    setBusy(true);
    setNotice(null);
    try {
      await removeRestriction(exchangeRef, restrictionId);
      await loadExchange();
      setNotice({ type: 'success', text: 'Restriction removed.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const runAssignmentGeneration = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await generateAssignments(exchangeRef);
      await loadExchange();
      setNotice({
        type: 'success',
        text: 'New Secret Santa assignments generated safely for all current participants.',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
      setConfirmModal(null);
    }
  };

  const requestGenerateOrRegenerate = () => {
    if (exchange.status === 'assigned') {
      setConfirmModal({
        type: 'rematch',
        title: 'Confirm Assignment Regeneration',
        message:
          'Regenerating Secret Santa assignments will overwrite the current draw. Any assignments that participants have already viewed cannot be guaranteed secret again, and everyone will receive a fresh match.',
      });
      return;
    }
    runAssignmentGeneration();
  };

  const requestRemoveParticipant = (participant) => {
    const isAssigned = exchange.status === 'assigned';
    setConfirmModal({
      type: 'remove',
      participant,
      isAssigned,
      title: isAssigned
        ? `Remove Dropout: ${participant.name}?`
        : `Remove ${participant.name}?`,
      message: isAssigned
        ? `${participant.name} will be removed from the exchange and the existing Secret Santa draw will be cleared. Previously revealed assignments cannot be guaranteed secret again after rematching.`
        : `${participant.name} will be removed from this exchange before the draw takes place.`,
    });
  };

  const confirmRemoveParticipant = async (andRematch = false) => {
    if (!confirmModal?.participant) return;
    setBusy(true);
    setNotice(null);
    try {
      await removeParticipant(exchangeRef, confirmModal.participant.id);
      if (andRematch) {
        await generateAssignments(exchangeRef);
        setNotice({
          type: 'success',
          text: `${confirmModal.participant.name} removed and fresh Secret Santa assignments generated.`,
        });
      } else {
        setNotice({
          type: 'success',
          text: `${confirmModal.participant.name} removed. ${
            confirmModal.isAssigned
              ? 'Previous assignments were cleared—run Generate Assignments when ready.'
              : ''
          }`,
        });
      }
      await loadExchange();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
      setConfirmModal(null);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="card" style={{ padding: 40, textAlign: 'center' }}>
          <div className="spinner" style={{ margin: '0 auto 12px', color: 'var(--forest-green)' }} />
          <p style={{ color: 'var(--text-secondary)' }}>Loading organizer console...</p>
        </div>
      </AppShell>
    );
  }

  if (!exchange) {
    return (
      <AppShell>
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{notice?.text || 'Exchange not found.'}</span>
        </div>
      </AppShell>
    );
  }

  const getParticipantName = (id) =>
    exchange.participants.find((p) => p.id === id)?.name || 'Unknown';

  const isAssigned = exchange.status === 'assigned';

  return (
    <AppShell>
      <div className="page-header">
        <div>
          <span className="badge badge-gold" style={{ marginBottom: 8 }}>
            Organizer Control Panel
          </span>
          <h1 className="page-title">Organizer Management</h1>
          <p className="page-subtitle">
            Manage participants, handle dropouts safely, configure exclusions, and run the draw for{' '}
            <strong>{exchange.name}</strong>.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={requestGenerateOrRegenerate}
          disabled={busy}
        >
          {busy ? (
            <span className="spinner" />
          ) : isAssigned ? (
            <RefreshCw size={16} />
          ) : (
            <Sparkles size={16} />
          )}
          {isAssigned ? 'Regenerate Assignments' : 'Generate Assignments'}
        </button>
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

      {/* Exchange Status Banner */}
      <div className="stats-grid stats-grid-3">
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="stat-label">Exchange Status</div>
            <div className="stat-value" style={{ fontSize: '1.12rem' }}>
              {isAssigned ? 'Assigned (Draw Active)' : 'Open (Pre-Draw)'}
            </div>
          </div>
        </div>
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <Users size={16} />
          </div>
          <div>
            <div className="stat-label">Participants &amp; Budget</div>
            <div className="stat-value" style={{ fontSize: '1.12rem' }}>
              {exchange.participants.length} people • {formatINR(exchange.budget)}
            </div>
          </div>
        </div>
        <div className="stat-card stat-card-modern">
          <div className="stat-icon-pill">
            <RefreshCw size={16} />
          </div>
          <div>
            <div className="stat-label">Last Draw</div>
            <div className="stat-value" style={{ fontSize: '1.12rem' }}>
              {exchange.assignedAt ? formatDate(exchange.assignedAt) : 'Not drawn yet'}
            </div>
          </div>
        </div>
      </div>

      {/* Exchange Budget & Name Settings (PATCH /exchanges/{exchangeId}) */}
      <div className="card" style={{ marginBottom: 22 }}>
        <div style={{ marginBottom: 14 }}>
          <h2 style={{ fontSize: '1.16rem', color: 'var(--deep-green)' }}>
            Exchange Name &amp; Budget Settings
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 3 }}>
            {isAssigned
              ? 'Settings are locked after the Secret Santa draw has been completed.'
              : 'Update the exchange title or INR gift budget before running the draw. Active members are notified privately.'}
          </p>
        </div>

        <form
          onSubmit={handleSaveSettings}
          className="grid-3"
          style={{ gap: 12, alignItems: 'end' }}
        >
          <div className="form-group">
            <label htmlFor="org-exchange-name" className="form-label">
              Exchange Name
            </label>
            <input
              id="org-exchange-name"
              type="text"
              className="input"
              disabled={busy || isAssigned}
              value={settingsForm.name}
              onChange={(e) => setSettingsForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label htmlFor="org-exchange-budget" className="form-label">
              Gift Budget (INR)
            </label>
            <input
              id="org-exchange-budget"
              type="number"
              min="1"
              step="50"
              className="input"
              disabled={busy || isAssigned}
              value={settingsForm.budget}
              onChange={(e) => setSettingsForm((prev) => ({ ...prev, budget: e.target.value }))}
            />
          </div>

          <button
            type="submit"
            className="btn btn-secondary"
            disabled={busy || isAssigned}
          >
            Save Settings
          </button>
        </form>
      </div>

      <div className="dashboard-columns">
        {/* Participants & Dropout Handling */}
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
              <Users size={19} />
              Participants ({exchange.participants.length})
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              {isAssigned
                ? 'If a participant drops out, removing them clears stale pairings and prompts you to safely rematch.'
                : 'Remove anyone who cannot make it before running the draw.'}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {exchange.participants.map((participant) => (
              <ParticipantCard
                key={participant.id}
                participant={participant}
                isOrganizer={participant.id === exchange.organizerId}
                isCurrentUser={participant.id === session.participantId}
                wishlistCount={exchange.wishlistCounts?.[participant.id] || 0}
                canRemove
                onRemove={requestRemoveParticipant}
              />
            ))}
          </div>
        </div>

        {/* Restrictions Management */}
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
              Restricted Pairs ({exchange.restrictions.length})
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Add exclusions before generating or regenerating assignments.
            </p>
          </div>

          {exchange.restrictions.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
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
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {pair.reason}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => handleRemoveRestriction(pair.id)}
                    aria-label="Remove restriction"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleAddRestriction}
            className="form-grid"
            style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)', gap: 12 }}
          >
            <select
              className="select"
              value={participantAId}
              onChange={(e) => setParticipantAId(e.target.value)}
              aria-label="Select first participant"
            >
              <option value="">First participant...</option>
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
              aria-label="Select second participant"
            >
              <option value="">Second participant...</option>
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
              placeholder="Reason (optional)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            <button type="submit" className="btn btn-secondary" disabled={busy}>
              <Plus size={16} />
              Add Restriction
            </button>
          </form>
        </div>
      </div>

      {/* Confirmation Modal for Dropout / Rematch */}
      {confirmModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <span
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: 'var(--warning-bg)',
                  color: 'var(--warning-text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={22} />
              </span>
              <h3 id="modal-title" style={{ fontSize: '1.2rem', color: 'var(--deep-green)' }}>
                {confirmModal.title}
              </h3>
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: 22 }}>
              {confirmModal.message}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={busy}
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </button>

              {confirmModal.type === 'rematch' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={runAssignmentGeneration}
                >
                  {busy ? <span className="spinner" /> : <RefreshCw size={15} />}
                  Confirm &amp; Regenerate
                </button>
              ) : confirmModal.isAssigned ? (
                <>
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    disabled={busy}
                    onClick={() => confirmRemoveParticipant(false)}
                  >
                    Remove &amp; Reopen Draw
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => confirmRemoveParticipant(true)}
                  >
                    {busy ? <span className="spinner" /> : <RefreshCw size={15} />}
                    Remove &amp; Rematch Now
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => confirmRemoveParticipant(false)}
                >
                  Confirm Removal
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
