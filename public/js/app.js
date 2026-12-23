// AK INFOTECH - FRONTEND APP (CHECKOUT SAVED ADDRESSES & ACCOUNT PAGE LINKING)
import { DbService } from "./db-service.js";
window.DbService = DbService;

let allProducts = [];
let storeBrands = [];
let storeCategories = [];
let storeSettings = {
  deliveryCharge: 150,
  freeShippingMinOrder: 3000,
  codAdvanceAmount: 1000,
  discountCoupons: []
};

let activeBrand = '';
let activeCategory = '';
let isComboOnly = false;
let searchQuery = '';

let currentUser = null;
let userAddresses = [];
let cart = JSON.parse(localStorage.getItem('ak_cart') || '[]');
window.cart = cart;
let appliedCoupon = null;
let selectedPaymentMethod = 'ONLINE'; // ONLINE or COD

let heroBanners = [];
let currentHeroIndex = 0;
let heroAutoScrollTimer = null;

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
  // 1. Instant Synchronous UI Setup (< 1ms)
  renderCart();
  setupAuthState();
  setupEventListeners();

  // 2. High-Speed Concurrent Async Data Fetching
  Promise.allSettled([
    fetchSettings(),
    loadHeroBanners(),
    loadBrandsAndCategories(),
    fetchProducts()
  ]).then(() => {
    renderCart();
  });

  // Check if checkout redirect exists
  const params = new URLSearchParams(window.location.search);
  if (params.get('checkout') === 'true') {
    setTimeout(() => {
      if (!currentUser) {
        window.openAuthChoiceModal();
      } else {
        openCheckoutModal();
      }
    }, 800);
  }
});

function setupAuthState() {
  DbService.listenAuthState(async (user) => {
    currentUser = user;
    renderAuthUI();
    if (user) {
      userAddresses = await DbService.getUserAddresses(user.uid);
    }
  });
}

function renderAuthUI() {
  const avatarEl = document.getElementById('bottomProfileAvatar');
  const textEl = document.getElementById('bottomProfileText');

  if (currentUser) {
    if (avatarEl) {
      if (currentUser.photoURL) {
        avatarEl.innerHTML = `<img src="${currentUser.photoURL}" style="width: 22px; height: 22px; border-radius: 50%; object-fit: cover; border: 1.5px solid var(--accent-cyan);" alt="Profile">`;
      } else {
        avatarEl.innerHTML = `👤`;
      }
    }
    if (textEl) {
      textEl.textContent = currentUser.displayName ? currentUser.displayName.split(' ')[0] : 'Profile';
    }
  } else {
    if (avatarEl) avatarEl.innerHTML = `👤`;
    if (textEl) textEl.textContent = 'Profile';
  }
}

async function fetchSettings() {
  try {
    storeSettings = await DbService.getSettings();
    // Expose to window so cart.html / checkout.html can read settings
    window.storeSettings = storeSettings;
  } catch (err) {
    console.warn('Could not load settings:', err);
  }
}

// Convenience wrapper for checkout page
window.signInWithGoogle = function () {
  return DbService.loginWithGoogle();
};

async function loadBrandsAndCategories() {
  const [brands, categories] = await Promise.all([
    DbService.getBrands(),
    DbService.getCategories()
  ]);

  // Sort by user's custom sortOrder from Local Manager
  storeBrands = [...(brands || [])].sort((a, b) => {
    const orderA = a.sortOrder !== undefined ? a.sortOrder : 999999;
    const orderB = b.sortOrder !== undefined ? b.sortOrder : 999999;
    return orderA - orderB;
  });

  storeCategories = [...(categories || [])].sort((a, b) => {
    const orderA = a.sortOrder !== undefined ? a.sortOrder : 999999;
    const orderB = b.sortOrder !== undefined ? b.sortOrder : 999999;
    return orderA - orderB;
  });

  window.storeCategories = storeCategories;
  window.storeBrands = storeBrands;
  renderBrandLogosStrip();
  renderCategoryScrollRow();
}

function renderBrandLogosStrip() {
  const container = document.getElementById('brandLogosRow');
  if (!container) return;

  container.innerHTML = `
    <a href="${DbService.getLinkPrefix()}brand.html?name=All%20Brands" class="brand-logo-card ${activeBrand === '' ? 'active' : ''}" style="text-decoration:none;" title="All Brands">
      <span style="font-weight: 800; font-size: 0.82rem; color: var(--accent-cyan);">ALL BRANDS</span>
    </a>
  ` + storeBrands.map(b => {
    let logoUrl = b.imageLink || 'images/logo.webp';
    if (logoUrl && !logoUrl.startsWith('http') && !logoUrl.startsWith('data:')) {
      logoUrl = DbService.getLinkPrefix() + logoUrl.replace(/^\.\.\//, '').replace(/^\/+/, '');
    }
    return `
      <a href="${DbService.getLinkPrefix()}brands/${DbService.slugify(b.name)}.html" class="brand-logo-card ${activeBrand.toLowerCase() === b.name.toLowerCase() ? 'active' : ''}" style="text-decoration:none;" title="${escapeHtml(b.name)}">
        <img src="${logoUrl}" alt="${escapeHtml(b.name)}" onerror="this.src='${DbService.getLinkPrefix()}images/logo.webp'">
        <span>${escapeHtml(b.name)}</span>
      </a>
    `;
  }).join('');
}

function renderCategoryScrollRow() {
  const container = document.getElementById('categoryScrollRow');
  if (!container) return;

  container.innerHTML = `
    <div class="category-scroll-card ${activeCategory === '' && !isComboOnly ? 'active' : ''}" onclick="selectCategory('')">
      <div style="font-size: 1.2rem;">🏠</div>
      <span>All Categories</span>
    </div>
    <a href="${DbService.getLinkPrefix()}categories/cctv-combo.html" class="category-scroll-card" style="text-decoration:none;">
      <div style="font-size: 1.3rem;">🔥</div>
      <span style="color: var(--accent-orange); font-weight: 800;">CCTV Combo</span>
    </a>
  ` + storeCategories.filter(c => {
    const n = (c.name || '').toLowerCase().trim();
    return n !== 'combo packs' && n !== 'cctv combo';
  }).map(c => {
    let catUrl = c.imageLink || 'images/cctv-wholesale.webp';
    if (catUrl && !catUrl.startsWith('http') && !catUrl.startsWith('data:')) {
      catUrl = DbService.getLinkPrefix() + catUrl.replace(/^\.\.\//, '').replace(/^\/+/, '');
    }
    return `
      <a href="${DbService.getLinkPrefix()}categories/${DbService.slugify(c.name)}.html" class="category-scroll-card ${activeCategory.toLowerCase() === c.name.toLowerCase() && !isComboOnly ? 'active' : ''}" style="text-decoration:none;">
        <img src="${catUrl}" alt="${escapeHtml(c.name)}" onerror="this.src='${DbService.getLinkPrefix()}images/cctv-wholesale.webp'">
        <span>${escapeHtml(c.name)}</span>
      </a>
    `;
  }).join('');
}

window.toggleCategoriesExpand = function () {
  const row = document.getElementById('categoryScrollRow');
  const btn = document.getElementById('toggleCategoriesBtn');
  const text = document.getElementById('toggleCategoriesText');
  if (!row || !btn) return;

  const isExpanded = row.classList.toggle('expanded');
  btn.classList.toggle('expanded', isExpanded);
  btn.setAttribute('aria-expanded', String(isExpanded));
  if (text) {
    text.textContent = isExpanded ? 'Show Less' : 'View All Categories';
  }
};

window.toggleBrandsExpand = function () {
  const row = document.getElementById('brandLogosRow');
  const btn = document.getElementById('toggleBrandsBtn');
  const text = document.getElementById('toggleBrandsText');
  if (!row || !btn) return;

  const isExpanded = row.classList.toggle('expanded');
  btn.classList.toggle('expanded', isExpanded);
  btn.setAttribute('aria-expanded', String(isExpanded));
  if (text) {
    text.textContent = isExpanded ? 'Show Less' : 'View All Brands';
  }
};

async function fetchProducts() {
  try {
    allProducts = await DbService.getProducts();
    renderCatalog();
    renderFeaturedProducts();
    if (allProducts.length) {
      DbService.injectProductSEO(allProducts[0]);
    }
  } catch (err) {
    console.error('Error loading products:', err);
  }
}

window.selectBrand = function (b) {
  activeBrand = b;
  renderBrandLogosStrip();
  renderCatalog();
};

window.selectCategory = function (c) {
  if (c) {
    window.location.href = DbService.getLinkPrefix() + 'categories/' + DbService.slugify(c) + '.html';
  } else {
    activeCategory = '';
    isComboOnly = false;
    renderCategoryScrollRow();
    renderCatalog();
  }
};

window.filterByComboOnly = function () {
  isComboOnly = !isComboOnly;
  if (isComboOnly) activeCategory = '';
  renderCategoryScrollRow();
  renderCatalog();
};

const ITEMS_PER_PAGE = 12;
let currentPage = 1;

window.changePage = function (newPage) {
  currentPage = newPage;
  renderCatalog();
  const mainSec = document.querySelector('.catalog-section');
  if (mainSec) mainSec.scrollIntoView({ behavior: 'smooth' });
};

// RENDER PRODUCTS CATALOG GRID
function renderCatalog() {
  const grid = document.getElementById('productGrid');
  const paginationBar = document.getElementById('homepagePaginationBar');
  if (!grid) return;

  let filtered = [...allProducts];

  if (activeBrand) {
    filtered = filtered.filter(p => p.brand?.toLowerCase() === activeBrand.toLowerCase());
  }

  if (activeCategory) {
    filtered = filtered.filter(p => p.category?.toLowerCase() === activeCategory.toLowerCase());
  }

  if (isComboOnly) {
    filtered = filtered.filter(p => p.isCombo || p.category?.toLowerCase().includes('combo'));
  }

  if (searchQuery) {
    const rawTokens = searchQuery.toLowerCase().trim().split(/\s+/).filter(t => t.length > 0);

    filtered = filtered.filter(p => {
      const comboText = p.isCombo ? 'combo kit pack set special offer' : '';
      const stockText = p.inStock !== false ? 'in stock available in-stock' : 'out of stock unavailable out-of-stock';
      const searchText = `
        ${p.productName || ''} 
        ${p.productSpec || ''} 
        ${p.brand || ''} 
        ${p.category || ''} 
        ${p.id || ''} 
        ₹${p.price || ''} 
        ₹${p.sellingPrice || ''} 
        ${p.price || ''} 
        ${p.sellingPrice || ''} 
        ${comboText} 
        ${stockText}
      `.toLowerCase();

      return rawTokens.every(token => searchText.includes(token));
    });
  }

  if (!filtered.length) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 50px 20px; background: #ffffff; border-radius: var(--radius-md); border: 1px solid var(--border-color);">
        <h3>No matching products found</h3>
        <p style="color: var(--text-muted); margin-top: 6px;">Try clearing search or filters to see more security items.</p>
        <button class="hero-btn" style="margin-top: 14px; padding: 8px 20px;" onclick="resetFilters()">Reset Filters</button>
      </div>`;
    if (paginationBar) paginationBar.style.display = 'none';
    return;
  }

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const pageProducts = filtered.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  grid.innerHTML = pageProducts.map(p => {
    const basePrice = p.sellingPrice || 0;
    const gstRate = (p.gstPercent !== undefined && p.gstPercent !== null && p.gstPercent !== '') ? Number(p.gstPercent) : (storeSettings.defaultGstPercent !== undefined ? storeSettings.defaultGstPercent : 18);
    const gstAmount = Math.round((basePrice * gstRate) / 100);
    const priceWithGst = basePrice + gstAmount;
    const savings = p.price > priceWithGst ? Math.round(((p.price - priceWithGst) / p.price) * 100) : 0;
    const isAvailable = p.inStock !== false;
    const inCartItem = cart.find(i => String(i.id) === String(p.id));
    const cartQty = inCartItem ? (inCartItem.quantity || inCartItem.qty || 0) : 0;

    return `
      <div class="product-card ${!isAvailable ? 'out-of-stock-card' : ''}">
        <a href="${DbService.getLinkPrefix()}product/${DbService.slugify(p.productName)}.html" class="product-image-wrap">
          <img src="${p.photoLink && (p.photoLink.startsWith('http') || p.photoLink.startsWith('data:')) ? p.photoLink : (DbService.getLinkPrefix() + (p.photoLink || 'images/cctv-wholesale.webp'))}" alt="${escapeHtml(p.productName)}" loading="lazy" onerror="this.src='${DbService.getLinkPrefix()}images/cctv-wholesale.webp'">
          <span class="brand-badge">${escapeHtml(p.brand || 'AK Infotech')}</span>
          ${/6\s*months?\s*warranty|stock\s*clearance/i.test((p.warranty || '') + ' ' + (p.productSpec || '')) ? `<span style="position: absolute; top: 8px; right: 8px; background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; font-size: 0.65rem; font-weight: 800; padding: 2px 7px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.08);">🛡️ 6 Months Warranty</span>` : ''}
          ${p.isCombo ? `<span class="combo-badge">🔥 COMBO</span>` : ''}
          ${!isAvailable ? `<span style="position: absolute; bottom: 8px; left: 8px; background: #ef4444; color: #fff; font-size: 0.65rem; font-weight: 800; padding: 2px 8px; border-radius: 8px;">OUT OF STOCK</span>` : ''}
        </a>
        <div class="product-body">
          <h3 class="product-name"><a href="${DbService.getLinkPrefix()}product/${DbService.slugify(p.productName)}.html" title="${escapeHtml(p.productName)}">${escapeHtml(p.productName)}</a></h3>

          <div class="price-row">
            <span class="selling-price">₹${priceWithGst.toLocaleString('en-IN')}</span>
            ${p.price > priceWithGst ? `<span class="mrp-price">₹${p.price.toLocaleString('en-IN')}</span>` : ''}
            ${savings > 0 ? `<span class="discount-tag">${savings}% OFF</span>` : ''}
          </div>

          <div class="card-actions">
            ${!isAvailable ? `
              <button class="btn-add-cart" disabled style="background:#cbd5e1; cursor:not-allowed; opacity:0.8;">
                🚫 Out of Stock
              </button>
            ` : (cartQty > 0 ? `
              <div class="card-cart-qty-wrap">
                <div class="card-qty-stepper">
                  <button class="qty-btn-sm" onclick="event.stopPropagation(); updateCartQty('${p.id}', -1)">-</button>
                  <span class="card-qty-count">${cartQty}</span>
                  <button class="qty-btn-sm" onclick="event.stopPropagation(); updateCartQty('${p.id}', 1)">+</button>
                </div>
                <button class="btn-view-cart" onclick="event.stopPropagation(); openCartDrawer()">
                  🛒 View Cart
                </button>
              </div>
            ` : `
              <button class="btn-add-cart" onclick="addToCart('${p.id}')">
                🛒 Add to Cart
              </button>
            `)}
          </div>
        </div>
      </div>
    `;
  }).join('');

  renderPaginationControls(paginationBar, totalPages);
}

function renderPaginationControls(container, totalPages) {
  if (!container) return;
  if (totalPages <= 1) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'flex';
  container.style.alignItems = 'center';
  container.style.justifyContent = 'center';
  container.style.gap = '8px';

  let html = `
    <button class="pagination-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="changePage(${currentPage - 1})" style="padding: 8px 16px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: #ffffff; color: var(--text-dark); font-weight: 700; cursor: pointer;">
      ← Prev
    </button>
  `;

  const maxButtons = 5;
  let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
  let endPage = Math.min(totalPages, startPage + maxButtons - 1);

  if (endPage - startPage + 1 < maxButtons) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  if (startPage > 1) {
    html += `<button class="pagination-btn" onclick="changePage(1)" style="padding: 8px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: #ffffff; color: var(--text-dark); font-weight: 700; cursor: pointer;">1</button>`;
    if (startPage > 2) {
      html += `<span style="color: var(--text-muted); font-weight: 700;">...</span>`;
    }
  }

  for (let i = startPage; i <= endPage; i++) {
    const isActive = i === currentPage;
    html += `
      <button class="pagination-btn" onclick="changePage(${i})" style="padding: 8px 14px; border-radius: var(--radius-sm); border: 1px solid ${isActive ? 'var(--accent-cyan)' : 'var(--border-color)'}; background: ${isActive ? 'var(--accent-cyan)' : '#ffffff'}; color: ${isActive ? '#ffffff' : 'var(--text-dark)'}; font-weight: 700; cursor: pointer;">
        ${i}
      </button>
    `;
  }

  if (endPage < totalPages) {
    if (endPage < totalPages - 1) {
      html += `<span style="color: var(--text-muted); font-weight: 700;">...</span>`;
    }
    html += `<button class="pagination-btn" onclick="changePage(${totalPages})" style="padding: 8px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: #ffffff; color: var(--text-dark); font-weight: 700; cursor: pointer;">${totalPages}</button>`;
  }

  html += `
    <button class="pagination-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="changePage(${currentPage + 1})" style="padding: 8px 16px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: #ffffff; color: var(--text-dark); font-weight: 700; cursor: pointer;">
      Next →
    </button>
  `;

  container.innerHTML = html;
}

window.resetFilters = function () {
  activeBrand = '';
  activeCategory = '';
  isComboOnly = false;
  searchQuery = '';
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.value = '';
  const comboBtn = document.getElementById('comboToggleBtn');
  if (comboBtn) comboBtn.classList.remove('active');
  selectBrand('');
  selectCategory('');
};

// CART MANAGEMENT (PERMANENT BULLETPROOF FIX)
window.addToCart = async function (productId) {
  let prod = allProducts.find(p => String(p.id) === String(productId));

  if (!prod) {
    try {
      prod = await DbService.getProductById(productId);
    } catch (e) {
      console.warn("Async product fetch fallback:", e);
    }
  }

  if (!prod) {
    alert("Product details could not be loaded. Please refresh the page.");
    return;
  }

  if (prod.inStock === false) {
    alert('Sorry, this product is currently out of stock!');
    return;
  }

  const existingIndex = cart.findIndex(item => String(item.id) === String(productId));
  if (existingIndex > -1) {
    const currentQty = cart[existingIndex].quantity || cart[existingIndex].qty || 1;
    cart[existingIndex].quantity = currentQty + 1;
    cart[existingIndex].qty = currentQty + 1;
  } else {
    cart.push({ ...prod, quantity: 1, qty: 1 });
  }

  saveCart();
  renderCart();
  if (typeof renderCatalog === 'function') renderCatalog();
  if (typeof renderFeaturedProducts === 'function') renderFeaturedProducts();
  openCartDrawer();
};

window.updateCartQty = function (productId, change) {
  const index = cart.findIndex(item => String(item.id) === String(productId));
  if (index > -1) {
    const currentQty = cart[index].quantity || cart[index].qty || 1;
    const newQty = currentQty + change;
    if (newQty <= 0) {
      cart.splice(index, 1);
    } else {
      cart[index].quantity = newQty;
      cart[index].qty = newQty;
    }
  }
  saveCart();
  renderCart();
  if (typeof renderCatalog === 'function') renderCatalog();
  if (typeof renderFeaturedProducts === 'function') renderFeaturedProducts();
};
window.updateQty = window.updateCartQty;

window.updateCartItemNote = function(productId, noteText) {
  const item = cart.find(i => String(i.id) === String(productId));
  if (item) {
    item.notes = (noteText || '').trim();
    item.itemNotes = item.notes;
    saveCart();
  }
};

window.saveCart = function saveCart() {
  window.cart = cart;
  localStorage.setItem('ak_cart', JSON.stringify(cart));
  window.dispatchEvent(new CustomEvent('cartUpdated', { detail: cart }));
};

function renderCart() {
  const cartCountEl = document.getElementById('cartCount');
  const drawerCountEl = document.getElementById('cartItemCount');
  const mobileCartCountEl = document.getElementById('mobileCartCount');
  const totalQty = cart.reduce((sum, item) => sum + (item.quantity || item.qty || 1), 0);

  if (cartCountEl) cartCountEl.textContent = totalQty;
  if (drawerCountEl) drawerCountEl.textContent = totalQty;
  if (mobileCartCountEl) mobileCartCountEl.textContent = totalQty;

  const itemsListEl = document.getElementById('cartItemsBody') || document.getElementById('cartItemsList');
  if (!itemsListEl) return;

  if (!cart.length) {
    itemsListEl.innerHTML = `
      <div style="text-align:center; padding: 40px 10px; color: var(--text-muted);">
        <div style="font-size: 3rem; margin-bottom: 10px;">🛒</div>
        Your cart is empty.<br>Browse items & add to cart.
      </div>`;
  } else {
    itemsListEl.innerHTML = cart.map(item => {
      const q = item.quantity || item.qty || 1;
      const itemPriceWithGst = getItemPriceWithGst(item, storeSettings);
      const noteVal = item.notes || item.itemNotes || '';
      return `
        <div class="cart-item" style="flex-direction: column; align-items: stretch; gap: 8px;">
          <div style="display: flex; gap: 12px; align-items: center; width: 100%;">
            <img src="${item.photoLink && (item.photoLink.startsWith('http') || item.photoLink.startsWith('data:')) ? item.photoLink : (DbService.getLinkPrefix() + (item.photoLink || 'images/cctv-wholesale.webp'))}" alt="${escapeHtml(item.productName)}" onerror="this.src='${DbService.getLinkPrefix()}images/cctv-wholesale.webp'">
            <div class="cart-item-info">
              <div class="cart-item-name">${escapeHtml(item.productName)}</div>
              <div class="cart-item-price">₹${itemPriceWithGst.toLocaleString('en-IN')}</div>
              <div class="cart-item-qty">
                <button class="qty-btn" onclick="updateCartQty('${item.id}', -1)">-</button>
                <span style="font-weight: 700; font-size: 0.85rem;">${q}</span>
                <button class="qty-btn" onclick="updateCartQty('${item.id}', 1)">+</button>
              </div>
            </div>
          </div>
          <div style="width: 100%;">
            <input type="text" 
              class="cart-item-note-input" 
              placeholder="📝 Add item note (e.g. 2.8mm lens, Bullet/Dome)..." 
              value="${escapeHtml(noteVal)}" 
              onchange="updateCartItemNote('${item.id}', this.value)"
              onblur="updateCartItemNote('${item.id}', this.value)"
              style="width: 100%; padding: 5px 8px; font-size: 0.76rem; border: 1px dashed #cbd5e1; border-radius: 4px; background: #f8fafc; color: var(--text-dark); box-sizing: border-box;">
          </div>
        </div>
      `;
    }).join('');
  }

  const subtotalWithGst = cart.reduce((sum, item) => {
    const q = item.quantity || item.qty || 1;
    return sum + (getItemPriceWithGst(item, storeSettings) * q);
  }, 0);

  const isPayOnDelivery = storeSettings.payShippingOnDelivery === true;
  const enableFreeShipping = storeSettings.enableFreeShipping !== false;
  const freeMin = storeSettings.freeShippingMinOrder || 3000;

  // Category-wise & Product-specific custom delivery charge calculation
  let deliveryFee = isPayOnDelivery ? 0 : calculateCartDeliveryFee(cart, storeSettings, storeCategories);

  let discountAmount = 0;
  if (appliedCoupon && subtotalWithGst >= (appliedCoupon.minOrderAmount || 0)) {
    if (appliedCoupon.discountPercent) {
      discountAmount = Math.round((subtotalWithGst * appliedCoupon.discountPercent) / 100);
    } else if (appliedCoupon.discountFlat) {
      discountAmount = appliedCoupon.discountFlat;
    } else if (appliedCoupon.freeDelivery || appliedCoupon.type === 'FREE_DELIVERY') {
      deliveryFee = 0;
    }
  }

  const finalTotal = Math.max(0, subtotalWithGst + deliveryFee - discountAmount);

  
  const mrpSubtotal = cart.reduce((sum, item) => sum + (Math.max(Number(item.price) || 0, getItemPriceWithGst(item, (typeof storeSettings !== 'undefined' ? storeSettings : {}))) * (item.quantity || item.qty || 1)), 0);
  const mrpDiscount = Math.max(0, mrpSubtotal - subtotalWithGst);

  const subtotalEl = document.getElementById('cartSubtotal');
  if (subtotalEl) subtotalEl.textContent = `₹${mrpSubtotal.toLocaleString('en-IN')}`;

  const gstEl = document.getElementById('cartGstAmount');
  if (gstEl) gstEl.style.display = 'none';

  const deliveryEl = document.getElementById('cartDelivery') || document.getElementById('cartDeliveryFee');
  if (deliveryEl) {
    if (subtotalWithGst === 0) {
      deliveryEl.innerHTML = `₹0`;
        } else if (typeof appliedCoupon !== 'undefined' && appliedCoupon && (appliedCoupon.freeDelivery || appliedCoupon.type === 'FREE_DELIVERY')) {
      deliveryEl.innerHTML = `<span style="color: var(--accent-green); font-weight: 700; font-size: 0.85rem; line-height: 1.4; display: block;">Your order will be shipped via Rathimeena or MSS. Kindly pick it up from their nearest local branch.</span>`;
    } else if (isPayOnDelivery) {
      deliveryEl.innerHTML = `<span style="color: #0284c7; font-weight: 800; font-size: 0.8rem;">Calculated & Payable Upon Delivery 🚚</span><small style="display:block; color:var(--text-muted); font-size:0.7rem;">(Freight / Shipping fee collected during delivery)</small>`;
    } else if (deliveryFee === 0) {
      deliveryEl.innerHTML = `<span style="color: var(--accent-green); font-weight: 800;">FREE 🎉</span>`;
    } else if (enableFreeShipping) {
      const needed = Math.max(0, freeMin - subtotalWithGst);
      deliveryEl.innerHTML = `₹${deliveryFee} ${needed > 0 ? `<small style="display:block; color:var(--text-muted); font-size:0.7rem;">Add ₹${needed.toLocaleString('en-IN')} more for FREE Delivery!</small>` : `<small style="display:block; color:var(--accent-green); font-size:0.7rem; font-weight:700;">FREE Shipping Unlocked!</small>`}`;
    } else {
      deliveryEl.innerHTML = `₹${deliveryFee} <small style="display:block; color:var(--text-muted); font-size:0.7rem;">Delivery charge calculated for catalog items</small>`;
    }
  }

  
  const discountRow = document.getElementById('discountRow');
  if (discountRow) {
    if (mrpDiscount > 0) {
      discountRow.style.display = 'flex';
      const firstSpan = discountRow.querySelector('span:first-child');
      if (firstSpan) firstSpan.textContent = 'Discount';
      const discEl = document.getElementById('cartDiscount');
      if (discEl) discEl.textContent = `-₹${mrpDiscount.toLocaleString('en-IN')}`;
    } else {
      discountRow.style.display = 'none';
    }
  }

  let promoRow = document.getElementById('promoDiscountRow');
  if (!promoRow && discountRow && discountRow.parentNode) {
    promoRow = document.createElement('div');
    promoRow.className = 'cart-summary-row';
    promoRow.id = 'promoDiscountRow';
    promoRow.style.color = 'var(--accent-green)';
    promoRow.innerHTML = `<span>Promo Discount</span><span id="cartPromoDiscount">-₹0</span>`;
    discountRow.after(promoRow);
  }
  if (promoRow) {
    if (discountAmount > 0) {
      promoRow.style.display = 'flex';
      const pDiscEl = document.getElementById('cartPromoDiscount');
      if (pDiscEl) pDiscEl.textContent = `-₹${discountAmount.toLocaleString('en-IN')}`;
    } else {
      promoRow.style.display = 'none';
    }
  }

  const grandTotalEl = document.getElementById('cartGrandTotal') || document.getElementById('cartFinalTotal');
  if (grandTotalEl) grandTotalEl.textContent = `₹${finalTotal.toLocaleString('en-IN')}`;

  // Populate coupon field visual state if already applied
  const inputEl = document.getElementById('cartCouponInput');
  const msgEl = document.getElementById('cartPromoMsg');
  if (inputEl && msgEl) {
    if (appliedCoupon) {
      inputEl.value = appliedCoupon.code;
      msgEl.style.display = 'block';
      msgEl.style.color = 'var(--accent-green)';
      msgEl.innerHTML = `Coupon <b>${appliedCoupon.code}</b> applied! <button type="button" onclick="window.removeCartCoupon()" style="background:none; border:none; color:#ef4444; font-weight:800; cursor:pointer; font-size:0.75rem; margin-left:8px; padding:2px 6px; background:#fee2e2; border-radius:4px;">✕ Remove</button>`;
    } else {
      // Clear visual state if no coupon is active
      if (!inputEl.value) {
        msgEl.style.display = 'none';
      }
    }
  }

  renderPromoChips();
}

function getItemPriceWithGst(item, settings = storeSettings) {
  const basePrice = Number(item.sellingPrice || 0);
  const gstRate = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '') ? Number(item.gstPercent) : (settings.defaultGstPercent !== undefined ? Number(settings.defaultGstPercent) : 18);
  const gstAmount = Math.round((basePrice * gstRate) / 100);
  return basePrice + gstAmount;
}

function calculateCartGstAmount(cartItems, settings) {
  if (!cartItems || !cartItems.length) return 0;
  const defaultGst = settings.defaultGstPercent !== undefined ? settings.defaultGstPercent : 18;

  let totalGst = 0;
  cartItems.forEach(item => {
    const q = item.quantity || item.qty || 1;
    const itemSellingPrice = item.sellingPrice || 0;
    const itemGstRate = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '')
      ? Number(item.gstPercent)
      : defaultGst;

    const itemGst = Math.round(((itemSellingPrice * q) * itemGstRate) / 100);
    totalGst += itemGst;
  });

  return totalGst;
}

function renderPromoChips() {
  const container = document.querySelector('.coupon-quick-chips');
  if (!container) return;

  const activeCoupons = (storeSettings.discountCoupons || []).filter(c => c.showInCart === true);
  if (!activeCoupons.length) {
    container.style.display = 'none';
  } else {
    container.style.display = 'flex';
    container.innerHTML = `<span class="chip-label">Promo Codes:</span>` + activeCoupons.map(c => `
      <button type="button" class="coupon-chip" onclick="autoApplyCoupon('${escapeHtml(c.code)}')">
        🎟️ ${escapeHtml(c.code)}
      </button>
    `).join('');
  }
}

window.applyCartCoupon = function(code) {
  const inputEl = document.getElementById('cartCouponInput');
  const msgEl = document.getElementById('cartPromoMsg');
  if (!code) code = inputEl ? inputEl.value.trim().toUpperCase() : '';
  
  if (!code) {
    if (msgEl) {
      msgEl.style.display = 'block';
      msgEl.style.color = '#ef4444';
      msgEl.innerHTML = 'Please enter a coupon code!';
    }
    return;
  }
  const found = storeSettings.discountCoupons?.find(c => c.code === code);
  if (found) {
    appliedCoupon = found;
    if (msgEl) {
      msgEl.style.display = 'block';
      msgEl.style.color = 'var(--accent-green)';
      msgEl.innerHTML = `Coupon <b>${code}</b> applied! <button type="button" onclick="removeCartCoupon()" style="background:none; border:none; color:#ef4444; font-weight:800; cursor:pointer; font-size:0.75rem; margin-left:8px; padding:2px 6px; background:#fee2e2; border-radius:4px;">✕ Remove</button>`;
    }
    if (inputEl) inputEl.value = code;
  } else {
    appliedCoupon = null;
    if (msgEl) {
      msgEl.style.display = 'block';
      msgEl.style.color = '#ef4444';
      msgEl.innerHTML = 'Invalid coupon code!';
    }
  }
  renderCart();
};

window.removeCartCoupon = function() {
  appliedCoupon = null;
  const inputEl = document.getElementById('cartCouponInput');
  const msgEl = document.getElementById('cartPromoMsg');
  if (inputEl) inputEl.value = '';
  if (msgEl) msgEl.style.display = 'none';
  renderCart();
};

window.autoApplyCoupon = function(code) {
  window.applyCartCoupon(code);
};

function calculateCartDeliveryFee(cartItems, settings, categories = []) {
  if (!cartItems || !cartItems.length) return 0;
  if (settings && settings.payShippingOnDelivery) return 0;

  const subtotal = cartItems.reduce((sum, item) => sum + (item.sellingPrice * (item.quantity || item.qty || 1)), 0);
  const enableFree = settings.enableFreeShipping !== false;
  const freeMin = settings.freeShippingMinOrder || 3000;

  if (enableFree && subtotal >= freeMin) {
    return 0;
  }

  let maxDeliveryCharge = 0;
  cartItems.forEach(item => {
    let itemFee = 0;
    if (item.deliveryCharge !== undefined && item.deliveryCharge !== null && !isNaN(item.deliveryCharge)) {
      itemFee = Number(item.deliveryCharge);
    } else {
      const matchCat = categories.find(c => c.name?.toLowerCase() === item.category?.toLowerCase());
      if (matchCat && matchCat.deliveryCharge !== undefined && matchCat.deliveryCharge !== null && !isNaN(matchCat.deliveryCharge)) {
        itemFee = Number(matchCat.deliveryCharge);
      } else {
        itemFee = settings.deliveryCharge !== undefined ? Number(settings.deliveryCharge) : 150;
      }
    }
    if (itemFee > maxDeliveryCharge) {
      maxDeliveryCharge = itemFee;
    }
  });

  return maxDeliveryCharge || (settings.deliveryCharge !== undefined ? Number(settings.deliveryCharge) : 150);
}

// Fix: Checkout autoApplyCoupon renamed to avoid conflict
window.autoApplyCheckoutCoupon = function (code) {
  const input = document.getElementById('couponCodeInput');
  if (input) {
    input.value = code;
    const applyBtn = document.getElementById('applyCouponBtn');
    if (applyBtn) applyBtn.click();
  }
};

// ADVANCE PAYMENT RULES CALCULATION
function getCodAdvanceDetails(totalAmount, isFreeDelivery) {
  const total = Math.max(0, Math.round(Number(totalAmount) || 0));
  const suffix = isFreeDelivery ? '' : ' + Courier Extra';

  if (total <= 0) return { advance: 0, balance: 0, subText: '100% Upfront Payment', termsText: '₹0', termsAdvanceText: '₹0', termsBalanceText: '₹0' + suffix };
  if (total < 1000) return { advance: total, balance: 0, subText: `Pay ₹${total.toLocaleString('en-IN')} (100% Full Payment)`, termsText: `Full Advance (100%)`, termsAdvanceText: `₹${total.toLocaleString('en-IN')} (100% Full Payment)`, termsBalanceText: '₹0' + suffix };
  if (total <= 3000) {
    const bal = Math.max(0, total - 500);
    return { advance: 500, balance: bal, subText: `Pay ₹500 Advance`, termsText: `Fixed ₹500 Advance`, termsAdvanceText: '₹500', termsBalanceText: `₹${bal.toLocaleString('en-IN')}${suffix}` };
  }
  if (total <= 10000) {
    const bal = Math.max(0, total - 1000);
    return { advance: 1000, balance: bal, subText: `Pay ₹1,000 Advance`, termsText: `Fixed ₹1,000 Advance`, termsAdvanceText: '₹1,000', termsBalanceText: `₹${bal.toLocaleString('en-IN')}${suffix}` };
  }
  const advance = Math.round(total * 0.10);
  const bal = Math.max(0, total - advance);
  return { advance: advance, balance: bal, subText: `Pay 10% Advance (₹${advance.toLocaleString('en-IN')})`, termsText: `10% Advance`, termsAdvanceText: `₹${advance.toLocaleString('en-IN')} (10%)`, termsBalanceText: `₹${bal.toLocaleString('en-IN')}${suffix}` };
}

// CHECKOUT & PAYMENT SELECTION
window.selectPaymentMethod = function (method) {
  selectedPaymentMethod = method;
  const optOnline = document.getElementById('optOnline');
  const optCOD = document.getElementById('optCOD');
  const codBanner = document.getElementById('codAdvanceBanner');

  if (method === 'ONLINE') {
    if (optOnline) optOnline.className = 'co-pay-card selected';
    if (optCOD) optCOD.className = 'co-pay-card';
    if (codBanner) codBanner.style.display = 'none';
  } else {
    if (optOnline) optOnline.className = 'co-pay-card';
    if (optCOD) optCOD.className = 'co-pay-card selected';
    if (codBanner) codBanner.style.display = 'block';

    const subtotal = cart.reduce((sum, item) => sum + (getItemPriceWithGst(item, storeSettings) * (item.quantity || item.qty || 1)), 0);
    const activeCoupon = window.appliedCoupon || JSON.parse(localStorage.getItem('ak_applied_coupon') || 'null');
    let promoDiscount = 0;
    let isFreeDelivery = false;
    if (activeCoupon && subtotal >= (activeCoupon.minOrderAmount || 0)) {
      if (activeCoupon.discountPercent) {
        promoDiscount = Math.round((subtotal * activeCoupon.discountPercent) / 100);
      } else if (activeCoupon.discountFlat) {
        promoDiscount = activeCoupon.discountFlat;
      }
      
      const code = String(activeCoupon.code || '').toUpperCase().trim();
      if (activeCoupon.freeDelivery === true || 
          activeCoupon.type === 'FREE_DELIVERY' || 
          activeCoupon.type === 'FREE_SHIPPING' || 
          code === 'SHIP' || 
          code === 'FREESHIP' || 
          code === 'FREESHIPPING' ||
          (!activeCoupon.discountPercent && !activeCoupon.discountFlat)) {
        isFreeDelivery = true;
      }
    }
    const finalTotal = Math.max(0, subtotal - promoDiscount);

    if (typeof window.updateCodDisplay === 'function') {
      window.updateCodDisplay(finalTotal, isFreeDelivery);
    } else {
      const codDetails = getCodAdvanceDetails(finalTotal, isFreeDelivery);
      const codAdvEl = document.getElementById('codAdvanceText');
      if (codAdvEl) codAdvEl.textContent = codDetails.termsAdvanceText || `₹${codDetails.advance.toLocaleString('en-IN')}`;

      const codBalEl = document.getElementById('codBalanceText');
      if (codBalEl) codBalEl.textContent = codDetails.termsBalanceText || `₹${codDetails.balance.toLocaleString('en-IN')}`;

      const codSubEl = document.getElementById('codCardSub');
      if (codSubEl) codSubEl.textContent = codDetails.subText;
    }
  }
};

// CHECKOUT SUBMIT
async function handleCheckoutSubmit(e) {
  e.preventDefault();

  if (!cart.length) {
    alert('Your cart is empty!');
    return;
  }

  const custName = document.getElementById('custName')?.value?.trim() || '';
  const countryCode = document.getElementById('custCountryCode')?.value?.trim() || '+91';
  const rawPhone = document.getElementById('custPhone')?.value?.trim() || '';
  const cleanPhone = rawPhone.replace(/\D/g, '');
  const custPhone = countryCode + ' ' + cleanPhone;
  const custEmail = document.getElementById('custEmail')?.value?.trim() || '';
  const custAddress = document.getElementById('custAddress')?.value?.trim() || '';
  const custPincode = document.getElementById('custPincode')?.value?.trim() || '';
  const custCity = document.getElementById('custCity')?.value?.trim() || '';
  const custState = document.getElementById('custState')?.value?.trim() || '';
  const custCityState = (custCity && custState) ? (custCity + ', ' + custState) : (document.getElementById('custCityState')?.value?.trim() || '');
  const shouldSaveAddress = (document.getElementById('saveAddressToAccount') || document.getElementById('chkSaveAddress'))?.checked ?? false;

  const subtotal = cart.reduce((sum, item) => sum + (getItemPriceWithGst(item, storeSettings) * (item.quantity || item.qty || 1)), 0);
  let discountAmount = 0;
  let isFreeDelivery = false;
  if (appliedCoupon && subtotal >= (appliedCoupon.minOrderAmount || 0)) {
    if (appliedCoupon.discountPercent) {
      discountAmount = Math.round((subtotal * appliedCoupon.discountPercent) / 100);
    } else if (appliedCoupon.discountFlat) {
      discountAmount = appliedCoupon.discountFlat;
    }

    const couponCode = String(appliedCoupon.code || '').toUpperCase().trim();
    if (appliedCoupon.freeDelivery === true || 
        appliedCoupon.type === 'FREE_DELIVERY' || 
        appliedCoupon.type === 'FREE_SHIPPING' || 
        couponCode === 'SHIP' || 
        couponCode === 'FREESHIP' || 
        couponCode === 'FREESHIPPING' ||
        (!appliedCoupon.discountPercent && !appliedCoupon.discountFlat)) {
      isFreeDelivery = true;
    }
  }

  const finalTotal = Math.max(0, subtotal - discountAmount);
  const codDetails = getCodAdvanceDetails(finalTotal, isFreeDelivery);
  const codAdvanceFee = codDetails.advance;
  const remainingBalance = codDetails.balance;
  const amountToPayNow = selectedPaymentMethod === 'COD' ? codAdvanceFee : finalTotal;

  // Save address to user account if requested
  if (currentUser && shouldSaveAddress) {
    try {
      await DbService.addUserAddress(currentUser.uid, {
        fullName: custName,
        phone: custPhone,
        street: custAddress,
        city: custCity,
        state: custState,
        pincode: custPincode,
        cityState: custCityState
      });
    } catch (err) {
      console.warn("Address save warning:", err);
    }
  }

  const submitBtn = document.getElementById('payOrderSubmitBtn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Processing Payment...';

  try {
    const rzpKeyId = storeSettings.razorpay?.keyId || 'rzp_live_TLycAwQfP4DTc3';

    const options = {
      key: rzpKeyId,
      amount: Math.round(amountToPayNow * 100),
      currency: 'INR',
      name: 'AK INFOTECH',
      description: selectedPaymentMethod === 'COD'
        ? (remainingBalance === 0 ? `Full ₹${codAdvanceFee} Payment (100% Upfront)` : `₹${codAdvanceFee} Mandatory COD Advance Payment`)
        : 'Full Order Payment',
      modal: {
        ondismiss: function () {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Pay & Place Order →';
        }
      },
      handler: async function (response) {
        const orderIdGenerated = 'AK-' + Date.now().toString().slice(-8);
        const orderPayload = {
          id: orderIdGenerated,
          customerName: custName,
          phone: custPhone,
          email: custEmail || (currentUser ? currentUser.email : ''),
          userUid: currentUser ? currentUser.uid : null,
          address: custAddress,
          pincode: custPincode,
          city: custCity || (custCityState.includes(',') ? custCityState.split(',')[0]?.trim() : '') || '',
          state: custState || (custCityState.includes(',') ? custCityState.split(',')[1]?.trim() : '') || '',
          cityState: custCityState,
          items: cart,
          paymentMethod: selectedPaymentMethod,
          paymentStatus: selectedPaymentMethod === 'COD' 
            ? (remainingBalance === 0 ? 'PAID_ONLINE' : `ADVANCE_PAID_₹${codAdvanceFee}`) 
            : 'PAID_ONLINE',
          paymentId: response.razorpay_payment_id || `pay_live_${Date.now()}`,
          razorpayOrderId: response.razorpay_order_id || '',
          subtotal: subtotal,
          deliveryFee: 0,
          isFreeDelivery: isFreeDelivery,
          deliveryFeeText: isFreeDelivery ? 'FREE' : 'Calculated & Payable upon Delivery',
          discountAmount: discountAmount,
          finalTotal: finalTotal,
          totalAmount: finalTotal,
          advancePaid: selectedPaymentMethod === 'COD' ? codAdvanceFee : finalTotal,
          balanceOnDelivery: selectedPaymentMethod === 'COD' ? remainingBalance : 0,
          status: 'PROCESSING'
        };

        let savedOrder = orderPayload;
        try {
          savedOrder = await DbService.createOrder(orderPayload) || orderPayload;
        } catch (dbErr) {
          console.warn('Db createOrder background sync:', dbErr);
        }

        try {
          fetch('/api/send-order-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...savedOrder,
              settings: storeSettings
            })
          }).catch(e => console.warn("Email notify failed:", e));
        } catch (e) {
          console.warn("Email notify trigger error:", e);
        }

        // Google Ads / Analytics Purchase Event Tracking
        if (typeof window.gtag === 'function') {
          try {
            window.gtag('event', 'purchase', {
              transaction_id: savedOrder.id || orderIdGenerated,
              value: Number(savedOrder.totalAmount || amountToPayNow),
              currency: 'INR',
              items: (savedOrder.items || []).map(i => ({
                item_id: i.id || i.productName,
                item_name: i.productName,
                price: Number(i.sellingPrice || i.price || 0),
                quantity: Number(i.quantity || i.qty || 1)
              }))
            });
          } catch (gtagErr) {
            console.warn('gtag purchase tracking warning:', gtagErr);
          }
        }

        localStorage.removeItem('ak_cart');
        localStorage.removeItem('ak_applied_coupon');
        try { localStorage.setItem('ak_last_order', JSON.stringify(savedOrder)); } catch(e) {}
        window.location.href = 'order-success.html?order=' + encodeURIComponent(savedOrder.id || orderIdGenerated);
      },
      prefill: {
        name: custName,
        email: custEmail || (currentUser ? currentUser.email : ''),
        contact: custPhone
      },
      theme: { color: '#06b6d4' }
    };

    if (typeof window.Razorpay !== 'undefined') {
      const rzpInstance = new window.Razorpay(options);
      rzpInstance.on('payment.failed', function (resp) {
        console.warn('Payment failed response:', resp.error);
        alert('Payment was not completed: ' + (resp.error.description || resp.error.reason || 'Payment cancelled.'));
        submitBtn.disabled = false;
        submitBtn.textContent = 'Pay & Place Order →';
      });
      rzpInstance.open();
    } else {
      alert('Payment gateway failed to initialize. Please check your internet connection.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Pay & Place Order →';
    }
  } catch (err) {
    console.error('Payment error:', err);
    alert(`Payment initialization error: ${err.message}`);
    submitBtn.disabled = false;
    submitBtn.textContent = 'Pay & Place Order →';
  }
}

// SETUP EVENT LISTENERS
function setupEventListeners() {
  const searchInput = document.getElementById('searchInput');
  const searchDropdown = document.getElementById('searchDropdown');

  if (searchInput && searchDropdown) {
    let searchDebounce;

    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      clearTimeout(searchDebounce);

      if (!q) {
        closeSearchDropdown();
        // Reset catalog filter when cleared
        searchQuery = '';
        renderCatalog();
        return;
      }

      searchDebounce = setTimeout(() => {
        renderSearchDropdown(q);
      }, 180);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        // On Enter: apply filter to main catalog and close dropdown
        searchQuery = searchInput.value;
        renderCatalog();
        closeSearchDropdown();
        // Scroll to products
        const catalogSection = document.getElementById('catalogSection') || document.getElementById('productsGrid');
        if (catalogSection) catalogSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (e.key === 'Escape') {
        closeSearchDropdown();
      }
    });

    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#searchBoxWrapper')) {
        closeSearchDropdown();
      }
    });

    // Re-open dropdown on focus if there's content
    searchInput.addEventListener('focus', (e) => {
      const q = e.target.value.trim();
      if (q.length > 0) renderSearchDropdown(q);
    });
  }

  const comboBtn = document.getElementById('comboToggleBtn');
  if (comboBtn) comboBtn.addEventListener('click', filterByComboOnly);

  const openCartBtn = document.getElementById('openCartBtn');
  if (openCartBtn) openCartBtn.addEventListener('click', openCartDrawer);

  const closeCartBtn = document.getElementById('closeCartBtn');
  if (closeCartBtn) closeCartBtn.addEventListener('click', closeCartDrawer);

  const cartBackdrop = document.getElementById('cartBackdrop');
  if (cartBackdrop) cartBackdrop.addEventListener('click', closeCartDrawer);

  const proceedBtn = document.getElementById('proceedCheckoutBtn');
  if (proceedBtn) {
    proceedBtn.addEventListener('click', () => {
      if (!cart.length) {
        alert('Your cart is empty!');
        return;
      }
      closeCartDrawer();
      if (!currentUser) {
        window.openAuthChoiceModal();
      } else {
        openCheckoutModal();
      }
    });
  }

  const applyCartCouponBtn = document.getElementById('applyCartCouponBtn');
  if (applyCartCouponBtn) {
    applyCartCouponBtn.addEventListener('click', () => {
      window.applyCartCoupon();
    });
  }

  const closeCheckoutBtn = document.getElementById('closeCheckoutBtn');
  if (closeCheckoutBtn) closeCheckoutBtn.addEventListener('click', closeCheckoutModal);

  const checkoutBackdrop = document.getElementById('checkoutBackdrop');
  if (checkoutBackdrop) {
    checkoutBackdrop.addEventListener('click', (e) => {
      if (e.target.id === 'checkoutBackdrop') window.closeCheckoutModal();
    });
  }

  const checkoutForm = document.getElementById('checkoutForm');
  if (checkoutForm) checkoutForm.addEventListener('submit', handleCheckoutSubmit);

  const applyCouponBtn = document.getElementById('applyCouponBtn');
  if (applyCouponBtn) {
    applyCouponBtn.addEventListener('click', () => {
      const code = document.getElementById('couponInput').value.trim().toUpperCase();
      const found = storeSettings.discountCoupons?.find(c => c.code === code);
      if (found) {
        appliedCoupon = found;
        alert(`Coupon ${code} applied successfully!`);
      } else {
        alert('Invalid coupon code!');
        appliedCoupon = null;
      }
      renderCart();
    });
  }
}


window.closeCartDrawer = function () {
  document.getElementById('cartDrawer').classList.remove('active');
  document.getElementById('cartBackdrop').classList.remove('active');
};

window.openAuthChoiceModal = function () {
  const modal = document.getElementById('authChoiceBackdrop');
  if (modal) {
    modal.classList.add('open');
    modal.classList.add('active');
  }
};

window.closeAuthChoiceModal = function () {
  const modal = document.getElementById('authChoiceBackdrop');
  if (modal) {
    modal.classList.remove('open');
    modal.classList.remove('active');
  }
};

window.checkoutWithGoogle = async function () {
  // If on dedicated checkout.html page
  if (typeof window.checkoutWithGoogleOnPage === 'function') {
    return window.checkoutWithGoogleOnPage();
  }
  if (document.getElementById('stepDelivery')) {
    if (typeof window.showDeliveryStep === 'function') window.showDeliveryStep();
    return;
  }
  try {
    closeAuthChoiceModal();
    await DbService.loginWithGoogle();
    setTimeout(() => {
      openCheckoutModal();
    }, 1200);
  } catch (err) {
    alert("Sign In Error: " + (err.message || err));
  }
};

window.checkoutAsGuest = function () {
  // If on dedicated checkout.html page with stepDelivery
  if (typeof window.showDeliveryStep === 'function') {
    window.showDeliveryStep();
    return;
  }
  const stepAuth = document.getElementById('stepAuth');
  const stepDelivery = document.getElementById('stepDelivery');
  if (stepDelivery) {
    if (stepAuth) stepAuth.style.display = 'none';
    stepDelivery.style.display = 'block';
    return;
  }
  closeAuthChoiceModal();
  openCheckoutModal();
};

async function openCheckoutModal() {
  closeCartDrawer();
  const backdrop = document.getElementById('checkoutBackdrop');
  if (!backdrop) {
    // If no modal exists on this page, redirect to checkout.html
    window.location.href = 'checkout.html';
    return;
  }
  backdrop.classList.add('active');
  selectPaymentMethod('ONLINE');

  const savedGroup = document.getElementById('savedAddressGroup');
  const savedSelect = document.getElementById('savedAddressSelect');

  if (currentUser) {
    const custEmail = document.getElementById('custEmail');
    const custName = document.getElementById('custName');
    if (custEmail && currentUser.email) custEmail.value = currentUser.email;
    if (custName && currentUser.displayName) custName.value = currentUser.displayName;

    userAddresses = await DbService.getUserAddresses(currentUser.uid);

    if (userAddresses && userAddresses.length) {
      savedGroup.style.display = 'block';
      savedSelect.innerHTML = `<option value="">-- Choose a saved delivery address --</option>` +
        userAddresses.map((a, idx) => `<option value="${a.id}">${escapeHtml(a.fullName)} - ${escapeHtml(a.street)}, ${escapeHtml(a.pincode)}</option>`).join('');

      savedSelect.onchange = function () {
        const selectedId = this.value;
        const found = userAddresses.find(a => a.id === selectedId);
        if (found) {
          if (document.getElementById('custName')) document.getElementById('custName').value = found.fullName || found.name || '';
          
          const rawPh = found.phone || '';
          const ccEl = document.getElementById('custCountryCode');
          const phEl = document.getElementById('custPhone');
          if (phEl) {
            if (rawPh.startsWith('+')) {
              const sp = rawPh.split(' ');
              if (ccEl) ccEl.value = sp[0];
              phEl.value = sp.slice(1).join('').replace(/\D/g, '');
            } else {
              if (ccEl) ccEl.value = '+91';
              phEl.value = rawPh.replace(/\D/g, '');
            }
            if (typeof window.handleCountryCodeChange === 'function') {
              window.handleCountryCodeChange('custCountryCode', 'custPhone');
            }
          }

          if (document.getElementById('custAddress')) document.getElementById('custAddress').value = found.street || found.address || '';
          if (document.getElementById('custPincode')) document.getElementById('custPincode').value = found.pincode || '';
          
          const cCity = found.city || (found.cityState ? found.cityState.split(',')[0].trim() : '');
          const cState = found.state || (found.cityState ? found.cityState.split(',')[1]?.trim() : '');
          if (document.getElementById('custCity')) document.getElementById('custCity').value = cCity;
          if (document.getElementById('custState')) document.getElementById('custState').value = cState || '';
          if (document.getElementById('custCityState')) document.getElementById('custCityState').value = (cCity && cState) ? (cCity + ', ' + cState) : (cCity || cState || '');
        } else {
          if (document.getElementById('custName')) document.getElementById('custName').value = '';
          if (document.getElementById('custCountryCode')) document.getElementById('custCountryCode').value = '+91';
          if (document.getElementById('custPhone')) document.getElementById('custPhone').value = '';
          if (typeof window.handleCountryCodeChange === 'function') {
            window.handleCountryCodeChange('custCountryCode', 'custPhone');
          }
          if (document.getElementById('custAddress')) document.getElementById('custAddress').value = '';
          if (document.getElementById('custPincode')) document.getElementById('custPincode').value = '';
          if (document.getElementById('custCity')) document.getElementById('custCity').value = '';
          if (document.getElementById('custState')) document.getElementById('custState').value = '';
          if (document.getElementById('custCityState')) document.getElementById('custCityState').value = '';
        }
      };

      // Pre-fill default address
      if (userAddresses[0]) {
        savedSelect.value = userAddresses[0].id;
        savedSelect.dispatchEvent(new Event('change'));
      }
    } else {
      savedGroup.style.display = 'none';
    }
  } else {
    savedGroup.style.display = 'none';
  }
}

window.closeCheckoutModal = function () {
  document.getElementById('checkoutBackdrop')?.classList.remove('active');
};

// HERO AUTO-SCROLL SLIDER
async function loadHeroBanners() {
  heroBanners = await DbService.getHeroBanners();
  renderHeroSlider();
  startHeroAutoScroll();
}

function renderHeroSlider() {
  const headerSection = document.getElementById('heroHeaderSection');
  const wrap = document.getElementById('heroSliderWrap');
  const dotsEl = document.getElementById('heroSliderDots');

  if (!wrap) return;

  const localHeroBanners = [
    'images/hero-banner-1.webp',
    'images/hero-banner-2.webp',
    'images/hero-banner-3.webp',
    'images/hero-banner-4.webp'
  ];

  const activeBanners = (heroBanners && heroBanners.length)
    ? heroBanners
    : localHeroBanners.map((url, idx) => ({ id: `local-hero-${idx + 1}`, imageUrl: url }));

  if (headerSection) headerSection.style.display = 'block';

  wrap.innerHTML = activeBanners.map((b, idx) => {
    const hasText = b.tag || b.title || b.subtitle || b.btnText;
    const fallbackImg = localHeroBanners[idx % localHeroBanners.length];
    const isBrokenCloudinary = b.imageUrl && String(b.imageUrl).includes('res.cloudinary.com/dympxxkx2/');
    const resolvedImg = (!b.imageUrl || isBrokenCloudinary) ? fallbackImg : b.imageUrl;
    return `
      <div class="hero-slide ${idx === currentHeroIndex ? 'active' : ''}">
        <img class="hero-slide-img" src="${resolvedImg}" alt="${escapeHtml(b.title || 'Hero Banner')}" onerror="this.onerror=null; this.src='${fallbackImg}';">
        <div class="hero-slide-overlay ${hasText ? '' : 'no-text'}">
          <div class="hero-content">
            ${b.tag ? `<span class="hero-tag">${escapeHtml(b.tag)}</span>` : ''}
            ${b.title ? `<h1 class="hero-title">${escapeHtml(b.title)}</h1>` : ''}
            ${b.subtitle ? `<p class="hero-subtitle">${escapeHtml(b.subtitle)}</p>` : ''}
            ${b.btnText ? `<a href="${b.btnLink || 'javascript:void(0)'}" class="hero-btn">${escapeHtml(b.btnText)}</a>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (dotsEl) {
    dotsEl.innerHTML = activeBanners.map((_, idx) => `
      <div class="hero-dot ${idx === currentHeroIndex ? 'active' : ''}" onclick="goToHeroSlide(${idx})"></div>
    `).join('');
  }
}

window.goToHeroSlide = function (index) {
  currentHeroIndex = index;
  renderHeroSlider();
  resetHeroAutoScroll();
};

function nextHeroSlide() {
  const slideCount = (heroBanners && heroBanners.length) ? heroBanners.length : 4;
  currentHeroIndex = (currentHeroIndex + 1) % slideCount;
  renderHeroSlider();
}

function startHeroAutoScroll() {
  if (heroAutoScrollTimer) clearInterval(heroAutoScrollTimer);
  heroAutoScrollTimer = setInterval(nextHeroSlide, 4000);
}

function resetHeroAutoScroll() {
  startHeroAutoScroll();
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, function (m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
  });
}

// ── LIVE SEARCH AUTOCOMPLETE ──────────────────────────────────────────────────
function renderSearchDropdown(q) {
  const dropdown = document.getElementById('searchDropdown');
  const searchInput = document.getElementById('searchInput');
  if (!dropdown || !searchInput) return;

  const tokens = q.toLowerCase().trim().split(/\s+/).filter(t => t.length > 0);

  // Filter products
  const matched = allProducts.filter(p => {
    const text = `${p.productName || ''} ${p.brand || ''} ${p.category || ''} ${p.productSpec || ''}`.toLowerCase();
    return tokens.every(t => text.includes(t));
  });

  if (matched.length === 0) {
    dropdown.innerHTML = `<div class="search-dropdown-empty">No products found for "<strong>${escapeHtml(q)}</strong>"</div>`;
    dropdown.style.display = 'block';
    return;
  }

  const top6 = matched.slice(0, 6);
  const total = matched.length;

  const itemsHtml = [
    `<div class="search-dropdown-header">Products</div>`,
    ...top6.map(p => {
      const inStock = p.inStock !== false;
      const priceWithGst = getItemPriceWithGst(p, storeSettings);
      return `<a class="search-dropdown-item" href="${DbService.getLinkPrefix()}product/${DbService.slugify(p.productName)}.html">
        <img src="${p.photoLink && (p.photoLink.startsWith('http') || p.photoLink.startsWith('data:')) ? escapeHtml(p.photoLink) : (DbService.getLinkPrefix() + escapeHtml(p.photoLink || 'images/logo.webp'))}" alt="${escapeHtml(p.productName)}" onerror="this.src='${DbService.getLinkPrefix()}images/logo.webp'">
        <div class="sdi-info">
          <div class="sdi-name">${escapeHtml(p.productName || '')}</div>
          <div class="sdi-brand">${escapeHtml(p.brand || '')}</div>
          <div class="sdi-stock ${inStock ? 'in-stock' : 'out-stock'}">● ${inStock ? 'Available' : 'Out of Stock'}</div>
        </div>
        <div class="sdi-price">
          <span class="sdi-price-main">₹${priceWithGst.toLocaleString('en-IN')}</span>
          <span class="sdi-price-sub">Incl. GST</span>
        </div>
      </a>`;
    }),
    total > 6 ? `<div class="search-dropdown-footer" onclick="applySearchFromDropdown('${escapeHtml(q).replace(/'/g, "\\'")}')">See all ${total} results &nbsp;›</div>` : ''
  ].join('');

  dropdown.innerHTML = itemsHtml;
  dropdown.style.display = 'block';
}

function closeSearchDropdown() {
  const dropdown = document.getElementById('searchDropdown');
  if (dropdown) dropdown.style.display = 'none';
}

window.applySearchFromDropdown = function (q) {
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.value = q;
  searchQuery = q;
  renderCatalog();
  closeSearchDropdown();
  const catalogSection = document.getElementById('catalogSection') || document.getElementById('productsGrid');
  if (catalogSection) catalogSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// ---------------------------------------------------------
// HOMEPAGE FEATURED PRODUCTS SECTION WITH FILTERS
// ---------------------------------------------------------
window.openCartDrawer = function openCartDrawer() {
  window.location.href = DbService.getLinkPrefix() + 'cart.html';
};

window.renderFeaturedProducts = function () {
  const grid = document.getElementById('featuredGrid');
  const section = document.getElementById('featuredSection');
  if (!grid || !section) return;

  // Filter products by isFeatured flag
  let featuredList = (allProducts || []).filter(p => p.isFeatured === true);

  if (!featuredList.length) {
    // Fallback: show the first 4 products as featured if none are explicitly set
    featuredList = (allProducts || []).slice(0, 4);
  }

  if (!featuredList.length) {
    section.style.display = 'none';
    return;
  }

  // Show the featured section container
  section.style.display = 'block';

  grid.innerHTML = featuredList.map(p => {
    const basePrice = p.sellingPrice || 0;
    const gstRate = (p.gstPercent !== undefined && p.gstPercent !== null && p.gstPercent !== '') ? Number(p.gstPercent) : (storeSettings.defaultGstPercent !== undefined ? storeSettings.defaultGstPercent : 18);
    const gstAmount = Math.round((basePrice * gstRate) / 100);
    const priceWithGst = basePrice + gstAmount;
    const savings = p.price > priceWithGst ? Math.round(((p.price - priceWithGst) / p.price) * 100) : 0;
    const isAvailable = p.inStock !== false;
    const inCartItem = cart.find(i => String(i.id) === String(p.id));
    const cartQty = inCartItem ? (inCartItem.quantity || inCartItem.qty || 0) : 0;

    return `
      <div class="product-card ${!isAvailable ? 'out-of-stock-card' : ''}">
        <a href="${DbService.getLinkPrefix()}product/${DbService.slugify(p.productName)}.html" class="product-image-wrap">
          <img src="${p.photoLink && (p.photoLink.startsWith('http') || p.photoLink.startsWith('data:')) ? p.photoLink : (DbService.getLinkPrefix() + (p.photoLink || 'images/cctv-wholesale.webp'))}" alt="${escapeHtml(p.productName)}" loading="lazy" onerror="this.src='${DbService.getLinkPrefix()}images/cctv-wholesale.webp'">
          <span class="brand-badge">${escapeHtml(p.brand || 'AK Infotech')}</span>
          ${/6\s*months?\s*warranty|stock\s*clearance/i.test((p.warranty || '') + ' ' + (p.productSpec || '')) ? `<span style="position: absolute; top: 8px; right: 8px; background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; font-size: 0.65rem; font-weight: 800; padding: 2px 7px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.08);">🛡️ 6 Months Warranty</span>` : ''}
          ${p.isCombo ? `<span class="combo-badge">🔥 COMBO</span>` : ''}
          ${!isAvailable ? `<span style="position: absolute; bottom: 8px; left: 8px; background: #ef4444; color: #fff; font-size: 0.65rem; font-weight: 800; padding: 2px 8px; border-radius: 8px;">OUT OF STOCK</span>` : ''}
        </a>
        <div class="product-body">
          <h3 class="product-name"><a href="${DbService.getLinkPrefix()}product/${DbService.slugify(p.productName)}.html" title="${escapeHtml(p.productName)}">${escapeHtml(p.productName)}</a></h3>

          <div class="price-row">
            <span class="selling-price">₹${priceWithGst.toLocaleString('en-IN')}</span>
            ${p.price > priceWithGst ? `<span class="mrp-price">₹${p.price.toLocaleString('en-IN')}</span>` : ''}
            ${savings > 0 ? `<span class="discount-tag">${savings}% OFF</span>` : ''}
          </div>

          <div class="card-actions">
            ${!isAvailable ? `
              <button class="btn-add-cart" disabled style="background:#cbd5e1; cursor:not-allowed; opacity:0.8;">
                🚫 Out of Stock
              </button>
            ` : (cartQty > 0 ? `
              <div class="card-cart-qty-wrap">
                <div class="card-qty-stepper">
                  <button class="qty-btn-sm" onclick="event.stopPropagation(); updateCartQty('${p.id}', -1)">-</button>
                  <span class="card-qty-count">${cartQty}</span>
                  <button class="qty-btn-sm" onclick="event.stopPropagation(); updateCartQty('${p.id}', 1)">+</button>
                </div>
                <button class="btn-view-cart" onclick="event.stopPropagation(); openCartDrawer()">
                  🛒 View Cart
                </button>
              </div>
            ` : `
              <button class="btn-add-cart" onclick="addToCart('${p.id}')">
                🛒 Add to Cart
              </button>
            `)}
          </div>
        </div>
      </div>
    `;
  }).join('');
};
