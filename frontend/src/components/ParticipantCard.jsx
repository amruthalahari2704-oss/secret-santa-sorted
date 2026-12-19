import { CheckCircle2, Crown, Gift, MapPin, Trash2 } from 'lucide-react';
import { formatDate, getInitials } from '../utils/validation';

export default function ParticipantCard({
  participant,
  isOrganizer = false,
  isCurrentUser = false,
  wishlistCount = 0,
  canRemove = false,
  onRemove,
}) {
  return (
    <div className="participant-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        <div className="avatar-circle" aria-hidden="true">
          {getInitials(participant.name)}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, color: 'var(--deep-green)', fontSize: '0.96rem' }}>
              {participant.name}
            </span>
            {isCurrentUser && (
              <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                You
              </span>
            )}
            {isOrganizer && (
              <span className="badge badge-gold" style={{ fontSize: '0.72rem' }}>
                <Crown size={11} />
                Organizer
              </span>
            )}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              fontSize: '0.8rem',
              color: 'var(--text-muted)',
              marginTop: 3,
            }}
          >
            {participant.city && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={12} />
                {participant.city}
              </span>
            )}
            <span>Joined {formatDate(participant.joinedAt)}</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <span
          className={`badge ${wishlistCount > 0 ? 'badge-green' : 'badge-neutral'}`}
          title="Wishlist status"
        >
          {wishlistCount > 0 ? <Gift size={12} /> : <CheckCircle2 size={12} />}
          {wishlistCount > 0
            ? `${wishlistCount} ${wishlistCount === 1 ? 'wish' : 'wishes'}`
            : 'Joined'}
        </span>

        {canRemove && !isOrganizer && (
          <button
            type="button"
            className="btn btn-danger-outline btn-sm"
            onClick={() => onRemove?.(participant)}
            aria-label={`Remove ${participant.name}`}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
