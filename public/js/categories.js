/* ============================================================
   EasyStore.Categories — Category management module
   ============================================================ */
window.EasyStore = window.EasyStore || {};

EasyStore.Categories = (function () {
  'use strict';

  const db = () => firebase.firestore();
  const uid = () => firebase.auth().currentUser?.uid;

  // ── In-memory cache ──
  let _cache = null;
  let _cacheTime = 0;
  const CACHE_TTL = 60000; // 1 minute

  // ── Default categories ──
  function getDefaultCategories() {
    return [
      { name: 'Groceries', color: '#22C55E' },
      { name: 'Dairy', color: '#3B82F6' },
      { name: 'Beverages', color: '#8B5CF6' },
      { name: 'Snacks', color: '#F59E0B' },
      { name: 'Personal Care', color: '#EC4899' },
      { name: 'Household', color: '#6366F1' },
      { name: 'Medicine', color: '#EF4444' },
      { name: 'Other', color: '#94A3B8' }
    ];
  }

  // ── Get all categories (cached) ──
  async function getCategories(forceRefresh = false) {
    if (!uid()) return [];
    if (_cache && !forceRefresh && (Date.now() - _cacheTime < CACHE_TTL)) {
      return _cache;
    }
    try {
      const snap = await db()
        .collection('users').doc(uid())
        .collection('categories')
        .orderBy('name')
        .get();

      _cache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      _cacheTime = Date.now();
      return _cache;
    } catch (err) {
      console.error('Categories.getCategories:', err);
      EasyStore.Utils.showToast('Failed to load categories', 'error');
      return _cache || [];
    }
  }

  // ── Add category ──
  async function addCategory(name, color) {
    if (!uid() || !name) return null;
    try {
      const ref = await db()
        .collection('users').doc(uid())
        .collection('categories')
        .add({
          name: name.trim(),
          color: color || '#94A3B8',
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      _cache = null; // bust cache
      EasyStore.Utils.showToast(`Category "${name}" added`, 'success');
      return ref.id;
    } catch (err) {
      console.error('Categories.addCategory:', err);
      EasyStore.Utils.showToast('Failed to add category', 'error');
      return null;
    }
  }

  // ── Delete category ──
  async function deleteCategory(id) {
    if (!uid() || !id) return false;
    try {
      await db()
        .collection('users').doc(uid())
        .collection('categories')
        .doc(id)
        .delete();
      _cache = null;
      EasyStore.Utils.showToast('Category deleted', 'success');
      return true;
    } catch (err) {
      console.error('Categories.deleteCategory:', err);
      EasyStore.Utils.showToast('Failed to delete category', 'error');
      return false;
    }
  }

  // ── Seed default categories ──
  async function seedDefaults() {
    if (!uid()) return;
    try {
      const existing = await getCategories(true);
      if (existing.length > 0) return;
      const batch = db().batch();
      const colRef = db().collection('users').doc(uid()).collection('categories');
      getDefaultCategories().forEach(cat => {
        const ref = colRef.doc();
        batch.set(ref, {
          name: cat.name,
          color: cat.color,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      });
      await batch.commit();
      _cache = null;
    } catch (err) {
      console.error('Categories.seedDefaults:', err);
    }
  }

  // ── Show category manager modal ──
  async function showCategoryManager() {
    const categories = await getCategories(true);
    const defaultColors = ['#22C55E', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#6366F1', '#EF4444', '#94A3B8', '#14B8A6', '#F97316'];

    const html = `
      <div class="category-manager">
        <div class="form-row" style="gap:0.5rem;margin-bottom:1.5rem;">
          <div class="form-group" style="flex:1">
            <input type="text" id="cat-new-name" placeholder="Category name" class="form-control" />
          </div>
          <div class="form-group" style="flex:0 0 auto">
            <input type="color" id="cat-new-color" value="#14B8A6" class="form-control" style="width:44px;height:44px;padding:2px;cursor:pointer;" />
          </div>
          <button id="cat-add-btn" class="btn btn-primary" style="height:44px;">
            <i data-lucide="plus"></i> Add
          </button>
        </div>

        <div class="category-list" id="cat-list">
          ${categories.length === 0 ? '<p class="empty-state-text">No categories yet</p>' : ''}
          ${categories.map(c => `
            <div class="category-item" data-id="${c.id}" style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem;border-radius:var(--radius-md);background:var(--bg-secondary);margin-bottom:0.5rem;">
              <div style="display:flex;align-items:center;gap:0.75rem;">
                <span style="width:16px;height:16px;border-radius:50%;background:${EasyStore.Utils.escapeHtml(c.color)};display:inline-block;"></span>
                <span style="font-weight:500;">${EasyStore.Utils.escapeHtml(c.name)}</span>
              </div>
              <button class="btn btn-ghost btn-sm cat-delete-btn" data-id="${c.id}" data-name="${EasyStore.Utils.escapeHtml(c.name)}" title="Delete">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          `).join('')}
        </div>

        ${categories.length === 0 ? `
          <button id="cat-seed-btn" class="btn btn-secondary btn-full" style="margin-top:1rem;">
            <i data-lucide="wand-2"></i> Load Default Categories
          </button>
        ` : ''}
      </div>
    `;

    EasyStore.Utils.showModal('Manage Categories', html);
    lucide.createIcons();

    // ── Add category ──
    document.getElementById('cat-add-btn')?.addEventListener('click', async () => {
      const nameEl = document.getElementById('cat-new-name');
      const colorEl = document.getElementById('cat-new-color');
      const name = nameEl?.value?.trim();
      if (!name) {
        EasyStore.Utils.showToast('Please enter a category name', 'warning');
        return;
      }
      await addCategory(name, colorEl?.value || '#94A3B8');
      showCategoryManager(); // re-render
    });

    // ── Seed defaults ──
    document.getElementById('cat-seed-btn')?.addEventListener('click', async () => {
      await seedDefaults();
      EasyStore.Utils.showToast('Default categories loaded', 'success');
      showCategoryManager();
    });

    // ── Delete category ──
    document.querySelectorAll('.cat-delete-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = btn.dataset.id;
        const name = btn.dataset.name;
        if (confirm(`Delete category "${name}"?`)) {
          await deleteCategory(id);
          showCategoryManager();
        }
      });
    });
  }

  // ── Full page render ──
  async function render() {
    const main = document.getElementById('main-content');
    if (!main) return;

    main.innerHTML = `
      <div class="page-container">
        <div class="page-header">
          <div>
            <h1 class="page-title"><i data-lucide="tag"></i> Categories</h1>
            <p class="page-subtitle">Organize your products into categories</p>
          </div>
          <div class="page-actions">
            <button id="cat-seed-page-btn" class="btn btn-secondary">
              <i data-lucide="wand-2"></i> Load Defaults
            </button>
            <button id="cat-add-page-btn" class="btn btn-primary">
              <i data-lucide="plus"></i> Add Category
            </button>
          </div>
        </div>

        <div class="card" style="padding:1.5rem;">
          <div class="form-row" style="gap:0.5rem;margin-bottom:1.5rem;">
            <div class="form-group" style="flex:1">
              <input type="text" id="cat-page-name" placeholder="New category name" class="form-control" />
            </div>
            <div class="form-group" style="flex:0 0 auto">
              <input type="color" id="cat-page-color" value="#14B8A6" class="form-control" style="width:44px;height:44px;padding:2px;cursor:pointer;" />
            </div>
            <button id="cat-page-add-btn" class="btn btn-primary" style="height:44px;">
              <i data-lucide="plus"></i> Add
            </button>
          </div>
          <div id="cat-page-list">
            <div class="loading-spinner"><div class="spinner"></div><p>Loading categories...</p></div>
          </div>
        </div>
      </div>
    `;
    lucide.createIcons();
    await _renderCategoryList();

    // ── Event listeners ──
    document.getElementById('cat-page-add-btn')?.addEventListener('click', async () => {
      const name = document.getElementById('cat-page-name')?.value?.trim();
      const color = document.getElementById('cat-page-color')?.value;
      if (!name) { EasyStore.Utils.showToast('Enter a category name', 'warning'); return; }
      await addCategory(name, color);
      document.getElementById('cat-page-name').value = '';
      await _renderCategoryList();
    });

    document.getElementById('cat-seed-page-btn')?.addEventListener('click', async () => {
      await seedDefaults();
      EasyStore.Utils.showToast('Default categories loaded', 'success');
      await _renderCategoryList();
    });
  }

  async function _renderCategoryList() {
    const container = document.getElementById('cat-page-list');
    if (!container) return;
    const categories = await getCategories(true);

    if (categories.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="tag" style="width:48px;height:48px;color:var(--text-muted);"></i>
          <h3>No categories yet</h3>
          <p>Add your first category or load the defaults.</p>
        </div>`;
      lucide.createIcons();
      return;
    }

    container.innerHTML = `
      <div class="categories-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:1rem;">
        ${categories.map(c => `
          <div class="card category-card" style="padding:1rem;display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:0.75rem;">
              <span style="width:20px;height:20px;border-radius:50%;background:${EasyStore.Utils.escapeHtml(c.color)};display:inline-block;flex-shrink:0;"></span>
              <span style="font-weight:600;">${EasyStore.Utils.escapeHtml(c.name)}</span>
            </div>
            <button class="btn btn-ghost btn-sm cat-page-del" data-id="${c.id}" data-name="${EasyStore.Utils.escapeHtml(c.name)}" title="Delete">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        `).join('')}
      </div>
    `;
    lucide.createIcons();

    container.querySelectorAll('.cat-page-del').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (confirm(`Delete category "${btn.dataset.name}"?`)) {
          await deleteCategory(btn.dataset.id);
          await _renderCategoryList();
        }
      });
    });
  }

  // ── Init ──
  function init() {
    // Pre-warm cache on login
    if (uid()) getCategories();
  }

  // ── Public API ──
  return {
    init,
    render,
    getCategories,
    addCategory,
    deleteCategory,
    getDefaultCategories,
    showCategoryManager,
    seedDefaults
  };
})();
