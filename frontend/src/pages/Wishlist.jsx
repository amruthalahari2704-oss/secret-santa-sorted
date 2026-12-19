import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Plus,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { getExchange, getWishlist, saveWishlist } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import GiftCard from '../components/GiftCard';
import { formatINR, validateWishlistItem } from '../utils/validation';

const EMPTY_ITEM = {
  title: '',
  description: '',
  estimatedPrice: '',
  productUrl: '',
};

export default function Wishlist() {
  const { session } = useAuth();
  const [items, setItems] = useState([]);
  const [exchange, setExchange] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const exchangeRef = session?.exchangeId || session?.exchangeCode;

  const loadData = useCallback(async () => {
    if (!exchangeRef || !session?.participantId) return;
    setLoading(true);
    try {
      const [exData, listData] = await Promise.all([
        getExchange(exchangeRef),
        getWishlist(exchangeRef, session.participantId),
      ]);
      setExchange(exData);
      setItems(listData);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Unable to load wishlist.' });
    } finally {
      setLoading(false);
    }
  }, [exchangeRef, session?.participantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const resetForm = () => {
    setForm(EMPTY_ITEM);
    setEditingId(null);
    setErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);

    const validationErrors = validateWishlistItem(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      let updatedItems;

      if (editingId) {
        updatedItems = items.map((item) =>
          item.id === editingId
            ? {
                ...item,
                title: form.title.trim(),
                description: form.description.trim(),
                estimatedPrice: Number(form.estimatedPrice),
                productUrl: form.productUrl.trim(),
                updatedAt: nowIso,
              }
            : item
        );
      } else {
        const newItem = {
          id: `wish_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          title: form.title.trim(),
          description: form.description.trim(),
          estimatedPrice: Number(form.estimatedPrice),
          productUrl: form.productUrl.trim(),
          updatedAt: nowIso,
        };
        updatedItems = [newItem, ...items];
      }

      const saved = await saveWishlist(exchangeRef, session.participantId, updatedItems);
      setItems(saved);
      resetForm();
      setNotice({
        type: 'success',
        text: editingId ? 'Wishlist item updated.' : 'Gift idea added to your private wishlist!',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not save wishlist item.' });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description || '',
      estimatedPrice: String(item.estimatedPrice ?? ''),
      productUrl: item.productUrl || '',
    });
    setErrors({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (itemId) => {
    setNotice(null);
    setSaving(true);
    try {
      const updated = items.filter((item) => item.id !== itemId);
      const saved = await saveWishlist(exchangeRef, session.participantId, updated);
      setItems(saved);
      if (editingId === itemId) resetForm();
      setNotice({ type: 'success', text: 'Wishlist item removed.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not remove item.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="page-header">
        <div>
          <span className="badge badge-gold" style={{ marginBottom: 8 }}>
            <Gift size={13} />
            Private to Your Secret Santa
          </span>
          <h1 className="page-title">My Private Wishlist</h1>
          <p className="page-subtitle">
            Only the person matched to gift you can view these ideas.
            {exchange && (
              <>
                {' '}
                Exchange budget: <strong>{formatINR(exchange.budget)}</strong>
              </>
            )}
          </p>
        </div>

        {exchange?.status === 'assigned' && (
          <Link to="/reveal" className="btn btn-primary">
            <Sparkles size={16} />
            Go to Secret Reveal
          </Link>
        )}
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

      <div className="wishlist-columns">
        {/* Add / Edit Wishlist Form */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <h2 style={{ fontSize: '1.18rem', color: 'var(--deep-green)' }}>
              {editingId ? 'Edit Wishlist Item' : 'Add a Gift Idea'}
            </h2>
            {editingId && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
                <X size={14} />
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="form-grid" noValidate>
            <div className="form-group">
              <label htmlFor="gift-title" className="form-label">
                Gift Name
              </label>
              <input
                id="gift-title"
                name="title"
                type="text"
                className={`input ${errors.title ? 'input-error' : ''}`}
                placeholder="e.g., Ceramic Pour-Over Coffee Dripper"
                value={form.title}
                onChange={handleChange}
              />
              {errors.title && <span className="field-error">{errors.title}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="gift-price" className="form-label">
                <span>Estimated Price (INR)</span>
                {exchange && (
                  <span className="form-hint">Cap: {formatINR(exchange.budget)}</span>
                )}
              </label>
              <input
                id="gift-price"
                name="estimatedPrice"
                type="number"
                min="0"
                step="50"
                className={`input ${errors.estimatedPrice ? 'input-error' : ''}`}
                placeholder="1200"
                value={form.estimatedPrice}
                onChange={handleChange}
              />
              {errors.estimatedPrice && (
                <span className="field-error">{errors.estimatedPrice}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="gift-desc" className="form-label">
                <span>Description / Preferences</span>
                <span className="form-hint">Color, size, flavor</span>
              </label>
              <textarea
                id="gift-desc"
                name="description"
                rows={3}
                className="textarea"
                placeholder="Add helpful hints like preferred colors, sizes, or authors..."
                value={form.description}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="gift-url" className="form-label">
                <span>Product URL</span>
                <span className="form-hint">Optional</span>
              </label>
              <input
                id="gift-url"
                name="productUrl"
                type="url"
                className={`input ${errors.productUrl ? 'input-error' : ''}`}
                placeholder="https://example.com/product"
                value={form.productUrl}
                onChange={handleChange}
              />
              {errors.productUrl && <span className="field-error">{errors.productUrl}</span>}
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <span className="spinner" />
              ) : editingId ? (
                <Save size={16} />
              ) : (
                <Plus size={16} />
              )}
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add to Wishlist'}
            </button>
          </form>
        </div>

        {/* Wishlist Cards */}
        <div>
          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: 'center' }}>
              <div className="spinner" style={{ margin: '0 auto 12px', color: 'var(--forest-green)' }} />
              <p style={{ color: 'var(--text-secondary)' }}>Loading your wishlist...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <Gift size={26} />
              </div>
              <h3 style={{ fontSize: '1.15rem', color: 'var(--deep-green)', marginBottom: 8 }}>
                Your wishlist is empty
              </h3>
              <p style={{ color: 'var(--text-secondary)', maxWidth: 380, margin: '0 auto' }}>
                Add 2 or 3 gift ideas within the budget so your Secret Santa has plenty of
                inspiration!
              </p>
            </div>
          ) : (
            <div className="grid-2">
              {items.map((item, idx) => (
                <GiftCard
                  key={item.id}
                  item={item}
                  index={idx}
                  budget={exchange?.budget}
                  editable
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
