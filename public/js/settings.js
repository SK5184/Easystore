// ===== EasyStore EV — Settings Module =====
window.EasyStore = window.EasyStore || {};

EasyStore.Settings = (function () {
  'use strict';

  function render() {
    const Utils = EasyStore.Utils;
    const profile = EasyStore.Auth ? EasyStore.Auth.getUserProfile() : {};
    const user = firebase.auth().currentUser;
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';

    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="animate-fade-in-up" style="max-width:700px">
        <div class="page-header">
          <h2>Settings</h2>
        </div>

        <!-- Shop Info -->
        <div class="settings-section">
          <h3><i data-lucide="store" style="width:18px;height:18px;margin-right:0.5rem"></i> Shop Information</h3>
          <div class="form-group">
            <label>Shop Name</label>
            <input type="text" id="set-shop-name" value="${Utils.escapeHtml(profile.shopName || '')}" placeholder="Your shop name" />
          </div>
          <div class="form-group">
            <label>Owner Name</label>
            <input type="text" id="set-owner-name" value="${Utils.escapeHtml(profile.ownerName || '')}" placeholder="Owner name" />
          </div>
          <button class="btn btn-primary btn-sm" id="save-shop-info"><i data-lucide="save"></i> Save</button>
        </div>

        <!-- Preferences -->
        <div class="settings-section">
          <h3><i data-lucide="palette" style="width:18px;height:18px;margin-right:0.5rem"></i> Preferences</h3>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem">
            <div>
              <div style="font-weight:500">Dark Mode</div>
              <div style="font-size:0.8rem;color:var(--text-muted)">Toggle between dark and light theme</div>
            </div>
            <div class="toggle-switch" id="theme-toggle-setting">
              <div class="toggle-track ${currentTheme === 'dark' ? 'active' : ''}">
                <div class="toggle-thumb"></div>
              </div>
            </div>
          </div>
          <div class="form-group">
            <label>Default Low Stock Threshold</label>
            <input type="number" id="set-threshold" min="1" value="${profile.defaultLowStockThreshold || 10}" />
            <small style="color:var(--text-muted)">Products below this quantity will trigger low stock alerts</small>
          </div>
          <button class="btn btn-primary btn-sm" id="save-preferences"><i data-lucide="save"></i> Save Preferences</button>
        </div>

        <!-- Data Management -->
        <div class="settings-section">
          <h3><i data-lucide="database" style="width:18px;height:18px;margin-right:0.5rem"></i> Data Management</h3>
          <div style="display:flex;flex-wrap:wrap;gap:0.75rem">
            <button class="btn btn-secondary btn-sm" id="export-all-data"><i data-lucide="download"></i> Export All Data</button>
            <button class="btn btn-secondary btn-sm" id="import-products-btn"><i data-lucide="upload"></i> Import Products (CSV)</button>
            <button class="btn btn-secondary btn-sm" id="manage-categories-btn"><i data-lucide="tag"></i> Manage Categories</button>
          </div>
        </div>

        <!-- Account -->
        <div class="settings-section">
          <h3><i data-lucide="user" style="width:18px;height:18px;margin-right:0.5rem"></i> Account</h3>
          <div class="form-group">
            <label>Email</label>
            <input type="email" value="${Utils.escapeHtml(user?.email || '')}" disabled style="opacity:0.7" />
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.75rem">
            <button class="btn btn-secondary btn-sm" id="change-password-btn"><i data-lucide="key"></i> Change Password</button>
            <button class="btn btn-danger btn-sm" id="logout-settings-btn"><i data-lucide="log-out"></i> Logout</button>
          </div>
        </div>

        <!-- About -->
        <div class="settings-section">
          <h3><i data-lucide="info" style="width:18px;height:18px;margin-right:0.5rem"></i> About</h3>
          <div style="color:var(--text-muted);font-size:0.85rem">
            <p><strong>EasyStore EV</strong> v1.0.0</p>
            <p>Inventory management for small retail shops.</p>
            <p>Built with Firebase • All data synced securely to cloud</p>
          </div>
        </div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    attachEvents();
  }

  function attachEvents() {
    const Utils = EasyStore.Utils;

    // Save shop info
    document.getElementById('save-shop-info').onclick = async () => {
      const shopName = document.getElementById('set-shop-name').value.trim();
      const ownerName = document.getElementById('set-owner-name').value.trim();
      if (!shopName) { Utils.showToast('Shop name is required', 'warning'); return; }
      try {
        const uid = Utils.getUid();
        await firebase.firestore().collection('users').doc(uid).update({ shopName, ownerName });
        document.getElementById('shop-name').textContent = shopName;
        document.getElementById('user-name').textContent = ownerName;
        if (EasyStore.Auth && EasyStore.Auth.getUserProfile()) {
          EasyStore.Auth.getUserProfile().shopName = shopName;
          EasyStore.Auth.getUserProfile().ownerName = ownerName;
        }
        Utils.showToast('Shop info updated', 'success');
      } catch (err) {
        console.error('Save shop info error:', err);
        Utils.showToast('Failed to save', 'error');
      }
    };

    // Theme toggle
    document.getElementById('theme-toggle-setting').onclick = () => {
      if (EasyStore.App) EasyStore.App.toggleTheme();
      const track = document.querySelector('#theme-toggle-setting .toggle-track');
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (track) { track.classList.toggle('active', isDark); }
    };

    // Save preferences
    document.getElementById('save-preferences').onclick = async () => {
      const threshold = parseInt(document.getElementById('set-threshold').value) || 10;
      try {
        const uid = Utils.getUid();
        await firebase.firestore().collection('users').doc(uid).update({ defaultLowStockThreshold: threshold });
        Utils.showToast('Preferences saved', 'success');
      } catch (err) {
        console.error('Save preferences error:', err);
        Utils.showToast('Failed to save', 'error');
      }
    };

    // Export all data
    document.getElementById('export-all-data').onclick = async () => {
      try {
        Utils.showToast('Preparing export...', 'info');
        const uid = Utils.getUid();
        const db = firebase.firestore();

        const productsSnap = await db.collection('users').doc(uid).collection('products').get();
        const products = [];
        productsSnap.forEach(doc => {
          const d = doc.data();
          products.push([d.name, d.barcode || '', d.category || '', d.purchasePrice, d.sellingPrice, d.quantity, d.unit || '', d.lowStockThreshold || 10]);
        });

        const txSnap = await db.collection('users').doc(uid).collection('transactions').orderBy('date', 'desc').get();
        const txs = [];
        txSnap.forEach(doc => {
          const d = doc.data();
          const date = d.date?.toDate?.() || new Date();
          txs.push([date.toISOString(), d.productName || '', d.type, d.quantity, d.price, d.supplierName || '', d.invoiceNumber || '']);
        });

        if (EasyStore.Export) {
          // Products sheet
          if (typeof XLSX !== 'undefined') {
            const wb = XLSX.utils.book_new();
            const ws1 = XLSX.utils.aoa_to_sheet([['Name', 'Barcode', 'Category', 'Purchase Price', 'Selling Price', 'Quantity', 'Unit', 'Low Stock Threshold'], ...products]);
            XLSX.utils.book_append_sheet(wb, ws1, 'Products');
            const ws2 = XLSX.utils.aoa_to_sheet([['Date', 'Product', 'Type', 'Quantity', 'Price', 'Supplier', 'Invoice'], ...txs]);
            XLSX.utils.book_append_sheet(wb, ws2, 'Transactions');
            XLSX.writeFile(wb, 'easystore_full_export.xlsx');
            Utils.showToast('Data exported successfully', 'success');
          }
        } else {
          Utils.showToast('Export module not available', 'warning');
        }
      } catch (err) {
        console.error('Export error:', err);
        Utils.showToast('Export failed', 'error');
      }
    };

    // Import products
    document.getElementById('import-products-btn').onclick = () => {
      if (EasyStore.Import) EasyStore.Import.showImportModal();
      else Utils.showToast('Import module not available', 'warning');
    };

    // Manage categories
    document.getElementById('manage-categories-btn').onclick = () => {
      if (EasyStore.Categories) EasyStore.Categories.showCategoryManager();
      else Utils.showToast('Categories module not available', 'warning');
    };

    // Change password
    document.getElementById('change-password-btn').onclick = async () => {
      const user = firebase.auth().currentUser;
      if (user && user.email) {
        try {
          await firebase.auth().sendPasswordResetEmail(user.email);
          Utils.showToast('Password reset email sent to ' + user.email, 'success');
        } catch (err) {
          console.error('Password reset error:', err);
          Utils.showToast('Failed to send reset email', 'error');
        }
      }
    };

    // Logout
    document.getElementById('logout-settings-btn').onclick = () => {
      firebase.auth().signOut();
    };
  }

  return { render };
})();
