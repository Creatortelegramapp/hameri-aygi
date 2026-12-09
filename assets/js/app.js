const imagePath = "assets/images/optimized/";

const trustTrack = document.querySelector(".trust-track");
const trustGroup = document.querySelector(".trust-group");
if (trustTrack && trustGroup) {
  const trustClone = trustGroup.cloneNode(true);
  trustClone.setAttribute("aria-hidden", "true");
  trustTrack.append(trustClone);
}
const FREE_DELIVERY = 20000;
const money = new Intl.NumberFormat("hy-AM");

let products = [];

const basketProducts = [
  { id: "basket-family", name: "Ընտանեկան թարմ զամբյուղ", price: 15000, unit: "հատ", step: 1, min: 1, image: "fresh-basket-720.webp" },
  { id: "basket-veg", name: "Բանջարեղենային զամբյուղ", price: 12000, unit: "հատ", step: 1, min: 1, image: "fresh-basket-720.webp" },
  { id: "basket-holiday", name: "Նվերային հավաքածու", price: 35000, unit: "հատ", step: 1, min: 1, image: "holiday-basket-720.webp" }
];

const categoryDetails = {
  "Չրեր": { count: 25, image: "dried-fruits-360.webp", examples: ["Ծիրանի չիր", "Խնձորի չիր", "Սև սալորաչիր", "Արմավ", "Չամիչ", "Մրգային պաստեղ"] },
  "Ընդեղեն": { count: 16, image: "nuts-360.webp", examples: ["Ընկույզ", "Նուշ", "Պիստակ", "Պնդուկ", "Քեշյու", "Դդմի մաքրած սերմեր"] },
  "Հատապտուղներ": { count: 6, image: "berries-360.webp", examples: ["Ելակ", "Հապալաս", "Ազնվամորի սառեցված", "Ելակ սառեցված"] },
  "Ձուկ և ծովամթերք": { count: 6, image: "fish-seafood-360.webp", examples: ["Թառափ", "Իշխան", "Կարմրախայտ", "Ապխտած ձուկ", "Միդիա"] },
  "Սունկ": { count: 3, image: "mushrooms-360.webp", examples: ["Շամպինյոն սունկ", "Միջին շամպինյոն", "Սպիտակ շիմեջի սունկ"] }
};

let allPurchasable = [...basketProducts];
const qs = (selector, scope = document) => scope.querySelector(selector);
const qsa = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const formatMoney = value => `${money.format(Math.round(value))} ֏`;
const formatQty = value => Number.isInteger(value) ? String(value) : String(value).replace(".", ",");
const normalize = value => String(value).toLocaleLowerCase("hy-AM").trim();
const productImage = product => /^https?:\/\//.test(product.image) ? product.image : `${imagePath}${product.image}`;
const escapeHtml = value => String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));

const safeStorage = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* memory-only demo fallback */ } }
};

let cart = safeStorage.get("hameri-demo-cart", {});
let favorites = new Set(safeStorage.get("hameri-demo-favorites", []));
let searchTerm = "";
let showAll = false;
let toastTimer;
let lastFocus;

function quantityControl(product, quantity) {
  if (!quantity) return `<button class="add-button" type="button" data-add="${product.id}">Ավելացնել</button>`;
  return `<div class="quantity-control" aria-label="${product.name} քանակ">
    <button type="button" data-decrease="${product.id}" aria-label="Պակասեցնել ${product.name}-ի քանակը">−</button>
    <span>${formatQty(quantity)} ${product.unit}</span>
    <button type="button" data-increase="${product.id}" aria-label="Ավելացնել ${product.name}-ի քանակը">+</button>
  </div>`;
}

function productCard(product) {
  const quantity = Number(cart[product.id] || 0);
  const discount = product.oldPrice ? Math.round((1 - product.price / product.oldPrice) * 100) : 0;
  return `<article class="product-card" data-product-id="${product.id}">
    <div class="product-media">
      ${discount ? `<span class="discount-badge">-${discount}%</span>` : ""}
      <button class="favorite-button ${favorites.has(product.id) ? "is-active" : ""}" type="button" data-favorite="${product.id}" aria-label="${favorites.has(product.id) ? "Հեռացնել ընտրյալներից" : "Ավելացնել ընտրյալներին"}" aria-pressed="${favorites.has(product.id)}">${favorites.has(product.id) ? "♥" : "♡"}</button>
      <img src="${productImage(product)}" width="600" height="600" alt="${escapeHtml(product.name)}" loading="lazy">
    </div>
    <div class="product-body"><h3 title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</h3><div class="product-meta">Փաթեթ՝ ${escapeHtml(product.unit)}</div><div class="price-row"><b>${formatMoney(product.price)} / ${escapeHtml(product.unit)}</b>${product.oldPrice ? `<del>${formatMoney(product.oldPrice)}</del>` : ""}</div><div class="add-control">${quantityControl(product, quantity)}</div></div>
  </article>`;
}

function productMatches(product, term) {
  if (!term) return true;
  const aliases = Array.isArray(product.aliases) ? product.aliases : [product.aliases];
  const haystack = [product.name, product.category, ...aliases].map(normalize).join(" ");
  return normalize(term).split(/\s+/).every(part => haystack.includes(part));
}

function renderProducts() {
  const filtered = products.filter(product => productMatches(product, searchTerm));
  const visible = searchTerm || showAll ? filtered : filtered.slice(0, 6);
  qs("#product-grid").innerHTML = visible.map(productCard).join("");
  qs("#product-grid").hidden = filtered.length === 0;
  qs("#product-empty").hidden = filtered.length !== 0;
  qs("#search-status").textContent = searchTerm ? `«${searchTerm}» որոնմամբ գտնվեց ${filtered.length} ապրանք` : "";
  qs(".show-all").textContent = showAll ? "Ցույց տալ քիչ" : "Տեսնել ամբողջ ընտրանին";
  qs(".show-all").hidden = Boolean(searchTerm);
}

function cartStats() {
  return Object.entries(cart).reduce((stats, [id, quantity]) => {
    const product = allPurchasable.find(item => item.id === id);
    if (product && quantity > 0) { stats.total += product.price * quantity; stats.count += 1; }
    return stats;
  }, { total: 0, count: 0 });
}

function updateCart(productId, direction) {
  const product = allPurchasable.find(item => item.id === productId);
  if (!product) return;
  const current = Number(cart[productId] || 0);
  const next = direction === "add" ? (current || product.min) : direction === "increase" ? current + product.step : current - product.step;
  if (next < product.min) delete cart[productId]; else cart[productId] = Number(next.toFixed(2));
  safeStorage.set("hameri-demo-cart", cart);
  renderProducts();
  renderCart();
  if (direction === "add") showToast(`${product.name} ավելացվեց զամբյուղում`);
}

function renderCart() {
  const { total, count } = cartStats();
  qs("#header-cart-total").textContent = formatMoney(total);
  qs("#header-cart-count").textContent = count;
  qs("#header-cart-badge").textContent = count;
  qs("#header-cart-badge").hidden = count === 0;
  qs("#bottom-cart-count").textContent = count;
  qs("#drawer-total").textContent = formatMoney(total);
  const percent = Math.min(100, Math.round(total / FREE_DELIVERY * 100));
  qs("#progress-bar").style.width = `${percent}%`;
  qs("#progress-percent").textContent = `${percent}%`;
  qs("#progress-message").textContent = total >= FREE_DELIVERY ? "Անվճար առաքման շեմը լրացված է" : `Անվճար առաքմանը մնացել է ${formatMoney(FREE_DELIVERY - total)}`;
  const entries = Object.entries(cart).filter(([, quantity]) => quantity > 0);
  qs("#cart-empty").hidden = entries.length > 0;
  qs("#cart-items").innerHTML = entries.map(([id, quantity]) => {
    const product = allPurchasable.find(item => item.id === id);
    if (!product) return "";
    return `<article class="cart-item"><img src="${productImage(product)}" width="72" height="72" alt=""><div><h3>${product.name}</h3><small>${formatMoney(product.price)} / ${product.unit}</small>${quantityControl(product, Number(quantity))}</div><span class="cart-item-total">${formatMoney(product.price * quantity)}</span></article>`;
  }).join("");
}

function toggleFavorite(productId) {
  favorites.has(productId) ? favorites.delete(productId) : favorites.add(productId);
  safeStorage.set("hameri-demo-favorites", [...favorites]);
  qs("#favorite-count").textContent = favorites.size;
  renderProducts();
  showToast(favorites.has(productId) ? "Ավելացվեց ընտրյալներին" : "Հեռացվեց ընտրյալներից");
}

function setSearch(value, shouldScroll = false) {
  searchTerm = value.trim();
  qs("#site-search").value = value;
  qs(".search-clear").hidden = !searchTerm;
  renderProducts();
  if (shouldScroll) qs("#selection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function openCart(trigger) {
  lastFocus = trigger || document.activeElement;
  qs("#cart-dialog").showModal();
  requestAnimationFrame(() => qs(".cart-close").focus());
}

function closeCart() {
  qs("#cart-dialog").close();
  lastFocus?.focus();
}

function openInfoModal(title, eyebrow, content) {
  lastFocus = document.activeElement;
  qs("#modal-content").innerHTML = `${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ""}<h2 id="modal-title">${title}</h2>${content}`;
  qs("#info-dialog").showModal();
  requestAnimationFrame(() => qs(".modal-close").focus());
}

function closeInfoModal() {
  qs("#info-dialog").close();
  lastFocus?.focus();
}

function showToast(message) {
  const toast = qs("#toast");
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2300);
}

function showCategoryPreview(name) {
  const category = categoryDetails[name];
  if (!category) return;
  openInfoModal(name, `${category.count} ապրանք Excel կատալոգից`, `<div class="category-modal-image"><img src="${imagePath}${category.image}" width="360" height="360" alt="${name}"></div><p>Բաժինը ներառված է հաստատված տեսականու մեջ։ Գները և առկայությունը կլրացվեն վերջնական հաստատումից հետո։</p><ul class="modal-list">${category.examples.map(item => `<li>${item}</li>`).join("")}</ul>`);
}

function showBasketDetails(type) {
  const content = {
    family: ["Ընտանեկան թարմ զամբյուղ", ["Խնձոր — 2 կգ", "Նարինջ — 1.5 կգ", "Բանան — 1 կգ", "Նուռ — 1 կգ", "Սեզոնային ընտրանի — մոտ 2.5 կգ"]],
    vegetable: ["Բանջարեղենային զամբյուղ", ["Կարտոֆիլ — 2 կգ", "Լոլիկ — 1 կգ", "Վարունգ — 1 կգ", "Կանաչեղեն — 2 փաթեթ", "Գազար և սոխ — 2 կգ"]],
    holiday: ["Նվերային հավաքածու", ["Արքայախնձոր", "Նարինջ և մանդարին", "Խնձոր և տանձ", "Խաղող", "Նուռ", "Տոնական ձևավորում"]]
  }[type];
  openInfoModal(content[0], "Ցուցադրական պարունակություն", `<p>Վերջնական պարունակությունը և քաշը կհաստատվեն պատվերի համաձայնեցման ժամանակ։</p><ul class="modal-list">${content[1].map(item => `<li>${item}</li>`).join("")}</ul>`);
}

function showCustomBasketForm() {
  openInfoModal("Ստեղծել իմ զամբյուղը", "Միայն ցուցադրական UI", `<p>Տվյալները չեն պահվում և որևէ տեղ չեն ուղարկվում։</p><form class="demo-form" id="custom-basket-form"><label>Նպատակ<select required><option value="">Ընտրել</option><option>Ընտանիքի համար</option><option>Նվեր</option><option>Տոնական սեղան</option></select></label><label>Նախընտրելի բյուջե<input type="number" min="5000" step="1000" placeholder="օր.՝ 20 000 ֏" required></label><label>Ցանկալի պարունակություն<textarea placeholder="Նշիր նախընտրած մթերքը կամ բացառությունները"></textarea></label><label>Հեռախոս<input type="tel" inputmode="tel" placeholder="Չի պահպանվելու" required></label><small>Frontend ցուցադրություն է․ իրական հայտ չի ստեղծվում։</small><button class="button" type="submit">Դիտել հաստատումը</button></form>`);
}

function showFavorites() {
  const selected = products.filter(product => favorites.has(product.id));
  openInfoModal("Ընտրյալներ", "Տեղային demo state", selected.length ? `<ul class="modal-list">${selected.map(item => `<li>${item.name} — ${formatMoney(item.price)} / ${item.unit}</li>`).join("")}</ul>` : `<div class="empty-state"><span aria-hidden="true">♡</span><h3>Ընտրյալներ դեռ չկան</h3><p>Սեղմիր ապրանքի սրտիկը՝ այն այստեղ պահելու համար։</p></div>`);
}

function initHeroSlider() {
  const slider = qs(".hero-slider");
  if (!slider) return;
  const slides = qsa(".hero-slide", slider);
  const dots = qsa("[data-hero-slide]", slider);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let activeIndex = 0;
  let autoplayTimer;
  let pointerStart;

  const showSlide = index => {
    activeIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => {
      const active = slideIndex === activeIndex;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
    });
    dots.forEach((dot, dotIndex) => {
      const active = dotIndex === activeIndex;
      dot.classList.toggle("is-active", active);
      if (active) dot.setAttribute("aria-current", "true"); else dot.removeAttribute("aria-current");
    });
    qs(".hero-counter b", slider).textContent = activeIndex + 1;
  };

  const stopAutoplay = () => clearInterval(autoplayTimer);
  const startAutoplay = () => {
    stopAutoplay();
    if (!reducedMotion.matches && !document.hidden) autoplayTimer = setInterval(() => showSlide(activeIndex + 1), 6500);
  };
  const selectSlide = index => { showSlide(index); startAutoplay(); };

  qs(".hero-prev", slider).addEventListener("click", () => selectSlide(activeIndex - 1));
  qs(".hero-next", slider).addEventListener("click", () => selectSlide(activeIndex + 1));
  dots.forEach(dot => dot.addEventListener("click", () => selectSlide(Number(dot.dataset.heroSlide))));
  slider.addEventListener("mouseenter", stopAutoplay);
  slider.addEventListener("mouseleave", startAutoplay);
  slider.addEventListener("focusin", stopAutoplay);
  slider.addEventListener("focusout", event => { if (!slider.contains(event.relatedTarget)) startAutoplay(); });
  slider.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") selectSlide(activeIndex - 1);
    if (event.key === "ArrowRight") selectSlide(activeIndex + 1);
  });
  slider.addEventListener("pointerdown", event => { pointerStart = { x: event.clientX, y: event.clientY }; });
  slider.addEventListener("pointerup", event => {
    if (!pointerStart) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) selectSlide(activeIndex + (dx < 0 ? 1 : -1));
  });
  document.addEventListener("visibilitychange", () => document.hidden ? stopAutoplay() : startAutoplay());
  reducedMotion.addEventListener?.("change", startAutoplay);
  startAutoplay();
}

function renderApiCategories(categories) {
  const grid = qs(".category-grid");
  if (!grid) return;
  grid.innerHTML = categories.map(category => {
    const categoryImage = Array.isArray(category.media_url) ? category.media_url[0] : category.media_url;
    const image = categoryImage || category.products?.find(product => product.status === "active")?.media_urls?.[0] || `${imagePath}fresh-basket-360.webp`;
    return `<button class="category-card" type="button" data-category-search="${escapeHtml(category.name)}"><img src="${image}" width="360" height="360" alt="${escapeHtml(category.name)}"><b>${escapeHtml(category.name)}</b></button>`;
  }).join("");
}

function applyAppInfo(app) {
  if (!app?.phone) return;
  const phone = String(app.phone).trim();
  const tel = phone.startsWith("0") ? `+374${phone.slice(1)}` : phone;
  qsa(".phone-button, .footer-contact").forEach(button => {
    button.removeAttribute("data-demo-message");
    button.dataset.phoneLink = tel;
    if (button.matches(".phone-button")) button.querySelector("span").textContent = phone;
    else button.textContent = phone;
  });
}

async function loadApiCatalog() {
  const grid = qs("#product-grid");
  grid.innerHTML = `<div class="catalog-loading" role="status">Բեռնվում է իրական ապրանքատեսականին…</div>`;
  try {
    const catalog = await window.HameriApi.loadCatalog();
    products = catalog.products;
    allPurchasable = [...products, ...basketProducts];
    cart = Object.fromEntries(Object.entries(cart).filter(([id, quantity]) => products.some(product => product.id === id) && quantity > 0));
    favorites = new Set([...favorites].filter(id => products.some(product => product.id === id)));
    safeStorage.set("hameri-demo-cart", cart);
    safeStorage.set("hameri-demo-favorites", [...favorites]);
    renderApiCategories(catalog.categories);
    applyAppInfo(catalog.app);
    qs("#favorite-count").textContent = favorites.size;
    renderProducts();
    renderCart();
  } catch (error) {
    grid.hidden = true;
    const empty = qs("#product-empty");
    empty.hidden = false;
    empty.innerHTML = `<span aria-hidden="true">!</span><h3>Չհաջողվեց բեռնել ապրանքները</h3><p>Ստուգեք կապը և փորձեք թարմացնել էջը։</p>`;
    showToast("Backend-ի հետ կապը ժամանակավորապես անհասանելի է");
    console.error("Hameri API bootstrap failed", error);
  }
}

document.addEventListener("click", event => {
  const target = event.target.closest("button, a");
  if (!target) return;
  if (target.matches("[data-add]")) updateCart(target.dataset.add, "add");
  if (target.matches("[data-increase]")) updateCart(target.dataset.increase, "increase");
  if (target.matches("[data-decrease]")) updateCart(target.dataset.decrease, "decrease");
  if (target.matches("[data-favorite]")) toggleFavorite(target.dataset.favorite);
  if (target.matches(".show-all")) { showAll = !showAll; renderProducts(); }
  if (target.matches(".cart-open")) openCart(target);
  if (target.matches(".cart-close")) closeCart();
  if (target.matches(".modal-close")) closeInfoModal();
  if (target.matches(".favorites-open")) showFavorites();
  if (target.matches(".search-clear")) { setSearch(""); qs("#site-search").focus(); }
  if (target.matches("[data-category-search]")) setSearch(target.dataset.categorySearch, true);
  if (target.matches("[data-category-preview]")) showCategoryPreview(target.dataset.categoryPreview);
  if (target.matches("[data-scroll-target]")) qs(target.dataset.scrollTarget)?.scrollIntoView({ behavior: "smooth", block: "start" });
  if (target.matches(".basket-details")) showBasketDetails(target.dataset.basket);
  if (target.matches(".add-basket")) updateCart(target.dataset.id, "add");
  if (target.matches(".custom-basket-open")) showCustomBasketForm();
  if (target.matches(".checkout-demo")) showToast("Պատվերի ձևակերպումը backend-ի հետ չի կապվում այս փուլում");
  if (target.matches("[data-demo-message]")) showToast(target.dataset.demoMessage);
  if (target.matches("[data-phone-link]")) window.location.href = `tel:${target.dataset.phoneLink}`;
  if (target.matches("[data-demo-link]")) { event.preventDefault(); showToast("Այս հղումը ցուցադրական է և առանձին էջ դեռ չունի"); }
  if (target.matches(".menu-toggle")) {
    const menu = qs("#mobile-menu");
    const opening = menu.hidden;
    menu.hidden = !opening;
    target.classList.toggle("is-open", opening);
    target.setAttribute("aria-expanded", String(opening));
  }
  if (target.matches("#mobile-menu a")) {
    qs("#mobile-menu").hidden = true;
    qs(".menu-toggle").classList.remove("is-open");
    qs(".menu-toggle").setAttribute("aria-expanded", "false");
  }
});

qs("#site-search").addEventListener("input", event => setSearch(event.target.value));
qs(".search-form").addEventListener("submit", event => { event.preventDefault(); setSearch(qs("#site-search").value, true); });

document.addEventListener("submit", event => {
  if (!event.target.matches("#custom-basket-form")) return;
  event.preventDefault();
  qs("#modal-content").innerHTML = `<div class="empty-state"><span aria-hidden="true">✓</span><h2 id="modal-title">Ցուցադրական հայտը պատրաստ է</h2><p>Ոչ մի տվյալ չի պահպանվել կամ ուղարկվել։ Backend ինտեգրումից հետո այստեղ կլինի իրական հաստատման հոսքը։</p></div>`;
});

qsa("dialog").forEach(dialog => dialog.addEventListener("click", event => {
  if (event.target !== dialog || dialog.id === "cart-dialog") return;
  closeInfoModal();
}));

qs("#favorite-count").textContent = favorites.size;
initHeroSlider();
renderCart();
loadApiCatalog();
