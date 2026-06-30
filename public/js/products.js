// ===== EasyStore EV — Products Module =====
window.EasyStore = window.EasyStore || {};

EasyStore.Products = (function () {
  'use strict';

  let allProducts = [];
  let filteredProducts = [];
  let currentView = 'table';
  let currentSort = 'name-asc';
  let currentCategory = 'all';
  let searchQuery = '';

  function render() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="animate-fade-in-up">
        <div class="page-header">
          <h2>Products</h2>
          <div class="header-actions">
            <button class="btn btn-secondary btn-sm" id="import-csv-btn"><i data-lucide="upload"></i> Import CSV</button>
            <button class="btn btn-primary btn-sm" id="add-product-btn"><i data-lucide="plus"></i> Add Product</button>
          </div>
        </div>

        <div class="toolbar">
          <div class="search-bar">
            <i data-lucide="search" class="search-icon"></i>
            <input type="text" id="product-search" placeholder="Search by name, barcode, or category..." value="${EasyStore.Utils.escapeHtml(searchQuery)}" />
          </div>
          <div class="toolbar-right">
            <select id="product-sort" class="btn btn-ghost btn-sm" style="padding:0.5rem;font-size:0.8rem;">
              <option value="name-asc">Name A-Z</option>
              <option value="name-desc">Name Z-A</option>
              <option value="qty-asc">Qty Low→High</option>
              <option value="qty-desc">Qty High→Low</option>
              <option value="updated">Recently Updated</option>
            </select>
            <button class="btn btn-ghost btn-sm" id="view-toggle" title="Toggle view">
              <i data-lucide="${currentView === 'table' ? 'layout-grid' : 'list'}"></i>
            </button>
          </div>
        </div>

        <div class="chips-container" id="category-chips">
          <button class="chip active" data-cat="all">All</button>
        </div>

        <div id="products-container">
          <div class="skeleton skeleton-card" style="margin-bottom:0.5rem"></div>
          <div class="skeleton skeleton-card" style="margin-bottom:0.5rem"></div>
          <div class="skeleton skeleton-card"></div>
        </div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();

    document.getElementById('product-sort').value = currentSort;
    attachEvents();
    loadCategories();
    loadProducts();
  }

  function attachEvents() {
    document.getElementById('add-product-btn').onclick = () => showAddProductModal();
    document.getElementById('import-csv-btn').onclick = () => {
      if (EasyStore.Import) EasyStore.Import.showImportModal();
    };

    const searchInput = document.getElementById('product-search');
    searchInput.oninput = EasyStore.Utils.debounce(e => {
      searchQuery = e.target.value.trim().toLowerCase();
      applyFilters();
    }, 300);

    document.getElementById('product-sort').onchange = e => {
      currentSort = e.target.value;
      applyFilters();
    };

    document.getElementById('view-toggle').onclick = () => {
      currentView = currentView === 'table' ? 'grid' : 'table';
      renderProducts();
      const icon = document.querySelector('#view-toggle i');
      if (icon) { icon.setAttribute('data-lucide', currentView === 'table' ? 'layout-grid' : 'list'); }
      if (typeof lucide !== 'undefined') lucide.createIcons();
    };
  }

  async function loadCategories() {
    const chips = document.getElementById('category-chips');
    let categories = [];
    if (EasyStore.Categories) {
      categories = await EasyStore.Categories.getCategories();
    }
    const defaults = [
      { name: 'Groceries', color: '#22C55E' }, { name: 'Dairy', color: '#3B82F6' },
      { name: 'Beverages', color: '#8B5CF6' }, { name: 'Snacks', color: '#F59E0B' },
      { name: 'Personal Care', color: '#EC4899' }, { name: 'Household', color: '#6366F1' },
      { name: 'Medicine', color: '#EF4444' }, { name: 'Other', color: '#94A3B8' }
    ];
    const all = [...defaults, ...categories.filter(c => !defaults.find(d => d.name === c.name))];

    chips.innerHTML = `<button class="chip ${currentCategory === 'all' ? 'active' : ''}" data-cat="all">All</button>` +
      all.map(c => `<button class="chip ${currentCategory === c.name ? 'active' : ''}" data-cat="${EasyStore.Utils.escapeHtml(c.name)}"><span class="chip-dot" style="background:${c.color}"></span>${EasyStore.Utils.escapeHtml(c.name)}</button>`).join('');

    chips.querySelectorAll('.chip').forEach(chip => {
      chip.onclick = () => {
        currentCategory = chip.dataset.cat;
        chips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        applyFilters();
      };
    });
  }

  async function loadProducts() {
    const Utils = EasyStore.Utils;
    const uid = Utils.getUid();
    if (!uid) return;
    try {
      const snap = await firebase.firestore().collection('users').doc(uid).collection('products').get();
      allProducts = [];
      snap.forEach(doc => allProducts.push({ id: doc.id, ...doc.data() }));
      applyFilters();
    } catch (err) {
      console.error('Load products error:', err);
      Utils.showToast('Failed to load products', 'error');
    }
  }

  function applyFilters() {
    let items = [...allProducts];
    if (searchQuery) {
      items = items.filter(p =>
        (p.name || '').toLowerCase().includes(searchQuery) ||
        (p.barcode || '').toLowerCase().includes(searchQuery) ||
        (p.category || '').toLowerCase().includes(searchQuery)
      );
    }
    if (currentCategory !== 'all') {
      items = items.filter(p => p.category === currentCategory);
    }
    switch (currentSort) {
      case 'name-asc': items.sort((a, b) => (a.name || '').localeCompare(b.name || '')); break;
      case 'name-desc': items.sort((a, b) => (b.name || '').localeCompare(a.name || '')); break;
      case 'qty-asc': items.sort((a, b) => (a.quantity || 0) - (b.quantity || 0)); break;
      case 'qty-desc': items.sort((a, b) => (b.quantity || 0) - (a.quantity || 0)); break;
      case 'updated':
        items.sort((a, b) => {
          const da = a.updatedAt?.toDate?.() || new Date(0);
          const db = b.updatedAt?.toDate?.() || new Date(0);
          return db - da;
        }); break;
    }
    filteredProducts = items;
    renderProducts();
  }

  function renderProducts() {
    const Utils = EasyStore.Utils;
    const container = document.getElementById('products-container');
    if (!container) return;
    if (filteredProducts.length === 0) {
      container.innerHTML = `<div class="empty-state"><i data-lucide="package"></i><h3>No products found</h3><p>${searchQuery || currentCategory !== 'all' ? 'Try a different search or filter.' : 'Add your first product to get started!'}</p>${!searchQuery ? '<button class="btn btn-primary" onclick="EasyStore.Products.showAddProductModal()"><i data-lucide="plus"></i> Add Product</button>' : ''}</div>`;
      if (typeof lucide !== 'undefined') lucide.createIcons();
      return;
    }

    if (currentView === 'grid') {
      container.innerHTML = `<div class="products-grid animate-stagger">${filteredProducts.map(p => {
        const isLow = Utils.isLowStock(p);
        const isExp = Utils.isExpiringSoon(p);
        const margin = Utils.calculateMargin(p.purchasePrice, p.sellingPrice);
        return `<div class="product-tile ${isLow ? 'low-stock' : ''} ${isExp ? 'expiring' : ''}" data-id="${p.id}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start">
            <div><div class="product-name">${Utils.escapeHtml(p.name)}</div><div class="product-category">${Utils.escapeHtml(p.category || 'Uncategorized')}</div></div>
            ${isLow ? '<span class="badge badge-danger">Low</span>' : ''}${isExp ? '<span class="badge badge-warning">Expiring</span>' : ''}
          </div>
          <div class="product-qty">${p.quantity} <span style="font-size:0.75rem;font-weight:400;color:var(--text-muted)">${Utils.escapeHtml(p.unit || 'pcs')}</span></div>
          <div class="product-meta"><span>Buy: ${Utils.formatCurrency(p.purchasePrice)}</span><span>Sell: ${Utils.formatCurrency(p.sellingPrice)}</span></div>
          <div class="product-meta"><span>Margin: ${margin}%</span></div>
          <div class="actions" style="margin-top:0.5rem">
            <button class="btn btn-ghost btn-sm edit-btn" data-id="${p.id}"><i data-lucide="edit"></i></button>
            <button class="btn btn-ghost btn-sm delete-btn" data-id="${p.id}" style="color:var(--danger)"><i data-lucide="trash-2"></i></button>
          </div>
        </div>`;
      }).join('')}</div>`;
    } else {
      container.innerHTML = `<div class="table-container"><table><thead><tr><th>Product</th><th>Category</th><th>Qty</th><th>Buy Price</th><th>Sell Price</th><th>Margin</th><th>Updated</th><th>Actions</th></tr></thead><tbody>${filteredProducts.map(p => {
        const isLow = Utils.isLowStock(p);
        const isExp = Utils.isExpiringSoon(p);
        const margin = Utils.calculateMargin(p.purchasePrice, p.sellingPrice);
        const updated = p.updatedAt ? Utils.formatDate(Utils.parseFirestoreDate(p.updatedAt)) : '—';
        return `<tr class="${isLow ? 'low-stock' : ''} ${isExp ? 'expiring' : ''}" data-id="${p.id}" style="cursor:pointer">
          <td><strong>${Utils.escapeHtml(p.name)}</strong>${p.barcode ? '<br><small style="color:var(--text-muted)">' + Utils.escapeHtml(p.barcode) + '</small>' : ''} ${isLow ? '<span class="badge badge-danger">Low</span>' : ''}${isExp ? '<span class="badge badge-warning">Exp</span>' : ''}</td>
          <td>${Utils.escapeHtml(p.category || '—')}</td>
          <td><strong>${p.quantity}</strong> ${Utils.escapeHtml(p.unit || 'pcs')}</td>
          <td>${Utils.formatCurrency(p.purchasePrice)}</td>
          <td>${Utils.formatCurrency(p.sellingPrice)}</td>
          <td>${margin}%</td>
          <td>${updated}</td>
          <td><div class="actions"><button class="btn btn-ghost btn-sm edit-btn" data-id="${p.id}"><i data-lucide="edit"></i></button><button class="btn btn-ghost btn-sm delete-btn" data-id="${p.id}" style="color:var(--danger)"><i data-lucide="trash-2"></i></button></div></td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();

    container.querySelectorAll('.edit-btn').forEach(btn => {
      btn.onclick = e => { e.stopPropagation(); const p = allProducts.find(x => x.id === btn.dataset.id); if (p) showAddProductModal(p); };
    });
    container.querySelectorAll('.delete-btn').forEach(btn => {
      btn.onclick = e => { e.stopPropagation(); deleteProduct(btn.dataset.id); };
    });
    container.querySelectorAll('[data-id]').forEach(el => {
      if (!el.classList.contains('edit-btn') && !el.classList.contains('delete-btn')) {
        el.onclick = e => {
          if (e.target.closest('.edit-btn') || e.target.closest('.delete-btn')) return;
          const p = allProducts.find(x => x.id === el.dataset.id);
          if (p) showProductDetail(p);
        };
      }
    });
  }

  function showAddProductModal(product = null) {
    const Utils = EasyStore.Utils;
    const isEdit = !!product;
    const title = isEdit ? 'Edit Product' : 'Add Product';

    const units = ['kg', 'g', 'pcs', 'litre', 'ml', 'dozen', 'packet', 'box'];
    const categories = ['Groceries', 'Dairy', 'Beverages', 'Snacks', 'Personal Care', 'Household', 'Medicine', 'Other'];

    const html = `
      <form id="product-form">
        <div class="form-group">
          <label>Product Name *</label>
          <input type="text" id="pf-name" required value="${isEdit ? Utils.escapeHtml(product.name) : ''}" placeholder="e.g., Basmati Rice" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Barcode</label>
            <div style="display:flex;gap:0.5rem">
              <input type="text" id="pf-barcode" value="${isEdit ? Utils.escapeHtml(product.barcode || '') : ''}" placeholder="Optional" style="flex:1" />
              <button type="button" class="btn btn-ghost btn-sm" id="pf-scan-btn" title="Scan"><i data-lucide="scan-line"></i></button>
            </div>
          </div>
          <div class="form-group">
            <label>Category</label>
            <select id="pf-category">
              ${categories.map(c => `<option value="${c}" ${isEdit && product.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Purchase Price (₹) *</label>
            <input type="number" id="pf-purchase" min="0" step="0.01" required value="${isEdit ? product.purchasePrice : ''}" placeholder="0.00" />
          </div>
          <div class="form-group">
            <label>Selling Price (₹) *</label>
            <input type="number" id="pf-selling" min="0" step="0.01" required value="${isEdit ? product.sellingPrice : ''}" placeholder="0.00" />
          </div>
        </div>
        <div id="pf-margin" style="font-size:0.8rem;color:var(--text-muted);margin:-0.5rem 0 1rem;text-align:right"></div>
        <div class="form-row">
          <div class="form-group">
            <label>Quantity *</label>
            <input type="number" id="pf-qty" min="0" step="0.01" required value="${isEdit ? product.quantity : ''}" placeholder="0" />
          </div>
          <div class="form-group">
            <label>Unit</label>
            <select id="pf-unit">
              ${units.map(u => `<option value="${u}" ${isEdit && product.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Low Stock Threshold</label>
            <input type="number" id="pf-threshold" min="0" value="${isEdit ? (product.lowStockThreshold || 10) : 10}" />
          </div>
          <div class="form-group">
            <label>Expiry Date</label>
            <input type="date" id="pf-expiry" value="${isEdit && product.expiryDate ? new Date(product.expiryDate.seconds * 1000).toISOString().split('T')[0] : ''}" />
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-full" id="pf-submit">
          <i data-lucide="${isEdit ? 'save' : 'plus'}"></i> ${isEdit ? 'Update Product' : 'Add Product'}
        </button>
      </form>
    `;

    Utils.showModal(title, html, { width: 'wide' });
    if (typeof lucide !== 'undefined') lucide.createIcons();

    // Live margin calc
    const purchaseInput = document.getElementById('pf-purchase');
    const sellingInput = document.getElementById('pf-selling');
    const marginEl = document.getElementById('pf-margin');
    const calcMargin = () => {
      const p = parseFloat(purchaseInput.value) || 0;
      const s = parseFloat(sellingInput.value) || 0;
      if (p > 0 && s > 0) {
        const m = Utils.calculateMargin(p, s);
        marginEl.textContent = `Margin: ${m}% (Profit: ${Utils.formatCurrency(s - p)} per unit)`;
        marginEl.style.color = parseFloat(m) >= 0 ? 'var(--success)' : 'var(--danger)';
      } else { marginEl.textContent = ''; }
    };
    purchaseInput.oninput = calcMargin;
    sellingInput.oninput = calcMargin;
    calcMargin();

    // Scan button
    const scanBtn = document.getElementById('pf-scan-btn');
    if (scanBtn) {
      scanBtn.onclick = () => {
        if (EasyStore.Scanner) {
          EasyStore.Scanner.open(barcode => { document.getElementById('pf-barcode').value = barcode; });
        }
      };
    }

    // Form submit
    document.getElementById('product-form').onsubmit = async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('pf-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = isEdit ? 'Updating...' : 'Adding...';

      const data = {
        name: document.getElementById('pf-name').value.trim(),
        barcode: document.getElementById('pf-barcode').value.trim(),
        category: document.getElementById('pf-category').value,
        purchasePrice: parseFloat(document.getElementById('pf-purchase').value) || 0,
        sellingPrice: parseFloat(document.getElementById('pf-selling').value) || 0,
        quantity: parseFloat(document.getElementById('pf-qty').value) || 0,
        unit: document.getElementById('pf-unit').value,
        lowStockThreshold: parseInt(document.getElementById('pf-threshold').value) || 10,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      const expiryVal = document.getElementById('pf-expiry').value;
      if (expiryVal) data.expiryDate = firebase.firestore.Timestamp.fromDate(new Date(expiryVal));
      else data.expiryDate = null;

      try {
        const uid = Utils.getUid();
        const col = firebase.firestore().collection('users').doc(uid).collection('products');

        if (isEdit) {
          await col.doc(product.id).update(data);
          if (EasyStore.Activity) EasyStore.Activity.logActivity('PRODUCT_EDITED', `Edited "${data.name}"`, product.id, data.name);
          Utils.showToast(`${data.name} updated`, 'success');
        } else {
          data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
          const ref = await col.add(data);
          if (EasyStore.Activity) EasyStore.Activity.logActivity('PRODUCT_ADDED', `Added "${data.name}" (${data.quantity} ${data.unit})`, ref.id, data.name, data.quantity);
          Utils.showToast(`${data.name} added`, 'success');
        }
        Utils.closeModal();
        loadProducts();
      } catch (err) {
        console.error('Save product error:', err);
        Utils.showToast('Failed to save product', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = isEdit ? 'Update Product' : 'Add Product';
      }
    };
  }

  function showProductDetail(product) {
    const Utils = EasyStore.Utils;
    const margin = Utils.calculateMargin(product.purchasePrice, product.sellingPrice);
    const isLow = Utils.isLowStock(product);

    let html = `
      <div style="display:flex;flex-direction:column;gap:1rem">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div><h3 style="margin:0">${Utils.escapeHtml(product.name)}</h3><span style="color:var(--text-muted);font-size:0.85rem">${Utils.escapeHtml(product.category || 'Uncategorized')}</span></div>
          ${isLow ? '<span class="badge badge-danger">Low Stock</span>' : ''}
        </div>
        ${product.barcode ? `<div style="color:var(--text-muted);font-size:0.85rem">Barcode: ${Utils.escapeHtml(product.barcode)}</div>` : ''}
        <div class="form-row">
          <div class="card" style="text-align:center;padding:1rem"><div class="stat-label">Quantity</div><div class="stat-value" style="font-size:1.5rem">${product.quantity} ${Utils.escapeHtml(product.unit || 'pcs')}</div></div>
          <div class="card" style="text-align:center;padding:1rem"><div class="stat-label">Margin</div><div class="stat-value" style="font-size:1.5rem;color:${parseFloat(margin) >= 0 ? 'var(--success)' : 'var(--danger)'}">${margin}%</div></div>
        </div>
        <div class="form-row">
          <div><span style="color:var(--text-muted);font-size:0.8rem">Purchase Price</span><div style="font-weight:600">${Utils.formatCurrency(product.purchasePrice)}</div></div>
          <div><span style="color:var(--text-muted);font-size:0.8rem">Selling Price</span><div style="font-weight:600">${Utils.formatCurrency(product.sellingPrice)}</div></div>
        </div>
        <div style="display:flex;gap:0.5rem;margin-top:0.5rem">
          <button class="btn btn-primary btn-sm" onclick="EasyStore.Products.showAddProductModal(${JSON.stringify(product).replace(/"/g, '&quot;')})"><i data-lucide="edit"></i> Edit</button>
          <button class="btn btn-danger btn-sm" onclick="EasyStore.Products.deleteProduct('${product.id}')"><i data-lucide="trash-2"></i> Delete</button>
        </div>
      </div>
    `;
    Utils.showModal(product.name, html, { width: 'normal' });
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  async function deleteProduct(productId) {
    const Utils = EasyStore.Utils;
    const product = allProducts.find(p => p.id === productId);
    const name = product ? product.name : 'Product';

    Utils.showModal('Delete Product', `
      <div class="confirm-text">Are you sure you want to delete <strong>${Utils.escapeHtml(name)}</strong>? This action cannot be undone.</div>
      <div class="confirm-actions">
        <button class="btn btn-secondary btn-sm" onclick="EasyStore.Utils.closeModal()">Cancel</button>
        <button class="btn btn-danger btn-sm" id="confirm-delete-btn"><i data-lucide="trash-2"></i> Delete</button>
      </div>
    `);
    if (typeof lucide !== 'undefined') lucide.createIcons();

    document.getElementById('confirm-delete-btn').onclick = async () => {
      try {
        const uid = Utils.getUid();
        await firebase.firestore().collection('users').doc(uid).collection('products').doc(productId).delete();
        if (EasyStore.Activity) EasyStore.Activity.logActivity('PRODUCT_DELETED', `Deleted "${name}"`, productId, name);
        Utils.closeModal();
        Utils.showToast(`${name} deleted`, 'success');
        loadProducts();
      } catch (err) {
        console.error('Delete error:', err);
        Utils.showToast('Failed to delete product', 'error');
      }
    };
  }

  return { render, showAddProductModal, showProductDetail, deleteProduct, loadProducts };
})();
