// ===== EasyStore EV — Reports Module =====
window.EasyStore = window.EasyStore || {};

EasyStore.Reports = (function () {
  'use strict';

  let currentTab = 'daily';
  let chartInstance = null;
  let dateFrom = null;
  let dateTo = null;

  function render() {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    if (!dateFrom) dateFrom = todayStr;
    if (!dateTo) dateTo = todayStr;

    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="animate-fade-in-up">
        <div class="page-header">
          <h2>Reports</h2>
          <div class="header-actions">
            <button class="btn btn-secondary btn-sm" id="rpt-export-excel"><i data-lucide="file-spreadsheet"></i> Excel</button>
            <button class="btn btn-secondary btn-sm" id="rpt-export-pdf"><i data-lucide="file-text"></i> PDF</button>
            <button class="btn btn-ghost btn-sm" id="rpt-print"><i data-lucide="printer"></i></button>
          </div>
        </div>

        <div class="date-range">
          <button class="btn btn-sm btn-ghost date-quick" data-range="today">Today</button>
          <button class="btn btn-sm btn-ghost date-quick" data-range="week">This Week</button>
          <button class="btn btn-sm btn-ghost date-quick" data-range="month">This Month</button>
          <button class="btn btn-sm btn-ghost date-quick" data-range="last-month">Last Month</button>
          <input type="date" id="rpt-from" value="${dateFrom}" />
          <span style="color:var(--text-muted)">to</span>
          <input type="date" id="rpt-to" value="${dateTo}" />
        </div>

        <div class="tabs">
          <button class="tab-btn ${currentTab === 'daily' ? 'active' : ''}" data-tab="daily">Daily</button>
          <button class="tab-btn ${currentTab === 'monthly' ? 'active' : ''}" data-tab="monthly">Monthly</button>
          <button class="tab-btn ${currentTab === 'inventory' ? 'active' : ''}" data-tab="inventory">Inventory Value</button>
          <button class="tab-btn ${currentTab === 'fast-moving' ? 'active' : ''}" data-tab="fast-moving">Fast Moving</button>
          <button class="tab-btn ${currentTab === 'pnl' ? 'active' : ''}" data-tab="pnl">Profit & Loss</button>
        </div>

        <div id="rpt-chart-container" style="margin-bottom:1.5rem;max-height:350px">
          <canvas id="rpt-chart"></canvas>
        </div>

        <div id="rpt-summary" style="margin-bottom:1rem"></div>
        <div id="rpt-table"></div>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    attachEvents();
    loadReport();
  }

  function attachEvents() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.onclick = () => {
        currentTab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        loadReport();
      };
    });

    document.querySelectorAll('.date-quick').forEach(btn => {
      btn.onclick = () => {
        const today = new Date();
        const range = btn.dataset.range;
        if (range === 'today') {
          dateFrom = dateTo = today.toISOString().split('T')[0];
        } else if (range === 'week') {
          const weekStart = new Date(today);
          weekStart.setDate(today.getDate() - today.getDay());
          dateFrom = weekStart.toISOString().split('T')[0];
          dateTo = today.toISOString().split('T')[0];
        } else if (range === 'month') {
          dateFrom = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
          dateTo = today.toISOString().split('T')[0];
        } else if (range === 'last-month') {
          dateFrom = new Date(today.getFullYear(), today.getMonth() - 1, 1).toISOString().split('T')[0];
          dateTo = new Date(today.getFullYear(), today.getMonth(), 0).toISOString().split('T')[0];
        }
        document.getElementById('rpt-from').value = dateFrom;
        document.getElementById('rpt-to').value = dateTo;
        loadReport();
      };
    });

    document.getElementById('rpt-from').onchange = e => { dateFrom = e.target.value; loadReport(); };
    document.getElementById('rpt-to').onchange = e => { dateTo = e.target.value; loadReport(); };

    document.getElementById('rpt-export-excel').onclick = () => exportCurrent('excel');
    document.getElementById('rpt-export-pdf').onclick = () => exportCurrent('pdf');
    document.getElementById('rpt-print').onclick = () => { if (EasyStore.Export) EasyStore.Export.printPage(); else window.print(); };
  }

  async function loadReport() {
    try {
      switch (currentTab) {
        case 'daily': await renderDailyReport(); break;
        case 'monthly': await renderMonthlyReport(); break;
        case 'inventory': await renderInventoryValue(); break;
        case 'fast-moving': await renderFastMoving(); break;
        case 'pnl': await renderProfitLoss(); break;
      }
    } catch (err) {
      console.error('Report load error:', err);
      EasyStore.Utils.showToast('Failed to load report', 'error');
    }
  }

  function destroyChart() {
    if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
  }

  function getChartColors() {
    return {
      primary: '#0D9488', primaryLight: '#14B8A6', accent: '#F59E0B',
      danger: '#EF4444', success: '#22C55E', blue: '#3B82F6',
      purple: '#8B5CF6', pink: '#EC4899', grid: 'rgba(148,163,184,0.1)',
      text: '#94A3B8'
    };
  }

  async function getTransactions(from, to) {
    const uid = EasyStore.Utils.getUid();
    const db = firebase.firestore();
    const fromDate = new Date(from); fromDate.setHours(0, 0, 0, 0);
    const toDate = new Date(to); toDate.setHours(23, 59, 59, 999);
    const snap = await db.collection('users').doc(uid).collection('transactions')
      .where('date', '>=', firebase.firestore.Timestamp.fromDate(fromDate))
      .where('date', '<=', firebase.firestore.Timestamp.fromDate(toDate))
      .orderBy('date', 'desc').get();
    const txs = [];
    snap.forEach(doc => txs.push({ id: doc.id, ...doc.data() }));
    return txs;
  }

  async function getAllProducts() {
    const uid = EasyStore.Utils.getUid();
    const snap = await firebase.firestore().collection('users').doc(uid).collection('products').get();
    const products = [];
    snap.forEach(doc => products.push({ id: doc.id, ...doc.data() }));
    return products;
  }

  // ===== DAILY REPORT =====
  async function renderDailyReport() {
    const Utils = EasyStore.Utils;
    const txs = await getTransactions(dateFrom, dateTo);
    const inTxs = txs.filter(t => t.type === 'IN');
    const outTxs = txs.filter(t => t.type === 'OUT');

    document.getElementById('rpt-summary').innerHTML = `
      <div class="stats-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat-card"><div class="stat-icon blue"><i data-lucide="arrow-down-to-line"></i></div><div class="stat-info"><div class="stat-label">Stock In</div><div class="stat-value">${inTxs.length}</div></div></div>
        <div class="stat-card"><div class="stat-icon orange"><i data-lucide="arrow-up-from-line"></i></div><div class="stat-info"><div class="stat-label">Stock Out</div><div class="stat-value">${outTxs.length}</div></div></div>
        <div class="stat-card"><div class="stat-icon teal"><i data-lucide="arrow-down-up"></i></div><div class="stat-info"><div class="stat-label">Total</div><div class="stat-value">${txs.length}</div></div></div>
      </div>
    `;

    document.getElementById('rpt-table').innerHTML = txs.length === 0
      ? '<div class="empty-state"><i data-lucide="file-x"></i><h3>No transactions</h3><p>No transactions found for the selected period.</p></div>'
      : `<div class="table-container"><table><thead><tr><th>Time</th><th>Product</th><th>Type</th><th>Qty</th><th>Price</th></tr></thead><tbody>${txs.map(t => {
          const d = Utils.parseFirestoreDate(t.date);
          const typeClass = t.type === 'IN' ? 'badge-success' : 'badge-warning';
          return `<tr><td>${d ? Utils.formatDateTime(d) : '—'}</td><td>${Utils.escapeHtml(t.productName || '—')}</td><td><span class="badge ${typeClass}">${t.type}</span></td><td>${t.quantity}</td><td>${Utils.formatCurrency(t.price)}</td></tr>`;
        }).join('')}</tbody></table></div>`;

    // Chart: group by hour
    destroyChart();
    const c = getChartColors();
    const hourCounts = Array(24).fill(0);
    txs.forEach(t => {
      const d = Utils.parseFirestoreDate(t.date);
      if (d) hourCounts[d.getHours()]++;
    });
    const ctx = document.getElementById('rpt-chart');
    if (ctx && typeof Chart !== 'undefined') {
      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: Array.from({ length: 24 }, (_, i) => `${i}:00`),
          datasets: [{ label: 'Transactions', data: hourCounts, backgroundColor: c.primary, borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { color: c.text }, grid: { color: c.grid } }, x: { ticks: { color: c.text }, grid: { display: false } } } }
      });
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ===== MONTHLY REPORT =====
  async function renderMonthlyReport() {
    const Utils = EasyStore.Utils;
    const txs = await getTransactions(dateFrom, dateTo);
    const inTotal = txs.filter(t => t.type === 'IN').reduce((s, t) => s + (t.price || 0) * (t.quantity || 0), 0);
    const outTotal = txs.filter(t => t.type === 'OUT').reduce((s, t) => s + (t.price || 0) * (t.quantity || 0), 0);

    document.getElementById('rpt-summary').innerHTML = `
      <div class="stats-grid" style="grid-template-columns:repeat(2,1fr)">
        <div class="stat-card"><div class="stat-icon blue"><i data-lucide="arrow-down-to-line"></i></div><div class="stat-info"><div class="stat-label">Total Purchases</div><div class="stat-value">${Utils.formatCurrency(inTotal)}</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i data-lucide="arrow-up-from-line"></i></div><div class="stat-info"><div class="stat-label">Total Sales</div><div class="stat-value">${Utils.formatCurrency(outTotal)}</div></div></div>
      </div>
    `;

    // Group by day
    const dayMap = {};
    txs.forEach(t => {
      const d = Utils.parseFirestoreDate(t.date);
      if (!d) return;
      const key = d.toISOString().split('T')[0];
      if (!dayMap[key]) dayMap[key] = { in: 0, out: 0 };
      if (t.type === 'IN') dayMap[key].in += (t.price || 0) * (t.quantity || 0);
      else dayMap[key].out += (t.price || 0) * (t.quantity || 0);
    });
    const days = Object.keys(dayMap).sort();

    destroyChart();
    const c = getChartColors();
    const ctx = document.getElementById('rpt-chart');
    if (ctx && typeof Chart !== 'undefined') {
      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: days.map(d => { const dt = new Date(d); return dt.getDate() + ' ' + dt.toLocaleDateString('en-IN', { month: 'short' }); }),
          datasets: [
            { label: 'Purchases', data: days.map(d => dayMap[d].in), backgroundColor: c.blue, borderRadius: 4 },
            { label: 'Sales', data: days.map(d => dayMap[d].out), backgroundColor: c.success, borderRadius: 4 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: c.text } } }, scales: { y: { beginAtZero: true, ticks: { color: c.text }, grid: { color: c.grid } }, x: { ticks: { color: c.text }, grid: { display: false } } } }
      });
    }

    document.getElementById('rpt-table').innerHTML = days.length === 0
      ? '<div class="empty-state"><i data-lucide="file-x"></i><p>No data for this period.</p></div>'
      : `<div class="table-container"><table><thead><tr><th>Date</th><th>Purchases</th><th>Sales</th></tr></thead><tbody>${days.map(d => `<tr><td>${d}</td><td>${Utils.formatCurrency(dayMap[d].in)}</td><td>${Utils.formatCurrency(dayMap[d].out)}</td></tr>`).join('')}</tbody></table></div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ===== INVENTORY VALUE =====
  async function renderInventoryValue() {
    const Utils = EasyStore.Utils;
    const products = await getAllProducts();
    let totalValue = 0;
    const catValues = {};
    products.forEach(p => {
      const val = (p.quantity || 0) * (p.purchasePrice || 0);
      totalValue += val;
      const cat = p.category || 'Other';
      catValues[cat] = (catValues[cat] || 0) + val;
    });

    document.getElementById('rpt-summary').innerHTML = `
      <div class="stat-card" style="max-width:300px"><div class="stat-icon amber"><i data-lucide="indian-rupee"></i></div><div class="stat-info"><div class="stat-label">Total Inventory Value</div><div class="stat-value">${Utils.formatCurrency(totalValue)}</div></div></div>
    `;

    // Pie chart by category
    destroyChart();
    const c = getChartColors();
    const cats = Object.keys(catValues);
    const colors = [c.primary, c.accent, c.blue, c.purple, c.pink, c.success, c.danger, '#6366F1'];
    const ctx = document.getElementById('rpt-chart');
    if (ctx && typeof Chart !== 'undefined') {
      chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: cats,
          datasets: [{ data: cats.map(cat => catValues[cat]), backgroundColor: colors.slice(0, cats.length), borderWidth: 0 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: c.text, padding: 16 } } } }
      });
    }

    document.getElementById('rpt-table').innerHTML = `<div class="table-container"><table><thead><tr><th>Product</th><th>Qty</th><th>Purchase Price</th><th>Total Value</th></tr></thead><tbody>${products.sort((a, b) => ((b.quantity || 0) * (b.purchasePrice || 0)) - ((a.quantity || 0) * (a.purchasePrice || 0))).map(p => `<tr><td>${Utils.escapeHtml(p.name)}</td><td>${p.quantity} ${Utils.escapeHtml(p.unit || 'pcs')}</td><td>${Utils.formatCurrency(p.purchasePrice)}</td><td>${Utils.formatCurrency((p.quantity || 0) * (p.purchasePrice || 0))}</td></tr>`).join('')}</tbody></table></div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ===== FAST MOVING =====
  async function renderFastMoving() {
    const Utils = EasyStore.Utils;
    const txs = await getTransactions(dateFrom, dateTo);
    const outTxs = txs.filter(t => t.type === 'OUT');
    const productQty = {};
    outTxs.forEach(t => {
      const key = t.productName || t.productId;
      productQty[key] = (productQty[key] || 0) + (t.quantity || 0);
    });
    const sorted = Object.entries(productQty).sort((a, b) => b[1] - a[1]).slice(0, 10);

    document.getElementById('rpt-summary').innerHTML = `<p style="color:var(--text-muted)">Top ${sorted.length} products by sales volume in selected period.</p>`;

    destroyChart();
    const c = getChartColors();
    const ctx = document.getElementById('rpt-chart');
    if (ctx && typeof Chart !== 'undefined' && sorted.length > 0) {
      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: sorted.map(s => s[0]),
          datasets: [{ label: 'Qty Sold', data: sorted.map(s => s[1]), backgroundColor: c.accent, borderRadius: 6 }]
        },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { color: c.text }, grid: { color: c.grid } }, y: { ticks: { color: c.text }, grid: { display: false } } } }
      });
    }

    document.getElementById('rpt-table').innerHTML = sorted.length === 0
      ? '<div class="empty-state"><i data-lucide="trending-up"></i><p>No sales data for this period.</p></div>'
      : `<div class="table-container"><table><thead><tr><th>#</th><th>Product</th><th>Qty Sold</th></tr></thead><tbody>${sorted.map((s, i) => `<tr><td>${i + 1}</td><td>${Utils.escapeHtml(s[0])}</td><td><strong>${s[1]}</strong></td></tr>`).join('')}</tbody></table></div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ===== PROFIT & LOSS =====
  async function renderProfitLoss() {
    const Utils = EasyStore.Utils;
    const txs = await getTransactions(dateFrom, dateTo);
    const products = await getAllProducts();
    const productMap = {};
    products.forEach(p => { productMap[p.id] = p; });

    let revenue = 0, cost = 0;
    const outTxs = txs.filter(t => t.type === 'OUT');
    outTxs.forEach(t => {
      const p = productMap[t.productId];
      if (p) {
        revenue += (p.sellingPrice || 0) * (t.quantity || 0);
        cost += (p.purchasePrice || 0) * (t.quantity || 0);
      } else {
        revenue += (t.price || 0) * (t.quantity || 0);
      }
    });
    const profit = revenue - cost;

    document.getElementById('rpt-summary').innerHTML = `
      <div class="stats-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat-card"><div class="stat-icon green"><i data-lucide="trending-up"></i></div><div class="stat-info"><div class="stat-label">Revenue</div><div class="stat-value">${Utils.formatCurrency(revenue)}</div></div></div>
        <div class="stat-card"><div class="stat-icon red"><i data-lucide="trending-down"></i></div><div class="stat-info"><div class="stat-label">Cost</div><div class="stat-value">${Utils.formatCurrency(cost)}</div></div></div>
        <div class="stat-card"><div class="stat-icon ${profit >= 0 ? 'green' : 'red'}"><i data-lucide="indian-rupee"></i></div><div class="stat-info"><div class="stat-label">Gross Profit</div><div class="stat-value" style="color:${profit >= 0 ? 'var(--success)' : 'var(--danger)'}">${Utils.formatCurrency(profit)}</div></div></div>
      </div>
    `;

    destroyChart();
    const c = getChartColors();
    const ctx = document.getElementById('rpt-chart');
    if (ctx && typeof Chart !== 'undefined') {
      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ['Revenue', 'Cost', 'Profit'],
          datasets: [{ data: [revenue, cost, profit], backgroundColor: [c.success, c.danger, profit >= 0 ? c.primary : c.danger], borderRadius: 8 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { color: c.text }, grid: { color: c.grid } }, x: { ticks: { color: c.text }, grid: { display: false } } } }
      });
    }

    document.getElementById('rpt-table').innerHTML = outTxs.length === 0
      ? '<div class="empty-state"><i data-lucide="bar-chart"></i><p>No sales data for P&L calculation.</p></div>'
      : `<div class="table-container"><table><thead><tr><th>Product</th><th>Qty</th><th>Revenue</th><th>Cost</th><th>Profit</th></tr></thead><tbody>${outTxs.map(t => {
          const p = productMap[t.productId];
          const rev = (p ? p.sellingPrice : t.price || 0) * (t.quantity || 0);
          const c2 = (p ? p.purchasePrice : 0) * (t.quantity || 0);
          const pr = rev - c2;
          return `<tr><td>${Utils.escapeHtml(t.productName || '—')}</td><td>${t.quantity}</td><td>${Utils.formatCurrency(rev)}</td><td>${Utils.formatCurrency(c2)}</td><td style="color:${pr >= 0 ? 'var(--success)' : 'var(--danger)'}">${Utils.formatCurrency(pr)}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ===== EXPORT =====
  let lastTableData = [];
  function exportCurrent(format) {
    const table = document.querySelector('#rpt-table table');
    if (!table) { EasyStore.Utils.showToast('No data to export', 'warning'); return; }
    const headers = [...table.querySelectorAll('th')].map(th => th.textContent);
    const rows = [...table.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim()));
    const title = `${currentTab.replace('-', ' ')} Report`;

    if (format === 'excel' && EasyStore.Export) {
      EasyStore.Export.toExcel(rows, headers, `easystore_${currentTab}_report`);
    } else if (format === 'pdf' && EasyStore.Export) {
      EasyStore.Export.toPDF(title, rows, headers, `easystore_${currentTab}_report`);
    } else {
      EasyStore.Utils.showToast('Export module not loaded', 'warning');
    }
  }

  return { render };
})();
