/* ============================================================
   EasyStore.Activity — Activity log module
   ============================================================ */
window.EasyStore = window.EasyStore || {};

EasyStore.Activity = (function () {
  'use strict';

  const db = () => firebase.firestore();
  const uid = () => firebase.auth().currentUser?.uid;

  let _lastDoc = null;
  let _allEntries = [];
  const PAGE_SIZE = 50;

  // ── Action type config ──
  const ACTION_CONFIG = {
    PRODUCT_ADDED:   { icon: 'plus-circle',        color: '#22C55E', label: 'Product Added' },
    STOCK_IN:        { icon: 'arrow-down-to-line',  color: '#3B82F6', label: 'Stock In' },
    STOCK_OUT:       { icon: 'arrow-up-from-line',  color: '#F97316', label: 'Stock Out' },
    PRODUCT_EDITED:  { icon: 'edit',                color: '#EAB308', label: 'Product Edited' },
    PRODUCT_DELETED: { icon: 'trash-2',             color: '#EF4444', label: 'Product Deleted' }
  };

  // ── Log activity ──
  async function logActivity(action, details, productId, productName, quantity) {
    if (!uid()) return;
    try {
      await db()
        .collection('users').doc(uid())
        .collection('activityLog')
        .add({
          action: action || 'UNKNOWN',
          details: details || '',
          productId: productId || null,
          productName: productName || null,
          quantity: quantity !== undefined ? quantity : null,
          timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (err) {
      console.error('Activity.logActivity:', err);
    }
  }

  // ── Relative time ──
  function _relativeTime(timestamp) {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return EasyStore.Utils.formatDate(timestamp);
  }

  // ── Render ──
  async function render() {
    const main = document.getElementById('main-content');
    if (!main) return;

    _lastDoc = null;
    _allEntries = [];

    main.innerHTML = `
      <div class="page-container">
        <div class="page-header">
          <div>
            <h1 class="page-title"><i data-lucide="history"></i> Activity Log</h1>
            <p class="page-subtitle">Track all inventory actions</p>
          </div>
        </div>

        <div class="card" style="padding:1.5rem;margin-bottom:1.5rem;">
          <div class="filters-row" style="display:flex;flex-wrap:wrap;gap:1rem;align-items:center;">
            <div class="form-group" style="flex:1;min-width:180px;">
              <label>Action Type</label>
              <select id="activity-filter-type" class="form-control">
                <option value="">All Actions</option>
                <option value="PRODUCT_ADDED">Product Added</option>
                <option value="STOCK_IN">Stock In</option>
                <option value="STOCK_OUT">Stock Out</option>
                <option value="PRODUCT_EDITED">Product Edited</option>
                <option value="PRODUCT_DELETED">Product Deleted</option>
              </select>
            </div>
            <div class="form-group" style="flex:1;min-width:150px;">
              <label>From</label>
              <input type="date" id="activity-date-from" class="form-control" />
            </div>
            <div class="form-group" style="flex:1;min-width:150px;">
              <label>To</label>
              <input type="date" id="activity-date-to" class="form-control" />
            </div>
            <button id="activity-apply-filter" class="btn btn-primary" style="margin-top:auto;">
              <i data-lucide="filter"></i> Apply
            </button>
          </div>
        </div>

        <div id="activity-list" class="activity-list-container">
          <div class="loading-spinner"><div class="spinner"></div><p>Loading activity...</p></div>
        </div>

        <div id="activity-load-more-wrap" style="text-align:center;margin-top:1rem;" class="hidden">
          <button id="activity-load-more" class="btn btn-secondary">
            <i data-lucide="chevrons-down"></i> Load More
          </button>
        </div>
      </div>
    `;
    lucide.createIcons();

    // Event listeners
    document.getElementById('activity-apply-filter')?.addEventListener('click', () => {
      _lastDoc = null;
      _allEntries = [];
      _loadEntries();
    });
    document.getElementById('activity-load-more')?.addEventListener('click', () => _loadEntries(true));

    await _loadEntries();
  }

  // ── Load entries ──
  async function _loadEntries(append = false) {
    if (!uid()) return;
    const container = document.getElementById('activity-list');
    const loadMoreWrap = document.getElementById('activity-load-more-wrap');
    if (!container) return;

    if (!append) {
      container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div><p>Loading activity...</p></div>';
    }

    try {
      const filterType = document.getElementById('activity-filter-type')?.value;
      const dateFrom = document.getElementById('activity-date-from')?.value;
      const dateTo = document.getElementById('activity-date-to')?.value;

      let query = db()
        .collection('users').doc(uid())
        .collection('activityLog')
        .orderBy('timestamp', 'desc');

      if (filterType) {
        query = query.where('action', '==', filterType);
      }
      if (dateFrom) {
        const from = new Date(dateFrom);
        from.setHours(0, 0, 0, 0);
        query = query.where('timestamp', '>=', from);
      }
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        query = query.where('timestamp', '<=', to);
      }
      if (append && _lastDoc) {
        query = query.startAfter(_lastDoc);
      }

      query = query.limit(PAGE_SIZE);
      const snap = await query.get();
      const entries = snap.docs.map(d => ({ id: d.id, ...d.data(), _doc: d }));

      if (entries.length > 0) {
        _lastDoc = snap.docs[snap.docs.length - 1];
      }

      if (append) {
        _allEntries = [..._allEntries, ...entries];
      } else {
        _allEntries = entries;
      }

      _renderList(container);

      // Show/hide load more
      if (loadMoreWrap) {
        loadMoreWrap.classList.toggle('hidden', entries.length < PAGE_SIZE);
      }
      lucide.createIcons();
    } catch (err) {
      console.error('Activity._loadEntries:', err);
      if (!append) {
        container.innerHTML = `
          <div class="empty-state">
            <i data-lucide="alert-circle" style="width:48px;height:48px;color:var(--danger);"></i>
            <h3>Failed to load activity</h3>
            <p>${EasyStore.Utils.escapeHtml(err.message)}</p>
          </div>`;
        lucide.createIcons();
      }
      EasyStore.Utils.showToast('Failed to load activity log', 'error');
    }
  }

  // ── Render list ──
  function _renderList(container) {
    if (_allEntries.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="history" style="width:48px;height:48px;color:var(--text-muted);"></i>
          <h3>No activity found</h3>
          <p>Activity will appear here as you manage your inventory.</p>
        </div>`;
      return;
    }

    container.innerHTML = _allEntries.map(entry => {
      const cfg = ACTION_CONFIG[entry.action] || { icon: 'activity', color: '#94A3B8', label: entry.action };
      const qtyText = entry.quantity ? `<span class="badge badge-sm" style="background:var(--bg-tertiary);">Qty: ${entry.quantity}</span>` : '';
      const productText = entry.productName ? `<strong>${EasyStore.Utils.escapeHtml(entry.productName)}</strong> — ` : '';

      return `
        <div class="activity-entry card" style="padding:1rem;margin-bottom:0.5rem;display:flex;align-items:flex-start;gap:1rem;">
          <div class="activity-icon" style="width:40px;height:40px;border-radius:50%;background:${cfg.color}20;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <i data-lucide="${cfg.icon}" style="width:20px;height:20px;color:${cfg.color};"></i>
          </div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
              <span class="badge" style="background:${cfg.color}20;color:${cfg.color};font-size:0.75rem;">${cfg.label}</span>
              ${qtyText}
            </div>
            <p style="margin:0.25rem 0 0;color:var(--text-primary);">
              ${productText}${EasyStore.Utils.escapeHtml(entry.details || '')}
            </p>
          </div>
          <span style="color:var(--text-muted);font-size:0.8rem;white-space:nowrap;">${_relativeTime(entry.timestamp)}</span>
        </div>
      `;
    }).join('');
  }

  function init() {}

  return { init, render, logActivity };
})();
