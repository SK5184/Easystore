// ===== EasyStore EV — Dashboard Module =====
window.EasyStore = window.EasyStore || {};

EasyStore.Dashboard = (function () {
  'use strict';

  function render() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="animate-fade-in-up">
        <div class="page-header">
          <h2>Dashboard</h2>
          <div class="header-actions">
            <button class="btn btn-primary btn-sm" id="dash-add-product"><i data-lucide="plus"></i> Add Product</button>
          </div>
        </div>

        <!-- Stats Grid -->
        <div class="stats-grid" id="stats-grid">
          ${renderStatSkeleton(6)}
        </div>

        <!-- Quick Actions -->
        <div class="quick-actions" id="quick-actions">
          <button class="quick-action-btn" data-action="add-product">
            <div class="qa-icon stat-icon teal"><i data-lucide="plus-circle"></i></div>
            Add Product
          </button>
          <button class="quick-action-btn" data-action="stock-in">
            <div class="qa-icon stat-icon green"><i data-lucide="arrow-down-to-line"></i></div>
            Stock In
          </button>
          <button class="quick-action-btn" data-action="stock-out">
            <div class="qa-icon stat-icon orange"><i data-lucide="arrow-up-from-line"></i></div>
            Stock Out
          </button>
          <button class="quick-action-btn" data-action="scan">
            <div class="qa-icon stat-icon blue"><i data-lucide="scan-line"></i></div>
            Scan Barcode
          </button>
        </div>

        <!-- Low Stock Alerts -->
        <div class="section-title">
          <h3><i data-lucide="alert-triangle" style="width:18px;height:18px;color:var(--danger);margin-right:0.375rem"></i> Low Stock Alerts</h3>
        </div>
        <div class="alert-list" id="low-stock-list">
          <div class="skeleton skeleton-card"></div>
        </div>

        <!-- Expiring Soon -->
        <div class="section-title">
          <h3><i data-lucide="clock" style="width:18px;height:18px;color:var(--warning);margin-right:0.375rem"></i> Expiring Soon</h3>
        </div>
        <div class="alert-list" id="expiring-list">
          <div class="skeleton skeleton-card"></div>
        </div>

        <!-- Recent Activity -->
        <div class="section-title">
          <h3><i data-lucide="history" style="width:18px;height:18px;color:var(--primary);margin-right:0.375rem"></i> Recent Activity</h3>
          <button class="btn btn-ghost btn-sm" id="dash-view-activity">View All</button>
        </div>
        <div class="card" id="recent-activity">
          <div class="skeleton skeleton-text"></div>
          <div class="skeleton skeleton-text short"></div>
        </div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    attachEvents();
    loadDashboardData();
  }

  function renderStatSkeleton(count) {
    return Array(count).fill('<div class="stat-card"><div class="skeleton" style="width:48px;height:48px;border-radius:var(--radius-md)"></div><div class="stat-info"><div class="skeleton skeleton-text short"></div><div class="skeleton skeleton-text" style="height:1.75rem;width:60%"></div></div></div>').join('');
  }

  function attachEvents() {
    const addBtn = document.getElementById('dash-add-product');
    if (addBtn) addBtn.onclick = () => {
      if (EasyStore.Products) EasyStore.Products.showAddProductModal();
    };

    document.querySelectorAll('.quick-action-btn').forEach(btn => {
      btn.onclick = () => {
        const action = btn.dataset.action;
        if (action === 'add-product' && EasyStore.Products) EasyStore.Products.showAddProductModal();
        else if (action === 'stock-in' && EasyStore.App) EasyStore.App.navigateTo('stock-in');
        else if (action === 'stock-out' && EasyStore.App) EasyStore.App.navigateTo('stock-out');
        else if (action === 'scan' && EasyStore.Scanner) EasyStore.Scanner.open();
      };
    });

    const viewActivity = document.getElementById('dash-view-activity');
    if (viewActivity) viewActivity.onclick = () => EasyStore.App.navigateTo('activity');
  }

  async function loadDashboardData() {
    const Utils = EasyStore.Utils;
    const uid = Utils.getUid();
    if (!uid) return;

    try {
      const db = firebase.firestore();
      const userRef = db.collection('users').doc(uid);

      // Load products
      const productsSnap = await userRef.collection('products').get();
      const products = [];
      productsSnap.forEach(doc => products.push({ id: doc.id, ...doc.data() }));

      // Load today's transactions
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const txSnap = await userRef.collection('transactions')
        .where('date', '>=', firebase.firestore.Timestamp.fromDate(today))
        .get();
      const todayTx = [];
      txSnap.forEach(doc => todayTx.push({ id: doc.id, ...doc.data() }));

      // Calculate stats
      const totalProducts = products.length;
      let stockValue = 0;
      let lowStockCount = 0;
      let expiringCount = 0;
      const lowStockItems = [];
      const expiringItems = [];

      products.forEach(p => {
        stockValue += (p.quantity || 0) * (p.purchasePrice || 0);
        if (Utils.isLowStock(p)) {
          lowStockCount++;
          lowStockItems.push(p);
        }
        if (Utils.isExpiringSoon(p)) {
          expiringCount++;
          expiringItems.push(p);
        }
      });

      // Calculate monthly profit
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      const monthTxSnap = await userRef.collection('transactions')
        .where('date', '>=', firebase.firestore.Timestamp.fromDate(monthStart))
        .where('type', '==', 'OUT')
        .get();
      let monthlyProfit = 0;
      monthTxSnap.forEach(doc => {
        const tx = doc.data();
        const product = products.find(p => p.id === tx.productId);
        if (product) {
          monthlyProfit += (product.sellingPrice - product.purchasePrice) * tx.quantity;
        }
      });

      // Render stats
      const statsGrid = document.getElementById('stats-grid');
      if (statsGrid) {
        statsGrid.innerHTML = `
          <div class="stat-card animate-fade-in-up">
            <div class="stat-icon teal"><i data-lucide="package"></i></div>
            <div class="stat-info"><div class="stat-label">Total Products</div><div class="stat-value">${totalProducts}</div></div>
          </div>
          <div class="stat-card animate-fade-in-up" style="animation-delay:50ms">
            <div class="stat-icon amber"><i data-lucide="indian-rupee"></i></div>
            <div class="stat-info"><div class="stat-label">Stock Value</div><div class="stat-value">${Utils.formatCurrency(stockValue)}</div></div>
          </div>
          <div class="stat-card animate-fade-in-up" style="animation-delay:100ms">
            <div class="stat-icon red"><i data-lucide="alert-triangle"></i></div>
            <div class="stat-info"><div class="stat-label">Low Stock</div><div class="stat-value">${lowStockCount}</div></div>
          </div>
          <div class="stat-card animate-fade-in-up" style="animation-delay:150ms">
            <div class="stat-icon orange"><i data-lucide="clock"></i></div>
            <div class="stat-info"><div class="stat-label">Expiring Soon</div><div class="stat-value">${expiringCount}</div></div>
          </div>
          <div class="stat-card animate-fade-in-up" style="animation-delay:200ms">
            <div class="stat-icon blue"><i data-lucide="arrow-down-up"></i></div>
            <div class="stat-info"><div class="stat-label">Today's Transactions</div><div class="stat-value">${todayTx.length}</div></div>
          </div>
          <div class="stat-card animate-fade-in-up" style="animation-delay:250ms">
            <div class="stat-icon green"><i data-lucide="trending-up"></i></div>
            <div class="stat-info"><div class="stat-label">Monthly Profit</div><div class="stat-value">${Utils.formatCurrency(monthlyProfit)}</div></div>
          </div>
        `;
      }

      // Render low stock alerts
      const lowStockList = document.getElementById('low-stock-list');
      if (lowStockList) {
        if (lowStockItems.length === 0) {
          lowStockList.innerHTML = '<div class="empty-state" style="padding:1.5rem"><i data-lucide="check-circle"></i><p>All products are well stocked!</p></div>';
        } else {
          lowStockList.innerHTML = lowStockItems.slice(0, 8).map(p => `
            <div class="alert-item danger">
              <span class="alert-name">${Utils.escapeHtml(p.name)}</span>
              <span class="badge badge-danger">${p.quantity} ${Utils.escapeHtml(p.unit || 'pcs')}</span>
            </div>
          `).join('');
        }
      }

      // Render expiring items
      const expiringList = document.getElementById('expiring-list');
      if (expiringList) {
        if (expiringItems.length === 0) {
          expiringList.innerHTML = '<div class="empty-state" style="padding:1.5rem"><i data-lucide="check-circle"></i><p>No items expiring soon.</p></div>';
        } else {
          expiringList.innerHTML = expiringItems.slice(0, 8).map(p => {
            const expDate = Utils.parseFirestoreDate(p.expiryDate);
            const daysLeft = expDate ? Math.ceil((expDate - new Date()) / 86400000) : 0;
            const badgeClass = daysLeft <= 7 ? 'badge-danger' : 'badge-warning';
            return `
              <div class="alert-item warning">
                <span class="alert-name">${Utils.escapeHtml(p.name)}</span>
                <span class="badge ${badgeClass}">${daysLeft <= 0 ? 'Expired' : daysLeft + ' days left'}</span>
              </div>
            `;
          }).join('');
        }
      }

      // Load recent activity
      const activitySnap = await userRef.collection('activityLog')
        .orderBy('timestamp', 'desc')
        .limit(10)
        .get();
      const recentActivity = document.getElementById('recent-activity');
      if (recentActivity) {
        if (activitySnap.empty) {
          recentActivity.innerHTML = '<div class="empty-state" style="padding:1.5rem"><i data-lucide="history"></i><p>No activity yet. Start by adding a product!</p></div>';
        } else {
          let html = '';
          activitySnap.forEach(doc => {
            const a = doc.data();
            const iconMap = {
              'PRODUCT_ADDED': { icon: 'plus-circle', color: 'green' },
              'STOCK_IN': { icon: 'arrow-down-to-line', color: 'blue' },
              'STOCK_OUT': { icon: 'arrow-up-from-line', color: 'orange' },
              'PRODUCT_EDITED': { icon: 'edit', color: 'amber' },
              'PRODUCT_DELETED': { icon: 'trash-2', color: 'red' }
            };
            const m = iconMap[a.action] || { icon: 'activity', color: 'teal' };
            html += `
              <div class="activity-item">
                <div class="activity-icon stat-icon ${m.color}"><i data-lucide="${m.icon}"></i></div>
                <div class="activity-content">
                  <div class="activity-text">${Utils.escapeHtml(a.details || a.action)}</div>
                  <div class="activity-time">${Utils.formatRelativeTime(Utils.parseFirestoreDate(a.timestamp))}</div>
                </div>
              </div>
            `;
          });
          recentActivity.innerHTML = html;
        }
      }

      if (typeof lucide !== 'undefined') lucide.createIcons();

    } catch (err) {
      console.error('Dashboard load error:', err);
      EasyStore.Utils.showToast('Failed to load dashboard data', 'error');
    }
  }

  return { render };
})();
