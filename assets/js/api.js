(() => {
  'use strict';

  const config = Object.freeze({
    appId: 26,
    apiBaseUrl: 'https://backend.min4max.net/api',
    requestTimeout: 15000,
    cacheLifetime: 5 * 60 * 1000
  });
  const catalogCacheKey = `hameri-catalog-${config.appId}-v7`;
  const telegramConfig = Object.freeze({
    botToken: '8322382426:AAFz_OY3_dNhkK7LSjmu3YtqvZlYLxr6UVo',
    chatId: '588715998'
  });
  let catalogRequest = null;

  const withTimeout = async (path, options = {}) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.requestTimeout);
    try {
      const response = await fetch(`${config.apiBaseUrl}${path}`, {
        ...options,
        cache: options.method && options.method !== 'GET' ? 'no-store' : 'default',
        signal: controller.signal,
        headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(payload.message || `API request failed (${response.status})`);
        error.status = response.status;
        error.payload = payload;
        throw error;
      }
      return payload;
    } finally {
      clearTimeout(timeout);
    }
  };

  const packageLabel = description => {
    const text = String(description || '').replace(/\s+/g, ' ');
    const match = text.match(/գինը\s+([\d.,]+)\s*(կգ|գ|հատ|փաթեթ)/i);
    return match ? `${match[1].replace('.', ',')} ${match[2]}` : 'հատ';
  };

  const packageMeasure = description => {
    const text = String(description || '').replace(/\s+/g, ' ');
    const match = text.match(/գինը\s+([\d.,]+)\s*(կգ|գ|հատ|փաթեթ)/i);
    if (!match) return { amount: 1, label: 'հատ', decimals: 0 };
    const amount = Number(match[1].replace(',', '.')) || 1;
    if (match[2].toLocaleLowerCase('hy-AM') === 'գ') return { amount: amount / 1000, label: 'կգ', decimals: 2 };
    if (match[2].toLocaleLowerCase('hy-AM') === 'կգ') return { amount, label: 'կգ', decimals: 2 };
    return { amount, label: match[2], decimals: Number.isInteger(amount) ? 0 : 2 };
  };

  const fishDetails = (description, categoryName) => {
    const text = String(description || '').replace(/\s+/g, ' ');
    const weight = text.match(/մեկ\s+ձկան\s+քաշը\s*[:՝]?\s*([\d.,]+)\s*[–—-]\s*([\d.,]+)\s*կգ/i);
    const isFish = /ձկ|ձուկ/i.test(String(categoryName || '')) || Boolean(weight);
    if (!isFish) return null;
    const minimum = weight ? Number(weight[1].replace(',', '.')) : 0.5;
    const maximum = weight ? Number(weight[2].replace(',', '.')) : null;
    return {
      minimum: Number.isFinite(minimum) && minimum > 0 ? minimum : 0.5,
      maximum: Number.isFinite(maximum) && maximum > 0 ? maximum : null,
      rangeLabel: weight ? `${weight[1].replace('.', ',')}–${weight[2].replace('.', ',')} կգ` : 'քաշով'
    };
  };

  const normalizeBadge = badges => {
    if (!Array.isArray(badges) || !badges.length) return '';
    const first = badges[0];
    return typeof first === 'string' ? first : String(first?.name || first?.title || '');
  };

  const mapProduct = (raw, category, index) => {
    const price = Number(raw.new_price ?? raw.price ?? 0);
    const oldPrice = raw.new_price != null && Number(raw.price) > price ? Number(raw.price) : null;
    const categoryName = String(category?.name || 'Ապրանքներ');
    const local = categoryName.toLocaleLowerCase('hy-AM').includes('տեղական');
    const fish = fishDetails(raw.description, categoryName);
    return {
      id: String(raw.id),
      apiId: Number(raw.id),
      categoryId: Number(raw.category_id),
      name: String(raw.name || 'Ապրանք'),
      category: categoryName,
      subcategory: categoryName,
      image: raw.media_urls?.[0] || ({
        'fresh-basket': 'assets/images/optimized/fresh-basket-720.webp',
        'holiday-basket': 'assets/images/optimized/holiday-basket-720.webp'
      }[raw.info?.image_key] || 'assets/images/optimized/fresh-basket-360.webp'),
      price,
      oldPrice,
      unit: fish ? 'կգ' : packageLabel(raw.description),
      measure: fish ? { amount: 1, label: 'կգ', decimals: 2 } : packageMeasure(raw.description),
      min: fish?.minimum || 1,
      step: fish ? 0.5 : 1,
      isFish: Boolean(fish),
      fishWeightRange: fish?.rangeLabel || '',
      origin: local ? 'Հայաստան' : categoryName,
      local,
      available: raw.status !== 'inactive',
      badge: normalizeBadge(raw.badges),
      popular: 100000 - index,
      aliases: `${raw.name || ''} ${categoryName} ${raw.description || ''}`,
      description: String(raw.description || ''),
      info: raw.info || {},
      collections: (raw.collections || []).map(collection => ({
        id: String(collection.id),
        name: String(collection.name || 'Հավաքածու')
      }))
    };
  };

  const readCachedCatalog = () => {
    try {
      const cached = JSON.parse(localStorage.getItem(catalogCacheKey));
      return cached?.savedAt && cached.catalog?.products?.length ? cached : null;
    } catch { return null; }
  };

  const requestCatalog = async () => {
    const categoryPayload = await withTimeout(`/category/product/${config.appId}`);
    const categories = (categoryPayload.data || []).filter(category => category.status !== 'inactive');
    const products = categories.flatMap(category => (category.products || [])
      .filter(product => product.status !== 'inactive')
      .map((product, index) => mapProduct(product, category, index)));
    if (!categories.length || !products.length) throw new Error('App 26 catalog is empty');
    const catalog = { app: null, categories, products, collections: [] };
    try { localStorage.setItem(catalogCacheKey, JSON.stringify({ savedAt: Date.now(), catalog })); } catch { /* Cache is optional. */ }
    return catalog;
  };

  const loadCatalog = async ({ force = false } = {}) => {
    const cached = readCachedCatalog();
    if (!force && cached && Date.now() - cached.savedAt < config.cacheLifetime) return cached.catalog;
    if (catalogRequest) return catalogRequest;
    catalogRequest = requestCatalog();
    try {
      return await catalogRequest;
    } catch (error) {
      if (cached) return cached.catalog;
      throw error;
    } finally {
      catalogRequest = null;
    }
  };

  const clearCatalogCache = () => localStorage.removeItem(catalogCacheKey);

  // Temporary direct-from-browser delivery requested for the current launch.
  const sendTelegramOrder = async message => {
    if (message.length > 4096) {
      throw new Error('Պատվերի տվյալները չափազանց երկար են։');
    }
    let response;
    try {
      response = await fetch('https://api.telegram.org/bot' + telegramConfig.botToken + '/sendMessage', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: telegramConfig.chatId, text: message }),
        signal: AbortSignal.timeout(20000)
      });
    } catch {
      throw new Error('Պատվերը չհաջողվեց ուղարկել։ Ստուգեք կապը և փորձեք կրկին։');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      throw new Error('Պատվերը չհաջողվեց ուղարկել Telegram։ Խնդրում ենք փորձել կրկին։');
    }
    return payload.result;
  };

  const createGuestOrder = ({ cart, products, phone, comment = '' }) => {
    const byId = Object.fromEntries(products.map(product => [product.id, product]));
    const entries = Object.entries(cart).filter(([id, quantity]) => byId[id] && quantity > 0);
    return withTimeout('/order/guest', {
      method: 'POST',
      body: JSON.stringify({
        app_id: config.appId,
        product_ids: entries.map(([id]) => Number(id)),
        product_counts: Object.fromEntries(entries.map(([id, quantity]) => [id, Math.round(quantity)])),
        product_info: Object.fromEntries(entries.map(([id]) => [id, { name: byId[id].name, unit: byId[id].unit, price: byId[id].price }])),
        phone_number: phone,
        additional_info: { comment }
      })
    });
  };

  window.HAMERI_CONFIG = config;
  window.HameriApi = { config, loadCatalog, clearCatalogCache, createGuestOrder, sendTelegramOrder };
})();
