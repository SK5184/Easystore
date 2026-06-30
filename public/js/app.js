/**
 * EasyStore EV — Main Application Controller
 * ============================================
 * Entry point loaded LAST. Handles initialisation, SPA routing,
 * sidebar, theme toggling, and service worker registration.
 */
window.EasyStore = window.EasyStore || {};

EasyStore.App = (function () {
  'use strict';

  var _currentPage = null;

  // Page → module mapping
  var PAGE_MODULES = {
    'dashboard':  function () { return EasyStore.Dashboard; },
    'products':   function () { return EasyStore.Products; },
    'stock-in':   function () { return EasyStore.Stock; },
    'stock-out':  function () { return EasyStore.Stock; },
    'suppliers':  function () { return EasyStore.Suppliers; },
    'reports':    function () { return EasyStore.Reports; },
    'activity':   function () { return EasyStore.Activity; },
    'settings':   function () { return EasyStore.Settings; }
  };

  // Page → human-readable title
  var PAGE_TITLES = {
    'dashboard':  'Dashboard',
    'products':   'Products',
    'stock-in':   'Stock In',
    'stock-out':  'Stock Out',
    'suppliers':  'Suppliers',
    'reports':    'Reports',
    'activity':   'Activity Log',
    'settings':   'Settings'
  };

  // ─── Init ──────────────────────────────────────────────────

  function init() {
    // 1. Register service worker
    _registerServiceWorker();

    // 2. Initialise Auth (sets up onAuthStateChanged)
    if (EasyStore.Auth && typeof EasyStore.Auth.init === 'function') {
      EasyStore.Auth.init();
    }

    // 3. Navigation handlers — sidebar
    var navItems = document.querySelectorAll('.nav-item[data-page]');
    navItems.forEach(function (item) {
      item.addEventListener('click', function (e) {
        e.preventDefault();
        var page = item.getAttribute('data-page');
        if (page) navigateTo(page);
      });
    });

    // 4. Navigation handlers — bottom nav (mobile)
    var bottomNavItems = document.querySelectorAll('.bottom-nav-item[data-page]');
    bottomNavItems.forEach(function (item) {
      item.addEventListener('click', function (e) {
        e.preventDefault();
        var page = item.getAttribute('data-page');
        if (page) navigateTo(page);
      });
    });

    // 5. Sidebar toggle (mobile hamburger)
    var menuToggle = document.getElementById('menu-toggle');
    if (menuToggle) {
      menuToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleSidebar();
      });
    }

    // 6. Sidebar overlay — close sidebar
    var sidebarOverlay = document.getElementById('sidebar-overlay');
    if (sidebarOverlay) {
      sidebarOverlay.addEventListener('click', function () {
        _closeSidebar();
      });
    }

    // 7. Theme toggle button
    var themeToggleBtn = document.getElementById('theme-toggle-btn');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', function () {
        toggleTheme();
      });
    }

    // 8. Barcode scanner button
    var scanBtn = document.getElementById('topbar-scan-btn');
    if (scanBtn) {
      scanBtn.addEventListener('click', function () {
        if (EasyStore.Scanner && typeof EasyStore.Scanner.open === 'function') {
          EasyStore.Scanner.open();
        } else {
          EasyStore.Utils.showToast('Scanner module is not available.', 'warning');
        }
      });
    }

    // 9. Render Lucide icons
    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }

    console.log('%c[EasyStore] App initialised', 'color:#a78bfa;font-weight:bold');
  }

  // ─── Service Worker ────────────────────────────────────────

  function _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js')
          .then(function (reg) {
            console.log('[EasyStore] Service Worker registered, scope:', reg.scope);
          })
          .catch(function (err) {
            console.warn('[EasyStore] Service Worker registration failed:', err);
          });
      });
    }
  }

  // ─── Login Callback ────────────────────────────────────────

  /**
   * Called by Auth module after successful authentication and
   * profile fetch.
   * @param {object} userData — the Firestore user document data
   */
  function onLogin(userData) {
    // 1. Update sidebar user info
    _updateUserUI(userData);

    // 2. Apply theme
    var theme = (userData.settings && userData.settings.theme) || 'dark';
    setTheme(theme);

    // 3. Navigate to dashboard
    navigateTo('dashboard');
  }

  function _updateUserUI(userData) {
    var userName  = document.getElementById('user-name');
    var shopName  = document.getElementById('shop-name');
    var userAvatar = document.getElementById('user-avatar');

    if (userName)  userName.textContent  = userData.ownerName || 'User';
    if (shopName)  shopName.textContent  = userData.shopName  || 'My Shop';
    if (userAvatar) {
      // Show initials as avatar text
      var name = userData.ownerName || userData.email || 'U';
      var initials = name.split(' ')
        .map(function (w) { return w.charAt(0).toUpperCase(); })
        .join('')
        .substring(0, 2);
      userAvatar.textContent = initials;
    }
  }

  // ─── Router ────────────────────────────────────────────────

  /**
   * Navigate to a page by name.
   * Updates nav active states, topbar title, and invokes the
   * target module's render function.
   * @param {string} page
   */
  function navigateTo(page) {
    if (!PAGE_TITLES[page]) {
      console.warn('[EasyStore] Unknown page:', page);
      return;
    }

    _currentPage = page;

    // 1. Update active states — sidebar
    document.querySelectorAll('.nav-item[data-page]').forEach(function (item) {
      if (item.getAttribute('data-page') === page) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // 2. Update active states — bottom nav
    document.querySelectorAll('.bottom-nav-item[data-page]').forEach(function (item) {
      if (item.getAttribute('data-page') === page) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // 3. Update topbar title
    var topbarTitle = document.getElementById('topbar-title');
    if (topbarTitle) topbarTitle.textContent = PAGE_TITLES[page];

    // 4. Invoke the module's render function
    _renderPage(page);

    // 5. On mobile, close sidebar after navigation
    _closeSidebar();

    // 6. Scroll main content to top
    var mainContent = document.getElementById('main-content');
    if (mainContent) mainContent.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /**
   * Call the appropriate module render function for the given page.
   */
  function _renderPage(page) {
    var getModule = PAGE_MODULES[page];
    if (!getModule) return;

    var mod = null;
    try {
      mod = getModule();
    } catch (e) {
      // Module not loaded yet — that's fine
    }

    if (!mod) {
      _showPagePlaceholder(page);
      return;
    }

    try {
      if (page === 'stock-in' && typeof mod.renderStockIn === 'function') {
        mod.renderStockIn();
      } else if (page === 'stock-out' && typeof mod.renderStockOut === 'function') {
        mod.renderStockOut();
      } else if (typeof mod.render === 'function') {
        mod.render();
      } else {
        _showPagePlaceholder(page);
      }
    } catch (err) {
      console.error('[EasyStore] Error rendering page "' + page + '":', err);
      _showPagePlaceholder(page, 'An error occurred while loading this page.');
    }
  }

  /**
   * Show a placeholder in #main-content when a module isn't available yet.
   */
  function _showPagePlaceholder(page, message) {
    var mainContent = document.getElementById('main-content');
    if (!mainContent) return;
    var title = PAGE_TITLES[page] || page;
    mainContent.innerHTML =
      '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'height:60vh;text-align:center;color:var(--text-secondary);gap:16px;">' +
        '<i data-lucide="package-open" style="width:64px;height:64px;opacity:0.3"></i>' +
        '<h2 style="margin:0;color:var(--text-primary)">' + EasyStore.Utils.escapeHtml(title) + '</h2>' +
        '<p style="margin:0;max-width:320px">' +
          EasyStore.Utils.escapeHtml(message || 'This module is coming soon. Stay tuned!') +
        '</p>' +
      '</div>';

    if (typeof lucide !== 'undefined') {
      lucide.createIcons({ nodes: [mainContent] });
    }
  }

  // ─── Sidebar ───────────────────────────────────────────────

  function toggleSidebar() {
    var sidebar = document.getElementById('sidebar');
    var overlay = document.getElementById('sidebar-overlay');
    if (!sidebar) return;

    var isOpen = sidebar.classList.toggle('open');
    if (overlay) {
      if (isOpen) {
        overlay.classList.remove('hidden');
        overlay.style.display = '';
      } else {
        overlay.classList.add('hidden');
        overlay.style.display = 'none';
      }
    }
  }

  function _closeSidebar() {
    var sidebar = document.getElementById('sidebar');
    var overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.style.display = 'none';
    }
  }

  // ─── Theme ─────────────────────────────────────────────────

  /**
   * Toggle between light and dark theme.
   * Persists the preference to Firestore.
   */
  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-theme') || 'dark';
    var next = current === 'dark' ? 'light' : 'dark';
    setTheme(next);

    // Persist to Firestore
    try {
      var uid = EasyStore.Utils.getUid();
      if (uid) {
        firebase.firestore().collection('users').doc(uid).update({
          'settings.theme': next
        }).catch(function (err) {
          console.warn('[EasyStore] Failed to save theme preference:', err);
        });
      }
    } catch (e) {
      // Not authenticated — ignore
    }
  }

  /**
   * Apply a theme without toggling.
   * @param {'light'|'dark'} theme
   */
  function setTheme(theme) {
    theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);

    // Update theme icon in topbar
    var themeIcon = document.getElementById('theme-icon');
    if (themeIcon) {
      themeIcon.setAttribute('data-lucide', theme === 'dark' ? 'sun' : 'moon');
      if (typeof lucide !== 'undefined') {
        lucide.createIcons({ nodes: [themeIcon.parentElement || themeIcon] });
      }
    }
  }

  // ─── Public API ────────────────────────────────────────────

  return {
    init:          init,
    onLogin:       onLogin,
    navigateTo:    navigateTo,
    toggleSidebar: toggleSidebar,
    toggleTheme:   toggleTheme,
    setTheme:      setTheme,
    getCurrentPage: function () { return _currentPage; }
  };

})();

// ─── Bootstrap ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  EasyStore.App.init();
});
