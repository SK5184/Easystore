/* ============================================================
   EasyStore.Suppliers — Supplier management module
   ============================================================ */
window.EasyStore = window.EasyStore || {};

EasyStore.Suppliers = (function () {
  'use strict';

  const db = () => firebase.firestore();
  const uid = () => firebase.auth().currentUser?.uid;

  let _cache = null;
  let _cacheTime = 0;
  const CACHE_TTL = 60000;

  // ── Get all suppliers (cached) ──
  async function getSuppliers(forceRefresh = false) {
    if (!uid()) return [];
    if (_cache && !forceRefresh && Date.now() - _cacheTime < CACHE_TTL) return _cache;
    try {
      const snap = await db().collection('users').doc(uid())
        .collection('suppliers').orderBy('name').get();
      _cache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      _cacheTime = Date.now();
      return _cache;
    } catch (err) {
      console.error('Suppliers.getSuppliers:', err);
      return _cache || [];
    }
  }

  // ── Delete supplier ──
  async function deleteSupplier(id) {
    if (!uid() || !id) return;
    if (!confirm('Delete this supplier? This cannot be undone.')) return;
    try {
      await db().collection('users').doc(uid())
        .collection('suppliers').doc(id).delete();
      _cache = null;
      EasyStore.Utils.showToast('Supplier deleted', 'success');
      render();
    } catch (err) {
      console.error('Suppliers.deleteSupplier:', err);
      EasyStore.Utils.showToast('Failed to delete supplier', 'error');
    }
  }

  // ── Show add/edit modal ──
  function showAddSupplierModal(supplier = null) {
    const isEdit = !!supplier;
    const html = `
      <form id="supplier-form" class="modal-form">
        <div class="form-group">
          <label>Supplier Name <span class="required">*</span></label>
          <input type="text" id="sup-name" class="form-control" placeholder="Supplier name" required value="${isEdit ? EasyStore.Utils.escapeHtml(supplier.name || '') : ''}" />
        </div>
        <div class="form-group">
          <label>Phone</label>
          <input type="tel" id="sup-phone" class="form-control" placeholder="+91 98765 43210" value="${isEdit ? EasyStore.Utils.escapeHtml(supplier.phone || '') : ''}" />
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="sup-email" class="form-control" placeholder="supplier@email.com" value="${isEdit ? EasyStore.Utils.escapeHtml(supplier.email || '') : ''}" />
        </div>
        <div class="form-group">
          <label>Address</label>
          <textarea id="sup-address" class="form-control" rows="3" placeholder="Address">${isEdit ? EasyStore.Utils.escapeHtml(supplier.address || '') : ''}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-full">
          <i data-lucide="${isEdit ? 'check' : 'plus'}"></i> ${isEdit ? 'Update Supplier' : 'Add Supplier'}
        </button>
      </form>
    `;

    EasyStore.Utils.showModal(isEdit ? 'Edit Supplier' : 'Add Supplier', html);
    lucide.createIcons();

    document.getElementById('supplier-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('sup-name')?.value?.trim();
      if (!name) { EasyStore.Utils.showToast('Name is required', 'warning'); return; }

      const data = {
        name,
        phone: document.getElementById('sup-phone')?.value?.trim() || '',
        email: document.getElementById('sup-email')?.value?.trim() || '',
        address: document.getElementById('sup-address')?.value?.trim() || '',
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      try {
        if (isEdit) {
          await db().collection('users').doc(uid())
            .collection('suppliers').doc(supplier.id).update(data);
          EasyStore.Utils.showToast('Supplier updated', 'success');
        } else {
          data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
          await db().collection('users').doc(uid())
            .collection('suppliers').add(data);
          EasyStore.Utils.showToast('Supplier added', 'success');
        }
        _cache = null;
        EasyStore.Utils.closeModal();
        render();
      } catch (err) {
        console.error('Suppliers.save:', err);
        EasyStore.Utils.showToast('Failed to save supplier', 'error');
      }
    });
  }

  // ── Show supplier transactions ──
  async function _showSupplierHistory(supplier) {
    let txHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
    EasyStore.Utils.showModal(`Transactions — ${EasyStore.Utils.escapeHtml(supplier.name)}`, txHTML);

    try {
      const snap = await db().collection('users').doc(uid())
        .collection('transactions')
        .where('supplierId', '==', supplier.id)
        .orderBy('date', 'desc')
        .limit(50)
        .get();

      const txs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const body = document.getElementById('modal-body');
      if (!body) return;

      if (txs.length === 0) {
        body.innerHTML = `
          <div class="empty-state">
            <i data-lucide="package-open" style="width:40px;height:40px;color:var(--text-muted);"></i>
            <p>No transactions found for this supplier.</p>
          </div>`;
        lucide.createIcons();
        return;
      }

      body.innerHTML = `
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Qty</th>
                <th>Price</th>
                <th>Invoice</th>
              </tr>
            </thead>
            <tbody>
              ${txs.map(t => `
                <tr>
                  <td>${t.date ? EasyStore.Utils.formatDateTime(t.date) : '-'}</td>
                  <td>${EasyStore.Utils.escapeHtml(t.productName || '')}</td>
                  <td>${t.quantity || 0}</td>
                  <td>${EasyStore.Utils.formatCurrency(t.price || 0)}</td>
                  <td>${EasyStore.Utils.escapeHtml(t.invoiceNumber || '-')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      lucide.createIcons();
    } catch (err) {
      console.error('Suppliers._showHistory:', err);
      const body = document.getElementById('modal-body');
      if (body) body.innerHTML = '<p class="text-danger">Failed to load transactions.</p>';
    }
  }

  // ── Render ──
  async function render() {
    const main = document.getElementById('main-content');
    if (!main) return;

    main.innerHTML = `
      <div class="page-container">
        <div class="page-header">
          <div>
            <h1 class="page-title"><i data-lucide="truck"></i> Suppliers</h1>
            <p class="page-subtitle">Manage your product suppliers</p>
          </div>
          <div class="page-actions">
            <button id="sup-add-btn" class="btn btn-primary">
              <i data-lucide="plus"></i> Add Supplier
            </button>
          </div>
        </div>

        <div class="search-bar" style="margin-bottom:1.5rem;">
          <div class="search-input-wrap">
            <i data-lucide="search" class="search-icon"></i>
            <input type="text" id="sup-search" class="form-control search-input" placeholder="Search suppliers..." />
          </div>
        </div>

        <div id="suppliers-grid" class="grid-cards">
          <div class="loading-spinner"><div class="spinner"></div><p>Loading suppliers...</p></div>
        </div>
      </div>
    `;
    lucide.createIcons();

    document.getElementById('sup-add-btn')?.addEventListener('click', () => showAddSupplierModal());
    document.getElementById('sup-search')?.addEventListener('input',
      EasyStore.Utils.debounce(() => _filterSuppliers(), 300));

    await _loadSuppliers();
  }

  async function _loadSuppliers() {
    const suppliers = await getSuppliers(true);
    _renderGrid(suppliers);
  }

  function _filterSuppliers() {
    const q = (document.getElementById('sup-search')?.value || '').toLowerCase();
    const filtered = (_cache || []).filter(s =>
      s.name?.toLowerCase().includes(q) ||
      s.phone?.toLowerCase().includes(q) ||
      s.email?.toLowerCase().includes(q)
    );
    _renderGrid(filtered);
  }

  function _renderGrid(suppliers) {
    const container = document.getElementById('suppliers-grid');
    if (!container) return;

    if (suppliers.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <i data-lucide="truck" style="width:48px;height:48px;color:var(--text-muted);"></i>
          <h3>No suppliers found</h3>
          <p>Add your first supplier to get started.</p>
        </div>`;
      lucide.createIcons();
      return;
    }

    container.innerHTML = suppliers.map(s => `
      <div class="card supplier-card" data-id="${s.id}" style="padding:1.25rem;cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.75rem;">
          <div style="display:flex;align-items:center;gap:0.75rem;">
            <div style="width:40px;height:40px;border-radius:50%;background:var(--primary-light);display:flex;align-items:center;justify-content:center;">
              <i data-lucide="user" style="width:20px;height:20px;color:var(--primary);"></i>
            </div>
            <h3 style="margin:0;font-size:1rem;">${EasyStore.Utils.escapeHtml(s.name)}</h3>
          </div>
          <div class="btn-group" style="display:flex;gap:0.25rem;">
            <button class="btn btn-ghost btn-sm sup-edit" data-id="${s.id}" title="Edit"><i data-lucide="edit"></i></button>
            <button class="btn btn-ghost btn-sm sup-del" data-id="${s.id}" title="Delete"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
        ${s.phone ? `<p style="margin:0.25rem 0;color:var(--text-secondary);font-size:0.9rem;"><i data-lucide="phone" style="width:14px;height:14px;"></i> ${EasyStore.Utils.escapeHtml(s.phone)}</p>` : ''}
        ${s.email ? `<p style="margin:0.25rem 0;color:var(--text-secondary);font-size:0.9rem;"><i data-lucide="mail" style="width:14px;height:14px;"></i> ${EasyStore.Utils.escapeHtml(s.email)}</p>` : ''}
        ${s.address ? `<p style="margin:0.25rem 0;color:var(--text-muted);font-size:0.85rem;"><i data-lucide="map-pin" style="width:14px;height:14px;"></i> ${EasyStore.Utils.escapeHtml(s.address)}</p>` : ''}
      </div>
    `).join('');
    lucide.createIcons();

    // Card click → show history
    container.querySelectorAll('.supplier-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.sup-edit') || e.target.closest('.sup-del')) return;
        const s = suppliers.find(x => x.id === card.dataset.id);
        if (s) _showSupplierHistory(s);
      });
    });

    container.querySelectorAll('.sup-edit').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const s = suppliers.find(x => x.id === btn.dataset.id);
        if (s) showAddSupplierModal(s);
      });
    });

    container.querySelectorAll('.sup-del').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSupplier(btn.dataset.id);
      });
    });
  }

  function init() {
    if (uid()) getSuppliers();
  }

  return { init, render, getSuppliers, showAddSupplierModal, deleteSupplier };
})();
