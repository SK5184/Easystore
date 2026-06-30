/* ============================================================
   EasyStore.Import — CSV import module
   ============================================================ */
window.EasyStore = window.EasyStore || {};

EasyStore.Import = (function () {
  'use strict';

  const db = () => firebase.firestore();
  const uid = () => firebase.auth().currentUser?.uid;

  const TEMPLATE_HEADERS = ['Name', 'Barcode', 'Category', 'PurchasePrice', 'SellingPrice', 'Quantity', 'Unit', 'LowStockThreshold'];

  // ── Download CSV template ──
  function downloadTemplate() {
    const csv = TEMPLATE_HEADERS.join(',') + '\n'
      + 'Sample Product,1234567890,Groceries,50,65,100,kg,10\n'
      + 'Another Item,,Dairy,30,40,50,pcs,5\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'EasyStore_Import_Template.csv';
    a.click();
    URL.revokeObjectURL(url);
    EasyStore.Utils.showToast('Template downloaded', 'success');
  }

  // ── Parse CSV ──
  function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(h => h.trim());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = _splitCSVLine(lines[i]);
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = (vals[idx] || '').trim(); });
      rows.push(obj);
    }
    return rows;
  }

  function _splitCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') { inQuotes = !inQuotes; }
      else if (c === ',' && !inQuotes) { result.push(current); current = ''; }
      else { current += c; }
    }
    result.push(current);
    return result;
  }

  // ── Import products ──
  async function importProducts(products) {
    if (!uid() || !products.length) return { imported: 0, errors: 0 };
    let imported = 0;
    let errors = 0;
    const BATCH_SIZE = 500;

    for (let i = 0; i < products.length; i += BATCH_SIZE) {
      const chunk = products.slice(i, i + BATCH_SIZE);
      const batch = db().batch();
      const colRef = db().collection('users').doc(uid()).collection('products');
      const logRef = db().collection('users').doc(uid()).collection('activityLog');

      for (const p of chunk) {
        try {
          const name = (p.Name || p.name || '').trim();
          if (!name) { errors++; continue; }

          const docRef = colRef.doc();
          batch.set(docRef, {
            name,
            barcode: p.Barcode || p.barcode || '',
            category: p.Category || p.category || 'Other',
            purchasePrice: parseFloat(p.PurchasePrice || p.purchasePrice) || 0,
            sellingPrice: parseFloat(p.SellingPrice || p.sellingPrice) || 0,
            quantity: parseInt(p.Quantity || p.quantity) || 0,
            unit: p.Unit || p.unit || 'pcs',
            lowStockThreshold: parseInt(p.LowStockThreshold || p.lowStockThreshold) || 10,
            expiryDate: null,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });

          const logDocRef = logRef.doc();
          batch.set(logDocRef, {
            action: 'PRODUCT_ADDED',
            details: `Imported: ${name}`,
            productId: docRef.id,
            productName: name,
            quantity: parseInt(p.Quantity || p.quantity) || 0,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
          });

          imported++;
        } catch (e) {
          errors++;
        }
      }

      try {
        await batch.commit();
      } catch (err) {
        console.error('Import.importProducts batch error:', err);
        errors += chunk.length;
        imported -= chunk.length;
      }

      // Update progress
      _updateProgress(Math.min(i + BATCH_SIZE, products.length), products.length);
    }

    return { imported, errors };
  }

  function _updateProgress(current, total) {
    const bar = document.getElementById('import-progress-bar');
    const text = document.getElementById('import-progress-text');
    if (bar) bar.style.width = `${(current / total * 100).toFixed(0)}%`;
    if (text) text.textContent = `${current} / ${total}`;
  }

  // ── Show import modal ──
  function showImportModal() {
    const html = `
      <div class="import-modal">
        <div style="margin-bottom:1.5rem;">
          <p style="color:var(--text-secondary);margin-bottom:1rem;">Upload a CSV file with your product data. Download the template to see the expected format.</p>
          <button id="import-template-btn" class="btn btn-secondary">
            <i data-lucide="download"></i> Download Template
          </button>
        </div>

        <div class="form-group">
          <label>Select CSV File</label>
          <input type="file" id="import-file-input" class="form-control" accept=".csv" />
        </div>

        <div id="import-preview-wrap" class="hidden" style="margin-top:1rem;">
          <h4 style="margin-bottom:0.5rem;">Preview</h4>
          <div class="table-responsive" style="max-height:300px;overflow:auto;">
            <table class="data-table" id="import-preview-table">
              <thead><tr id="import-preview-head"></tr></thead>
              <tbody id="import-preview-body"></tbody>
            </table>
          </div>
          <p id="import-count" style="margin:0.5rem 0;color:var(--text-secondary);"></p>

          <div id="import-progress-wrap" class="hidden" style="margin:1rem 0;">
            <div style="background:var(--bg-tertiary);border-radius:var(--radius-full);height:8px;overflow:hidden;">
              <div id="import-progress-bar" style="height:100%;background:var(--primary);width:0%;transition:width 0.3s;"></div>
            </div>
            <p id="import-progress-text" style="text-align:center;color:var(--text-muted);font-size:0.85rem;margin-top:0.25rem;">0 / 0</p>
          </div>

          <div id="import-result" class="hidden" style="margin:1rem 0;"></div>

          <button id="import-submit-btn" class="btn btn-primary btn-full" style="margin-top:1rem;">
            <i data-lucide="upload"></i> Import Products
          </button>
        </div>
      </div>
    `;

    EasyStore.Utils.showModal('Import Products', html);
    lucide.createIcons();

    let parsedData = [];

    document.getElementById('import-template-btn')?.addEventListener('click', downloadTemplate);

    document.getElementById('import-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        parsedData = parseCSV(ev.target.result);
        _showPreview(parsedData);
      };
      reader.readAsText(file);
    });

    document.getElementById('import-submit-btn')?.addEventListener('click', async () => {
      if (parsedData.length === 0) {
        EasyStore.Utils.showToast('No data to import', 'warning');
        return;
      }
      const btn = document.getElementById('import-submit-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Importing...'; }
      const progressWrap = document.getElementById('import-progress-wrap');
      if (progressWrap) progressWrap.classList.remove('hidden');

      const result = await importProducts(parsedData);

      const resultEl = document.getElementById('import-result');
      if (resultEl) {
        resultEl.classList.remove('hidden');
        resultEl.innerHTML = `
          <div class="card" style="padding:1rem;background:var(--bg-secondary);">
            <p style="color:var(--success);margin:0;"><strong>${result.imported}</strong> products imported successfully</p>
            ${result.errors > 0 ? `<p style="color:var(--danger);margin:0.25rem 0 0;"><strong>${result.errors}</strong> errors (skipped)</p>` : ''}
          </div>`;
      }
      if (btn) { btn.disabled = true; btn.textContent = 'Done'; }
      EasyStore.Utils.showToast(`${result.imported} products imported`, 'success');
    });
  }

  function _showPreview(data) {
    const wrap = document.getElementById('import-preview-wrap');
    const head = document.getElementById('import-preview-head');
    const body = document.getElementById('import-preview-body');
    const count = document.getElementById('import-count');
    if (!wrap || !head || !body) return;

    wrap.classList.remove('hidden');
    if (data.length === 0) {
      body.innerHTML = '<tr><td colspan="8">No valid rows found</td></tr>';
      return;
    }

    const keys = TEMPLATE_HEADERS;
    head.innerHTML = keys.map(k => `<th>${k}</th>`).join('');

    const preview = data.slice(0, 20);
    body.innerHTML = preview.map(row =>
      `<tr>${keys.map(k => `<td>${EasyStore.Utils.escapeHtml(row[k] || '')}</td>`).join('')}</tr>`
    ).join('');

    if (count) count.textContent = `${data.length} products found${data.length > 20 ? ' (showing first 20)' : ''}`;
  }

  function init() {}
  function render() { showImportModal(); }

  return { init, render, showImportModal, parseCSV, downloadTemplate, importProducts };
})();
