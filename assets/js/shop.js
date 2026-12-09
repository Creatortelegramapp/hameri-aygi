(() => {
  'use strict';
  let products = [];
  let byId = {};
  let collectionGroups = [];
  const CONTACT_PHONE = '+374 44 15 25 45';
  const CONTACT_TEL = '+37444152545';
  const MIN_ORDER = 20000;
  const money = value => `${new Intl.NumberFormat('fr-FR').format(Math.round(value)).replace(/\u202f/g,' ')} AMD`;
  const productMoney = value => `${new Intl.NumberFormat('fr-FR').format(Math.round(value)).replace(/\u202f/g,' ')} AMD`;
  const qLabel = (q, product) => {
    const measure = product.measure || { amount: 1, label: product.unit || 'հատ', decimals: 0 };
    const amount = q * measure.amount;
    const value = measure.decimals ? amount.toFixed(measure.decimals).replace(/\.?0+$/, '').replace('.', ',') : String(Math.round(amount));
    return `${value} ${measure.label}`;
  };
  const escapeHtml = text => String(text).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const normalize = value => String(value || '').toLocaleLowerCase('hy-AM').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\u0531-\u0587]+/g,' ').trim();
  const STORAGE = 'hameri-shop-v2';
  const incoming = new URLSearchParams(location.search);
  const showAll = incoming.get('all') === '1';
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORAGE)) || {}; } catch { return {}; } })();
  const state = {
    category: (showAll || incoming.has('q')) ? 'Ամբողջ տեսականին' : (incoming.get('category') || saved.category || 'Ամբողջ տեսականին'), collection:(showAll || incoming.has('q')) ? '' : (incoming.get('collection') || saved.collection || ''), query:incoming.get('q') || '', sort:saved.sort || 'recommended', view:saved.view || 'grid', favorites:new Set(saved.favorites || []),
    cart: saved.cart || {},
    chosen:{}, filters:showAll?{origin:[],discount:false,seasonal:false,available:true,maxPrice:35000}:{origin:saved.filters?.origin || [],discount:!!saved.filters?.discount,seasonal:!!saved.filters?.seasonal,available:saved.filters?.available !== false,maxPrice:saved.filters?.maxPrice || 35000}, favoritesOnly:showAll?false:incoming.get('favorites') === '1'
  };
  let categories = [['Ամբողջ տեսականին','⌂']];
  let featured = [];
  const PAGE_SIZE = 24;
  let visibleLimit = PAGE_SIZE;
  const el = id => document.getElementById(id);
  const grid = el('product-grid'), loading = el('loading-state'), empty = el('empty-state'), search = el('catalog-search-input');
  let toastTimer;

  function save() {
    localStorage.setItem(STORAGE, JSON.stringify({category:state.category,collection:state.collection,sort:state.sort,view:state.view,favorites:[...state.favorites],cart:state.cart,filters:state.filters}));
  }
  function toast(message) {
    const node = el('shop-toast'); node.textContent = message; node.classList.add('is-visible'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>node.classList.remove('is-visible'),2100);
  }
  function queryMatches(product, raw) {
    const query = normalize(raw); if (!query) return true;
    const haystack = normalize(`${product.name} ${product.category} ${product.subcategory} ${product.origin} ${product.aliases}`);
    if (haystack.includes(query)) return true;
    const compact = query.replace(/\s/g,''); if (compact.length > 2 && haystack.replace(/\s/g,'').includes(compact)) return true;
    return query.split(' ').every(word => word.length < 3 || haystack.split(' ').some(token => token.startsWith(word) || editDistance(token,word) <= 1));
  }
  function editDistance(a,b) {
    if (Math.abs(a.length-b.length)>1) return 2; const row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const hold=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=hold;}} return row[b.length];
  }
  function categoryIcon(name) {
    if (/ամբողջ/i.test(name)) return '⌂';
    if (/հավաքած|զամբյուղ/i.test(name)) return '🎁';
    if (/ձուկ|ձկ/i.test(name)) return '🐟';
    if (/հատապտուղ/i.test(name)) return '🍓';
    if (/չիր|չր/i.test(name)) return '🍑';
    if (/ընդեղ|ընկույզ/i.test(name)) return '🥜';
    if (/կանաչ/i.test(name)) return '🌿';
    if (/բանջար/i.test(name)) return '🥕';
    if (/արևադարձ|էկզոտիկ/i.test(name)) return '🥭';
    if (/միրգ|մրգ/i.test(name)) return '🍎';
    if (/զեղչ/i.test(name)) return '🏷';
    return '•';
  }
  function categoryMatches(p) {
    if(state.query) return true;
    if(state.favoritesOnly) return state.favorites.has(p.id);
    if(state.category==='Ամբողջ տեսականին') return true;
    if(state.category==='Սեզոնային առաջարկներ') return p.badge==='Սեզոնային';
    if(state.category==='Զեղչեր') return !!p.oldPrice;
    if(/հավաքած|զամբյուղ/i.test(state.category)) return state.collection ? p.collections?.some(collection => collection.id === state.collection) : false;
    return p.category===state.category;
  }
  function filteredProducts() {
    const result=products.filter(p => categoryMatches(p) && queryMatches(p,state.query) && p.price<=state.filters.maxPrice && (!state.filters.available || p.available) && (!state.filters.discount || p.oldPrice) && (!state.filters.seasonal || p.badge==='Սեզոնային') && (!state.filters.origin.length || state.filters.origin.some(o => o==='local'?p.local:!p.local)));
    return result.sort((a,b)=> state.sort==='price-asc'?a.price-b.price:state.sort==='price-desc'?b.price-a.price:state.sort==='name'?a.name.localeCompare(b.name,'hy'):state.sort==='popular'?b.popular-a.popular:b.popular-a.popular);
  }
  function renderNavigation() {
    el('category-list').innerHTML=categories.map(([name])=>`<button class="category-nav-button ${state.category===name&&!state.favoritesOnly?'is-active':''}" type="button" data-category="${escapeHtml(name)}"><span class="category-icon" aria-hidden="true">${categoryIcon(name)}</span><span>${escapeHtml(name)}</span>${state.category===name&&!state.favoritesOnly?'<span class="category-selected" aria-hidden="true">✓</span>':''}</button>`).join('');
    el('mobile-category-rail').innerHTML=featured.map(([name,image])=>`<button class="shop-category-card ${state.category===name&&!state.favoritesOnly?'is-active':''}" type="button" data-category="${escapeHtml(name)}"><img src="${image}" width="360" height="360" alt="" loading="eager"><span>${escapeHtml(name)}</span></button>`).join('');
    requestAnimationFrame(updateCategoryScrollButtons);
  }
  function updateCategoryScrollButtons() {
    const rail = el('mobile-category-rail');
    if (!rail) return;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const styles = getComputedStyle(rail);
    const startInset = Number.parseFloat(styles.paddingLeft) || 0;
    const endInset = Number.parseFloat(styles.paddingRight) || 0;
    const previous = document.querySelector('[data-category-scroll="-1"]');
    const next = document.querySelector('[data-category-scroll="1"]');
    if (previous) previous.disabled = rail.scrollLeft <= startInset + 2;
    if (next) next.disabled = rail.scrollLeft >= maxScroll - endInset - 2;
  }
  function badgeClass(p){return p.badge==='Զեղչ'?' discount':'';}
  function renderCard(p) {
    const chosen=state.chosen[p.id] ?? state.cart[p.id] ?? p.min; const inCart=!!state.cart[p.id];
    const fishInfo = p.isFish ? `<p class="product-fish-details"><b>${productMoney(p.price)} / կգ</b><span>Մեկ ձկան քաշը՝ ${escapeHtml(p.fishWeightRange)}</span></p>` : '';
    const priceCaption = p.isFish ? '<small class="price-caption">Ընտրված քաշի հաշվարկը</small>' : '';
    return `<article class="shop-product-card${p.isFish?' is-fish':''}" data-product="${p.id}"><div class="shop-product-media"><img src="${p.image}" width="600" height="600" alt="${escapeHtml(p.name)}" loading="lazy">${p.badge?`<span class="product-badge${badgeClass(p)}">${escapeHtml(p.badge)}</span>`:''}<button class="shop-favorite ${state.favorites.has(p.id)?'is-active':''}" type="button" data-favorite="${p.id}" aria-label="${state.favorites.has(p.id)?'Հեռացնել սիրելիներից':'Ավելացնել սիրելիներին'}">${state.favorites.has(p.id)?'♥':'♡'}</button></div><div class="shop-product-info"><h3 title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</h3><p class="shop-product-origin">${escapeHtml(p.origin)}${p.available?'':' · Սպառված'}</p>${fishInfo}<p class="shop-product-price">${priceCaption}<b>${productMoney(p.price * chosen)}</b>${p.oldPrice?`<del>${productMoney(p.oldPrice * chosen)}</del>`:''}</p><div class="product-quantity"><button type="button" data-qty="minus" data-id="${p.id}" aria-label="Նվազեցնել">−</button><output>${qLabel(chosen,p)}</output><button type="button" data-qty="plus" data-id="${p.id}" aria-label="Ավելացնել">+</button></div><button class="product-add ${inCart?'is-added':''}" type="button" data-add="${p.id}" ${p.available?'':'disabled'}>${p.available?(inCart?'✓ Զամբյուղում է':'🛒 Ավելացնել զամբյուղ'):'Սպառված է'}</button></div></article>`;
  }
  function renderCollectionCard(collection) {
    const calculatedTotal = collection.productIds.reduce((sum, id) => sum + (byId[id]?.price || 0), 0);
    const total = collection.price > 0 ? collection.price : calculatedTotal;
    const discounted = total * .95;
    return `<article class="shop-collection-card"><button type="button" data-collection="${escapeHtml(collection.id)}" title="${escapeHtml(collection.name)}"><span class="shop-collection-media"><img src="${collection.image}" width="600" height="600" alt="${escapeHtml(collection.name)}" loading="lazy"></span><strong class="shop-collection-name">${escapeHtml(collection.name)}</strong><span class="shop-collection-info"><span class="shop-collection-price"><del>${money(total)}</del><b>${money(discounted)}</b><em>−5%</em></span><span class="shop-collection-meta"><b>${collection.productIds.length} ապրանք</b><small>Տեսնել ապրանքները</small></span></span></button></article>`;
  }
  function renderCustomGiftPoster() {
    return `<article class="custom-gift-poster"><div class="custom-gift-visual"><img src="assets/images/optimized/gift-newyear-custom-poster-v2.webp" width="1752" height="720" alt="Ամանորյա ձևավորմամբ անհատական մրգային նվեր-զամբյուղ" loading="eager"></div><div class="custom-gift-copy"><p class="custom-gift-eyebrow">Անհատական ամանորյա նվեր</p><h3>Մրգային զամբյուղ՝ քո ընտրությամբ</h3><p class="custom-gift-lead">Ասա՝ ում համար է նվերը և ինչ բյուջե ունես․ մենք կկազմենք ու գեղեցիկ կձևավորենք միայն քո պատվերի համար։</p><ul><li><span>✓</span><b>Սկսած 20 000 AMD-ից</b></li><li><span>✓</span><b>Ընտրված թարմ մրգեր</b></li><li><span>✓</span><b>Ծաղիկ և անակնկալ նվեր</b></li><li><span>✓</span><b>Պատվիրել առնվազն 1 օր առաջ</b></li></ul><a class="custom-gift-call" data-backend-phone-link href="tel:+37444152545"><span>Պատվիրել զանգով</span><strong data-backend-phone-text>+374 44 15 25 45</strong></a><small>Կազմը, ձևավորումը և վերջնական արժեքը համաձայնեցվում են զանգով։</small></div></article>`;
  }
  function renderProducts({announce=false}={}) {
    const isCollectionsRoot = /հավաքած|զամբյուղ/i.test(state.category) && !state.collection;
    if (isCollectionsRoot) {
      grid.classList.remove('is-list');
      grid.classList.add('is-custom-gift');
      grid.innerHTML = renderCustomGiftPoster();
      empty.hidden = true;
      grid.hidden = false;
      el('load-more').hidden = true;
      el('result-count').textContent = 'Պատրաստվում է անհատապես';
      el('result-title').textContent = 'Նվեր-զամբյուղ';
      document.querySelector('.toolbar-actions').hidden = true;
      renderActiveFilters();
      if (announce) toast('Նվեր-զամբյուղը պատրաստվում է քո ցանկությամբ');
      return;
    }
    grid.classList.remove('is-custom-gift');
    document.querySelector('.toolbar-actions').hidden = false;
    const result=filteredProducts();
    const visible = result.slice(0, visibleLimit);
    const isEmptyCollection = !result.length && /հավաքած|զամբյուղ/i.test(state.category);
    grid.classList.toggle('is-list',state.view==='list'); grid.innerHTML=visible.map(renderCard).join(''); empty.hidden=!!result.length; grid.hidden=!result.length;
    empty.innerHTML = isEmptyCollection
      ? '<span>🎁</span><h2>Հավաքածուները դեռ չեն հրապարակվել</h2><p>Backend-ը դեռ չի վերադարձնում app 26-ի հավաքածուների տվյալները։</p><button type="button" id="collection-retry">Ստուգել կրկին</button>'
      : '<span>⌕</span><h2>Ապրանք չգտնվեց</h2><p>Փորձիր այլ բառ կամ մաքրիր ակտիվ զտիչները։</p><button type="button" id="empty-reset">Մաքրել որոնումը և զտիչները</button>';
    const loadMore = el('load-more');
    loadMore.hidden = visible.length >= result.length;
    loadMore.textContent = `Բեռնել ավելին (${result.length - visible.length})`;
    const activeCollection = collectionGroups.find(collection => collection.id === state.collection);
    el('result-count').textContent=`${result.length} ապրանք`; el('result-title').textContent=state.query?`Որոնման արդյունքներ՝ «${state.query}»`:activeCollection?.name || (state.favoritesOnly?'Սիրելի ապրանքներ':state.category==='Ամբողջ տեսականին'?'Բոլոր ապրանքները':state.category);
    document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('is-active',b.dataset.view===state.view)); renderActiveFilters();
    if(announce) toast(result.length?`Գտնվեց ${result.length} ապրանք`:'Համապատասխան ապրանք չգտնվեց');
  }
  function renderActiveFilters() {
    const chips=[]; if(state.collection) chips.push(['collection','← Բոլոր հավաքածուները']); if(state.query) chips.push(['query',`Որոնում՝ ${state.query}`]); state.filters.origin.forEach(v=>chips.push([`origin:${v}`,v==='local'?'Տեղական':'Ներմուծված'])); if(state.filters.discount)chips.push(['discount','Զեղչված']); if(state.filters.seasonal)chips.push(['seasonal','Սեզոնային']); if(state.filters.maxPrice<35000)chips.push(['price',`Մինչև ${money(state.filters.maxPrice)}`]);
    el('active-filters').innerHTML=chips.map(([key,label])=>`<button class="filter-chip" type="button" data-remove-filter="${key}">${escapeHtml(label)} ×</button>`).join(''); const count=chips.length-(state.query?1:0); el('filter-count').hidden=!count; el('filter-count').textContent=count;
  }
  function cartMetrics(){const entries=Object.entries(state.cart).filter(([id,q])=>byId[id]&&q>0);return{count:entries.length,total:entries.reduce((sum,[id,q])=>sum+byId[id].price*q,0)};}
  function buildTelegramOrderMessage(phone, comment) {
    const entries = Object.entries(state.cart).filter(([id, quantity]) => byId[id] && quantity > 0);
    const productLines = entries.map(([id, quantity], index) => {
      const product = byId[id];
      return `${index + 1}. ${product.name} — ${qLabel(quantity, product)} — ${money(product.price * quantity)}`;
    });
    const total = entries.reduce((sum, [id, quantity]) => sum + byId[id].price * quantity, 0);
    const orderedAt = new Intl.DateTimeFormat('hy-AM', {
      timeZone: 'Asia/Yerevan',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date());
    return [
      '🛒 Նոր պատվեր — Hameri Aygi',
      '',
      `📞 Հեռախոս՝ ${phone}`,
      `📦 Ապրանքների տեսակներ՝ ${entries.length}`,
      ...productLines,
      '',
      `💰 Ընդհանուր՝ ${money(total)}`,
      ...(comment ? ['', `📝 Մեկնաբանություն՝ ${comment}`] : []),
      '',
      `🕒 ${orderedAt}`
    ].join('\n').slice(0, 4000);
  }
  function updateCartUI() {
    const {count,total}=cartMetrics(), remain=Math.max(0,MIN_ORDER-total), percent=Math.min(100,total/MIN_ORDER*100); document.querySelectorAll('[data-cart-count]').forEach(n=>n.textContent=count); document.querySelectorAll('[data-cart-total]').forEach(n=>n.textContent=money(total));
    const msg=total>=MIN_ORDER?'Պատվերը պատրաստ է հաստատման․ առաքումն անվճար է։':`Պատվերի նվազագույնը <b>${money(MIN_ORDER)}</b> է։ Ավելացրու ևս <b>${money(remain)}</b>։`; document.querySelectorAll('[data-delivery-message]').forEach(n=>n.innerHTML=msg); document.querySelectorAll('.free-progress>div span,.drawer-progress>div i,.dock-delivery>div i').forEach(n=>n.style.width=`${percent}%`); el('mobile-cart-dock').hidden=count===0; renderCartDrawer(); syncOrderEligibility(); save();
  }
  function syncOrderEligibility() {
    const form = el('guest-order-form');
    if (!form) return;
    const submit = form.querySelector('button[type=submit]');
    const status = el('order-status');
    const {count,total} = cartMetrics();
    const eligible = count > 0 && total >= MIN_ORDER;
    const sending = submit.dataset.sending === 'true';
    submit.disabled = sending || !eligible;
    if (!sending) submit.textContent = eligible ? 'Հաստատել պատվերը' : `Նվազագույնը՝ ${money(MIN_ORDER)}`;
    if (!sending && !status.classList.contains('is-success') && !status.classList.contains('is-error')) {
      status.textContent = !count
        ? `Պատվերի նվազագույն գումարը ${money(MIN_ORDER)} է։`
        : eligible
          ? 'Հեռախոսահամարը պարտադիր է, մեկնաբանությունը՝ ոչ։'
          : `Պատվերը հաստատելու համար ավելացրու ևս ${money(MIN_ORDER - total)}։`;
    }
  }
  function renderCartDrawer() {
    const entries=Object.entries(state.cart).filter(([id,q])=>byId[id]&&q>0); el('cart-items').innerHTML=entries.length?entries.map(([id,q])=>{const p=byId[id];return `<article class="drawer-cart-item"><img src="${p.image}" width="68" height="68" alt=""><div><h3>${escapeHtml(p.name)}</h3><p>${qLabel(q,p)} · ${money(p.price*q)}</p></div><div><button type="button" data-cart-minus="${id}" aria-label="Նվազեցնել">−</button><button type="button" data-cart-plus="${id}" aria-label="Ավելացնել">+</button></div></article>`;}).join(''):'<div class="catalog-empty"><h2>Զամբյուղը դատարկ է</h2><p>Ավելացրու քեզ անհրաժեշտ մթերքները։</p></div>';
  }
  function updateFavorites(){el('favorite-count').textContent=state.favorites.size;el('bottom-favorite-count').textContent=state.favorites.size;el('mobile-favorite-count').textContent=state.favorites.size;save();}
  function selectCategory(name){state.category=name;state.collection='';state.favoritesOnly=false;visibleLimit=PAGE_SIZE;renderNavigation();renderProducts();closeSidebar();save();}
  function changeChosen(id,direction){const p=byId[id], current=state.chosen[id]??state.cart[id]??p.min, next=Math.max(p.min,current+(direction==='plus'?p.step:-p.step));state.chosen[id]=Number(next.toFixed(2));if(state.cart[id])state.cart[id]=state.chosen[id];renderProducts();updateCartUI();}
  function closeSidebar(){el('catalog-sidebar').classList.remove('is-open');el('sidebar-backdrop').hidden=true;document.querySelectorAll('.mobile-menu-button,.all-categories-button').forEach(button=>button.setAttribute('aria-expanded','false'));}
  function openSidebar(){el('catalog-sidebar').classList.add('is-open');el('sidebar-backdrop').hidden=false;document.querySelectorAll('.mobile-menu-button,.all-categories-button').forEach(button=>button.setAttribute('aria-expanded','true'));}
  function emphasizeDesktopSidebar(){const sidebar=el('catalog-sidebar');sidebar.classList.remove('is-highlighted');sidebar.tabIndex=-1;sidebar.scrollIntoView({behavior:'smooth',block:'start'});requestAnimationFrame(()=>{sidebar.classList.add('is-highlighted');sidebar.focus({preventScroll:true});});setTimeout(()=>sidebar.classList.remove('is-highlighted'),900);}
  function resetFilters(){state.filters={origin:[],discount:false,seasonal:false,available:true,maxPrice:35000};state.query='';search.value='';state.favoritesOnly=false;visibleLimit=PAGE_SIZE;syncFilterForm();renderNavigation();renderProducts();save();}
  function syncFilterForm(){const form=el('filter-form');form.querySelectorAll('[name=origin]').forEach(i=>i.checked=state.filters.origin.includes(i.value));form.discount.checked=state.filters.discount;form.seasonal.checked=state.filters.seasonal;form.available.checked=state.filters.available;el('price-range').value=state.filters.maxPrice;el('price-output').textContent=money(state.filters.maxPrice);}

  function applyAppInfo(app) {
    document.querySelectorAll('[data-backend-phone]').forEach(node => {
      node.textContent = CONTACT_PHONE;
      node.href = `tel:${CONTACT_TEL}`;
    });
    document.querySelectorAll('[data-backend-phone-link]').forEach(node => {
      node.href = `tel:${CONTACT_TEL}`;
    });
    document.querySelectorAll('[data-backend-phone-text]').forEach(node => {
      node.textContent = CONTACT_PHONE;
    });
  }

  async function bootstrapCatalog() {
    loading.hidden = false;
    grid.hidden = true;
    empty.hidden = true;
    try {
      const catalog = await window.HameriApi.loadCatalog();
      products = catalog.products;
      collectionGroups = catalog.collections || [];
      byId = Object.fromEntries(products.map(product => [product.id, product]));
      if (state.collection && !collectionGroups.some(collection => collection.id === state.collection)) state.collection = '';
      state.cart = Object.fromEntries(Object.entries(state.cart).filter(([id, quantity]) => byId[id] && quantity > 0).map(([id, quantity]) => [id, Math.max(byId[id].min, Number(quantity) || byId[id].min)]));
      state.favorites = new Set([...state.favorites].filter(id => byId[id]));
      categories = [['Ամբողջ տեսականին','⌂'], ...catalog.categories.map(category => [category.name, '•'])];
      if (!categories.some(([name]) => /հավաքած|զամբյուղ/i.test(name))) categories.push(['Հավաքածուներ', '🎁']);
      if (!categories.some(([name]) => name === state.category)) state.category = 'Ամբողջ տեսականին';
      const featuredCategories = [...catalog.categories];
      const collectionCategory = catalog.categories.find(category => /հավաքած|զամբյուղ/i.test(category.name));
      if (collectionCategory && !featuredCategories.some(category => category.id === collectionCategory.id)) featuredCategories.push(collectionCategory);
      featured = featuredCategories.map(category => {
        const product = catalog.products.find(item => item.categoryId === Number(category.id));
        const categoryImage = Array.isArray(category.media_url) ? category.media_url[0] : category.media_url;
        return [category.name, categoryImage || product?.image || 'assets/images/optimized/fresh-basket-360.webp'];
      });
      if (!collectionCategory) featured.push(['Հավաքածուներ', collectionGroups[0]?.image || 'assets/images/optimized/holiday-basket-360.webp']);
      const maxPrice = Math.max(35000, ...products.map(product => product.price));
      el('price-range').max = Math.ceil(maxPrice / 500) * 500;
      state.filters.maxPrice = showAll ? Number(el('price-range').max) : Math.min(state.filters.maxPrice || maxPrice, Number(el('price-range').max));
      search.value = state.query;
      loading.hidden = true;
      grid.hidden = false;
      renderNavigation();
      syncFilterForm();
      renderProducts();
      applyAppInfo(catalog.app);
      updateCartUI();
      updateFavorites();
      if (incoming.get('cart') === 'open' && !el('cart-dialog').open) el('cart-dialog').showModal();
    } catch (error) {
      loading.hidden = true;
      grid.hidden = true;
      empty.hidden = false;
      empty.innerHTML = '<span>!</span><h2>Չհաջողվեց բեռնել ապրանքները</h2><p>Ստուգեք ինտերնետ կապը և փորձեք կրկին։</p><button type="button" id="catalog-retry">Փորձել կրկին</button>';
      console.error('Hameri catalog bootstrap failed', error);
    }
  }

  document.addEventListener('click', e => {
    const category=e.target.closest('[data-category]'); if(category){selectCategory(category.dataset.category);return;}
    const collection=e.target.closest('[data-collection]'); if(collection){state.category='Հավաքածուներ';state.collection=collection.dataset.collection;visibleLimit=PAGE_SIZE;renderNavigation();renderProducts();save();return;}
    const favorite=e.target.closest('[data-favorite]'); if(favorite){const id=favorite.dataset.favorite;state.favorites.has(id)?state.favorites.delete(id):state.favorites.add(id);renderProducts();updateFavorites();toast(state.favorites.has(id)?'Ավելացվեց սիրելիներին':'Հեռացվեց սիրելիներից');return;}
    const qty=e.target.closest('[data-qty]'); if(qty){changeChosen(qty.dataset.id,qty.dataset.qty);return;}
    const add=e.target.closest('[data-add]'); if(add){const id=add.dataset.add,p=byId[id];state.cart[id]=state.chosen[id]??p.min;renderProducts();updateCartUI();toast(`${p.name}՝ զամբյուղում է`);return;}
    const cm=e.target.closest('[data-cart-minus]'); if(cm){const id=cm.dataset.cartMinus,p=byId[id];state.cart[id]=Number((state.cart[id]-p.step).toFixed(2));if(state.cart[id]<=0||state.cart[id]<p.min)delete state.cart[id];state.chosen[id]=state.cart[id]||p.min;renderProducts();updateCartUI();return;}
    const cp=e.target.closest('[data-cart-plus]'); if(cp){const id=cp.dataset.cartPlus,p=byId[id];state.cart[id]=Number(((state.cart[id]||0)+p.step).toFixed(2));state.chosen[id]=state.cart[id];renderProducts();updateCartUI();return;}
    if(e.target.closest('[data-open-cart]')){el('cart-dialog').showModal();return;} if(e.target.closest('[data-close-cart]')){el('cart-dialog').close();return;}
    if(e.target.closest('#load-more')){visibleLimit+=PAGE_SIZE;renderProducts();return;}
    if(e.target.closest('#catalog-retry')){window.HameriApi.clearCatalogCache();bootstrapCatalog();return;}
    if(e.target.closest('#collection-retry')){window.HameriApi.clearCatalogCache();bootstrapCatalog();return;}
    if(e.target.closest('#empty-reset')){resetFilters();return;}
    if(e.target.closest('.mobile-menu-button')){openSidebar();return;} if(e.target.closest('.all-categories-button')){matchMedia('(max-width:1023px)').matches?openSidebar():emphasizeDesktopSidebar();return;} if(e.target.closest('[data-close-sidebar]')||e.target===el('sidebar-backdrop')){closeSidebar();return;}
    const view=e.target.closest('[data-view]');if(view){state.view=view.dataset.view;renderProducts();save();return;}
    const remove=e.target.closest('[data-remove-filter]');if(remove){const key=remove.dataset.removeFilter;if(key==='collection')state.collection='';else if(key==='query'){state.query='';search.value='';}else if(key.startsWith('origin:'))state.filters.origin=state.filters.origin.filter(v=>v!==key.split(':')[1]);else if(key==='price')state.filters.maxPrice=35000;else state.filters[key]=false;syncFilterForm();renderProducts();save();return;}
    if(e.target.closest('[data-toast]')){toast(e.target.closest('[data-toast]').dataset.toast);return;}
  });
  function applyGlobalSearch(value,{announce=false}={}){state.query=value.trim();if(state.query){state.category='Ամբողջ տեսականին';state.collection='';state.favoritesOnly=false;}visibleLimit=PAGE_SIZE;renderNavigation();renderProducts({announce});save();}
  document.querySelector('.catalog-search').addEventListener('submit',e=>{e.preventDefault();applyGlobalSearch(search.value,{announce:true});});
  search.addEventListener('input',()=>applyGlobalSearch(search.value));
  el('sort-select').value=state.sort; el('sort-select').addEventListener('change',e=>{state.sort=e.target.value;visibleLimit=PAGE_SIZE;renderProducts();save();});
  el('filter-open').addEventListener('click',()=>{syncFilterForm();el('filter-dialog').showModal();});
  el('price-range').addEventListener('input',e=>el('price-output').textContent=money(e.target.value));
  el('filter-form').addEventListener('submit',e=>{e.preventDefault();const data=new FormData(e.currentTarget);state.filters={origin:data.getAll('origin'),discount:data.has('discount'),seasonal:data.has('seasonal'),available:data.has('available'),maxPrice:Number(el('price-range').value)};visibleLimit=PAGE_SIZE;el('filter-dialog').close();renderProducts({announce:true});save();});
  el('filter-reset').addEventListener('click',()=>setTimeout(()=>{state.filters={origin:[],discount:false,seasonal:false,available:true,maxPrice:35000};syncFilterForm();},0));
  el('guest-order-form').addEventListener('submit', async event => {
    event.preventDefault();
    const metrics = cartMetrics();
    if (!metrics.count) { toast('Զամբյուղը դատարկ է'); return; }
    const form = event.currentTarget;
    const status = el('order-status');
    if (metrics.total < MIN_ORDER) {
      const remain = MIN_ORDER - metrics.total;
      status.textContent = `Պատվերի նվազագույն գումարը ${money(MIN_ORDER)} է։ Ավելացրու ևս ${money(remain)}։`;
      status.className = 'is-error';
      toast(`Նվազագույն պատվերը՝ ${money(MIN_ORDER)}`);
      return;
    }
    const phone = form.phone.value.trim();
    const comment = form.comment.value.trim();
    form.phone.setCustomValidity(phone ? '' : 'Մուտքագրեք հեռախոսահամարը։');
    if (!phone) {
      form.phone.reportValidity();
      form.phone.focus();
      return;
    }
    const submit = form.querySelector('button[type=submit]');
    status.textContent = '';
    status.className = '';
    submit.dataset.sending = 'true';
    submit.disabled = true;
    submit.textContent = 'Ուղարկվում է Telegram…';
    try {
      await window.HameriApi.sendTelegramOrder(buildTelegramOrderMessage(phone, comment));
      state.cart = {};
      save();
      renderProducts();
      updateCartUI();
      el('cart-dialog').close();
      form.reset();
      status.textContent = 'Պատվերն ընդունված է։';
      status.className = 'is-success';
      toast('Պատվերն ուղարկվեց ✓');
    } catch (error) {
      const message = `Չհաջողվեց ուղարկել պատվերը Telegram։ Փորձեք կրկին կամ զանգահարեք ${CONTACT_PHONE}։`;
      status.textContent = message;
      status.className = 'is-error';
      toast('Ուղարկումը չհաջողվեց։ Փորձեք կրկին։');
      console.error('Telegram order notification failed', error);
    } finally {
      delete submit.dataset.sending;
      syncOrderEligibility();
    }
  });
  el('guest-order-form').phone.addEventListener('input', event => event.currentTarget.setCustomValidity(''));
  [el('favorites-link'),el('mobile-favorites'),el('bottom-favorites')].forEach(node=>node.addEventListener('click',()=>{state.favoritesOnly=true;state.category='Ամբողջ տեսականին';visibleLimit=PAGE_SIZE;renderNavigation();renderProducts({announce:true});}));
  document.querySelectorAll('[data-category-scroll]').forEach(button => button.addEventListener('click', () => {
    const rail = el('mobile-category-rail');
    const direction = Number(button.dataset.categoryScroll);
    const distance = Math.max(240, rail.clientWidth * .78);
    rail.scrollBy({ left: direction * distance, behavior: 'smooth' });
  }));
  el('mobile-category-rail').addEventListener('scroll', updateCategoryScrollButtons, { passive: true });
  window.addEventListener('resize', updateCategoryScrollButtons);
  window.addEventListener('pageshow',()=>{
    const hasIncomingView = ['all','category','q','cart','favorites'].some(key => incoming.has(key));
    const y = hasIncomingView ? 0 : Number(sessionStorage.getItem('hameri-shop-scroll') || 0);
    scrollTo(0, y);
  });
  window.addEventListener('pagehide',()=>sessionStorage.setItem('hameri-shop-scroll',scrollY));
  renderNavigation();syncFilterForm();updateCartUI();updateFavorites();bootstrapCatalog();
})();
