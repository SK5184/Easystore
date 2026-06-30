// ===== EasyStore EV — Stock Module =====
window.EasyStore = window.EasyStore || {};

EasyStore.Stock = (function () {
  'use strict';

  let productsCache = [];
  let suppliersCache = [];

  async function loadProducts() {
    const uid = EasyStore.Utils.getUid();
    if (!uid) return [];
    const snap = await firebase.firestore().collection('users').doc(uid).collection('products').orderBy('name').get();
    productsCache = [];
    snap.forEach(doc => productsCache.push({ id: doc.id, ...doc.data() }));
    return productsCache;
  }

  async function loadSuppliers() {
    const uid = EasyStore.Utils.getUid();
    if (!uid) return [];
    const snap = await firebase.firestore().collection('users').doc(uid).collection('suppliers').orderBy('name').get();
    suppliersCache = [];
    snap.forEach(doc => suppliersCache.push({ id: doc.id, ...doc.data() }));
    return suppliersCache;
  }

  function renderProductSelector(containerId, onSelect) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = `
      <div class="form-group">
        <label><i data-lucide="package" class="input-icon"></i> Select Product *</label>
        <div style="display:flex;gap:0.5rem">
          <input type="text" id="stock-product-search" placeholder="Search product by name or barcode..." style="flex:1" autocomplete="off" />
          <button type="button" class="btn btn-ghost btn-sm" id="stock-scan-btn" title="Scan Barcode"><i data-lucide="scan-line"></i></button>
        </div>
        <div id="product-dropdown" class="product-dropdown" style="display:none;position:relative"></div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();

    const searchInput = document.getElementById('stock-product-search');
    const dropdown = document.getElementById('product-dropdown');

    searchInput.oninput = EasyStore.Utils.debounce(() => {
      const q = searchInput.value.trim().toLowerCase();
      if (q.length < 1) { dropdown.style.display = 'none'; return; }
      const matches = productsCache.filter(p =>
        (p.name || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q)
      ).slice(0, 10);
      if (matches.length === 0) { dropdown.style.display = 'none'; return; }
      dropdown.style.display = 'block';
      dropdown.innerHTML = `<div style="position:absolute;top:0;left:0;right:0;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md);max-height:200px;overflow-y:auto;z-index:10;box-shadow:0 8px 24px rgba(0,0,0,0.2)">
        ${matches.map(p => `<div class="product-option" data-id="${p.id}" style="padding:0.75rem 1rem;cursor:pointer;border-bottom:1px solid var(--border);transition:background 0.15s">
          <strong>${EasyStore.Utils.escapeHtml(p.name)}</strong>
          <span style="color:var(--text-muted);font-size:0.8rem;margin-left:0.5rem">${p.quantity} ${EasyStore.Utils.escapeHtml(p.unit || 'pcs')} in stock</span>
        </div>`).join('')}
      </div>`;

      dropdown.querySelectorAll('.product-option').forEach(opt => {
        opt.onmouseenter = () => opt.style.background = 'rgba(13,148,136,0.08)';
        opt.onmouseleave = () => opt.style.background = 'transparent';
        opt.onclick = () => {
          const product = productsCache.find(p => p.id === opt.dataset.id);
          if (product) {
            searchInput.value = product.name;
            dropdown.style.display = 'none';
            onSelect(product);
          }
        };
      });
    }, 200);

    searchInput.onblur = () => setTimeout(() => { dropdown.style.display = 'none'; }, 200);

    const scanBtn = document.getElementById('stock-scan-btn');
    if (scanBtn && EasyStore.Scanner) {
      scanBtn.onclick = () => {
        EasyStore.Scanner.open(barcode => {
          searchInput.value = barcode;
          const product = productsCache.find(p => p.barcode === barcode);
          if (product) {
            searchInput.value = product.name;
            onSelect(product);
          } else {
            EasyStore.Utils.showToast('Product not found for this barcode', 'warning');
          }
        });
      };
    }
  }

  // ===== STOCK IN =====
  function renderStockIn() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="animate-fade-in-up">
        <div class="page-header">
          <h2>Receive Stock</h2>
        </div>
        <div class="card" style="max-width:600px">
          <div id="stock-in-product-selector"></div>
          <div id="stock-in-details" style="display:none">
            <div id="stock-in-current-info"></div>
            <div class="form-row">
              <div class="form-group">
                <label>Quantity to Add *</label>
                <input type="number" id="si-qty" min="0.01" step="0.01" placeholder="Enter quantity" required />
              </div>
              <div class="form-group">
                <label>Purchase Price (₹)</label>
                <input type="number" id="si-price" min="0" step="0.01" placeholder="Price per unit" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Supplier</label>
                <select id="si-supplier">
                  <option value="">Select supplier (optional)</option>
                </select>
              </div>
              <div class="form-group">
                <label>Invoice Number</label>
                <input type="text" id="si-invoice" placeholder="Optional" />
              </div>
            </div>
            <div class="form-group">
              <label>Notes</label>
              <textarea id="si-notes" placeholder="Optional notes..." rows="2"></textarea>
            </div>
            <div id="stock-in-preview" class="stock-preview" style="display:none"></div>
            <button type="button" class="btn btn-primary btn-full" id="si-submit">
              <i data-lucide="arrow-down-to-line"></i> Receive Stock
            </button>
          </div>
        </div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();

    let selectedProduct = null;

    loadProducts().then(() => loadSuppliers()).then(() => {
      renderProductSelector('stock-in-product-selector', (product) => {
        selectedProduct = product;
        showStockInDetails(product);
      });

      const supplierSelect = document.getElementById('si-supplier');
      if (supplierSelect) {
        suppliersCache.forEach(s => {
          supplierSelect.innerHTML += `<option value="${s.id}" data-name="${EasyStore.Utils.escapeHtml(s.name)}">${EasyStore.Utils.escapeHtml(s.name)}</option>`;
        });
      }
    });

    function showStockInDetails(product) {
      const Utils = EasyStore.Utils;
      const details = document.getElementById('stock-in-details');
      details.style.display = 'block';

      document.getElementById('stock-in-current-info').innerHTML = `
        <div class="card" style="padding:1rem;margin-bottom:1rem;background:rgba(13,148,136,0.05);border-color:rgba(13,148,136,0.2)">
          <strong>${Utils.escapeHtml(product.name)}</strong>
          <div style="color:var(--text-muted);font-size:0.85rem">Current Stock: <strong>${product.quantity} ${Utils.escapeHtml(product.unit || 'pcs')}</strong> | Buy: ${Utils.formatCurrency(product.purchasePrice)}</div>
        </div>
      `;
      document.getElementById('si-price').value = product.purchasePrice || '';

      const qtyInput = document.getElementById('si-qty');
      const preview = document.getElementById('stock-in-preview');
      qtyInput.oninput = () => {
        const addQty = parseFloat(qtyInput.value) || 0;
        if (addQty > 0) {
          preview.style.display = 'flex';
          preview.innerHTML = `
            <div class="stock-block"><div class="stock-label">Current</div><div class="stock-val">${product.quantity}</div></div>
            <div class="stock-arrow">+</div>
            <div class="stock-block"><div class="stock-label">New Stock</div><div class="stock-val" style="color:var(--success)">${addQty}</div></div>
            <div class="stock-arrow">=</div>
            <div class="stock-block"><div class="stock-label">Updated</div><div class="stock-val" style="color:var(--primary)">${product.quantity + addQty}</div></div>
            <div style="font-size:0.75rem;color:var(--text-muted)">${Utils.escapeHtml(product.unit || 'pcs')}</div>
          `;
        } else { preview.style.display = 'none'; }
      };
      qtyInput.focus();
    }

    document.getElementById('si-submit').onclick = async () => {
      if (!selectedProduct) { EasyStore.Utils.showToast('Please select a product', 'warning'); return; }
      const qty = parseFloat(document.getElementById('si-qty').value);
      if (!qty || qty <= 0) { EasyStore.Utils.showToast('Enter a valid quantity', 'warning'); return; }

      const submitBtn = document.getElementById('si-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Processing...';

      try {
        const Utils = EasyStore.Utils;
        const uid = Utils.getUid();
        const db = firebase.firestore();
        const batch = db.batch();

        const supplierSelect = document.getElementById('si-supplier');
        const selectedOpt = supplierSelect.options[supplierSelect.selectedIndex];

        const txRef = db.collection('users').doc(uid).collection('transactions').doc();
        batch.set(txRef, {
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          type: 'IN',
          quantity: qty,
          price: parseFloat(document.getElementById('si-price').value) || selectedProduct.purchasePrice,
          supplierId: supplierSelect.value || '',
          supplierName: selectedOpt && selectedOpt.dataset.name ? selectedOpt.dataset.name : '',
          invoiceNumber: document.getElementById('si-invoice').value.trim(),
          notes: document.getElementById('si-notes').value.trim(),
          date: firebase.firestore.FieldValue.serverTimestamp()
        });

        const prodRef = db.collection('users').doc(uid).collection('products').doc(selectedProduct.id);
        batch.update(prodRef, {
          quantity: firebase.firestore.FieldValue.increment(qty),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        const priceVal = parseFloat(document.getElementById('si-price').value);
        if (priceVal && priceVal !== selectedProduct.purchasePrice) {
          batch.update(prodRef, { purchasePrice: priceVal });
        }

        await batch.commit();

        if (EasyStore.Activity) {
          EasyStore.Activity.logActivity('STOCK_IN', `Received ${qty} ${selectedProduct.unit || 'pcs'} of "${selectedProduct.name}"`, selectedProduct.id, selectedProduct.name, qty);
        }

        Utils.showToast(`Stock received: +${qty} ${selectedProduct.unit || 'pcs'} of ${selectedProduct.name}`, 'success');
        renderStockIn();
      } catch (err) {
        console.error('Stock in error:', err);
        EasyStore.Utils.showToast('Failed to process stock in', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Receive Stock';
      }
    };
  }

  // ===== STOCK OUT =====
  function renderStockOut() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="animate-fade-in-up">
        <div class="page-header">
          <h2>Record Sale</h2>
        </div>
        <div class="card" style="max-width:600px">
          <div id="stock-out-product-selector"></div>
          <div id="stock-out-details" style="display:none">
            <div id="stock-out-current-info"></div>
            <div class="form-group">
              <label>Quantity Sold *</label>
              <input type="number" id="so-qty" min="0.01" step="0.01" placeholder="Enter quantity sold" required />
              <small id="so-max-hint" style="color:var(--text-muted)"></small>
            </div>
            <div class="form-group">
              <label>Notes</label>
              <textarea id="so-notes" placeholder="Optional notes..." rows="2"></textarea>
            </div>
            <div id="stock-out-preview" class="stock-preview" style="display:none"></div>
            <button type="button" class="btn btn-primary btn-full" id="so-submit">
              <i data-lucide="arrow-up-from-line"></i> Record Sale
            </button>
          </div>
        </div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();

    let selectedProduct = null;

    loadProducts().then(() => {
      renderProductSelector('stock-out-product-selector', (product) => {
        selectedProduct = product;
        showStockOutDetails(product);
      });
    });

    function showStockOutDetails(product) {
      const Utils = EasyStore.Utils;
      const details = document.getElementById('stock-out-details');
      details.style.display = 'block';

      document.getElementById('stock-out-current-info').innerHTML = `
        <div class="card" style="padding:1rem;margin-bottom:1rem;background:rgba(245,158,11,0.05);border-color:rgba(245,158,11,0.2)">
          <strong>${Utils.escapeHtml(product.name)}</strong>
          <div style="color:var(--text-muted);font-size:0.85rem">Current Stock: <strong>${product.quantity} ${Utils.escapeHtml(product.unit || 'pcs')}</strong> | Sell: ${Utils.formatCurrency(product.sellingPrice)}</div>
        </div>
      `;

      const maxHint = document.getElementById('so-max-hint');
      maxHint.textContent = `Max available: ${product.quantity} ${product.unit || 'pcs'}`;

      const qtyInput = document.getElementById('so-qty');
      qtyInput.max = product.quantity;
      const preview = document.getElementById('stock-out-preview');

      qtyInput.oninput = () => {
        const soldQty = parseFloat(qtyInput.value) || 0;
        if (soldQty > 0) {
          const remaining = product.quantity - soldQty;
          preview.style.display = 'flex';
          preview.innerHTML = `
            <div class="stock-block"><div class="stock-label">Current</div><div class="stock-val">${product.quantity}</div></div>
            <div class="stock-arrow">−</div>
            <div class="stock-block"><div class="stock-label">Sold</div><div class="stock-val" style="color:var(--warning)">${soldQty}</div></div>
            <div class="stock-arrow">=</div>
            <div class="stock-block"><div class="stock-label">Remaining</div><div class="stock-val" style="color:${remaining < 0 ? 'var(--danger)' : 'var(--primary)'}">${remaining}</div></div>
            <div style="font-size:0.75rem;color:var(--text-muted)">${Utils.escapeHtml(product.unit || 'pcs')}</div>
          `;
          if (soldQty > product.quantity) {
            qtyInput.style.borderColor = 'var(--danger)';
          } else {
            qtyInput.style.borderColor = '';
          }
        } else { preview.style.display = 'none'; }
      };
      qtyInput.focus();
    }

    document.getElementById('so-submit').onclick = async () => {
      if (!selectedProduct) { EasyStore.Utils.showToast('Please select a product', 'warning'); return; }
      const qty = parseFloat(document.getElementById('so-qty').value);
      if (!qty || qty <= 0) { EasyStore.Utils.showToast('Enter a valid quantity', 'warning'); return; }
      if (qty > selectedProduct.quantity) { EasyStore.Utils.showToast(`Cannot sell more than available stock (${selectedProduct.quantity} ${selectedProduct.unit || 'pcs'})`, 'error'); return; }

      const submitBtn = document.getElementById('so-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Processing...';

      try {
        const Utils = EasyStore.Utils;
        const uid = Utils.getUid();
        const db = firebase.firestore();
        const batch = db.batch();

        const txRef = db.collection('users').doc(uid).collection('transactions').doc();
        batch.set(txRef, {
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          type: 'OUT',
          quantity: qty,
          price: selectedProduct.sellingPrice,
          date: firebase.firestore.FieldValue.serverTimestamp(),
          notes: document.getElementById('so-notes').value.trim()
        });

        const prodRef = db.collection('users').doc(uid).collection('products').doc(selectedProduct.id);
        batch.update(prodRef, {
          quantity: firebase.firestore.FieldValue.increment(-qty),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        await batch.commit();

        if (EasyStore.Activity) {
          EasyStore.Activity.logActivity('STOCK_OUT', `Sold ${qty} ${selectedProduct.unit || 'pcs'} of "${selectedProduct.name}"`, selectedProduct.id, selectedProduct.name, qty);
        }

        Utils.showToast(`Sale recorded: -${qty} ${selectedProduct.unit || 'pcs'} of ${selectedProduct.name}`, 'success');
        renderStockOut();
      } catch (err) {
        console.error('Stock out error:', err);
        EasyStore.Utils.showToast('Failed to process sale', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Record Sale';
      }
    };
  }

  return { renderStockIn, renderStockOut };
})();
