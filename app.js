// Inventario PWA - App principal + Carrito
const PLATFORM_ORDER = ['PS5', 'PS4', 'NINTENDO 2', 'NINTENDO', 'XBOX', 'CONSOLAS', 'ACCESORIOS'];
const PLATFORM_LABELS = {
  'PS5': 'PS5',
  'PS4': 'PS4',
  'NINTENDO 2': 'Switch 2',
  'NINTENDO': 'Switch',
  'XBOX': 'Xbox',
  'CONSOLAS': 'Consolas',
  'ACCESORIOS': 'Accesorios'
};

let inventory = {};
let currentPlatform = 'ALL';
let searchQuery = '';
let exchangeRate = 6.96;
let cart = []; // { id, nombre, platform, precioUnitario, cantidad }
let cartOpen = false;

// DOM
const tabsEl = document.getElementById('tabs');
const contentEl = document.getElementById('content');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearch');
const rateInput = document.getElementById('rateInput');
const statsEl = document.getElementById('stats');
const installBtn = document.getElementById('installBtn');
const cartFab = document.getElementById('cartFab');
const cartBadge = document.getElementById('cartBadge');
const cartPanel = document.getElementById('cartPanel');
const cartOverlay = document.getElementById('cartOverlay');
const cartItemsEl = document.getElementById('cartItems');
const cartTotalEl = document.getElementById('cartTotal');
const cartCountLabel = document.getElementById('cartCountLabel');

// Load rate from localStorage
const savedRate = localStorage.getItem('usd_bob_rate');
if (savedRate) {
  exchangeRate = parseFloat(savedRate) || 6.96;
  rateInput.value = exchangeRate;
}

// Load cart from localStorage
try {
  const savedCart = localStorage.getItem('inventario_cart');
  if (savedCart) cart = JSON.parse(savedCart);
} catch (_) {
  cart = [];
}

function saveCart() {
  localStorage.setItem('inventario_cart', JSON.stringify(cart));
  updateCartUI();
}

function makeCartId(nombre, platform) {
  return platform + '::' + nombre;
}

// ========== Data ==========
async function loadInventory() {
  try {
    const res = await fetch('inventory.json');
    inventory = await res.json();
    renderTabs();
    renderContent();
    updateStats();
    updateCartUI();
  } catch (err) {
    contentEl.innerHTML = '<div class="empty-state"><div class="icon">⚠️</div>Error cargando inventario</div>';
    console.error(err);
  }
}

// ========== Tabs ==========
function renderTabs() {
  const totalItems = Object.values(inventory).reduce((s, arr) => s + arr.length, 0);
  let html = '<button class="tab ' + (currentPlatform === 'ALL' ? 'active' : '') + '" data-platform="ALL">Todos <span class="count">(' + totalItems + ')</span></button>';

  for (const p of PLATFORM_ORDER) {
    const items = inventory[p] || [];
    if (items.length === 0 && p === 'ACCESORIOS') continue;
    const label = PLATFORM_LABELS[p] || p;
    html += '<button class="tab ' + (currentPlatform === p ? 'active' : '') + '" data-platform="' + p + '">' + label + ' <span class="count">(' + items.length + ')</span></button>';
  }
  tabsEl.innerHTML = html;

  tabsEl.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      currentPlatform = btn.dataset.platform;
      renderTabs();
      renderContent();
    });
  });
}

// ========== Render ==========
function formatPrice(usd) {
  if (usd == null || isNaN(usd)) return '<span class="no-price">—</span>';
  const bob = (usd * exchangeRate).toFixed(0);
  return '<div class="price-usd">$' + usd.toFixed(0) + '</div><div class="price-bob">Bs ' + bob + '</div>';
}

function highlightText(text, query) {
  if (!query) return escapeHtml(text);
  const regex = new RegExp('(' + escapeRegex(query) + ')', 'gi');
  return escapeHtml(text).replace(regex, '<span class="highlight">$1</span>');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function filterItems(items, query) {
  if (!query) return items;
  const q = query.toLowerCase().trim();
  return items.filter(item => item.nombre.toLowerCase().includes(q));
}

function isInCart(nombre, platform) {
  const id = makeCartId(nombre, platform);
  return cart.some(c => c.id === id);
}

function renderGameCard(item, platform) {
  const qtyClass = item.cantidad > 0 ? 'has-stock' : 'no-stock';
  const outClass = item.cantidad === 0 ? 'out-of-stock' : '';
  const platformLabel = currentPlatform === 'ALL' ? '<div class="game-platform">' + (PLATFORM_LABELS[platform] || platform) + '</div>' : '';
  const inCart = isInCart(item.nombre, platform);
  const addBtnClass = inCart ? 'btn-add in-cart' : 'btn-add';
  const addBtnLabel = inCart ? '✓' : '+';
  const addBtnTitle = inCart ? 'Ya en el carrito' : 'Agregar al carrito';
  const precioAttr = item.precio_unitario != null ? String(item.precio_unitario) : '';

  return (
    '<article class="game-card ' + outClass + '">' +
      '<div class="qty ' + qtyClass + '">' + item.cantidad + '</div>' +
      '<div class="game-info">' +
        '<div class="game-name">' + highlightText(item.nombre, searchQuery) + '</div>' +
        platformLabel +
      '</div>' +
      '<div class="card-right">' +
        '<div class="prices">' + formatPrice(item.precio_unitario) + '</div>' +
        '<button class="' + addBtnClass + '" data-nombre="' + escapeHtml(item.nombre) + '" data-platform="' + escapeHtml(platform) + '" data-precio="' + precioAttr + '" title="' + addBtnTitle + '" aria-label="' + addBtnTitle + '">' + addBtnLabel + '</button>' +
      '</div>' +
    '</article>'
  );
}

function renderContent() {
  let html = '';
  let totalShown = 0;

  if (currentPlatform === 'ALL') {
    for (const p of PLATFORM_ORDER) {
      const items = filterItems(inventory[p] || [], searchQuery);
      if (items.length === 0) continue;
      totalShown += items.length;
      html += '<div class="section-title">' + (PLATFORM_LABELS[p] || p) + ' (' + items.length + ')</div>';
      html += '<div class="game-list">';
      items.sort((a, b) => {
        if (a.cantidad > 0 && b.cantidad === 0) return -1;
        if (a.cantidad === 0 && b.cantidad > 0) return 1;
        return a.nombre.localeCompare(b.nombre);
      });
      for (const item of items) {
        html += renderGameCard(item, p);
      }
      html += '</div>';
    }
  } else {
    const items = filterItems(inventory[currentPlatform] || [], searchQuery);
    totalShown = items.length;
    if (items.length === 0) {
      html = '<div class="empty-state"><div class="icon">🔍</div>No se encontraron juegos</div>';
    } else {
      items.sort((a, b) => {
        if (a.cantidad > 0 && b.cantidad === 0) return -1;
        if (a.cantidad === 0 && b.cantidad > 0) return 1;
        return a.nombre.localeCompare(b.nombre);
      });
      html += '<div class="game-list">';
      for (const item of items) {
        html += renderGameCard(item, currentPlatform);
      }
      html += '</div>';
    }
  }

  if (totalShown === 0 && searchQuery) {
    html = '<div class="empty-state"><div class="icon">🔍</div>No hay resultados para "' + escapeHtml(searchQuery) + '"</div>';
  } else if (totalShown === 0) {
    html = '<div class="empty-state"><div class="icon">📦</div>Sin productos en esta sección</div>';
  }

  contentEl.innerHTML = html;
  updateStats(totalShown);

  contentEl.querySelectorAll('.btn-add').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nombre = btn.dataset.nombre;
      const platform = btn.dataset.platform;
      const precioRaw = btn.dataset.precio;
      const precio = precioRaw === '' || precioRaw == null ? null : parseFloat(precioRaw);
      addToCart(nombre, platform, precio);
    });
  });
}

function updateStats(shown) {
  let totalGames = 0;
  let totalUnits = 0;
  for (const items of Object.values(inventory)) {
    totalGames += items.length;
    totalUnits += items.reduce((s, i) => s + (i.cantidad || 0), 0);
  }
  if (shown != null && searchQuery) {
    statsEl.textContent = shown + ' resultados · ' + totalUnits + ' unidades en total';
  } else {
    statsEl.textContent = totalGames + ' juegos · ' + totalUnits + ' unidades en stock';
  }
}

// ========== Cart ==========
function addToCart(nombre, platform, precioUnitario) {
  const id = makeCartId(nombre, platform);
  const existing = cart.find(c => c.id === id);
  if (existing) {
    openCart();
    return;
  }
  cart.push({
    id: id,
    nombre: nombre,
    platform: platform,
    precioUnitario: precioUnitario != null && !isNaN(precioUnitario) ? precioUnitario : 0,
    cantidad: 1
  });
  saveCart();
  renderContent();
  cartFab.classList.add('pulse');
  setTimeout(() => cartFab.classList.remove('pulse'), 400);
}

function removeFromCart(id) {
  cart = cart.filter(c => c.id !== id);
  saveCart();
  renderCartItems();
  renderContent();
}

function updateCartItem(id, field, value) {
  const item = cart.find(c => c.id === id);
  if (!item) return;
  if (field === 'cantidad') {
    const n = parseInt(value, 10);
    item.cantidad = isNaN(n) || n < 1 ? 1 : n;
  } else if (field === 'precioUnitario') {
    const n = parseFloat(value);
    item.precioUnitario = isNaN(n) || n < 0 ? 0 : n;
  }
  saveCart();
  renderCartItems();
}

function clearCart() {
  if (cart.length === 0) return;
  if (!confirm('¿Vaciar todo el carrito?')) return;
  cart = [];
  saveCart();
  renderCartItems();
  renderContent();
}

function getCartTotals() {
  let totalUsd = 0;
  let totalItems = 0;
  for (const c of cart) {
    totalUsd += (c.precioUnitario || 0) * (c.cantidad || 0);
    totalItems += c.cantidad || 0;
  }
  return { totalUsd: totalUsd, totalItems: totalItems, totalBob: totalUsd * exchangeRate };
}

function updateCartUI() {
  const totals = getCartTotals();
  const totalItems = totals.totalItems;
  if (totalItems > 0) {
    cartBadge.textContent = totalItems > 99 ? '99+' : String(totalItems);
    cartBadge.classList.remove('hidden');
  } else {
    cartBadge.classList.add('hidden');
  }
  if (cartCountLabel) {
    cartCountLabel.textContent = cart.length === 0
      ? 'Vacío'
      : cart.length + ' juego' + (cart.length !== 1 ? 's' : '') + ' · ' + totalItems + ' unidad' + (totalItems !== 1 ? 'es' : '');
  }
}

function renderCartItems() {
  updateCartUI();
  const totals = getCartTotals();
  const totalUsd = totals.totalUsd;
  const totalBob = totals.totalBob;

  if (cart.length === 0) {
    cartItemsEl.innerHTML = '<div class="cart-empty"><div class="icon">🛒</div><p>El carrito está vacío</p><p class="hint">Toca el botón + en un juego para agregarlo</p></div>';
    cartTotalEl.innerHTML = '';
    return;
  }

  let html = '';
  for (const item of cart) {
    const subUsd = (item.precioUnitario || 0) * (item.cantidad || 0);
    const subBob = subUsd * exchangeRate;
    const platLabel = PLATFORM_LABELS[item.platform] || item.platform;
    html +=
      '<div class="cart-item" data-id="' + escapeHtml(item.id) + '">' +
        '<div class="cart-item-top">' +
          '<div class="cart-item-info">' +
            '<div class="cart-item-name">' + escapeHtml(item.nombre) + '</div>' +
            '<div class="cart-item-platform">' + escapeHtml(platLabel) + '</div>' +
          '</div>' +
          '<button class="btn-remove" data-id="' + escapeHtml(item.id) + '" title="Eliminar" aria-label="Eliminar">✕</button>' +
        '</div>' +
        '<div class="cart-item-controls">' +
          '<label class="ctrl"><span>Cant.</span><input type="number" class="cart-qty" min="1" step="1" value="' + item.cantidad + '" data-id="' + escapeHtml(item.id) + '" data-field="cantidad" /></label>' +
          '<label class="ctrl"><span>Precio $</span><input type="number" class="cart-price" min="0" step="0.01" value="' + item.precioUnitario + '" data-id="' + escapeHtml(item.id) + '" data-field="precioUnitario" /></label>' +
          '<div class="cart-subtotal"><div class="sub-usd">$' + subUsd.toFixed(2) + '</div><div class="sub-bob">Bs ' + subBob.toFixed(0) + '</div></div>' +
        '</div>' +
      '</div>';
  }
  cartItemsEl.innerHTML = html;

  cartTotalEl.innerHTML =
    '<div class="total-row"><span>Total</span><div class="total-amounts"><div class="total-usd">$' + totalUsd.toFixed(2) + '</div><div class="total-bob">Bs ' + totalBob.toFixed(0) + '</div></div></div>' +
    '<button class="btn-clear-cart" id="btnClearCart">Vaciar carrito</button>';

  cartItemsEl.querySelectorAll('.btn-remove').forEach(btn => {
    btn.addEventListener('click', () => removeFromCart(btn.dataset.id));
  });
  cartItemsEl.querySelectorAll('.cart-qty, .cart-price').forEach(input => {
    input.addEventListener('change', () => {
      updateCartItem(input.dataset.id, input.dataset.field, input.value);
    });
    input.addEventListener('input', () => {
      const id = input.dataset.id;
      const field = input.dataset.field;
      const item = cart.find(c => c.id === id);
      if (!item) return;
      if (field === 'cantidad') {
        const n = parseInt(input.value, 10);
        if (!isNaN(n) && n >= 1) item.cantidad = n;
      } else {
        const n = parseFloat(input.value);
        if (!isNaN(n) && n >= 0) item.precioUnitario = n;
      }
      const row = input.closest('.cart-item');
      if (row) {
        const subUsd = (item.precioUnitario || 0) * (item.cantidad || 0);
        const subBob = subUsd * exchangeRate;
        const subEl = row.querySelector('.cart-subtotal');
        if (subEl) {
          subEl.innerHTML = '<div class="sub-usd">$' + subUsd.toFixed(2) + '</div><div class="sub-bob">Bs ' + subBob.toFixed(0) + '</div>';
        }
      }
      const t = getCartTotals();
      const totalRow = cartTotalEl.querySelector('.total-amounts');
      if (totalRow) {
        totalRow.innerHTML = '<div class="total-usd">$' + t.totalUsd.toFixed(2) + '</div><div class="total-bob">Bs ' + t.totalBob.toFixed(0) + '</div>';
      }
      saveCart();
    });
  });

  const clearBtn = document.getElementById('btnClearCart');
  if (clearBtn) clearBtn.addEventListener('click', clearCart);
}

function openCart() {
  cartOpen = true;
  cartPanel.classList.add('open');
  cartOverlay.classList.add('open');
  document.body.classList.add('cart-open');
  renderCartItems();
}

function closeCart() {
  cartOpen = false;
  cartPanel.classList.remove('open');
  cartOverlay.classList.remove('open');
  document.body.classList.remove('cart-open');
}

function toggleCart() {
  if (cartOpen) closeCart();
  else openCart();
}

// ========== Events ==========
searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  clearSearchBtn.classList.toggle('hidden', !searchQuery);
  renderContent();
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  clearSearchBtn.classList.add('hidden');
  renderContent();
  searchInput.focus();
});

rateInput.addEventListener('change', () => {
  exchangeRate = parseFloat(rateInput.value) || 6.96;
  localStorage.setItem('usd_bob_rate', exchangeRate);
  renderContent();
  if (cartOpen) renderCartItems();
});

rateInput.addEventListener('input', () => {
  exchangeRate = parseFloat(rateInput.value) || 6.96;
  localStorage.setItem('usd_bob_rate', exchangeRate);
  renderContent();
  if (cartOpen) renderCartItems();
});

cartFab.addEventListener('click', toggleCart);
cartOverlay.addEventListener('click', closeCart);
document.getElementById('cartClose').addEventListener('click', closeCart);

// ========== PWA Install ==========
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.classList.remove('hidden');
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') {
    installBtn.classList.add('hidden');
  }
  deferredPrompt = null;
});

// Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.log('SW failed', err));
  });
}

// Init
loadInventory();
