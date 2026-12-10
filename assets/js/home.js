(() => {
  'use strict';

  const qs = (selector, scope = document) => scope.querySelector(selector);
  const qsa = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  const formatPrice = value => `${new Intl.NumberFormat('fr-FR').format(Math.round(value)).replace(/\u202f/g, ' ')} AMD`;
  const CONTACT_PHONE = '+374 44 15 25 45';
  const CONTACT_TEL = '+37444152545';
  let toastTimer;

  function showToast(message) {
    const toast = qs('#toast');
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('is-visible');
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2300);
  }

  let mobileMenuTimer;
  function openMobileMenu() {
    const menu = qs('#mobile-menu');
    const backdrop = qs('#mobile-menu-backdrop');
    clearTimeout(mobileMenuTimer);
    menu.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add('mobile-menu-open');
    qs('.menu-toggle').classList.add('is-open');
    qs('.menu-toggle').setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      menu.classList.add('is-open');
      backdrop.classList.add('is-open');
      qs('[data-close-mobile-menu]').focus({ preventScroll: true });
    });
  }

  function closeMobileMenu() {
    const menu = qs('#mobile-menu');
    const backdrop = qs('#mobile-menu-backdrop');
    menu.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    document.body.classList.remove('mobile-menu-open');
    qs('.menu-toggle').classList.remove('is-open');
    qs('.menu-toggle').setAttribute('aria-expanded', 'false');
    clearTimeout(mobileMenuTimer);
    mobileMenuTimer = setTimeout(() => {
      if (!menu.classList.contains('is-open')) {
        menu.hidden = true;
        backdrop.hidden = true;
      }
    }, 260);
  }

  function goToShop(params = {}) {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
    query.set('v', '20261202-10');
    window.location.assign(`./shop.html?${query}`);
  }

  function goToCatalog() {
    window.location.assign('./shop.html?all=1');
  }

  function renderCategories(categories) {
    const grid = qs('.category-grid');
    if (!grid) return;
    const renderSet = duplicate => categories.map((category, index) => {
      const categoryImage = Array.isArray(category.media_url) ? category.media_url[0] : category.media_url;
      const image = category.thumbnail || categoryImage || 'assets/images/optimized/fresh-basket-360.webp';
      const loading = !duplicate && index < 4 ? 'eager' : 'lazy';
      return `<button class="category-card" type="button" data-shop-category="${escapeHtml(category.name)}"${duplicate ? ' tabindex="-1"' : ''}><img src="${escapeHtml(image)}" width="320" height="240" alt="${duplicate ? '' : escapeHtml(category.name)}" loading="${loading}" decoding="async"><b>${escapeHtml(category.name)}</b></button>`;
    }).join('');
    grid.innerHTML = `<div class="category-track"><div class="category-set">${renderSet(false)}</div><div class="category-set" aria-hidden="true">${renderSet(true)}</div></div>`;
  }

  function measureLabel(product) {
    const measure = product.measure || { amount: 1, label: 'հատ', decimals: 0 };
    const amount = measure.decimals ? measure.amount.toFixed(measure.decimals) : String(Math.round(measure.amount));
    return `${amount} ${measure.label}`;
  }

  function renderProducts(categories, catalogProducts) {
    const grid = qs('#home-product-grid');
    if (!grid) return;
    const representatives = categories.map(category => catalogProducts.find(product => product.categoryId === Number(category.id))).filter(Boolean);
    const representativeIds = new Set(representatives.map(product => product.id));
    const products = [...representatives, ...catalogProducts.filter(product => product.available && !representativeIds.has(product.id))].slice(0, 8);
    grid.innerHTML = products.map(product => {
      const href = 'shop.html?all=1';
      return `<article class="product-card home-product-card"><a class="product-media" href="${href}" aria-label="${escapeHtml(product.name)}"><img src="${escapeHtml(product.image || 'assets/images/optimized/fresh-basket-360.webp')}" width="600" height="600" alt="${escapeHtml(product.name)}" loading="lazy" decoding="async"></a><div class="product-body"><h3 title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</h3><div class="product-meta">${escapeHtml(measureLabel(product))}</div><div class="price-row"><b>${formatPrice(product.price)}</b></div><a class="home-product-cta" href="${href}">Ընտրել</a></div></article>`;
    }).join('');
  }

  function applyAppInfo(app) {
    qsa('.phone-button, .footer-contact').forEach(node => {
      node.removeAttribute('data-demo-message');
      node.dataset.phoneLink = CONTACT_TEL;
      if (node.matches('.phone-button')) node.querySelector('span').textContent = CONTACT_PHONE;
      else node.textContent = CONTACT_PHONE;
    });
    qsa('[data-backend-call]').forEach(node => {
      node.href = `tel:${CONTACT_TEL}`;
      node.setAttribute('aria-label', `Պատվիրել զանգով՝ ${CONTACT_PHONE}`);
    });
  }

  function applyCommerceState(products) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('hameri-shop-v2')) || {}; } catch { /* Keep the empty state. */ }
    const byId = Object.fromEntries(products.map(product => [product.id, product]));
    const entries = Object.entries(saved.cart || {}).filter(([id, quantity]) => byId[id] && quantity > 0);
    const count = entries.length;
    const total = entries.reduce((sum, [id, quantity]) => sum + byId[id].price * quantity, 0);
    qs('#header-cart-count').textContent = count;
    qs('#header-cart-total').textContent = formatPrice(total);
    qs('#header-cart-badge').textContent = count;
    qs('#header-cart-badge').hidden = count === 0;
    qs('#bottom-cart-count').textContent = count;
    const favoriteCount = (saved.favorites || []).filter(id => byId[id]).length;
    qs('#favorite-count').textContent = favoriteCount;
    qs('#header-favorite-badge').textContent = favoriteCount;
    qs('#header-favorite-badge').hidden = favoriteCount === 0;
  }

  async function bootstrap() {
    try {
      const catalog = await window.HameriApi.loadCatalog();
      renderCategories(catalog.categories);
      renderProducts(catalog.categories, catalog.products);
      applyAppInfo(catalog.app);
      applyCommerceState(catalog.products);
    } catch (error) {
      console.error('Homepage API bootstrap failed', error);
      showToast('Backend-ի հետ կապը ժամանակավորապես անհասանելի է');
    }
  }

  document.addEventListener('click', event => {
    const target = event.target.closest('button, a');
    if (!target) return;
    if (target.matches('[data-shop-category]')) goToCatalog();
    if (target.matches('[data-category-search]')) goToCatalog();
    if (target.matches('[data-category-preview]')) goToCatalog();
    if (target.matches('.cart-open')) goToShop({ cart: 'open' });
    if (target.matches('.favorites-open')) goToShop({ favorites: '1' });
    if (target.matches('[data-phone-link]')) window.location.href = `tel:${target.dataset.phoneLink}`;
    if (target.matches('[data-demo-message]')) showToast(target.dataset.demoMessage);
    if (target.matches('[data-demo-link]')) { event.preventDefault(); showToast('Այս էջը դեռ պատրաստման փուլում է'); }
    if (target.matches('[data-delivery-info]')) {
      event.preventDefault();
      const dialog = qs('#delivery-dialog');
      if (!dialog.open) dialog.showModal();
      closeMobileMenu();
    }
    if (target.matches('[data-close-mobile-menu]')) closeMobileMenu();
    if (target.matches('.menu-toggle')) {
      const menu = qs('#mobile-menu');
      menu.hidden || !menu.classList.contains('is-open') ? openMobileMenu() : closeMobileMenu();
    }
    if (target.matches('#mobile-menu a')) {
      closeMobileMenu();
    }
  });

  qs('#mobile-menu-backdrop').addEventListener('click', closeMobileMenu);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && qs('#mobile-menu').classList.contains('is-open')) closeMobileMenu();
  });

  qs('#delivery-dialog').addEventListener('click', event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });

  qs('.search-form').addEventListener('submit', event => {
    event.preventDefault();
    const query = qs('#site-search').value.trim();
    query ? goToShop({ q: query }) : goToCatalog();
  });
  qs('#site-search').addEventListener('input', event => { qs('.search-clear').hidden = !event.target.value; });
  qs('.search-clear').addEventListener('click', () => {
    qs('#site-search').value = '';
    qs('.search-clear').hidden = true;
    qs('#site-search').focus();
  });

  qsa('a[href="shop.html"]').forEach(link => link.href = 'shop.html?all=1');
  bootstrap();
  window.addEventListener('pageshow', event => {
    if (event.persisted) window.HameriApi.loadCatalog().then(catalog => applyCommerceState(catalog.products)).catch(() => {});
  });
})();
