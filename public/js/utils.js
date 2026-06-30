/**
 * EasyStore EV — Utility Module
 * ==============================
 * Provides formatting, UI helpers (toast, modal), Firestore shortcuts,
 * stock-analysis helpers, and general-purpose utilities.
 */
window.EasyStore = window.EasyStore || {};

EasyStore.Utils = (function () {
  'use strict';

  // ─── Currency & Number Formatting ────────────────────────────

  const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
  });

  /**
   * Format a numeric amount as ₹ INR currency string.
   * @param {number} amount
   * @returns {string} e.g. "₹1,23,456.00"
   */
  function formatCurrency(amount) {
    if (amount == null || isNaN(amount)) return '₹0.00';
    return currencyFormatter.format(Number(amount));
  }

  // ─── Date Formatting ────────────────────────────────────────

  const MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  /**
   * Normalise any date-like value to a JS Date.
   * Accepts Date, Firestore Timestamp, ISO string, or epoch ms.
   */
  function _toDate(val) {
    if (!val) return null;
    if (val instanceof Date) return val;
    if (typeof val.toDate === 'function') return val.toDate(); // Firestore Timestamp
    if (typeof val === 'string' || typeof val === 'number') {
      var d = new Date(val);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  /**
   * Format date as "DD MMM YYYY" (e.g. "28 Jun 2026").
   */
  function formatDate(date) {
    var d = _toDate(date);
    if (!d) return '—';
    var day = String(d.getDate()).padStart(2, '0');
    return day + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  /**
   * Format date as "DD MMM YYYY, HH:MM AM/PM".
   */
  function formatDateTime(date) {
    var d = _toDate(date);
    if (!d) return '—';
    var day = String(d.getDate()).padStart(2, '0');
    var hours = d.getHours();
    var ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    var mins = String(d.getMinutes()).padStart(2, '0');
    return day + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() +
      ', ' + hours + ':' + mins + ' ' + ampm;
  }

  /**
   * Human-friendly relative time: "just now", "2 min ago", "3 hours ago",
   * "yesterday", "3 days ago", or falls back to formatDate.
   */
  function formatRelativeTime(date) {
    var d = _toDate(date);
    if (!d) return '—';
    var now = Date.now();
    var diffMs = now - d.getTime();
    if (diffMs < 0) return 'just now';

    var seconds = Math.floor(diffMs / 1000);
    var minutes = Math.floor(seconds / 60);
    var hours   = Math.floor(minutes / 60);
    var days    = Math.floor(hours / 24);

    if (seconds < 60) return 'just now';
    if (minutes === 1) return '1 min ago';
    if (minutes < 60) return minutes + ' min ago';
    if (hours === 1) return '1 hour ago';
    if (hours < 24) return hours + ' hours ago';
    if (days === 1) return 'yesterday';
    if (days < 30) return days + ' days ago';
    return formatDate(d);
  }

  // ─── Toast Notifications ────────────────────────────────────

  var _toastCounter = 0;

  var TOAST_ICONS = {
    success: 'check-circle',
    error:   'x-circle',
    warning: 'alert-triangle',
    info:    'info'
  };

  var TOAST_COLORS = {
    success: '#22c55e',
    error:   '#ef4444',
    warning: '#f97316',
    info:    '#14b8a6'
  };

  /**
   * Show a toast notification.
   * @param {string} message
   * @param {'success'|'error'|'warning'|'info'} type
   * @param {number} duration — ms before auto-dismiss
   */
  function showToast(message, type, duration) {
    type = type || 'info';
    duration = duration != null ? duration : 3000;

    var container = document.getElementById('toast-container');
    if (!container) {
      // Create container if it doesn't exist
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }

    var id = 'toast-' + (++_toastCounter);
    var iconName = TOAST_ICONS[type] || TOAST_ICONS.info;
    var color = TOAST_COLORS[type] || TOAST_COLORS.info;

    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.id = id;
    toast.setAttribute('role', 'alert');
    toast.style.cssText =
      'display:flex;align-items:center;gap:10px;padding:12px 18px;' +
      'border-radius:10px;margin-bottom:8px;min-width:280px;max-width:400px;' +
      'background:var(--card-bg, #1e1e2e);color:var(--text-primary, #fff);' +
      'border-left:4px solid ' + color + ';' +
      'box-shadow:0 4px 20px rgba(0,0,0,0.3);font-size:0.9rem;' +
      'transform:translateX(120%);transition:transform 0.3s ease;';

    toast.innerHTML =
      '<i data-lucide="' + iconName + '" style="width:20px;height:20px;color:' + color + ';flex-shrink:0"></i>' +
      '<span style="flex:1">' + escapeHtml(message) + '</span>' +
      '<button onclick="EasyStore.Utils.dismissToast(\'' + id + '\')" ' +
      'style="background:none;border:none;color:var(--text-secondary,#aaa);cursor:pointer;padding:2px;flex-shrink:0">' +
      '<i data-lucide="x" style="width:16px;height:16px"></i></button>';

    container.appendChild(toast);

    // Render Lucide icons inside this toast
    if (typeof lucide !== 'undefined') {
      lucide.createIcons({ nodes: [toast] });
    }

    // Trigger slide-in
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        toast.style.transform = 'translateX(0)';
      });
    });

    // Auto-dismiss
    if (duration > 0) {
      setTimeout(function () {
        dismissToast(id);
      }, duration);
    }

    return id;
  }

  /**
   * Dismiss a toast by id with slide-out animation.
   */
  function dismissToast(id) {
    var toast = document.getElementById(id);
    if (!toast) return;
    toast.style.transform = 'translateX(120%)';
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  }

  // ─── Modal ──────────────────────────────────────────────────

  var _modalOnClose = null;

  /**
   * Show a modal dialog.
   * @param {string} title
   * @param {string} bodyHTML
   * @param {object} [options]
   * @param {'wide'|'normal'} [options.width='normal']
   * @param {Function} [options.onClose]
   */
  function showModal(title, bodyHTML, options) {
    options = options || {};
    _modalOnClose = options.onClose || null;

    var overlay   = document.getElementById('modal-overlay');
    var container = document.getElementById('modal-container');
    var titleEl   = document.getElementById('modal-title');
    var bodyEl    = document.getElementById('modal-body');

    if (!overlay || !container || !titleEl || !bodyEl) {
      console.error('[EasyStore] Modal DOM elements not found');
      return;
    }

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHTML;

    // Width variant
    container.classList.remove('modal-wide');
    if (options.width === 'wide') {
      container.classList.add('modal-wide');
    }

    overlay.classList.remove('hidden');
    overlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';

    // Render any Lucide icons inside the new content
    if (typeof lucide !== 'undefined') {
      lucide.createIcons({ nodes: [bodyEl] });
    }
  }

  /**
   * Close the currently open modal.
   */
  function closeModal() {
    var overlay = document.getElementById('modal-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.style.display = 'none';
    }
    document.body.style.overflow = '';

    if (typeof _modalOnClose === 'function') {
      try { _modalOnClose(); } catch (e) { console.error(e); }
      _modalOnClose = null;
    }
  }

  /**
   * Wire up modal close triggers (close button, overlay click, Escape key).
   * Called once at startup.
   */
  function _initModalHandlers() {
    // Close button
    var closeBtn = document.getElementById('modal-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }

    // Click outside modal container
    var overlay = document.getElementById('modal-overlay');
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeModal();
      });
    }

    // Escape key
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var ov = document.getElementById('modal-overlay');
        if (ov && !ov.classList.contains('hidden')) {
          closeModal();
        }
      }
    });
  }

  // Auto-initialise modal handlers when the DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _initModalHandlers);
  } else {
    _initModalHandlers();
  }

  // ─── General Utilities ──────────────────────────────────────

  var ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  /**
   * Generate a random 20-character alphanumeric ID.
   */
  function generateId() {
    var result = '';
    for (var i = 0; i < 20; i++) {
      result += ID_CHARS.charAt(Math.floor(Math.random() * ID_CHARS.length));
    }
    return result;
  }

  /**
   * Standard debounce.
   */
  function debounce(fn, delay) {
    delay = delay != null ? delay : 300;
    var timer = null;
    return function () {
      var context = this;
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(context, args);
      }, delay);
    };
  }

  /**
   * Escape HTML special characters to prevent XSS.
   */
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ─── Firebase / Firestore Shortcuts ─────────────────────────

  /**
   * Get the current authenticated user's UID.
   * @returns {string|null}
   */
  function getUid() {
    var user = firebase.auth().currentUser;
    return user ? user.uid : null;
  }

  /**
   * Get a Firestore document reference for the current user.
   * @returns {firebase.firestore.DocumentReference}
   */
  function getUserRef() {
    var uid = getUid();
    if (!uid) {
      throw new Error('[EasyStore] Not authenticated — cannot get user ref');
    }
    return firebase.firestore().collection('users').doc(uid);
  }

  /**
   * Get a Firestore sub-collection reference under the current user.
   * @param {string} name — collection name (e.g. 'products', 'transactions')
   * @returns {firebase.firestore.CollectionReference}
   */
  function getCollection(name) {
    return getUserRef().collection(name);
  }

  /**
   * Convert a Firestore Timestamp (or any date-like value) to a JS Date.
   * @param {*} val
   * @returns {Date|null}
   */
  function parseFirestoreDate(val) {
    return _toDate(val);
  }

  // ─── Stock Analysis Helpers ─────────────────────────────────

  /**
   * Check if a product's quantity is at or below its low stock threshold.
   * @param {object} product
   * @returns {boolean}
   */
  function isLowStock(product) {
    if (!product) return false;
    var threshold = product.lowStockThreshold != null ? product.lowStockThreshold : 10;
    var qty = product.quantity != null ? product.quantity : 0;
    return qty <= threshold;
  }

  /**
   * Check if a product's expiry date is within `days` days from now.
   * @param {object} product
   * @param {number} [days=30]
   * @returns {boolean}
   */
  function isExpiringSoon(product, days) {
    if (!product || !product.expiryDate) return false;
    days = days != null ? days : 30;
    var expiry = _toDate(product.expiryDate);
    if (!expiry) return false;
    var now = new Date();
    // Not already expired
    if (expiry.getTime() <= now.getTime()) return false;
    var diffDays = (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays <= days;
  }

  /**
   * Check if a product has already expired.
   * @param {object} product
   * @returns {boolean}
   */
  function isExpired(product) {
    if (!product || !product.expiryDate) return false;
    var expiry = _toDate(product.expiryDate);
    if (!expiry) return false;
    return expiry.getTime() < Date.now();
  }

  /**
   * Calculate profit margin as a percentage.
   * margin = ((selling - purchase) / selling) * 100
   * @param {number} purchase
   * @param {number} selling
   * @returns {number} percentage (0 if selling is 0)
   */
  function calculateMargin(purchase, selling) {
    purchase = Number(purchase) || 0;
    selling = Number(selling) || 0;
    if (selling === 0) return 0;
    return ((selling - purchase) / selling) * 100;
  }

  /**
   * Simple pluralize helper.
   * @param {number} count
   * @param {string} singular — e.g. 'item'
   * @param {string} [plural] — e.g. 'items', defaults to singular + 's'
   * @returns {string} e.g. '5 items'
   */
  function pluralize(count, singular, plural) {
    plural = plural || (singular + 's');
    return count + ' ' + (count === 1 ? singular : plural);
  }

  // ─── Public API ─────────────────────────────────────────────

  return {
    // Formatting
    formatCurrency:     formatCurrency,
    formatDate:         formatDate,
    formatDateTime:     formatDateTime,
    formatRelativeTime: formatRelativeTime,

    // Toast
    showToast:    showToast,
    dismissToast: dismissToast,

    // Modal
    showModal:  showModal,
    closeModal: closeModal,

    // General
    generateId: generateId,
    debounce:   debounce,
    escapeHtml: escapeHtml,

    // Firebase helpers
    getUid:             getUid,
    getUserRef:         getUserRef,
    getCollection:      getCollection,
    parseFirestoreDate: parseFirestoreDate,

    // Stock helpers
    isLowStock:      isLowStock,
    isExpiringSoon:   isExpiringSoon,
    isExpired:        isExpired,
    calculateMargin: calculateMargin,
    pluralize:       pluralize
  };

})();

console.log('%c[EasyStore] Utils module loaded', 'color:#14b8a6;font-weight:bold');
