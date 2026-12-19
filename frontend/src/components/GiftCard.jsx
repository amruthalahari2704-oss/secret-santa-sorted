import { ExternalLink, Gift, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { formatINR } from '../utils/validation';

export default function GiftCard({
  item,
  budget,
  index,
  editable = false,
  onEdit,
  onDelete,
}) {
  const numericPrice = Number(item.estimatedPrice || 0);
  const isOverBudget = Boolean(budget && numericPrice > Number(budget));
  const ideaNumber = typeof index === 'number' ? String(index + 1).padStart(2, '0') : null;

  return (
    <article
      className={`card card-interactive gift-card gift-card-elevated ${
        !isOverBudget ? 'gift-card-budget-fit' : ''
      }`}
    >
      <div className="gift-card-ribbon" aria-hidden="true" />

      <div>
        <div className="gift-card-meta-row">
          <span className="editorial-micro-kicker">
            {ideaNumber ? `GIFT IDEA ${ideaNumber}` : 'WISHLIST PICK'}
          </span>
          <span className="gift-price-editorial">{formatINR(numericPrice)}</span>
        </div>

        <div className="gift-banner-inner">
          <span className="gift-icon-medallion" aria-hidden="true">
            <Gift size={18} />
          </span>
          <div style={{ minWidth: 0 }}>
            <h3
              style={{
                fontSize: '1.06rem',
                color: 'var(--deep-green)',
                overflowWrap: 'anywhere',
              }}
            >
              {item.title}
            </h3>
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <div className="gift-detail-kicker">THE DETAILS</div>
          {item.description ? (
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {item.description}
            </p>
          ) : (
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              No extra notes added.
            </p>
          )}
        </div>

        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {isOverBudget ? (
            <span className="badge badge-red" style={{ fontSize: '0.72rem' }}>
              Above cap ({formatINR(budget)})
            </span>
          ) : (
            <span className="badge badge-gold" style={{ fontSize: '0.72rem' }}>
              <Sparkles size={11} />
              Within budget ★
            </span>
          )}
        </div>
      </div>

      <div className="gift-card-actions">
        {item.productUrl ? (
          <a
            href={item.productUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline btn-sm"
          >
            View Gift Idea
            <ExternalLink size={13} />
          </a>
        ) : (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No link provided</span>
        )}

        {editable && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Edit ${item.title}`}
              onClick={() => onEdit?.(item)}
            >
              <Pencil size={14} />
              Edit
            </button>
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              aria-label={`Delete ${item.title}`}
              onClick={() => onDelete?.(item.id)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
