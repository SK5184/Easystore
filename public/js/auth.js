/**
 * EasyStore EV — Authentication Module
 * =====================================
 * Handles sign-in, registration, password reset, sign-out,
 * auth state observation, and form UI toggling.
 */
window.EasyStore = window.EasyStore || {};

EasyStore.Auth = (function () {
  'use strict';

  var _currentUser = null;   // firebase.User object
  var _userProfile = null;   // Firestore user document data

  // ─── Helpers ────────────────────────────────────────────────

  function _show(el) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (el) { el.classList.remove('hidden'); el.style.display = ''; }
  }

  function _hide(el) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (el) { el.classList.add('hidden'); el.style.display = 'none'; }
  }

  function _setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text || '';
  }

  function _setHtml(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html || '';
  }

  function _clearErrors() {
    ['login-error', 'register-error', 'reset-error', 'reset-success'].forEach(function (id) {
      _setHtml(id, '');
      _hide(id);
    });
  }

  function _showError(id, message) {
    _setHtml(id, EasyStore.Utils.escapeHtml(message));
    _show(id);
  }

  function _showSuccess(id, message) {
    _setHtml(id, EasyStore.Utils.escapeHtml(message));
    _show(id);
  }

  /**
   * Set a button into loading state or restore it.
   * @param {string} btnId
   * @param {boolean} loading
   * @param {string} [loadingText]
   */
  function _setBtnLoading(btnId, loading, loadingText) {
    var btn = document.getElementById(btnId);
    if (!btn) return;
    if (loading) {
      btn.dataset.originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = loadingText || 'Please wait…';
      btn.classList.add('btn-loading');
    } else {
      btn.disabled = false;
      btn.textContent = btn.dataset.originalText || btn.textContent;
      btn.classList.remove('btn-loading');
      delete btn.dataset.originalText;
    }
  }

  /**
   * Translate Firebase auth error codes into user-friendly messages.
   */
  function _friendlyError(err) {
    var map = {
      'auth/email-already-in-use':     'This email is already registered. Please sign in.',
      'auth/invalid-email':            'Please enter a valid email address.',
      'auth/user-disabled':            'This account has been disabled. Contact support.',
      'auth/user-not-found':           'No account found with this email.',
      'auth/wrong-password':           'Incorrect password. Please try again.',
      'auth/weak-password':            'Password should be at least 6 characters.',
      'auth/too-many-requests':        'Too many attempts. Please try again later.',
      'auth/network-request-failed':   'Network error. Check your connection.',
      'auth/invalid-credential':       'Invalid email or password. Please try again.',
      'auth/missing-password':         'Please enter your password.'
    };
    return map[err.code] || err.message || 'An unexpected error occurred.';
  }

  // ─── Auth State Observer ────────────────────────────────────

  function _onAuthStateChanged(user) {
    if (user) {
      _currentUser = user;
      _loadUserProfile(user.uid);
    } else {
      _currentUser = null;
      _userProfile = null;
      _hide('splash-screen');
      _hide('app-shell');
      _show('auth-screen');
      // Reset to login form
      _showForm('login');
      _clearErrors();
    }
  }

  /**
   * Load the user's Firestore profile and transition to the app shell.
   */
  function _loadUserProfile(uid) {
    firebase.firestore().collection('users').doc(uid).get()
      .then(function (doc) {
        if (doc.exists) {
          _userProfile = doc.data();
          _userProfile.uid = uid;
        } else {
          // Document may not have been created yet (race on registration);
          // use a sensible default
          _userProfile = {
            uid: uid,
            email: _currentUser.email,
            shopName: 'My Shop',
            ownerName: _currentUser.email,
            settings: { theme: 'dark', currency: 'INR' }
          };
        }

        _hide('splash-screen');
        _hide('auth-screen');
        _show('app-shell');

        // Notify main controller
        if (EasyStore.App && typeof EasyStore.App.onLogin === 'function') {
          EasyStore.App.onLogin(_userProfile);
        }
      })
      .catch(function (err) {
        console.error('[EasyStore] Failed to load user profile:', err);
        // Still show the app shell with defaults
        _userProfile = {
          uid: uid,
          email: _currentUser.email,
          shopName: 'My Shop',
          ownerName: _currentUser.email,
          settings: { theme: 'dark', currency: 'INR' }
        };
        _hide('splash-screen');
        _hide('auth-screen');
        _show('app-shell');

        if (EasyStore.App && typeof EasyStore.App.onLogin === 'function') {
          EasyStore.App.onLogin(_userProfile);
        }
      });
  }

  // ─── Form Toggling ─────────────────────────────────────────

  function _showForm(name) {
    _clearErrors();
    _hide('login-form');
    _hide('register-form');
    _hide('reset-form');

    if (name === 'login')    _show('login-form');
    if (name === 'register') _show('register-form');
    if (name === 'reset')    _show('reset-form');
  }

  // ─── Auth Actions ──────────────────────────────────────────

  function signIn(email, password) {
    _clearErrors();

    if (!email || !password) {
      _showError('login-error', 'Please enter your email and password.');
      return;
    }

    _setBtnLoading('login-btn', true, 'Signing in…');

    firebase.auth().signInWithEmailAndPassword(email, password)
      .then(function () {
        // onAuthStateChanged will handle the rest
        _setBtnLoading('login-btn', false);
      })
      .catch(function (err) {
        _setBtnLoading('login-btn', false);
        _showError('login-error', _friendlyError(err));
      });
  }

  function register(email, password, shopName, ownerName) {
    _clearErrors();

    if (!email || !password) {
      _showError('register-error', 'Email and password are required.');
      return;
    }
    if (!shopName || !shopName.trim()) {
      _showError('register-error', 'Please enter your shop name.');
      return;
    }
    if (!ownerName || !ownerName.trim()) {
      _showError('register-error', 'Please enter the owner name.');
      return;
    }

    _setBtnLoading('register-btn', true, 'Creating account…');

    firebase.auth().createUserWithEmailAndPassword(email, password)
      .then(function (cred) {
        // Create the user document in Firestore
        return firebase.firestore().collection('users').doc(cred.user.uid).set({
          shopName:                shopName.trim(),
          ownerName:               ownerName.trim(),
          email:                   email.trim().toLowerCase(),
          createdAt:               firebase.firestore.FieldValue.serverTimestamp(),
          defaultLowStockThreshold: 10,
          settings: {
            theme:    'dark',
            currency: 'INR'
          }
        });
      })
      .then(function () {
        _setBtnLoading('register-btn', false);
        // onAuthStateChanged will transition to the app
      })
      .catch(function (err) {
        _setBtnLoading('register-btn', false);
        _showError('register-error', _friendlyError(err));
      });
  }

  function resetPassword(email) {
    _clearErrors();

    if (!email) {
      _showError('reset-error', 'Please enter your email address.');
      return;
    }

    _setBtnLoading('reset-btn', true, 'Sending…');

    firebase.auth().sendPasswordResetEmail(email)
      .then(function () {
        _setBtnLoading('reset-btn', false);
        _showSuccess('reset-success', 'Password reset link sent! Check your inbox.');
      })
      .catch(function (err) {
        _setBtnLoading('reset-btn', false);
        _showError('reset-error', _friendlyError(err));
      });
  }

  function signOut() {
    firebase.auth().signOut()
      .then(function () {
        _currentUser = null;
        _userProfile = null;
      })
      .catch(function (err) {
        console.error('[EasyStore] Sign-out failed:', err);
        EasyStore.Utils.showToast('Failed to sign out. Please try again.', 'error');
      });
  }

  // ─── Event Listeners ──────────────────────────────────────

  function setupEventListeners() {
    // Login form submit
    var loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var email    = (document.getElementById('login-email') || {}).value || '';
        var password = (document.getElementById('login-password') || {}).value || '';
        signIn(email.trim(), password);
      });
    }

    // Register form submit
    var registerForm = document.getElementById('register-form');
    if (registerForm) {
      registerForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var shopName  = (document.getElementById('reg-shop') || {}).value || '';
        var ownerName = (document.getElementById('reg-owner') || {}).value || '';
        var email     = (document.getElementById('reg-email') || {}).value || '';
        var password  = (document.getElementById('reg-password') || {}).value || '';
        register(email.trim(), password, shopName, ownerName);
      });
    }

    // Reset form submit
    var resetForm = document.getElementById('reset-form');
    if (resetForm) {
      resetForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = (document.getElementById('reset-email') || {}).value || '';
        resetPassword(email.trim());
      });
    }

    // Form toggle links
    _addClick('show-register', function () { _showForm('register'); });
    _addClick('show-login', function ()    { _showForm('login'); });
    _addClick('show-reset', function ()    { _showForm('reset'); });
    _addClick('show-login-from-reset', function () { _showForm('login'); });

    // Logout
    _addClick('logout-btn', function () { signOut(); });
  }

  function _addClick(id, handler) {
    var el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        handler();
      });
    }
  }

  // ─── Init ──────────────────────────────────────────────────

  function init() {
    setupEventListeners();
    firebase.auth().onAuthStateChanged(_onAuthStateChanged);
  }

  // ─── Public API ────────────────────────────────────────────

  return {
    init:            init,
    signIn:          signIn,
    register:        register,
    resetPassword:   resetPassword,
    signOut:         signOut,
    getCurrentUser:  function () { return _currentUser; },
    getUserProfile:  function () { return _userProfile; }
  };

})();

console.log('%c[EasyStore] Auth module loaded', 'color:#f59e0b;font-weight:bold');
