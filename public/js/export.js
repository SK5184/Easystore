/* ============================================================
   EasyStore.Export — Excel, PDF, and Print export utilities
   ============================================================ */
window.EasyStore = window.EasyStore || {};

EasyStore.Export = (function () {
  'use strict';

  function toExcel(data, columns, filename) {
    try {
      if (!window.XLSX) { EasyStore.Utils.showToast('Excel library not loaded', 'error'); return; }
      const headers = columns.map(c => c.header);
      const rows = data.map(row => columns.map(c => {
        const val = row[c.key];
        return val !== undefined && val !== null ? val : '';
      }));
      const wsData = [headers, ...rows];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = columns.map((c, i) => {
        const maxLen = Math.max(c.header.length, ...rows.map(r => String(r[i] || '').length));
        return { wch: Math.min(maxLen + 2, 40) };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Data');
      XLSX.writeFile(wb, `${filename}.xlsx`);
      EasyStore.Utils.showToast('Excel file downloaded', 'success');
    } catch (err) {
      console.error('Export.toExcel:', err);
      EasyStore.Utils.showToast('Failed to export Excel file', 'error');
    }
  }

  function toPDF(title, data, columns, filename) {
    try {
      if (!window.jspdf) { EasyStore.Utils.showToast('PDF library not loaded', 'error'); return; }
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
      doc.setFontSize(16);
      doc.setTextColor(13, 148, 136);
      doc.text(title, 14, 18);
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 14, 25);
      const head = [columns.map(c => c.header)];
      const body = data.map(row => columns.map(c => {
        const val = row[c.key];
        return val !== undefined && val !== null ? String(val) : '';
      }));
      doc.autoTable({
        head, body, startY: 30,
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        margin: { top: 30 }
      });
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(`Page ${i} of ${pageCount} — EasyStore EV`,
          doc.internal.pageSize.getWidth() / 2,
          doc.internal.pageSize.getHeight() - 8,
          { align: 'center' });
      }
      doc.save(`${filename}.pdf`);
      EasyStore.Utils.showToast('PDF file downloaded', 'success');
    } catch (err) {
      console.error('Export.toPDF:', err);
      EasyStore.Utils.showToast('Failed to export PDF file', 'error');
    }
  }

  function printPage() { window.print(); }

  function formatDataForExport(products) {
    return products.map(p => ({
      name: p.name || '',
      barcode: p.barcode || '',
      category: p.category || '',
      quantity: p.quantity || 0,
      unit: p.unit || 'pcs',
      purchasePrice: p.purchasePrice || 0,
      sellingPrice: p.sellingPrice || 0,
      margin: p.purchasePrice ? (((p.sellingPrice - p.purchasePrice) / p.purchasePrice) * 100).toFixed(1) + '%' : '0%',
      stockValue: ((p.quantity || 0) * (p.purchasePrice || 0)).toFixed(2),
      lowStockThreshold: p.lowStockThreshold || 10,
      expiryDate: p.expiryDate || '',
      updatedAt: p.updatedAt ? EasyStore.Utils.formatDate(p.updatedAt) : ''
    }));
  }

  function formatTransactionsForExport(transactions) {
    return transactions.map(t => ({
      date: t.date ? EasyStore.Utils.formatDateTime(t.date) : '',
      productName: t.productName || '',
      type: t.type || '',
      quantity: t.quantity || 0,
      price: t.price || 0,
      total: ((t.quantity || 0) * (t.price || 0)).toFixed(2),
      supplierName: t.supplierName || '',
      invoiceNumber: t.invoiceNumber || '',
      notes: t.notes || ''
    }));
  }

  function init() {}
  function render() {}

  return { init, render, toExcel, toPDF, printPage, formatDataForExport, formatTransactionsForExport };
})();
