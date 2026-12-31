// Inventario PWA - App principal + Carrito (Bs)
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
// cart item: { id, nombre, platform, precioUsd, extraBob, cantidad }
let cart = [];
let cartOpen = false;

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

const savedRate = localStorage.getItem('usd_bob_rate');
if (savedRate) {
  exchangeRate = parseFloat(savedRate) || 6.96;
  rateInput.value = exchangeRate;
}

try {
  const savedCart = localStorage.getItem('inventario_cart');
  if (savedCart) {
    cart = JSON.parse(savedCart).map(function (c) {
      // migrate old cart shape if needed
      return {
        id: c.id,
        nombre: c.nombre,
        platform: c.platform,
        precioUsd: c.precioUsd != null ? c.precioUsd : (c.precioUnitario != null ? c.precioUnitario : 0),
        extraBob: c.extraBob != null ? c.extraBob : 0,
        cantidad: c.cantidad != null ? c.cantidad : 1
      };
    });
  }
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

function baseBob(usd) {
  return (usd || 0) * exchangeRate;
}

function unitBob(item) {
  return baseBob(item.precioUsd) + (item.extraBob || 0);
}

function lineTotalBob(item) {
  return unitBob(item) * (item.cantidad || 0);
}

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

function renderTabs() {
  const totalItems = Object.values(inventory).reduce(function (s, arr) { return s + arr.length; }, 0);
  var html = '<button class="tab ' + (currentPlatform === 'ALL' ? 'active' : '') + '" data-platform="ALL">Todos <span class="count">(' + totalItems + ')</span></button>';

  for (var i = 0; i < PLATFORM_ORDER.length; i++) {
    var p = PLATFORM_ORDER[i];
    var items = inventory[p] || [];
    if (items.length === 0 && p === 'ACCESORIOS') continue;
    var label = PLATFORM_LABELS[p] || p;
    html += '<button class="tab ' + (currentPlatform === p ? 'active' : '') + '" data-platform="' + p + '">' + label + ' <span class="count">(' + items.length + ')</span></button>';
  }
  tabsEl.innerHTML = html;

  tabsEl.querySelectorAll('.tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      currentPlatform = btn.dataset.platform;
      renderTabs();
      renderContent();
    });
  });
}

function formatPrice(usd) {
  if (usd == null || isNaN(usd)) return '<span class="no-price">—</span>';
  var bob = (usd * exchangeRate).toFixed(0);
  return '<div class="price-usd">$' + usd.toFixed(0) + '</div><div class="price-bob">Bs ' + bob + '</div>';
}

function highlightText(text, query) {
  if (!query) return escapeHtml(text);
  var regex = new RegExp('(' + escapeRegex(query) + ')', 'gi');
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
  var q = query.toLowerCase().trim();
  return items.filter(function (item) { return item.nombre.toLowerCase().includes(q); });
}

function isInCart(nombre, platform) {
  var id = makeCartId(nombre, platform);
  return cart.some(function (c) { return c.id === id; });
}

function renderGameCard(item, platform) {
  var qtyClass = item.cantidad > 0 ? 'has-stock' : 'no-stock';
  var outClass = item.cantidad === 0 ? 'out-of-stock' : '';
  var platformLabel = currentPlatform === 'ALL' ? '<div class="game-platform">' + (PLATFORM_LABELS[platform] || platform) + '</div>' : '';
  var inCart = isInCart(item.nombre, platform);
  var addBtnClass = inCart ? 'btn-add in-cart' : 'btn-add';
  var addBtnLabel = inCart ? '✓' : '+';
  var addBtnTitle = inCart ? 'Ya en el carrito' : 'Agregar al carrito';
  var precioAttr = item.precio_unitario != null ? String(item.precio_unitario) : '';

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
  var html = '';
  var totalShown = 0;

  if (currentPlatform === 'ALL') {
    for (var i = 0; i < PLATFORM_ORDER.length; i++) {
      var p = PLATFORM_ORDER[i];
      var items = filterItems(inventory[p] || [], searchQuery);
      if (items.length === 0) continue;
      totalShown += items.length;
      html += '<div class="section-title">' + (PLATFORM_LABELS[p] || p) + ' (' + items.length + ')</div>';
      html += '<div class="game-list">';
      items.sort(function (a, b) {
        if (a.cantidad > 0 && b.cantidad === 0) return -1;
        if (a.cantidad === 0 && b.cantidad > 0) return 1;
        return a.nombre.localeCompare(b.nombre);
      });
      for (var j = 0; j < items.length; j++) {
        html += renderGameCard(items[j], p);
      }
      html += '</div>';
    }
  } else {
    var items2 = filterItems(inventory[currentPlatform] || [], searchQuery);
    totalShown = items2.length;
    if (items2.length === 0) {
      html = '<div class="empty-state"><div class="icon">🔍</div>No se encontraron juegos</div>';
    } else {
      items2.sort(function (a, b) {
        if (a.cantidad > 0 && b.cantidad === 0) return -1;
        if (a.cantidad === 0 && b.cantidad > 0) return 1;
        return a.nombre.localeCompare(b.nombre);
      });
      html += '<div class="game-list">';
      for (var k = 0; k < items2.length; k++) {
        html += renderGameCard(items2[k], currentPlatform);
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

  contentEl.querySelectorAll('.btn-add').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var nombre = btn.dataset.nombre;
      var platform = btn.dataset.platform;
      var precioRaw = btn.dataset.precio;
      var precio = precioRaw === '' || precioRaw == null ? null : parseFloat(precioRaw);
      addToCart(nombre, platform, precio);
    });
  });
}

function updateStats(shown) {
  var totalGames = 0;
  var totalUnits = 0;
  var vals = Object.values(inventory);
  for (var i = 0; i < vals.length; i++) {
    var items = vals[i];
    totalGames += items.length;
    totalUnits += items.reduce(function (s, it) { return s + (it.cantidad || 0); }, 0);
  }
  if (shown != null && searchQuery) {
    statsEl.textContent = shown + ' resultados · ' + totalUnits + ' unidades en total';
  } else {
    statsEl.textContent = totalGames + ' juegos · ' + totalUnits + ' unidades en stock';
  }
}

function addToCart(nombre, platform, precioUsd) {
  var id = makeCartId(nombre, platform);
  var existing = cart.find(function (c) { return c.id === id; });
  if (existing) {
    openCart();
    return;
  }
  cart.push({
    id: id,
    nombre: nombre,
    platform: platform,
    precioUsd: precioUsd != null && !isNaN(precioUsd) ? precioUsd : 0,
    extraBob: 0,
    cantidad: 1
  });
  saveCart();
  renderContent();
  cartFab.classList.add('pulse');
  setTimeout(function () { cartFab.classList.remove('pulse'); }, 400);
}

function removeFromCart(id) {
  cart = cart.filter(function (c) { return c.id !== id; });
  saveCart();
  renderCartItems();
  renderContent();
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
  var totalBase = 0;
  var totalExtra = 0;
  var totalItems = 0;
  for (var i = 0; i < cart.length; i++) {
    var c = cart[i];
    var qty = c.cantidad || 0;
    totalBase += baseBob(c.precioUsd) * qty;
    totalExtra += (c.extraBob || 0) * qty;
    totalItems += qty;
  }
  return {
    totalBase: totalBase,
    totalExtra: totalExtra,
    totalFinal: totalBase + totalExtra,
    totalItems: totalItems
  };
}

function updateCartUI() {
  var totals = getCartTotals();
  var totalItems = totals.totalItems;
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

function applyLiveTotals() {
  var totals = getCartTotals();
  var elBase = cartTotalEl.querySelector('[data-total="base"]');
  var elExtra = cartTotalEl.querySelector('[data-total="extra"]');
  var elFinal = cartTotalEl.querySelector('[data-total="final"]');
  if (elBase) elBase.textContent = 'Bs ' + totals.totalBase.toFixed(0);
  if (elExtra) elExtra.textContent = 'Bs ' + totals.totalExtra.toFixed(0);
  if (elFinal) elFinal.textContent = 'Bs ' + totals.totalFinal.toFixed(0);
}

function renderCartItems() {
  updateCartUI();
  var totals = getCartTotals();

  if (cart.length === 0) {
    cartItemsEl.innerHTML = '<div class="cart-empty"><div class="icon">🛒</div><p>El carrito está vacío</p><p class="hint">Toca el botón + en un juego para agregarlo</p></div>';
    cartTotalEl.innerHTML = '';
    return;
  }

  var html = '';
  for (var i = 0; i < cart.length; i++) {
    var item = cart[i];
    var base = baseBob(item.precioUsd);
    var unit = unitBob(item);
    var line = lineTotalBob(item);
    var platLabel = PLATFORM_LABELS[item.platform] || item.platform;

    html +=
      '<div class="cart-item" data-id="' + escapeHtml(item.id) + '">' +
        '<div class="cart-item-top">' +
          '<div class="cart-item-info">' +
            '<div class="cart-item-name">' + escapeHtml(item.nombre) + '</div>' +
            '<div class="cart-item-platform">' + escapeHtml(platLabel) +
              ' · $' + Number(item.precioUsd || 0).toFixed(0) +
              ' → Bs ' + base.toFixed(0) +
            '</div>' +
          '</div>' +
          '<button class="btn-remove" data-id="' + escapeHtml(item.id) + '" title="Eliminar" aria-label="Eliminar">✕</button>' +
        '</div>' +
        '<div class="cart-item-controls">' +
          '<label class="ctrl"><span>Cant.</span>' +
            '<input type="number" class="cart-qty" min="1" step="1" value="' + item.cantidad + '" data-id="' + escapeHtml(item.id) + '" data-field="cantidad" />' +
          '</label>' +
          '<label class="ctrl"><span>+ Bs / u</span>' +
            '<input type="number" class="cart-extra" min="0" step="1" value="' + (item.extraBob || 0) + '" data-id="' + escapeHtml(item.id) + '" data-field="extraBob" />' +
          '</label>' +
          '<div class="cart-subtotal">' +
            '<div class="sub-unit">Bs ' + unit.toFixed(0) + ' /u</div>' +
            '<div class="sub-bob">Bs ' + line.toFixed(0) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }
  cartItemsEl.innerHTML = html;

  cartTotalEl.innerHTML =
    '<div class="total-breakdown">' +
      '<div class="total-line"><span>Precio total</span><strong data-total="base">Bs ' + totals.totalBase.toFixed(0) + '</strong></div>' +
      '<div class="total-line"><span>Precio añadido</span><strong data-total="extra">Bs ' + totals.totalExtra.toFixed(0) + '</strong></div>' +
      '<div class="total-line total-final"><span>Total a cobrar</span><strong data-total="final">Bs ' + totals.totalFinal.toFixed(0) + '</strong></div>' +
    '</div>' +
    '<button class="btn-clear-cart" id="btnClearCart">Vaciar carrito</button>';

  cartItemsEl.querySelectorAll('.btn-remove').forEach(function (btn) {
    btn.addEventListener('click', function () { removeFromCart(btn.dataset.id); });
  });

  cartItemsEl.querySelectorAll('.cart-qty, .cart-extra').forEach(function (input) {
    input.addEventListener('input', function () {
      var id = input.dataset.id;
      var field = input.dataset.field;
      var item = cart.find(function (c) { return c.id === id; });
      if (!item) return;

      if (field === 'cantidad') {
        var n = parseInt(input.value, 10);
        if (!isNaN(n) && n >= 1) item.cantidad = n;
      } else if (field === 'extraBob') {
        var e = parseFloat(input.value);
        if (!isNaN(e) && e >= 0) item.extraBob = e;
        else if (input.value === '' || input.value === '-') item.extraBob = 0;
      }

      var row = input.closest('.cart-item');
      if (row) {
        var unit = unitBob(item);
        var line = lineTotalBob(item);
        var subEl = row.querySelector('.cart-subtotal');
        if (subEl) {
          subEl.innerHTML = '<div class="sub-unit">Bs ' + unit.toFixed(0) + ' /u</div><div class="sub-bob">Bs ' + line.toFixed(0) + '</div>';
        }
      }
      applyLiveTotals();
      saveCart();
    });

    input.addEventListener('change', function () {
      var id = input.dataset.id;
      var field = input.dataset.field;
      var item = cart.find(function (c) { return c.id === id; });
      if (!item) return;
      if (field === 'cantidad') {
        var n = parseInt(input.value, 10);
        item.cantidad = isNaN(n) || n < 1 ? 1 : n;
        input.value = item.cantidad;
      } else if (field === 'extraBob') {
        var e = parseFloat(input.value);
        item.extraBob = isNaN(e) || e < 0 ? 0 : e;
        input.value = item.extraBob;
      }
      saveCart();
      renderCartItems();
    });
  });

  var clearBtn = document.getElementById('btnClearCart');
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

searchInput.addEventListener('input', function () {
  searchQuery = searchInput.value;
  clearSearchBtn.classList.toggle('hidden', !searchQuery);
  renderContent();
});

clearSearchBtn.addEventListener('click', function () {
  searchInput.value = '';
  searchQuery = '';
  clearSearchBtn.classList.add('hidden');
  renderContent();
  searchInput.focus();
});

rateInput.addEventListener('change', function () {
  exchangeRate = parseFloat(rateInput.value) || 6.96;
  localStorage.setItem('usd_bob_rate', exchangeRate);
  renderContent();
  if (cartOpen) renderCartItems();
});

rateInput.addEventListener('input', function () {
  exchangeRate = parseFloat(rateInput.value) || 6.96;
  localStorage.setItem('usd_bob_rate', exchangeRate);
  renderContent();
  if (cartOpen) renderCartItems();
});

cartFab.addEventListener('click', toggleCart);
cartOverlay.addEventListener('click', closeCart);
document.getElementById('cartClose').addEventListener('click', closeCart);

var deferredPrompt = null;

window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.classList.remove('hidden');
});

installBtn.addEventListener('click', async function () {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  var result = await deferredPrompt.userChoice;
  if (result.outcome === 'accepted') {
    installBtn.classList.add('hidden');
  }
  deferredPrompt = null;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function (err) { console.log('SW failed', err); });
  });
}

loadInventory();
