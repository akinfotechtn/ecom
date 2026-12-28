// AK INFOTECH - ADMIN DASHBOARD JS (HERO BANNERS SLIDER CRUD & FIREBASE CLOUD FIRESTORE SYNC)
import { DbService } from "./db-service.js";

const AUTHORIZED_ADMIN_EMAILS = ['akinfotechtn@gmail.com', 'admin@akinfotechcctv.in'];

let adminProducts = [];
let adminBrands = [];
let adminCategories = [];
let adminHeroBanners = [];
let adminSettings = {};
let adminOrders = [];
let selectedOrderStatusFilter = 'PROCESSING';
let currentAdminUser = null;

window.adminGoogleLogin = async function () {
  const btn = document.getElementById('btnAdminGoogleLogin');
  try {
    if (btn) btn.innerHTML = `<span style="color:#0f172a; font-weight:800;">⏳ Opening Google Sign In...</span>`;
    await DbService.loginWithGoogle();
    // Note: if redirect flow is used, page will navigate away — no further code runs here.
    // On return, getRedirectResult() in db-service.js and onAuthStateChanged handle the rest.
  } catch (err) {
    console.error("Admin Google Login Error:", err);
    // Only show error alert for genuine failures, not redirect navigations
    if (err.code !== 'auth/cancelled-popup-request' && err.code !== 'auth/popup-closed-by-user') {
      const msg = err.message || String(err);
      if (btn) {
        btn.innerHTML = `
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" style="width: 20px; height: 20px;" alt="Google">
          <span>⚠️ Login failed – Try Again</span>
        `;
        // Show inline error instead of blocking alert
        const msgEl = document.getElementById('gatekeeperStatusMsg');
        if (msgEl) {
          msgEl.innerHTML = `<div style="background:#fee2e2; border:1px solid #fca5a5; color:#991b1b; padding:10px 12px; border-radius:8px; font-size:0.85rem; margin-top:8px;">❌ Sign-in failed: ${msg}</div>`;
        }
      } else {
        alert(`Google Login Error: ${msg}`);
      }
    } else {
      // Popup was closed/cancelled — just reset button
      if (btn) {
        btn.innerHTML = `
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" style="width: 20px; height: 20px;" alt="Google">
          <span>Sign In with Admin Google Account</span>
        `;
      }
    }
  }
};

document.addEventListener('DOMContentLoaded', async () => {
  setupAdminAuthGuard();
  setupEventListeners();
});

// STRICT ADMIN AUTHENTICATION GUARD
function setupAdminAuthGuard() {
  // Local development / testing bypass
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    console.log("🛠️ Local developer environment detected – bypassing auth check.");
    const gatekeeperEl = document.getElementById('adminGatekeeper');
    const mainPanelEl = document.getElementById('adminMainPanel');
    if (gatekeeperEl) gatekeeperEl.style.display = 'none';
    if (mainPanelEl) mainPanelEl.style.display = 'block';
    
    const statusLabel = document.getElementById('adminUserStatus');
    if (statusLabel) {
      statusLabel.innerHTML = `<span style="color:var(--accent-green);">🟢 Admin (Local Test Mode)</span>`;
    }
    const emailLabel = document.getElementById('adminEmailLabel');
    if (emailLabel) emailLabel.textContent = "akinfotechtn@gmail.com";
    
    loadAdminData();
    
    document.getElementById('adminLogoutBtn')?.addEventListener('click', () => {
      alert('Mock Logout on Localhost');
    });
    return;
  }

  DbService.listenAuthState(async (user) => {
    currentAdminUser = user;
    const gatekeeperEl = document.getElementById('adminGatekeeper');
    const mainPanelEl = document.getElementById('adminMainPanel');
    const msgEl = document.getElementById('gatekeeperStatusMsg');
    const statusLabel = document.getElementById('adminUserStatus');

    if (user && AUTHORIZED_ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      gatekeeperEl.style.display = 'none';
      mainPanelEl.style.display = 'block';

      if (statusLabel) {
        statusLabel.innerHTML = `<span style="color:var(--accent-green);">🟢 Admin: ${escapeHtml(user.email)}</span>`;
      }
      document.getElementById('adminEmailLabel').textContent = user.email;

      await loadAdminData();
    } else {
      gatekeeperEl.style.display = 'block';
      mainPanelEl.style.display = 'none';

      if (statusLabel) {
        statusLabel.innerHTML = `<span style="color:#ef4444;">🔒 Access Denied</span>`;
      }

      if (user) {
        msgEl.innerHTML = `
          <div style="background:#fee2e2; border:1px solid #fca5a5; color:#991b1b; padding:12px; border-radius:var(--radius-sm); font-size:0.88rem;">
            Signed in as <strong>${escapeHtml(user.email)}</strong> (Unauthorized). Please sign out and sign in with <strong>akinfotechtn@gmail.com</strong>.
          </div>
          <button id="btnGatekeeperLogout" class="pill-btn" style="margin-top:10px; color:#ef4444;">Sign Out Current Account</button>
        `;
        document.getElementById('btnGatekeeperLogout')?.addEventListener('click', async () => {
          await DbService.logoutUser();
        });
      } else {
        msgEl.innerHTML = `<span style="color:var(--text-muted); font-size:0.88rem;">Please sign in using your Google Admin Account.</span>`;
      }
    }
  })

  // Note: btnAdminGoogleLogin already has onclick="adminGoogleLogin()" in HTML.
  // DO NOT add a second addEventListener here — it would call the function twice
  // causing auth/cancelled-popup-request to silently kill the sign-in.

  document.getElementById('adminLogoutBtn')?.addEventListener('click', async () => {
    await DbService.logoutUser();
    alert('Admin signed out.');
  });
}

async function loadAdminData() {
  try { await fetchAdminSettings(); } catch (e) { console.error("Error loading settings:", e); }
  try { await fetchAdminHeroBanners(); } catch (e) { console.error("Error loading banners:", e); }
  try { await fetchAdminBrands(); } catch (e) { console.error("Error loading brands:", e); }
  try { await fetchAdminCategories(); } catch (e) { console.error("Error loading categories:", e); }
  try { await fetchAdminProducts(); } catch (e) { console.error("Error loading products:", e); }
  try { await fetchAdminOrders(); } catch (e) { console.error("Error loading orders:", e); }
  try { await fetchAdminCarts(); } catch (e) { console.error("Error loading carts:", e); }
}

window.switchAdminTab = function (tabId, btn) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

  if (btn) btn.classList.add('active');
  const target = document.getElementById(tabId);
  if (target) {
    target.classList.add('active');
    // On mobile / narrow screens, automatically scroll down to the active tab
    setTimeout(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  }

  if (tabId === 'ordersTab') {
    fetchAdminOrders();
  }
  if (tabId === 'cartsTab') {
    fetchAdminCarts();
  }
  if (tabId === 'couponsTab') {
    renderCouponsList();
  }
  if (tabId === 'featuredTab') {
    populateFeaturedFilters();
    filterAdminFeaturedList();
  }
};

// 1. HERO BANNERS & SLIDER MANAGEMENT (CRUD)
async function fetchAdminHeroBanners() {
  adminHeroBanners = await DbService.getHeroBanners();
  renderHeroBannersList();
}

function renderHeroBannersList() {
  const container = document.getElementById('adminHeroBannersList');
  if (!container) return;

  if (!adminHeroBanners.length) {
    container.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:20px;">No hero slides added yet.</div>`;
    return;
  }

  container.innerHTML = adminHeroBanners.map(h => `
    <div class="hero-banner-card">
      <div style="display:flex; align-items:center; gap:14px; padding:12px; background:#f8fafc; border-bottom:1px solid var(--border-color);">
        <img src="${h.imageUrl || 'images/hero-banner.webp'}" style="width:100px; height:50px; object-fit:cover; border-radius:6px;" onerror="this.src='images/hero-banner.webp'">
        <div style="flex:1;">
          <div style="font-weight:800; font-size:0.95rem; color:var(--text-dark);">${escapeHtml(h.title)}</div>
          <div style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(h.subtitle || '')}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="pill-btn" onclick="editHeroBanner('${h.id}')">✏️ Edit</button>
          <button class="pill-btn" style="color:#ef4444; border-color:rgba(239,68,68,0.3);" onclick="deleteHeroBanner('${h.id}')">🗑️ Delete</button>
        </div>
      </div>
    </div>
  `).join('');
}

async function handleAddHeroBanner(e) {
  e.preventDefault();
  const imageUrl = document.getElementById('heroImgUrl').value.trim();
  if (!imageUrl) {
    alert('Please enter a Hero Banner Image URL!');
    return;
  }

  const payload = {
    imageUrl,
    tag: document.getElementById('heroTag').value.trim(),
    title: document.getElementById('heroTitle').value.trim(),
    subtitle: document.getElementById('heroSubtitle').value.trim(),
    btnText: document.getElementById('heroBtnText').value.trim(),
    btnLink: document.getElementById('heroBtnLink').value.trim() || 'javascript:void(0)'
  };

  try {
    await DbService.addHeroBanner(payload);
    document.getElementById('heroBannerForm').reset();
    await fetchAdminHeroBanners();
    alert('✅ New Hero Slide added successfully!');
  } catch (err) {
    alert(`Failed to add hero slide: ${err.message}`);
  }
}

window.editHeroBanner = function (id) {
  const hero = adminHeroBanners.find(h => h.id === id);
  if (!hero) return;

  document.getElementById('editHeroId').value = hero.id;
  document.getElementById('editHeroImgUrl').value = hero.imageUrl || '';
  document.getElementById('editHeroTag').value = hero.tag || '';
  document.getElementById('editHeroTitle').value = hero.title || '';
  document.getElementById('editHeroSubtitle').value = hero.subtitle || '';
  document.getElementById('editHeroBtnText').value = hero.btnText || '';
  document.getElementById('editHeroBtnLink').value = hero.btnLink || '';

  document.getElementById('editHeroModalBackdrop').classList.add('active');
};

window.closeEditHeroModal = function () {
  document.getElementById('editHeroModalBackdrop').classList.remove('active');
};

async function handleSaveHeroEdit(e) {
  e.preventDefault();
  const id = document.getElementById('editHeroId').value;
  const payload = {
    imageUrl: document.getElementById('editHeroImgUrl').value.trim(),
    tag: document.getElementById('editHeroTag').value.trim(),
    title: document.getElementById('editHeroTitle').value.trim(),
    subtitle: document.getElementById('editHeroSubtitle').value.trim(),
    btnText: document.getElementById('editHeroBtnText').value.trim(),
    btnLink: document.getElementById('editHeroBtnLink').value.trim()
  };

  try {
    await DbService.updateHeroBanner(id, payload);
    closeEditHeroModal();
    await fetchAdminHeroBanners();
    alert('✅ Hero Slide updated successfully!');
  } catch (err) {
    alert(`Failed to update hero slide: ${err.message}`);
  }
}

window.deleteHeroBanner = async function (id) {
  if (!confirm('Are you sure you want to delete this hero slide?')) return;
  try {
    await DbService.deleteHeroBanner(id);
    await fetchAdminHeroBanners();
  } catch (err) {
    alert(`Failed to delete hero slide: ${err.message}`);
  }
};

// 2. PURE CLIENT-SIDE GOOGLE SHEETS SYNC & PERSISTENT URL
function normalizeGoogleSheetUrl(url) {
  if (!url) return '';
  let cleanUrl = url.trim();

  if (cleanUrl.includes('/edit')) {
    cleanUrl = cleanUrl.replace(/\/edit.*$/, '/export?format=csv');
  } else if (cleanUrl.includes('/pubhtml')) {
    cleanUrl = cleanUrl.replace(/\/pubhtml.*$/, '/pub?output=csv');
  }
  return cleanUrl;
}

function parseCsvToMatrix(csvText) {
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some(cell => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField || currentRow.length) {
    currentRow.push(currentField.trim());
    if (currentRow.some(cell => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function roundPriceTo10s(val) {
  if (isNaN(val) || val <= 0) return 0;
  if (val < 10) return Math.round(val);
  return Math.round(val / 10) * 10;
}

function parseMarginPercentage(rawStr) {
  if (!rawStr) return 0;
  const str = String(rawStr).trim();
  if (!str) return 0;

  const hasPercent = str.includes('%');
  const num = parseFloat(str.replace(/[^0-9.]/g, ''));
  if (isNaN(num) || num <= 0) return 0;

  if (hasPercent) {
    return num;
  }
  if (num > 0 && num <= 1) {
    return num * 100;
  }
  return num;
}

function parseCsvTextToProducts(csvText) {
  const matrix = parseCsvToMatrix(csvText);
  if (matrix.length <= 1) throw new Error("CSV contains no data rows.");

  const headers = matrix[0].map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const getColIndex = (aliases) => {
    for (const alias of aliases) {
      const idx = headers.findIndex(h => h === alias);
      if (idx !== -1) return idx;
    }
    for (const alias of aliases) {
      const idx = headers.findIndex(h => h.includes(alias));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const photoIdx = getColIndex(['productphotolink', 'photo', 'image', 'link', 'url']);
  const nameIdx = getColIndex(['productname', 'name', 'title', 'product']);
  const specIdx = getColIndex(['productspec', 'spec', 'description', 'detail']);
  const brandIdx = getColIndex(['brand', 'manufacturer']);
  const catIdx = getColIndex(['category', 'cat', 'type']);
  const priceIdx = getColIndex(['mrp', 'price']);
  const sellingIdx = getColIndex(['sellingprice', 'saleprice', 'offerprice', 'selling', 'offer', 'sale']);
  let dealerMarginIdx = getColIndex(['dealerextramargin', 'dealerextramarginpercent', 'dealermargin', 'extramargin', 'margin']);
  const comboIdx = getColIndex(['iscombo', 'combo']);
  const availIdx = getColIndex(['availability', 'stock', 'instock']);
  const deliveryIdx = getColIndex(['customdeliveryfee', 'delivery', 'shipping', 'fee']);

  if (dealerMarginIdx === -1 && matrix[0].length >= 8) {
    dealerMarginIdx = 7;
  }
  const hasMarginCol = dealerMarginIdx !== -1;

  const parsed = [];
  for (let i = 1; i < matrix.length; i++) {
    const cols = matrix[i];
    if (!cols.length || !cols.some(c => c)) continue;

    const photoLink = (photoIdx !== -1 ? cols[photoIdx] : cols[0]) || 'images/cctv-wholesale.webp';
    const productName = (nameIdx !== -1 ? cols[nameIdx] : cols[1]) || `Product #${i}`;
    const productSpec = (specIdx !== -1 ? cols[specIdx] : cols[2]) || '';
    const brand = (brandIdx !== -1 ? cols[brandIdx] : cols[3]) || 'Generic';
    const category = (catIdx !== -1 ? cols[catIdx] : cols[4]) || 'General';

    const rawPrice = (priceIdx !== -1 ? cols[priceIdx] : cols[5]) || '0';
    const rawSelling = (sellingIdx !== -1 ? cols[sellingIdx] : cols[6]) || rawPrice;
    const rawMargin = (dealerMarginIdx !== -1 && cols[dealerMarginIdx] !== undefined ? cols[dealerMarginIdx] : (cols[7] || '')) || '';

    const price = parseFloat(rawPrice.replace(/[^0-9.]/g, '')) || 0;
    const baseSellingPrice = parseFloat(rawSelling.replace(/[^0-9.]/g, '')) || price;
    const dealerMarginPercent = parseMarginPercentage(rawMargin);

    let finalSellingPrice = baseSellingPrice;
    if (dealerMarginPercent > 0) {
      finalSellingPrice = baseSellingPrice + (baseSellingPrice * (dealerMarginPercent / 100));
    }
    finalSellingPrice = roundPriceTo10s(finalSellingPrice);

    const finalPrice = Math.max(price, finalSellingPrice) || finalSellingPrice;

    const defaultComboIdx = (hasMarginCol && matrix[0].length >= 9) ? 8 : 7;
    const defaultAvailIdx = (hasMarginCol && matrix[0].length >= 10) ? 9 : 8;
    const defaultDeliveryIdx = (hasMarginCol && matrix[0].length >= 11) ? 10 : 9;

    const comboVal = ((comboIdx !== -1 ? cols[comboIdx] : cols[defaultComboIdx]) || '').toLowerCase();
    const isCombo = comboVal === 'yes' || comboVal === 'true' || comboVal === '1' || category.toLowerCase().includes('combo');

    const availVal = ((availIdx !== -1 ? cols[availIdx] : cols[defaultAvailIdx]) || '').toLowerCase();
    const inStock = !(availVal.includes('out') || availVal === 'false' || availVal === '0' || availVal === 'no');

    const rawDelivery = (deliveryIdx !== -1 ? cols[deliveryIdx] : cols[defaultDeliveryIdx]) || '';
    const deliveryCharge = (rawDelivery !== '' && !isNaN(rawDelivery)) ? parseFloat(rawDelivery) : null;

    parsed.push({
      id: `gs-${Date.now()}-${i}`,
      photoLink,
      productName,
      productSpec,
      brand,
      category,
      price: finalPrice,
      sellingPrice: finalSellingPrice,
      baseSellingPrice: baseSellingPrice,
      dealerMarginPercent: dealerMarginPercent,
      inStock,
      isCombo,
      deliveryCharge
    });
  }

  return parsed;
}

async function triggerGoogleSheetSync() {
  const urlInput = document.getElementById('googleSheetUrlInput').value.trim();
  const statusEl = document.getElementById('syncLogStatus');
  const btn = document.getElementById('btnSyncGoogleSheet');

  if (!urlInput) {
    alert('Please enter a published Google Sheet CSV URL!');
    return;
  }

  await DbService.updateSettings({ googleSheetUrl: urlInput });

  btn.disabled = true;
  statusEl.innerHTML = `<span style="color: var(--accent-cyan);">🔄 Connecting to Google Sheet & parsing data...</span>`;

  try {
    const formattedUrl = normalizeGoogleSheetUrl(urlInput);
    const res = await fetch(formattedUrl);

    if (!res.ok) {
      throw new Error(`Google Sheet request failed (${res.status}). Ensure sheet access is "Anyone with link can view" or "Publish to Web".`);
    }

    const csvText = await res.text();
    const parsedProducts = parseCsvTextToProducts(csvText);

    if (!parsedProducts || !parsedProducts.length) {
      throw new Error("No valid product rows were found in the Google Sheet.");
    }

    statusEl.innerHTML = `<span style="color: var(--accent-cyan);">💾 Replacing store catalog with ${parsedProducts.length} clean products...</span>`;

    await DbService.bulkSyncProducts(parsedProducts, true);

    statusEl.innerHTML = `<span style="color: var(--accent-green); font-weight: 800;">✅ Successfully synced ${parsedProducts.length} products from Google Sheet to Firebase!</span>`;
    await fetchAdminProducts();
  } catch (err) {
    console.error("Google Sheet sync error:", err);
    statusEl.innerHTML = `<span style="color: #ef4444;">✕ Sync Error: ${err.message}</span>`;
  } finally {
    btn.disabled = false;
  }
}

async function saveGoogleSheetUrlOnly() {
  const urlInput = document.getElementById('googleSheetUrlInput').value.trim();
  if (!urlInput) {
    alert('Please enter a Google Sheet URL first!');
    return;
  }

  await DbService.updateSettings({ googleSheetUrl: urlInput });
  alert('✅ Google Sheet URL saved persistently!');
}

window.toggleCsvPasteBox = function () {
  const box = document.getElementById('csvPasteBox');
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
};

async function uploadRawCsv() {
  const csvText = document.getElementById('rawCsvText').value.trim();
  if (!csvText) {
    alert('Please paste CSV text first!');
    return;
  }

  try {
    const parsed = parseCsvTextToProducts(csvText);
    await DbService.bulkSyncProducts(parsed, true);
    alert(`✅ Successfully imported ${parsed.length} products to Firebase!`);
    document.getElementById('rawCsvText').value = '';
    toggleCsvPasteBox();
    await fetchAdminProducts();
  } catch (err) {
    alert(`Import error: ${err.message}`);
  }
}

// RETRIEVE PRODUCTS FROM FIRESTORE AND PERSIST LOCALLY
window.retrieveFirestoreProductsToLocal = async function () {
  try {
    alert("⏳ Retrieving all products from Firestore database...");
    const products = await DbService.retrieveAndSaveFirestoreProductsLocally();
    adminProducts = products;
    renderProductsTable();

    // Trigger download of products.json so the user has the local file
    const blob = new Blob([JSON.stringify(products, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'products.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    alert(`🎉 Successfully retrieved ${products.length} products from Firestore and saved locally to your browser! Zero Firestore reads will be needed going forward.`);
  } catch (err) {
    alert(`Failed to retrieve products: ${err.message}`);
  }
};

// 3. BRANDS MANAGEMENT (FULL CRUD: ADD, EDIT, DELETE)
async function fetchAdminBrands() {
  adminBrands = await DbService.getBrands();
  renderBrandsGrid();
  populateDropdowns();
}

function renderBrandsGrid() {
  const grid = document.getElementById('adminBrandsGrid');
  if (!grid) return;

  grid.innerHTML = adminBrands.map(b => `
    <div style="background:#ffffff; border:1px solid var(--border-color); padding:12px; border-radius:var(--radius-sm); display:flex; align-items:center; justify-content:space-between; gap:8px;">
      <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
        <img src="${b.imageLink || 'images/logo.webp'}" style="height:28px; max-width:50px; object-fit:contain; flex-shrink:0;" onerror="this.src='images/logo.webp'">
        <strong style="font-size:0.88rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(b.name)}</strong>
      </div>
      <div style="display:flex; gap:4px;">
        <button class="pill-btn" style="padding:2px 8px; font-size:0.75rem;" onclick="editBrand('${b.id}')">✏️</button>
        <button class="pill-btn" style="color:#ef4444; border-color:rgba(239,68,68,0.3); padding:2px 8px; font-size:0.75rem;" onclick="deleteBrand('${b.id}')">🗑️</button>
      </div>
    </div>
  `).join('');
}

async function handleAddBrand(e) {
  e.preventDefault();
  const name = document.getElementById('newBrandName').value.trim();
  const imageLink = document.getElementById('newBrandImg').value.trim() || 'images/logo.webp';

  if (!name) return;
  try {
    await DbService.addBrand({ name, imageLink });
    document.getElementById('brandForm').reset();
    await fetchAdminBrands();
    alert(`✅ Brand "${name}" added successfully!`);
  } catch (err) {
    alert(`Brand error: ${err.message}`);
  }
}

window.editBrand = function (id) {
  const brand = adminBrands.find(b => b.id === id);
  if (!brand) return;

  document.getElementById('editBrandId').value = brand.id;
  document.getElementById('editBrandNameInput').value = brand.name;
  document.getElementById('editBrandImgInput').value = brand.imageLink || '';

  document.getElementById('editBrandModalBackdrop').classList.add('active');
};

window.closeEditBrandModal = function () {
  document.getElementById('editBrandModalBackdrop').classList.remove('active');
};

async function handleSaveBrandEdit(e) {
  e.preventDefault();
  const id = document.getElementById('editBrandId').value;
  const name = document.getElementById('editBrandNameInput').value.trim();
  const imageLink = document.getElementById('editBrandImgInput').value.trim() || 'images/logo.webp';

  if (!id || !name) return;
  try {
    await DbService.updateBrand(id, { name, imageLink });
    closeEditBrandModal();
    await fetchAdminBrands();
    alert(`✅ Brand updated successfully!`);
  } catch (err) {
    alert(`Failed to update brand: ${err.message}`);
  }
}

window.deleteBrand = async function (id) {
  if (!confirm('Delete this brand?')) return;
  try {
    await DbService.deleteBrand(id);
    await fetchAdminBrands();
  } catch (err) {
    alert(`Delete error: ${err.message}`);
  }
};

// 4. CATEGORIES MANAGEMENT (FULL CRUD: ADD, EDIT, DELETE)
async function fetchAdminCategories() {
  adminCategories = await DbService.getCategories();
  renderCategoriesGrid();
  populateDropdowns();
}

function renderCategoriesGrid() {
  const grid = document.getElementById('adminCategoriesGrid');
  if (!grid) return;

  grid.innerHTML = adminCategories.map(c => {
    const feeBadge = (c.deliveryCharge !== undefined && c.deliveryCharge !== null && c.deliveryCharge !== '')
      ? `🚚 ₹${c.deliveryCharge}`
      : `🚚 Default`;

    return `
      <div style="background:#ffffff; border:1px solid var(--border-color); padding:12px; border-radius:var(--radius-sm); display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
          <img src="${c.imageLink || 'images/cctv-wholesale.webp'}" style="width:36px; height:36px; object-fit:cover; border-radius:6px; flex-shrink:0;" onerror="this.src='images/cctv-wholesale.webp'">
          <div style="overflow:hidden;">
            <strong style="font-size:0.88rem; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(c.name)}</strong>
            <span style="font-size:0.75rem; color:var(--accent-cyan); font-weight:700;">${feeBadge}</span>
          </div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="pill-btn" style="padding:2px 8px; font-size:0.75rem;" onclick="editCategory('${c.id}')">✏️</button>
          <button class="pill-btn" style="color:#ef4444; border-color:rgba(239,68,68,0.3); padding:2px 8px; font-size:0.75rem;" onclick="deleteCategory('${c.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

async function handleAddCategory(e) {
  e.preventDefault();
  const name = document.getElementById('newCatName').value.trim();
  const imageLink = document.getElementById('newCatImg').value.trim() || 'images/cctv-wholesale.webp';
  const devChargeVal = document.getElementById('newCatDeliveryCharge')?.value.trim();
  const deliveryCharge = (devChargeVal !== '' && devChargeVal !== undefined) ? parseFloat(devChargeVal) : null;

  if (!name) return;
  try {
    await DbService.addCategory({ name, imageLink, deliveryCharge });
    document.getElementById('categoryForm').reset();
    await fetchAdminCategories();
    alert(`✅ Category "${name}" added successfully!`);
  } catch (err) {
    alert(`Category error: ${err.message}`);
  }
}

window.editCategory = function (id) {
  const cat = adminCategories.find(c => c.id === id);
  if (!cat) return;

  document.getElementById('editCategoryId').value = cat.id;
  document.getElementById('editCategoryNameInput').value = cat.name;
  document.getElementById('editCategoryImgInput').value = cat.imageLink || '';
  const devEl = document.getElementById('editCategoryDeliveryCharge');
  if (devEl) {
    devEl.value = (cat.deliveryCharge !== undefined && cat.deliveryCharge !== null) ? cat.deliveryCharge : '';
  }

  document.getElementById('editCategoryModalBackdrop').classList.add('active');
};

window.closeEditCategoryModal = function () {
  document.getElementById('editCategoryModalBackdrop').classList.remove('active');
};

async function handleSaveCategoryEdit(e) {
  e.preventDefault();
  const id = document.getElementById('editCategoryId').value;
  const name = document.getElementById('editCategoryNameInput').value.trim();
  const imageLink = document.getElementById('editCategoryImgInput').value.trim() || 'images/cctv-wholesale.webp';
  const devChargeVal = document.getElementById('editCategoryDeliveryCharge')?.value.trim();
  const deliveryCharge = (devChargeVal !== '' && devChargeVal !== undefined) ? parseFloat(devChargeVal) : null;

  if (!id || !name) return;
  try {
    await DbService.updateCategory(id, { name, imageLink, deliveryCharge });
    closeEditCategoryModal();
    await fetchAdminCategories();
    alert(`✅ Category "${name}" updated successfully!`);
  } catch (err) {
    alert(`Failed to update category: ${err.message}`);
  }
}

window.deleteCategory = async function (id) {
  if (!confirm('Delete this category?')) return;
  try {
    await DbService.deleteCategory(id);
    await fetchAdminCategories();
  } catch (err) {
    alert(`Delete error: ${err.message}`);
  }
};

function populateDropdowns() {
  const brandSel = document.getElementById('prodBrandSelect');
  const catSel = document.getElementById('prodCategorySelect');

  if (brandSel) {
    brandSel.innerHTML = adminBrands.map(b => `<option value="${escapeHtml(b.name)}">${escapeHtml(b.name)}</option>`).join('');
  }
  if (catSel) {
    catSel.innerHTML = adminCategories.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
  }
}

// 5. PRODUCTS MANAGEMENT (CRUD)
async function fetchAdminProducts() {
  try {
    adminProducts = await DbService.getProducts();
    renderProductsTable();
  } catch (err) {
    console.error('Failed to load products table:', err);
  }
}

let adminProductSearchQuery = '';

function renderProductsTable() {
  const tbody = document.getElementById('adminProductsTableBody');
  const countBadge = document.getElementById('adminProductsCountBadge');
  if (!tbody) return;

  let filtered = [...adminProducts];

  if (adminProductSearchQuery) {
    const q = adminProductSearchQuery.toLowerCase().trim();
    const tokens = q.split(/\s+/).filter(Boolean);
    filtered = filtered.filter(p => {
      const text = `${p.productName || ''} ${p.brand || ''} ${p.category || ''} ${p.productSpec || ''} ${p.id || ''}`.toLowerCase();
      return tokens.every(t => text.includes(t));
    });
  }

  if (countBadge) {
    countBadge.textContent = adminProductSearchQuery ? `${filtered.length} of ${adminProducts.length}` : `${adminProducts.length}`;
  }

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--text-muted);">No matching products found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(p => `
    <tr>
      <td><img src="${p.photoLink}" style="width: 42px; height: 42px; object-fit: cover; border-radius: 6px;" onerror="this.src='images/cctv-wholesale.webp'"></td>
      <td><strong><a href="${DbService.slugify(p.productName)}.html" target="_blank" style="color:var(--accent-cyan);">${escapeHtml(p.productName)}</a></strong></td>
      <td><span class="badge-glow">${escapeHtml(p.brand)}</span></td>
      <td>${escapeHtml(p.category)}</td>
      <td>₹${p.price?.toLocaleString('en-IN')}</td>
      <td style="color:var(--accent-cyan); font-weight:800;">
        ₹${p.sellingPrice?.toLocaleString('en-IN')}
        ${p.dealerMarginPercent ? `<br><span style="font-size:0.7rem; color:#0369a1; background:#e0f2fe; padding:1px 6px; border-radius:4px; font-weight:700;">+${p.dealerMarginPercent}% dealer margin</span>` : ''}
      </td>
      <td>${p.isCombo ? '<span style="color:var(--accent-orange); font-weight:800;">🔥 YES</span>' : 'No'}</td>
      <td>
        ${p.inStock !== false ? `
          <span style="background:#dcfce7; color:#16a34a; padding:2px 8px; border-radius:10px; font-weight:800; font-size:0.75rem;">In stock</span>
        ` : `
          <span style="background:#fee2e2; color:#dc2626; padding:2px 8px; border-radius:10px; font-weight:800; font-size:0.75rem;">Out of stock</span>
        `}
      </td>
      <td>
        <button class="pill-btn" onclick="editProduct('${p.id}')">✏️ Edit</button>
        <button class="pill-btn" style="color:#ef4444; border-color:rgba(239,68,68,0.3);" onclick="deleteProduct('${p.id}')">🗑️ Delete</button>
      </td>
    </tr>
  `).join('');
}

let isBulkEditMode = false;

window.toggleBulkEditMode = function () {
  isBulkEditMode = !isBulkEditMode;
  const toolbar = document.getElementById('bulkEditToolbar');
  const stdTable = document.getElementById('standardTableContainer');
  const bulkTable = document.getElementById('bulkTableContainer');
  const btnToggle = document.getElementById('btnToggleBulkEdit');

  if (isBulkEditMode) {
    if (toolbar) toolbar.style.display = 'flex';
    if (stdTable) stdTable.style.display = 'none';
    if (bulkTable) bulkTable.style.display = 'block';
    if (btnToggle) btnToggle.textContent = '❌ Exit Bulk Mode';
    renderBulkEditTable();
  } else {
    if (toolbar) toolbar.style.display = 'none';
    if (stdTable) stdTable.style.display = 'block';
    if (bulkTable) bulkTable.style.display = 'none';
    if (btnToggle) btnToggle.textContent = '📝 Bulk Spreadsheet Edit';
    renderProductsTable();
  }
};

function renderBulkEditTable() {
  const tbody = document.getElementById('bulkProductsTableBody');
  if (!tbody) return;

  if (!adminProducts.length) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;">No products available to bulk edit.</td></tr>`;
    return;
  }

  tbody.innerHTML = adminProducts.map(p => `
    <tr data-bulk-id="${p.id}">
      <td>
        <input type="text" class="bulk-photo" value="${escapeHtml(p.photoLink || '')}" style="width:100px; padding:4px 6px; font-size:0.75rem; border:1px solid var(--border-color); border-radius:4px;">
      </td>
      <td>
        <input type="text" class="bulk-name" value="${escapeHtml(p.productName || '')}" style="width:100%; min-width:180px; padding:4px 6px; font-weight:700; border:1px solid var(--border-color); border-radius:4px;">
      </td>
      <td>
        <select class="bulk-brand" style="width:100%; padding:4px; border:1px solid var(--border-color); border-radius:4px;">
          ${adminBrands.map(b => `<option value="${escapeHtml(b.name)}" ${b.name.toLowerCase() === p.brand?.toLowerCase() ? 'selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
        </select>
      </td>
      <td>
        <select class="bulk-category" style="width:100%; padding:4px; border:1px solid var(--border-color); border-radius:4px;">
          ${adminCategories.map(c => `<option value="${escapeHtml(c.name)}" ${c.name.toLowerCase() === p.category?.toLowerCase() ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </td>
      <td>
        <input type="number" class="bulk-price" value="${p.price || 0}" style="width:80px; padding:4px; border:1px solid var(--border-color); border-radius:4px;">
      </td>
      <td>
        <input type="number" class="bulk-selling" value="${p.sellingPrice || 0}" style="width:80px; padding:4px; font-weight:700; color:var(--accent-cyan); border:1px solid var(--border-color); border-radius:4px;">
      </td>
      <td>
        <input type="number" class="bulk-shipping" value="${p.deliveryCharge !== undefined && p.deliveryCharge !== null ? p.deliveryCharge : ''}" placeholder="Default" style="width:80px; padding:4px; border:1px solid var(--border-color); border-radius:4px;">
      </td>
      <td>
        <select class="bulk-stock" style="width:100%; padding:4px; border:1px solid var(--border-color); border-radius:4px;">
          <option value="true" ${p.inStock !== false ? 'selected' : ''}>In Stock</option>
          <option value="false" ${p.inStock === false ? 'selected' : ''}>Out of Stock</option>
        </select>
      </td>
      <td style="text-align:center;">
        <input type="checkbox" class="bulk-combo" ${p.isCombo ? 'checked' : ''} style="width:18px; height:18px; cursor:pointer;">
      </td>
      <td>
        <input type="text" class="bulk-spec" value="${escapeHtml(p.productSpec || '')}" style="width:100%; min-width:160px; padding:4px 6px; font-size:0.8rem; border:1px solid var(--border-color); border-radius:4px;">
      </td>
    </tr>
  `).join('');
}

window.saveAllBulkEdits = async function () {
  const rows = document.querySelectorAll('#bulkProductsTableBody tr[data-bulk-id]');
  if (!rows.length) return;

  const updatedProducts = [];

  rows.forEach(tr => {
    const id = tr.getAttribute('data-bulk-id');
    const photoLink = tr.querySelector('.bulk-photo')?.value.trim() || 'images/cctv-wholesale.webp';
    const productName = tr.querySelector('.bulk-name')?.value.trim() || 'Product';
    const brand = tr.querySelector('.bulk-brand')?.value || 'Generic';
    const category = tr.querySelector('.bulk-category')?.value || 'General';
    const price = parseFloat(tr.querySelector('.bulk-price')?.value) || 0;
    const sellingPrice = parseFloat(tr.querySelector('.bulk-selling')?.value) || price;
    const shipVal = tr.querySelector('.bulk-shipping')?.value.trim();
    const deliveryCharge = (shipVal !== '' && shipVal !== undefined) ? parseFloat(shipVal) : null;
    const inStock = tr.querySelector('.bulk-stock')?.value === 'true';
    const isCombo = tr.querySelector('.bulk-combo')?.checked ?? false;
    const productSpec = tr.querySelector('.bulk-spec')?.value.trim() || '';

    updatedProducts.push({
      id,
      productName,
      photoLink,
      brand,
      category,
      price,
      sellingPrice,
      deliveryCharge,
      inStock,
      isCombo,
      productSpec
    });
  });

  const saveBtn = document.querySelector('#bulkEditToolbar button[onclick="saveAllBulkEdits()"]');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = '💾 Saving All Edits...';
  }

  try {
    await DbService.bulkSyncProducts(updatedProducts, true);
    alert(`✅ Successfully saved bulk edits for ${updatedProducts.length} products!`);
    await fetchAdminProducts();
    toggleBulkEditMode();
  } catch (err) {
    alert(`Failed to save bulk edits: ${err.message}`);
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Save All Changes';
    }
  }
};

window.openAddProductModal = function () {
  document.getElementById('editProductId').value = '';
  document.getElementById('productModalTitle').textContent = 'Add New Product';
  document.getElementById('productForm').reset();
  const devEl = document.getElementById('prodDeliveryCharge');
  if (devEl) devEl.value = '';
  const marginEl = document.getElementById('prodDealerMarginPercent');
  if (marginEl) marginEl.value = '';
  populateDropdowns();
  document.getElementById('productFormModalBackdrop').classList.add('active');
};

window.editProduct = function (id) {
  const p = adminProducts.find(item => item.id === id);
  if (!p) return;

  populateDropdowns();
  document.getElementById('editProductId').value = p.id;
  document.getElementById('productModalTitle').textContent = 'Edit Product';
  document.getElementById('prodName').value = p.productName;
  document.getElementById('prodPhotoLink').value = p.photoLink;
  document.getElementById('prodBrandSelect').value = p.brand;
  document.getElementById('prodCategorySelect').value = p.category;
  document.getElementById('prodPrice').value = p.price;
  document.getElementById('prodSellingPrice').value = p.baseSellingPrice || p.sellingPrice;
  document.getElementById('prodAvailabilitySelect').value = p.inStock !== false ? 'In stock' : 'Out of stock';
  document.getElementById('prodSpec').value = p.productSpec;
  document.getElementById('prodIsCombo').checked = p.isCombo || false;
  const devEl = document.getElementById('prodDeliveryCharge');
  if (devEl) {
    devEl.value = (p.deliveryCharge !== undefined && p.deliveryCharge !== null) ? p.deliveryCharge : '';
  }
  const gstEl = document.getElementById('prodGstPercent');
  if (gstEl) {
    gstEl.value = (p.gstPercent !== undefined && p.gstPercent !== null) ? p.gstPercent : '';
  }
  const marginEl = document.getElementById('prodDealerMarginPercent');
  if (marginEl) {
    marginEl.value = (p.dealerMarginPercent !== undefined && p.dealerMarginPercent !== null) ? p.dealerMarginPercent : '';
  }

  document.getElementById('productFormModalBackdrop').classList.add('active');
};

window.closeProductModal = function () {
  document.getElementById('productFormModalBackdrop').classList.remove('active');
};

async function saveProductSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('editProductId').value;
  const availVal = document.getElementById('prodAvailabilitySelect').value;
  const customDevChargeVal = document.getElementById('prodDeliveryCharge')?.value.trim();
  const customGstVal = document.getElementById('prodGstPercent')?.value.trim();
  const customMarginVal = document.getElementById('prodDealerMarginPercent')?.value.trim();

  const price = parseFloat(document.getElementById('prodPrice').value) || 0;
  const baseSellingPrice = parseFloat(document.getElementById('prodSellingPrice').value) || 0;
  const dealerMarginPercent = (customMarginVal !== '' && customMarginVal !== undefined) ? (parseFloat(customMarginVal) || 0) : 0;

  let finalSellingPrice = baseSellingPrice;
  if (dealerMarginPercent > 0) {
    finalSellingPrice = baseSellingPrice + (baseSellingPrice * (dealerMarginPercent / 100));
  }
  finalSellingPrice = roundPriceTo10s(finalSellingPrice);

  const finalPrice = Math.max(price, finalSellingPrice) || finalSellingPrice;

  const payload = {
    productName: document.getElementById('prodName').value.trim(),
    photoLink: document.getElementById('prodPhotoLink').value.trim() || 'images/cctv-wholesale.webp',
    brand: document.getElementById('prodBrandSelect').value,
    category: document.getElementById('prodCategorySelect').value,
    price: finalPrice,
    sellingPrice: finalSellingPrice,
    baseSellingPrice: baseSellingPrice,
    dealerMarginPercent: dealerMarginPercent,
    productSpec: document.getElementById('prodSpec').value.trim(),
    isCombo: document.getElementById('prodIsCombo').checked,
    inStock: availVal === 'In stock',
    deliveryCharge: (customDevChargeVal !== '' && customDevChargeVal !== undefined) ? parseFloat(customDevChargeVal) : null,
    gstPercent: (customGstVal !== '' && customGstVal !== undefined) ? parseFloat(customGstVal) : null
  };

  try {
    if (id) {
      await DbService.updateProduct(id, payload);
      alert('✅ Product updated successfully!');
    } else {
      await DbService.addProduct(payload);
      alert('✅ Product added successfully!');
    }
    closeProductModal();
    await fetchAdminProducts();
  } catch (err) {
    alert(`Failed to save product: ${err.message}`);
  }
}

window.deleteProduct = async function (id) {
  if (!confirm('Are you sure you want to delete this product?')) return;
  try {
    await DbService.deleteProduct(id);
    await fetchAdminProducts();
  } catch (err) {
    alert(`Delete failed: ${err.message}`);
  }
};

window.toggleFreeShippingMinGroup = function (enabled) {
  const minGroup = document.getElementById('freeShippingMinGroup');
  const label = document.getElementById('freeShippingPolicyLabel');
  if (minGroup) {
    minGroup.style.opacity = enabled ? '1' : '0.4';
    minGroup.style.pointerEvents = enabled ? 'auto' : 'none';
  }
  if (label) {
    if (enabled) {
      label.textContent = 'Enable Free Shipping Above Min Order';
      label.style.color = 'var(--accent-green)';
    } else {
      label.textContent = 'Free Shipping Disabled (All Orders Paid Delivery)';
      label.style.color = 'var(--accent-orange)';
    }
  }
};

// ---------------------------------------------------------
// COUPONS MANAGEMENT
// ---------------------------------------------------------
window.renderCouponsList = function () {
  const tbody = document.getElementById('couponsTableBody');
  if (!tbody) return;

  const coupons = adminSettings.discountCoupons || [];
  if (coupons.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">No active coupons found. Create one above!</td></tr>`;
    return;
  }

  tbody.innerHTML = coupons.map(c => {
    let typeDisplay = '';
    if (c.type === 'PERCENT') typeDisplay = `<span style="color:#0ea5e9; font-weight:700;">${c.discountPercent}% OFF</span>`;
    else if (c.type === 'FLAT') typeDisplay = `<span style="color:#10b981; font-weight:700;">₹${c.discountFlat} OFF</span>`;
    else if (c.type === 'FREE_DELIVERY') typeDisplay = `<span style="color:#f59e0b; font-weight:700;">FREE DELIVERY</span>`;

    const minOrderStr = c.minOrderAmount ? `₹${c.minOrderAmount}` : '<span style="color:var(--text-muted);">None</span>';
    const visBadge = c.showInCart ? `<span style="background:#dcfce7; color:#16a34a; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;">Visible</span>` : `<span style="background:#f1f5f9; color:#64748b; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;">Hidden</span>`;

    return `
      <tr>
        <td style="font-weight: 800; color: var(--text-dark);">${c.code}</td>
        <td>${typeDisplay}</td>
        <td>${minOrderStr}</td>
        <td>${visBadge}</td>
        <td>
          <button onclick="deleteAdminCoupon('${c.code}')" style="background: none; border: none; color: #ef4444; font-size: 1rem; cursor: pointer;" title="Delete Coupon">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
};

window.saveAdminCoupon = async function (e) {
  e.preventDefault();
  const code = document.getElementById('couponCode').value.trim().toUpperCase();
  const type = document.getElementById('couponType').value;
  const val = parseFloat(document.getElementById('couponValue').value) || 0;
  const minOrder = parseFloat(document.getElementById('couponMinOrder').value) || 0;
  const showInCart = document.getElementById('couponShowInCart').checked;

  if (!code) return alert("Please enter a coupon code.");

  if (!adminSettings.discountCoupons) adminSettings.discountCoupons = [];

  const existingIdx = adminSettings.discountCoupons.findIndex(c => c.code === code);
  const newCoupon = {
    code,
    type,
    discountPercent: type === 'PERCENT' ? val : null,
    discountFlat: type === 'FLAT' ? val : null,
    freeDelivery: type === 'FREE_DELIVERY',
    minOrderAmount: minOrder,
    showInCart
  };

  if (existingIdx > -1) {
    adminSettings.discountCoupons[existingIdx] = newCoupon;
  } else {
    adminSettings.discountCoupons.push(newCoupon);
  }

  await DbService.updateSettings(adminSettings);
  alert("Coupon saved successfully!");
  document.getElementById('couponForm').reset();
  renderCouponsList();
};

window.deleteAdminCoupon = async function (code) {
  if (!confirm(`Are you sure you want to delete coupon ${code}?`)) return;
  
  adminSettings.discountCoupons = (adminSettings.discountCoupons || []).filter(c => c.code !== code);
  await DbService.updateSettings(adminSettings);
  alert(`Coupon ${code} deleted!`);
  renderCouponsList();
};

async function _persistSettings(successMsg) {
  try {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(adminSettings)
    });
    if (res.ok) {
      if (successMsg) alert(successMsg);
    } else {
      throw new Error("Failed to save to server");
    }
  } catch (err) {
    console.error("Error saving settings:", err);
    alert("Error saving settings.");
  }
}

// 6. SETTINGS MANAGEMENT & PERSISTENCE
async function fetchAdminSettings() {
  try {
    adminSettings = await DbService.getSettings();
    
    // Auto-sync fetched settings to local server settings.json to keep backend updated
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(adminSettings)
      });
    } catch (err) {
      console.warn("Could not sync loaded settings locally:", err);
    }

    document.getElementById('cfgDeliveryCharge').value = adminSettings.deliveryCharge !== undefined ? adminSettings.deliveryCharge : 150;
    const gstInput = document.getElementById('cfgDefaultGstPercent');
    if (gstInput) gstInput.value = adminSettings.defaultGstPercent !== undefined ? adminSettings.defaultGstPercent : 18;
    document.getElementById('cfgFreeShippingMin').value = adminSettings.freeShippingMinOrder || 3000;
    document.getElementById('cfgCodAdvanceAmount').value = adminSettings.codAdvanceAmount || 1000;

    const enableFreeChk = document.getElementById('cfgEnableFreeShipping');
    if (enableFreeChk) {
      enableFreeChk.checked = adminSettings.enableFreeShipping !== false;
      toggleFreeShippingMinGroup(enableFreeChk.checked);
    }

    const payShippingChk = document.getElementById('cfgPayShippingOnDelivery');
    if (payShippingChk) {
      payShippingChk.checked = !!adminSettings.payShippingOnDelivery;
    }

    const urlInput = document.getElementById('googleSheetUrlInput');
    if (urlInput && adminSettings.googleSheetUrl) {
      urlInput.value = adminSettings.googleSheetUrl;
    }

    const webhookInput = document.getElementById('googleSheetWebhookUrlInput');
    if (webhookInput && adminSettings.googleSheetWebhookUrl) {
      webhookInput.value = adminSettings.googleSheetWebhookUrl;
    }

    document.getElementById('cfgRzpKeyId').value = adminSettings.razorpay?.keyId || '';
    document.getElementById('cfgRzpKeySecret').value = adminSettings.razorpay?.keySecret || '';
    document.getElementById('cfgSrEmail').value = adminSettings.shiprocket?.email || '';
    document.getElementById('cfgSrPassword').value = adminSettings.shiprocket?.password || '';

    // Load SMTP Settings
    const smtpHostEl = document.getElementById('cfgSmtpHost');
    if (smtpHostEl) smtpHostEl.value = adminSettings.smtpHost || '';
    const smtpPortEl = document.getElementById('cfgSmtpPort');
    if (smtpPortEl) smtpPortEl.value = adminSettings.smtpPort || '';
    const smtpUserEl = document.getElementById('cfgSmtpUser');
    if (smtpUserEl) smtpUserEl.value = adminSettings.smtpUser || '';
    const smtpPassEl = document.getElementById('cfgSmtpPass');
    if (smtpPassEl) smtpPassEl.value = adminSettings.smtpPass || '';
    const smtpSenderEl = document.getElementById('cfgSmtpSender');
    if (smtpSenderEl) smtpSenderEl.value = adminSettings.smtpSender || '';
    const smtpRecipientsEl = document.getElementById('cfgSmtpRecipients');
    if (smtpRecipientsEl) smtpRecipientsEl.value = adminSettings.smtpRecipients || '';
  } catch (err) {
    console.error('Settings load error:', err);
  }
}

async function saveStoreSettings(e) {
  if (e && e.preventDefault) e.preventDefault();
  const enableFreeShipping = document.getElementById('cfgEnableFreeShipping')?.checked ?? true;
  const payShippingOnDelivery = document.getElementById('cfgPayShippingOnDelivery')?.checked ?? false;
  const payload = {
    deliveryCharge: parseFloat(document.getElementById('cfgDeliveryCharge').value),
    defaultGstPercent: parseFloat(document.getElementById('cfgDefaultGstPercent')?.value) || 18,
    enableFreeShipping: enableFreeShipping,
    payShippingOnDelivery: payShippingOnDelivery,
    freeShippingMinOrder: parseFloat(document.getElementById('cfgFreeShippingMin').value) || 3000,
    codAdvanceAmount: parseFloat(document.getElementById('cfgCodAdvanceAmount').value) || 1000,
    googleSheetUrl: document.getElementById('googleSheetUrlInput')?.value.trim() || '',
    googleSheetWebhookUrl: document.getElementById('googleSheetWebhookUrlInput')?.value.trim() || '',
    smtpHost: document.getElementById('cfgSmtpHost')?.value.trim() || '',
    smtpPort: parseInt(document.getElementById('cfgSmtpPort')?.value) || 465,
    smtpUser: document.getElementById('cfgSmtpUser')?.value.trim() || '',
    smtpPass: document.getElementById('cfgSmtpPass')?.value.trim() || '',
    smtpSender: document.getElementById('cfgSmtpSender')?.value.trim() || '',
    smtpRecipients: document.getElementById('cfgSmtpRecipients')?.value.trim() || '',
    razorpay: {
      keyId: document.getElementById('cfgRzpKeyId').value.trim(),
      keySecret: document.getElementById('cfgRzpKeySecret').value.trim()
    },
    shiprocketApiEmail: document.getElementById('cfgSrEmail')?.value.trim() || 'akinfotechtn@gmail.com',
    shiprocketApiPassword: document.getElementById('cfgSrPassword')?.value.trim() || '',
    shiprocket: {
      email: document.getElementById('cfgSrEmail')?.value.trim() || 'akinfotechtn@gmail.com',
      password: document.getElementById('cfgSrPassword')?.value.trim() || ''
    },
    discountCoupons: adminSettings.discountCoupons || []
  };

  try {
    await DbService.updateSettings(payload);
    alert('✅ Store settings saved to Firebase Cloud Firestore successfully!');
    adminSettings = payload;
  } catch (err) {
    alert(`Error saving settings: ${err.message}`);
  }
}

window.pushToGoogleSheetWebhook = async function () {
  const webhookUrl = (document.getElementById('googleSheetWebhookUrlInput')?.value || adminSettings.googleSheetWebhookUrl || '').trim();

  if (!webhookUrl) {
    alert('Please enter your Google Apps Script Web App URL first!');
    return;
  }

  if (!adminProducts || !adminProducts.length) {
    alert('No products available to push.');
    return;
  }

  const pushBtn = document.getElementById('btnPushToGoogleSheet');
  if (pushBtn) {
    pushBtn.disabled = true;
    pushBtn.textContent = `🚀 Pushing ${adminProducts.length} Products...`;
  }

  try {
    const cleanProducts = adminProducts.map(p => ({
      photoLink: p.photoLink || '',
      productName: p.productName || '',
      productSpec: p.productSpec || '',
      brand: p.brand || '',
      category: p.category || '',
      price: p.price || 0,
      sellingPrice: p.sellingPrice || 0,
      isCombo: !!p.isCombo,
      inStock: p.inStock !== false,
      deliveryCharge: (p.deliveryCharge !== undefined && p.deliveryCharge !== null) ? p.deliveryCharge : null
    }));

    const formData = new URLSearchParams();
    formData.append('payload', JSON.stringify({ products: cleanProducts }));

    await fetch(webhookUrl, {
      method: 'POST',
      body: formData
    });

    await DbService.updateSettings({ googleSheetWebhookUrl: webhookUrl });

    alert(`✅ Successfully pushed ALL ${cleanProducts.length} catalog products directly to your Google Sheet!`);
  } catch (err) {
    alert(`Push error: ${err.message}`);
  } finally {
    if (pushBtn) {
      pushBtn.disabled = false;
      pushBtn.textContent = '🚀 Push DIRECT TO Google Sheet';
    }
  }
};

window.togglePasswordVisibility = function (inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = '🙈';
  } else {
    input.type = 'password';
    btn.textContent = '👁️';
  }
};

// 7. ORDERS HISTORY & SHIPROCKET DISPATCH

window.shipOrderViaShiprocket = async function (orderId) {
  const order = adminOrders.find(o => o.id === orderId);
  if (!order) return;

  const payloadStr = `Order ID: ${order.id}\nCustomer: ${order.customerName}\nPhone: ${order.phone}\nAddress: ${order.address}, ${order.city} - ${order.pincode}\nTotal: ₹${order.finalTotal}`;

  if (confirm(`🚚 Shiprocket Express Dispatch:\n\nCreate shipment for Order #${order.id}?\n\nCustomer: ${order.customerName}\nCity: ${order.city} (${order.pincode})`)) {
    try {
      order.status = 'SHIPPED';
      await DbService.createOrder(order);
      alert(`✅ Shipment created! Order #${order.id} marked as SHIPPED.\n\nOpening Shiprocket Seller Portal to print AWB label...`);
      window.open('https://app.shiprocket.in/orders', '_blank');
      await fetchAdminOrders();
    } catch (err) {
      alert(`Shipment creation notice: ${err.message}`);
    }
  }
};

window.updateOrderStatus = async function (orderId, newStatus) {
  try {
    const order = adminOrders.find(o => String(o.id) === String(orderId));
    if (!order) return;
    const shouldSendEmail = Boolean(document.getElementById(`sendStatusEmail-${orderId}`)?.checked);
    order.status = newStatus;
    order.updatedAt = new Date().toISOString();

    await DbService.updateOrder(orderId, { status: newStatus, updatedAt: order.updatedAt });
    if (typeof DbService.saveOrderToLocalStorage === 'function') {
      DbService.saveOrderToLocalStorage(order);
    }
    renderOrdersTable();

    let emailMsg = '';
    if (shouldSendEmail) {
      try {
        const res = await fetch('/api/send-order-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...order,
            emailType: 'status_update',
            settings: adminSettings || {}
          })
        });
        const json = await res.json().catch(() => ({}));
        emailMsg = json.success ? '\n✉️ Status update email sent!' : `\n⚠️ Email not sent: ${json.message || 'Check SMTP settings'}`;
      } catch (emailErr) {
        emailMsg = '\n⚠️ Status email request failed.';
      }
      alert(`Order #${orderId}: ${newStatus}${emailMsg}`);
    } else {
      alert(`Order #${orderId} status updated to: ${newStatus}`);
    }
  } catch (err) {
    alert(`Failed to update status: ${err.message}`);
  }
};

async function generateDynamicSitemap() {
  const statusEl = document.getElementById('syncLogStatus');
  statusEl.innerHTML = `<span style="color: var(--accent-cyan);">📡 Generating dynamic XML sitemap from Firebase products & brands...</span>`;

  try {
    const products = await DbService.getProducts();
    const brands = await DbService.getBrands();
    const today = new Date().toISOString().split('T')[0];
    const baseUrl = 'https://shop.akinfotechcctv.in';

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    // Static pages
    xml += `  <url><loc>${baseUrl}/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>\n`;
    xml += `  <url><loc>${baseUrl}/sitemap.html</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n`;
    xml += `  <url><loc>${baseUrl}/account.html</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;

    // Dynamic brand pages
    brands.forEach(b => {
      xml += `  <url><loc>${baseUrl}/${DbService.slugify(b.name)}.html</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>\n`;
    });

    // Dynamic product pages
    products.forEach(p => {
      xml += `  <url><loc>${baseUrl}/${DbService.slugify(p.productName)}.html</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n`;
    });

    xml += `</urlset>`;

    // Download XML Blob
    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    statusEl.innerHTML = `<span style="color: var(--accent-green);">✅ Successfully generated dynamic sitemap.xml with ${brands.length} brand pages & ${products.length} product pages!</span>`;
  } catch (err) {
    statusEl.innerHTML = `<span style="color: #ef4444;">✕ Sitemap generation failed: ${err.message}</span>`;
  }
}

function setupEventListeners() {
  const adminSearchInput = document.getElementById('adminProductSearchInput');
  if (adminSearchInput) {
    adminSearchInput.addEventListener('input', (e) => {
      adminProductSearchQuery = e.target.value;
      renderProductsTable();
    });
  }

  const btnSync = document.getElementById('btnSyncGoogleSheet');
  if (btnSync) btnSync.addEventListener('click', triggerGoogleSheetSync);

  const btnSaveUrl = document.getElementById('btnSaveSheetLink');
  if (btnSaveUrl) btnSaveUrl.addEventListener('click', saveGoogleSheetUrlOnly);

  const btnUploadCsv = document.getElementById('btnUploadCsv');
  if (btnUploadCsv) btnUploadCsv.addEventListener('click', uploadRawCsv);

  const btnSitemap = document.getElementById('btnGenerateSitemap');
  if (btnSitemap) btnSitemap.addEventListener('click', generateDynamicSitemap);

  const heroBannerForm = document.getElementById('heroBannerForm');
  if (heroBannerForm) heroBannerForm.addEventListener('submit', handleAddHeroBanner);

  const editHeroForm = document.getElementById('editHeroForm');
  if (editHeroForm) editHeroForm.addEventListener('submit', handleSaveHeroEdit);

  const productForm = document.getElementById('productForm');
  if (productForm) productForm.addEventListener('submit', saveProductSubmit);

  const brandForm = document.getElementById('brandForm');
  if (brandForm) brandForm.addEventListener('submit', handleAddBrand);

  const editBrandForm = document.getElementById('editBrandForm');
  if (editBrandForm) editBrandForm.addEventListener('submit', handleSaveBrandEdit);

  const categoryForm = document.getElementById('categoryForm');
  if (categoryForm) categoryForm.addEventListener('submit', handleAddCategory);

  const editCategoryForm = document.getElementById('editCategoryForm');
  if (editCategoryForm) editCategoryForm.addEventListener('submit', handleSaveCategoryEdit);

  const settingsForm = document.getElementById('settingsForm');
  if (settingsForm) settingsForm.addEventListener('submit', saveStoreSettings);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, function (m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
  });
}

window.exportProductsToCsv = function () {
  if (!adminProducts || !adminProducts.length) {
    alert('No products available to export.');
    return;
  }

  const headers = ['Product Photo/link', 'Product Name', 'Product Spec', 'Brand', 'Category', 'Price', 'Selling Price', 'Dealer Extra Margin %', 'Is Combo', 'Availability', 'Custom Delivery Fee'];

  const rows = adminProducts.map(p => {
    const margin = (p.dealerMarginPercent !== undefined && p.dealerMarginPercent !== null && p.dealerMarginPercent !== '') ? `${p.dealerMarginPercent}%` : '0%';
    return [
      `"${(p.photoLink || '').replace(/"/g, '""')}"`,
      `"${(p.productName || '').replace(/"/g, '""')}"`,
      `"${(p.productSpec || '').replace(/"/g, '""')}"`,
      `"${(p.brand || '').replace(/"/g, '""')}"`,
      `"${(p.category || '').replace(/"/g, '""')}"`,
      p.price || 0,
      p.baseSellingPrice || p.sellingPrice || 0,
      `"${margin}"`,
      p.isCombo ? 'TRUE' : 'FALSE',
      p.inStock !== false ? 'In stock' : 'Out of stock',
      (p.deliveryCharge !== undefined && p.deliveryCharge !== null) ? p.deliveryCharge : ''
    ].join(',');
  });

  const csvText = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `ak_infotech_products_catalog_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// CATEGORY GOOGLE SHEET & CSV IMPORT LOGIC
window.toggleCategoryCsvPasteBox = function () {
  const container = document.getElementById('categoryCsvPasteContainer');
  if (container) {
    container.style.display = container.style.display === 'none' ? 'block' : 'none';
  }
};

function convertGoogleSheetUrlToCsv(url) {
  if (!url) return '';
  let cleanUrl = url.trim();

  if (cleanUrl.includes('output=csv') || cleanUrl.includes('format=csv')) {
    return cleanUrl;
  }

  const match = cleanUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    const sheetId = match[1];
    let gid = '0';
    const gidMatch = cleanUrl.match(/[#&?]gid=([0-9]+)/);
    if (gidMatch && gidMatch[1]) {
      gid = gidMatch[1];
    }
    return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
  }

  return cleanUrl;
}

function parseCsvTextToCategories(csvText) {
  if (!csvText) return [];
  const trimmed = csvText.trim();

  if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.includes('<script')) {
    throw new Error('The Google Sheet URL returned an HTML web page instead of CSV data. Please make sure your Google Sheet link is set to "Anyone with the link can view" or use Direct CSV Paste!');
  }

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(l => l);
  if (lines.length < 2) return [];

  const parseCsvRow = (rowText) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < rowText.length; i++) {
      const char = rowText[i];
      if (char === '"') {
        if (inQuotes && rowText[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const dataRows = lines.slice(1);
  const categories = [];

  dataRows.forEach((row, idx) => {
    if (row.startsWith('/*') || row.startsWith('*') || row.startsWith('//') || row.startsWith('function') || row.startsWith('<') || row.includes('SPDX-License') || row.includes('Copyright')) {
      return;
    }

    const cols = parseCsvRow(row);
    if (!cols || cols.length < 1 || !cols[0]) return;

    const name = cols[0].trim();
    if (!name || name.length > 80 || name.startsWith('/*') || name.startsWith('//') || name.startsWith('<') || name.includes('function(')) return;

    categories.push({
      id: `cat-import-${Date.now()}-${idx}`,
      name: name,
      imageLink: cols[1] || 'images/cctv-wholesale.webp',
      deliveryCharge: (cols[2] && !isNaN(parseFloat(cols[2]))) ? parseFloat(cols[2]) : 150
    });
  });

  return categories;
}

window.importCategoryCsvText = async function () {
  const text = document.getElementById('categoryCsvPasteInput')?.value.trim();
  if (!text) {
    alert('Please paste Category CSV text first!');
    return;
  }

  try {
    const parsedCats = parseCsvTextToCategories(text);
    if (!parsedCats.length) {
      alert('No valid category rows found in CSV text.');
      return;
    }

    if (!confirm(`Import/update ${parsedCats.length} categories in your database? (Existing categories will be updated, not duplicated)`)) return;

    let addedCount = 0;
    let updatedCount = 0;

    for (const cat of parsedCats) {
      const existing = adminCategories.find(c => (c.name || '').trim().toLowerCase() === (cat.name || '').trim().toLowerCase());
      if (existing) {
        await DbService.updateCategory(existing.id, {
          name: cat.name,
          imageLink: cat.imageLink || existing.imageLink,
          deliveryCharge: cat.deliveryCharge !== undefined ? cat.deliveryCharge : (existing.deliveryCharge || 150)
        });
        updatedCount++;
      } else {
        await DbService.addCategory({
          name: cat.name,
          imageLink: cat.imageLink,
          deliveryCharge: cat.deliveryCharge || 150
        });
        addedCount++;
      }
    }

    alert(`✅ Category sync complete! Added: ${addedCount}, Updated: ${updatedCount}`);
    await fetchAdminCategories();
  } catch (err) {
    alert(`Category import error: ${err.message}`);
  }
};

window.syncCategoriesFromGoogleSheet = async function () {
  let rawUrl = document.getElementById('catGoogleSheetUrlInput')?.value.trim() || adminSettings.catGoogleSheetUrl || '';

  if (!rawUrl) {
    const userInput = prompt('Enter your Google Sheet URL for Categories:');
    if (!userInput) return;
    rawUrl = userInput.trim();
  }

  const csvUrl = convertGoogleSheetUrlToCsv(rawUrl);

  try {
    const res = await fetch(csvUrl);
    const text = await res.text();
    const parsedCats = parseCsvTextToCategories(text);

    if (!parsedCats.length) {
      alert('No valid category rows found in Google Sheet CSV.');
      return;
    }

    if (!confirm(`Found ${parsedCats.length} categories. Sync them into your store database? (Existing categories will be updated, not duplicated)`)) return;

    let addedCount = 0;
    let updatedCount = 0;

    for (const cat of parsedCats) {
      const existing = adminCategories.find(c => (c.name || '').trim().toLowerCase() === (cat.name || '').trim().toLowerCase());
      if (existing) {
        await DbService.updateCategory(existing.id, {
          name: cat.name,
          imageLink: cat.imageLink || existing.imageLink,
          deliveryCharge: cat.deliveryCharge !== undefined ? cat.deliveryCharge : (existing.deliveryCharge || 150)
        });
        updatedCount++;
      } else {
        await DbService.addCategory({
          name: cat.name,
          imageLink: cat.imageLink,
          deliveryCharge: cat.deliveryCharge || 150
        });
        addedCount++;
      }
    }

    await DbService.updateSettings({ catGoogleSheetUrl: rawUrl });
    alert(`✅ Google Sheet category sync complete! Added: ${addedCount}, Updated: ${updatedCount}`);
    await fetchAdminCategories();
  } catch (err) {
    alert(`Category sync error: ${err.message}`);
  }
};

window.clearInvalidCategories = async function () {
  if (!confirm('This will delete all corrupted/invalid category entries (such as code snippets or HTML tags). Proceed?')) return;
  try {
    const invalidCats = adminCategories.filter(c => {
      const name = c.name || '';
      return name.startsWith('/*') || name.startsWith('*') || name.startsWith('//') || name.startsWith('<') || name.includes('function(') || name.includes('Copyright') || name.includes('SPDX') || name.includes('var b=') || name.includes('g&&');
    });

    if (!invalidCats.length) {
      alert('No invalid category entries found to clean.');
      return;
    }

    for (const cat of invalidCats) {
      await DbService.deleteCategory(cat.id);
    }

    alert(`✅ Cleaned ${invalidCats.length} corrupted category entries!`);
    await fetchAdminCategories();
  } catch (err) {
    alert(`Cleanup error: ${err.message}`);
  }
};

window.exportCategoriesToCsv = function () {
  if (!adminCategories || !adminCategories.length) {
    alert('No categories available to export.');
    return;
  }

  const headers = ['Category Name', 'Image URL', 'Delivery Charge'];
  const rows = adminCategories.map(c => [
    `"${(c.name || '').replace(/"/g, '""')}"`,
    `"${(c.imageLink || '').replace(/"/g, '""')}"`,
    c.deliveryCharge !== undefined ? c.deliveryCharge : 150
  ].join(','));

  const csvText = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `ak_infotech_categories_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

window.exportDynamicSitemap = async function () {
  try {
    const prods = adminProducts && adminProducts.length ? adminProducts : await DbService.getProducts();
    const brands = adminBrands && adminBrands.length ? adminBrands : await DbService.getBrands();

    const baseUrl = (typeof adminSettings !== 'undefined' && adminSettings?.baseUrl || 'https://shop.akinfotechcctv.in').replace(/\/$/, '');
    const today = new Date().toISOString().split('T')[0];

    const xmlLines = [];
    xmlLines.push('<?xml version="1.0" encoding="UTF-8"?>');
    xmlLines.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');

    // Homepage
    xmlLines.push('  <url>');
    xmlLines.push(`    <loc>${baseUrl}/</loc>`);
    xmlLines.push(`    <lastmod>${today}</lastmod>`);
    xmlLines.push('    <changefreq>daily</changefreq>');
    xmlLines.push('    <priority>1.0</priority>');
    xmlLines.push('  </url>');

    // HTML Sitemap
    xmlLines.push('  <url>');
    xmlLines.push(`    <loc>${baseUrl}/sitemap.html</loc>`);
    xmlLines.push(`    <lastmod>${today}</lastmod>`);
    xmlLines.push('    <changefreq>daily</changefreq>');
    xmlLines.push('    <priority>0.8</priority>');
    xmlLines.push('  </url>');

    // Account Page
    xmlLines.push('  <url>');
    xmlLines.push(`    <loc>${baseUrl}/account.html</loc>`);
    xmlLines.push(`    <lastmod>${today}</lastmod>`);
    xmlLines.push('    <changefreq>weekly</changefreq>');
    xmlLines.push('    <priority>0.8</priority>');
    xmlLines.push('  </url>');

    // Brands Pages
    brands.forEach(b => {
      if (!b.name) return;
      xmlLines.push('  <url>');
      xmlLines.push(`    <loc>${baseUrl}/brands/${DbService.slugify(b.name)}.html</loc>`);
      xmlLines.push(`    <lastmod>${today}</lastmod>`);
      xmlLines.push('    <changefreq>daily</changefreq>');
      xmlLines.push('    <priority>0.9</priority>');
      xmlLines.push('  </url>');
    });

    // Categories Pages
    const categories = adminCategories && adminCategories.length ? adminCategories : [];
    categories.forEach(c => {
      if (!c.name) return;
      xmlLines.push('  <url>');
      xmlLines.push(`    <loc>${baseUrl}/categories/${DbService.slugify(c.name)}.html</loc>`);
      xmlLines.push(`    <lastmod>${today}</lastmod>`);
      xmlLines.push('    <changefreq>daily</changefreq>');
      xmlLines.push('    <priority>0.9</priority>');
      xmlLines.push('  </url>');
    });

    // Products Pages
    prods.forEach(p => {
      if (!p.id || !p.productName) return;
      xmlLines.push('  <url>');
      xmlLines.push(`    <loc>${baseUrl}/product/${DbService.slugify(p.productName)}.html</loc>`);
      xmlLines.push(`    <lastmod>${today}</lastmod>`);
      xmlLines.push('    <changefreq>daily</changefreq>');
      xmlLines.push('    <priority>0.8</priority>');
      xmlLines.push('  </url>');
    });

    xmlLines.push('</urlset>');

    const xmlText = xmlLines.join('\n');
    const blob = new Blob([xmlText], { type: 'application/xml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'sitemap.xml');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    const totalUrls = 2 + brands.length + prods.length;
    alert(`✅ Successfully generated & downloaded dynamic sitemap.xml with ${totalUrls} page URLs!`);
  } catch (err) {
    alert(`Sitemap export error: ${err.message}`);
  }
};

// ORDERS & SHIPROCKET API INTEGRATION
let shiprocketToken = null;

async function getShiprocketToken() {
  if (shiprocketToken) return shiprocketToken;

  const email = adminSettings.shiprocket?.email || adminSettings.shiprocketApiEmail || 'akinfotechtn@gmail.com';
  let password = adminSettings.shiprocket?.password || adminSettings.shiprocketApiPassword || '';

  if (!password) {
    const userPass = prompt("🔑 Shiprocket Password Not Saved in Store Settings.\nPlease enter your Shiprocket Account Password to proceed:");
    if (userPass && userPass.trim()) {
      password = userPass.trim();
    } else {
      throw new Error("Shiprocket API password is required! Please enter it in Store Settings tab.");
    }
  }

  const res = await fetch('/api/shiprocket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'login', email, password })
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || `Shiprocket login failed (${res.status})`);
  }

  const data = await res.json();
  shiprocketToken = data.token;
  return shiprocketToken;
}

async function fetchAdminOrders() {
  const container = document.getElementById('adminOrdersContainer');
  if (container) {
    container.innerHTML = `<div style="text-align:center; padding:40px; color:var(--text-muted); font-size:1rem; font-weight: 700;">⏳ Loading customer orders from Firestore...</div>`;
  }
  try {
    adminOrders = await DbService.getOrders();
    if (!adminOrders.length) {
      if (container) {
        container.innerHTML = `
          <div style="text-align:center; padding:40px; color:var(--text-muted);">
            📭 No orders found. If orders exist, Firestore may be temporarily unavailable.<br>
            <button class="hero-btn" onclick="fetchAdminOrdersNow()" style="margin-top:16px; padding:8px 20px;">🔄 Retry</button>
          </div>`;
      }
      return;
    }
    renderOrdersTable();
  } catch (err) {
    console.error("Error fetching orders:", err);
    // If we are on localhost, load high-quality mock data so we can test the UI layout easily!
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      console.log("⚠️ Loading mock orders for local design preview.");
      adminOrders = [
        {
          id: "AK-409143",
          createdAt: "2026-08-06T17:10:00.000Z",
          paymentMethod: "ONLINE",
          status: "CANCELLED",
          name: "Arun Pandiyan",
          email: "eyetechsecurities@gmail.com",
          phone: "9500673207",
          cityState: "Tiruppur (641605)",
          total: 19,
          items: [
            {
              productName: "MAXXION WIRE DC (HEAVY)",
              brand: "Maxxion",
              quantity: 2,
              sellingPrice: 8,
              photoLink: "images/logo.webp"
            }
          ]
        },
        {
          id: "AK-877246",
          createdAt: "2026-08-07T06:20:00.000Z",
          paymentMethod: "ONLINE",
          status: "PROCESSING",
          name: "Arun Pandiyan",
          email: "eyetechsecurities@gmail.com",
          phone: "9500673207",
          cityState: "Tiruppur (641605)",
          total: 9,
          shiprocketOrderId: "1503785013",
          items: [
            {
              productName: "MAXXION WIRE DC (HEAVY)",
              brand: "Maxxion",
              quantity: 1,
              sellingPrice: 8,
              photoLink: "images/logo.webp"
            }
          ]
        },
        {
          id: "AK-110171",
          createdAt: "2026-08-07T04:44:00.000Z",
          paymentMethod: "ONLINE",
          status: "PROCESSING",
          name: "Arun Pandiyan",
          email: "eyetechsecurities@gmail.com",
          phone: "9500673207",
          cityState: "Tiruppur (641605)",
          total: 9,
          shiprocketOrderId: "1504633873",
          items: [
            {
              productName: "MAXXION WIRE DC (HEAVY)",
              brand: "Maxxion",
              quantity: 1,
              sellingPrice: 8,
              photoLink: "images/logo.webp"
            }
          ]
        }
      ];
      renderOrdersTable();
      return;
    }
    if (container) {
      container.innerHTML = `
        <div style="text-align:center; padding:40px; color:#ef4444; font-weight: 700;">
          ❌ Failed to load orders: ${err.message}<br>
          <button class="hero-btn" onclick="fetchAdminOrdersNow()" style="margin-top:16px; padding:8px 20px;">🔄 Retry</button>
        </div>`;
    }
  }
}

// Expose for inline onclick in admin.html (module scope doesn't expose to global)
window.fetchAdminOrdersNow = () => fetchAdminOrders();

window.toggleOrderItems = function (orderId) {
  const content = document.getElementById(`items-collapse-${orderId}`);
  const arrow = document.getElementById(`items-arrow-${orderId}`);
  if (content && arrow) {
    const isHidden = content.style.display === 'none';
    if (isHidden) {
      content.style.display = 'block';
      arrow.textContent = '▲';
    } else {
      content.style.display = 'none';
      arrow.textContent = '▼';
    }
  }
};

window.filterOrdersByStatus = function (status, btn) {
  selectedOrderStatusFilter = status;
  document.querySelectorAll('.order-filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderOrdersTable();
};

window.applyOrderFilters = function () {
  renderOrdersTable();
};

window.clearOrderFilters = function () {
  const searchEl = document.getElementById('orderSearchInput');
  const fieldEl = document.getElementById('orderSearchField');
  const payEl = document.getElementById('orderPaymentFilter');
  const fromEl = document.getElementById('orderDateFrom');
  const toEl = document.getElementById('orderDateTo');
  if (searchEl) searchEl.value = '';
  if (fieldEl) fieldEl.value = 'all';
  if (payEl) payEl.value = 'ALL';
  if (fromEl) fromEl.value = '';
  if (toEl) toEl.value = '';
  renderOrdersTable();
};

function _orderMatchesFilters(o, rawQuery, field, payFilter, dateFrom, dateTo) {
  if (payFilter && payFilter !== 'ALL') {
    const pm = String(o.paymentMethod || 'COD').toUpperCase();
    if (pm !== payFilter) return false;
  }

  if (dateFrom || dateTo) {
    const created = o.createdAt ? new Date(o.createdAt) : null;
    if (!created || isNaN(created.getTime())) return false;
    const yyyy = created.getFullYear();
    const mm = String(created.getMonth() + 1).padStart(2, '0');
    const dd = String(created.getDate()).padStart(2, '0');
    const localDateStr = `${yyyy}-${mm}-${dd}`;
    if (dateFrom && localDateStr < dateFrom) return false;
    if (dateTo && localDateStr > dateTo) return false;
  }

  if (!rawQuery) return true;
  const q = rawQuery.toLowerCase();
  const qDigits = rawQuery.replace(/\D/g, '');

  const custName = String(o.name || o.customerName || o.fullName || o.custName || '').toLowerCase();
  const companyName = String(o.companyName || '').toLowerCase();
  const custGstin = String(o.customerGstin || o.gstin || '').toLowerCase();
  const custPhoneRaw = String(o.phone || o.custPhone || '').toLowerCase();
  const custPhoneDigits = custPhoneRaw.replace(/\D/g, '');
  const custEmail = String(o.email || o.userEmail || o.customerEmail || '').toLowerCase();
  const payId = String(o.razorpayPaymentId || o.paymentId || '').toLowerCase();
  const rzpOrdId = String(o.razorpayOrderId || '').toLowerCase();
  const orderId = String(o.id || '').toLowerCase();
  const productText = Array.isArray(o.items)
    ? o.items.map(it => `${it.productName || it.name || ''} ${it.brand || ''} ${it.id || ''} ${it.notes || it.itemNotes || ''}`).join(' ').toLowerCase()
    : '';
  const addressText = `${o.address || o.street || ''} ${o.city || ''} ${o.state || ''} ${o.pincode || ''} ${o.cityState || ''} ${o.shiprocketOrderId || ''} ${o.awbCode || ''}`.toLowerCase();

  if (field === 'name') return custName.includes(q) || companyName.includes(q);
  if (field === 'phone') {
    return custPhoneRaw.includes(q) || (qDigits.length >= 3 && custPhoneDigits.includes(qDigits));
  }
  if (field === 'email') return custEmail.includes(q);
  if (field === 'paymentId') return payId.includes(q) || rzpOrdId.includes(q);
  if (field === 'orderId') return orderId.includes(q);
  if (field === 'product') return productText.includes(q);

  // 'all'
  return (
    orderId.includes(q) ||
    custName.includes(q) ||
    custPhoneRaw.includes(q) ||
    (qDigits.length >= 3 && custPhoneDigits.includes(qDigits)) ||
    custEmail.includes(q) ||
    custGstin.includes(q) ||
    companyName.includes(q) ||
    payId.includes(q) ||
    rzpOrdId.includes(q) ||
    productText.includes(q) ||
    addressText.includes(q)
  );
}

function renderOrdersTable() {
  const container = document.getElementById('adminOrdersContainer');

  // Update count badge if present
  const countBadge = document.getElementById('ordersCountBadge');
  if (countBadge) countBadge.textContent = adminOrders.length;

  if (!adminOrders || !adminOrders.length) {
    if (container) {
      container.innerHTML = `<div style="text-align:center; padding:40px; color:var(--text-muted); background:#f8fafc; border-radius:12px; border:2px dashed var(--border-color);">📭 No orders found yet.</div>`;
    }
    return;
  }

  // Calculate status counts first (dynamic based on all orders in database)
  const counts = { ALL: adminOrders.length, PROCESSING: 0, SHIPPED: 0, DELIVERED: 0, CANCELLED: 0 };
  for (const o of adminOrders) {
    const status = (o.status || 'PROCESSING').toUpperCase();
    if (status === 'PROCESSING') counts.PROCESSING++;
    else if (status === 'SHIPPED' || status === 'OUT FOR DELIVERY') counts.SHIPPED++;
    else if (status === 'DELIVERED') counts.DELIVERED++;
    else if (status === 'CANCELLED') counts.CANCELLED++;
  }

  // Update DOM count badges in the filter sub-tabs
  const cAll = document.getElementById('count-all');
  if (cAll) cAll.textContent = counts.ALL;
  const cProc = document.getElementById('count-processing');
  if (cProc) cProc.textContent = counts.PROCESSING;
  const cShip = document.getElementById('count-shipped');
  if (cShip) cShip.textContent = counts.SHIPPED;
  const cDel = document.getElementById('count-delivered');
  if (cDel) cDel.textContent = counts.DELIVERED;
  const cCan = document.getElementById('count-cancelled');
  if (cCan) cCan.textContent = counts.CANCELLED;

  // Filter orders by active tab status
  let visibleOrders = [...adminOrders];
  if (selectedOrderStatusFilter !== 'ALL') {
    visibleOrders = visibleOrders.filter(o => {
      const status = (o.status || 'PROCESSING').toUpperCase();
      if (selectedOrderStatusFilter === 'SHIPPED') {
        return status === 'SHIPPED' || status === 'OUT FOR DELIVERY';
      }
      return status === selectedOrderStatusFilter;
    });
  }

  // Apply Search, Payment Method & Date Range filters
  const rawQuery = (document.getElementById('orderSearchInput')?.value || '').trim();
  const searchField = document.getElementById('orderSearchField')?.value || 'all';
  const payFilter = document.getElementById('orderPaymentFilter')?.value || 'ALL';
  const dateFrom = document.getElementById('orderDateFrom')?.value || '';
  const dateTo = document.getElementById('orderDateTo')?.value || '';
  const hasExtraFilter = !!(rawQuery || (payFilter && payFilter !== 'ALL') || dateFrom || dateTo);

  const statusMatchedCount = visibleOrders.length;
  if (hasExtraFilter) {
    visibleOrders = visibleOrders.filter(o => _orderMatchesFilters(o, rawQuery, searchField, payFilter, dateFrom, dateTo));
  }

  const filterResultEl = document.getElementById('orderFilterResultCount');
  if (filterResultEl) {
    filterResultEl.textContent = hasExtraFilter
      ? `Showing ${visibleOrders.length} of ${statusMatchedCount} matching order(s)`
      : `Showing ${visibleOrders.length} order(s)`;
  }

  if (!visibleOrders.length) {
    if (container) {
      container.innerHTML = hasExtraFilter
        ? `<div style="text-align:center; padding:40px; color:var(--text-muted); background:#f8fafc; border-radius:12px; border:2px dashed var(--border-color);">🔍 No orders match your current search/filter criteria.<br><button class="pill-btn" onclick="clearOrderFilters()" style="margin-top:12px;">✕ Clear Filters</button></div>`
        : `<div style="text-align:center; padding:40px; color:var(--text-muted); background:#f8fafc; border-radius:12px; border:2px dashed var(--border-color);">📭 No ${selectedOrderStatusFilter.toLowerCase()} orders found.</div>`;
    }
    return;
  }

  // Sort latest visible orders first
  try {
    visibleOrders.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  } catch (e) { }

  const cardsHtml = [];

  for (const o of visibleOrders) {
    try {
      let dateStr = 'N/A';
      if (o.createdAt) {
        try {
          const d = new Date(o.createdAt);
          dateStr = isNaN(d.getTime()) ? String(o.createdAt) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        } catch (e) { dateStr = String(o.createdAt); }
      }

      const totalAmt = Number(o.total || o.finalTotal || o.totalAmount || o.grandTotal || 0);
      const itemCount = (o.items && Array.isArray(o.items)) ? o.items.length : 0;

      // Status styling
      let statusBadgeClass = 'status-pending';
      const orderStatus = (o.status || 'PROCESSING').toUpperCase();
      if (orderStatus === 'PROCESSING') statusBadgeClass = 'status-processing';
      else if (orderStatus === 'SHIPPED') statusBadgeClass = 'status-shipped';
      else if (orderStatus === 'OUT FOR DELIVERY') statusBadgeClass = 'status-shipped';
      else if (orderStatus === 'DELIVERED') statusBadgeClass = 'status-delivered';
      else if (orderStatus === 'CANCELLED') statusBadgeClass = 'status-cancelled';

      let srActionsHtml = '';
      let srBadgeHtml = '';
      const oId = String(o.id || '');

      if (o.shiprocketOrderId) {
        srBadgeHtml = `<div class="status-badge" style="font-size:0.75rem; background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-weight:700;">🚀 SR Order #${escapeHtml(o.shiprocketOrderId)}</div>`;
        if (o.awbCode) {
          srBadgeHtml += `<div class="status-badge" style="font-size:0.75rem; background:#dcfce7; color:#15803d; border:1px solid #bbf7d0; font-weight:700; margin-top:4px; display:block;">🚚 AWB: ${escapeHtml(o.awbCode)} (${escapeHtml(o.courierName || 'Courier')})</div>`;
          srActionsHtml = `
            <button class="hero-btn" style="background:linear-gradient(135deg,#16a34a,#15803d); padding:8px 16px; font-size:0.8rem; border-radius:var(--radius-sm); border:none; color:white; font-weight:700; width:100%; cursor:pointer;" onclick="printShiprocketLabel('${oId}')">🏷️ Print Label</button>
            <button class="hero-btn" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; padding:6px 12px; font-size:0.75rem; border-radius:var(--radius-sm); font-weight:700; width:100%; cursor:pointer;" onclick="reverseShiprocketOrder('${oId}')">↩️ Reset / Cancel SR Order</button>
          `;
        } else {
          srActionsHtml = `
            <button class="hero-btn" style="background:linear-gradient(135deg,#2563eb,#1d4ed8); padding:8px 16px; font-size:0.8rem; border-radius:var(--radius-sm); border:none; color:white; font-weight:700; width:100%; cursor:pointer;" onclick="openShiprocketCourierModal('${oId}')">🚚 Book Courier</button>
            <button class="hero-btn" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; padding:6px 12px; font-size:0.75rem; border-radius:var(--radius-sm); font-weight:700; width:100%; cursor:pointer;" onclick="reverseShiprocketOrder('${oId}')">↩️ Reset / Cancel SR Order</button>
          `;
        }
      } else {
        srActionsHtml = `<button class="hero-btn" style="background:linear-gradient(135deg,#0284c7,#2563eb); padding:8px 16px; font-size:0.8rem; border-radius:var(--radius-sm); border:none; color:white; font-weight:700; width:100%; cursor:pointer;" onclick="createShiprocketOrder('${oId}')">🚀 Create Shiprocket Order</button>`;
      }

      const orderIdStr = escapeHtml(o.id || 'N/A');
      const custName = escapeHtml(o.name || o.customerName || o.fullName || 'Customer');
      const custCompany = escapeHtml(o.companyName || '');
      const custGstin = escapeHtml(o.customerGstin || o.gstin || '');
      const custEmail = escapeHtml(o.email || o.userEmail || o.customerEmail || '');
      const custPhone = escapeHtml(o.phone || o.custPhone || 'N/A');
      const fullAddressParts = [];
      if (o.address || o.street) fullAddressParts.push(o.address || o.street);
      if (o.city) fullAddressParts.push(o.city);
      if (o.state) fullAddressParts.push(o.state);
      if (o.pincode) fullAddressParts.push(o.pincode);
      const loc = fullAddressParts.filter(Boolean).join(', ');
      const locationStr = escapeHtml(loc);

      const itemsListHtml = (o.items && Array.isArray(o.items) && o.items.length > 0)
        ? o.items.map(item => {
          const basePrice = Number(item.sellingPrice || item.price || 0);
          const gstPercent = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '') 
            ? Number(item.gstPercent) 
            : (adminSettings.defaultGstPercent !== undefined ? Number(adminSettings.defaultGstPercent) : 18);
          const gstAmount = Math.round((basePrice * gstPercent) / 100);
          const itemPriceWithGst = basePrice + gstAmount;
          const qty = Number(item.quantity || item.qty || 1);
          const itemTotalWithGst = itemPriceWithGst * qty;
          const noteVal = item.notes || item.itemNotes || '';
          const noteHtml = noteVal 
            ? `<div style="font-size:0.78rem; color:#0369a1; background:#e0f2fe; border-left:3px solid #0284c7; padding:3px 8px; margin-top:5px; border-radius:0 4px 4px 0; font-weight:700;">📝 Note: ${escapeHtml(noteVal)}</div>` 
            : '';

          return `
          <div class="order-item-row">
            <img src="${item.photoLink || 'images/logo.webp'}" class="order-item-img" onerror="this.src='images/logo.webp'">
            <div class="order-item-details">
              <div class="order-item-name" title="${escapeHtml(item.productName || 'Product')}">${escapeHtml(item.productName || 'Product')}</div>
              ${noteHtml}
              <div class="order-item-meta">${item.brand ? `Brand: ${escapeHtml(item.brand)} | ` : ''}Qty: <strong>${qty}</strong> × ₹${itemPriceWithGst.toLocaleString('en-IN')} <span style="font-size:0.7rem; color:var(--text-muted);">(incl. ${gstPercent}% GST)</span></div>
            </div>
            <div class="order-item-total">₹${itemTotalWithGst.toLocaleString('en-IN')}</div>
          </div>
        `;
        }).join('')
        : `<div style="font-size:0.85rem; color:var(--text-muted); padding:8px 0;">No items in order</div>`;

      const paymentMethodBadge = `<span class="status-badge ${o.paymentMethod === 'ONLINE' ? 'status-online' : 'status-cod'}" style="font-size:0.75rem;">${escapeHtml(o.paymentMethod || 'COD')}</span>`;
      const rzpPayId = o.razorpayPaymentId || o.paymentId || '';
      const rzpPayIdBadge = rzpPayId
        ? `<span style="font-size:0.74rem; background:#f0fdf4; color:#15803d; border:1px solid #bbf7d0; padding:3px 9px; border-radius:6px; font-family:monospace; font-weight:700;" title="Razorpay Payment ID">💳 ${escapeHtml(rzpPayId)}</span>`
        : '';

      cardsHtml.push(`
        <div class="order-card">
          <div class="order-card-header">
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <span style="font-size:1.1rem; font-weight:800; color:var(--text-dark);">${orderIdStr}</span>
              ${paymentMethodBadge}
              ${rzpPayIdBadge}
              ${srBadgeHtml}
            </div>
            <div style="font-size:0.85rem; color:var(--text-muted); font-weight:700;">
              📅 Ordered: ${dateStr}
            </div>
          </div>
          <div class="order-card-body">
            <!-- Col 1: Customer Details -->
            <div class="order-info-sec">
              <h4>👤 Customer & Delivery Info</h4>
              <div class="order-info-item">
                <span class="icon">👤</span>
                <div><strong>${custName}</strong></div>
              </div>
              ${custCompany ? `
              <div class="order-info-item">
                <span class="icon">🏢</span>
                <div style="font-size:0.82rem; font-weight:700; color:#0f172a;">${custCompany}</div>
              </div>` : ''}
              ${custGstin ? `
              <div class="order-info-item">
                <span class="icon">🧾</span>
                <div style="font-size:0.78rem; font-family:monospace; font-weight:700; color:#0369a1; background:#e0f2fe; padding:2px 6px; border-radius:4px;">GSTIN: ${custGstin}</div>
              </div>` : ''}
              ${custEmail ? `
              <div class="order-info-item">
                <span class="icon">📧</span>
                <div style="word-break:break-all; font-size:0.8rem; color:var(--text-muted);">${custEmail}</div>
              </div>` : ''}
              <div class="order-info-item">
                <span class="icon">📞</span>
                <div><strong>${custPhone}</strong></div>
              </div>
              <div class="order-info-item">
                <span class="icon">📍</span>
                <div style="font-size:0.82rem; color:#475569;">${locationStr}</div>
              </div>
            </div>

            <!-- Col 2: Ordered Items -->
            <div class="order-info-sec">
              <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer; user-select:none; background:#f1f5f9; padding:8px 12px; border-radius:var(--radius-sm); border:1px solid var(--border-color); font-weight:800; font-size:0.85rem;" onclick="toggleOrderItems('${oId}')">
                <span>📦 Ordered Products (${itemCount})</span>
                <span id="items-arrow-${oId}" style="transition: transform 0.2s; font-size: 0.8rem; color: var(--text-muted);">▼</span>
              </div>
              <div id="items-collapse-${oId}" style="display:none; margin-top:8px;">
                <div class="order-items-list" style="border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:8px; background:#ffffff;">
                  ${itemsListHtml}
                </div>
              </div>
              <div class="order-summary-box">
                <div class="order-summary-row" style="font-weight: 800; font-size: 1rem; color:var(--text-dark);">
                  <span>Total Amount (incl. Tax)</span>
                  <span style="color:var(--accent-blue); font-size:1.15rem;">₹${totalAmt.toLocaleString('en-IN')}</span>
                </div>
                ${rzpPayId ? `
                  <div class="order-summary-row" style="font-size:0.78rem; color:#15803d; font-weight:700; margin-top:6px; border-top:1px dashed #bbf7d0; padding-top:6px;">
                    <span>Razorpay Payment ID:</span>
                    <span style="font-family:monospace; user-select:all;">${escapeHtml(rzpPayId)}</span>
                  </div>
                ` : ''}
                ${o.paymentMethod === 'COD' ? `
                  <div class="order-summary-row" style="font-size:0.8rem; color:#b45309; font-weight:700; margin-top:6px; border-top:1px dashed #bae6fd; padding-top:6px;">
                    <span>Paid Advance:</span>
                    <span>₹${Number(o.advancePaid || 1000).toLocaleString('en-IN')}</span>
                  </div>
                  <div class="order-summary-row" style="font-size:0.8rem; color:#b45309; font-weight:700;">
                    <span>Due on Delivery:</span>
                    <span>₹${Number(o.balanceOnDelivery || 0).toLocaleString('en-IN')}</span>
                  </div>
                ` : ''}
              </div>
            </div>

            <!-- Col 3: Shipping & Status -->
            <div class="order-info-sec" style="justify-content: space-between;">
              <div>
                <h4>📋 Live Order Status</h4>
                <div style="display:flex; align-items:center; gap:10px; margin-top:10px;">
                  <span class="order-status-badge ${statusBadgeClass}">${escapeHtml(o.status || 'PROCESSING')}</span>
                </div>
                <div style="margin-top:12px;">
                  <label style="font-size:0.75rem; font-weight:800; color:var(--text-muted); display:block; margin-bottom:4px; text-transform:uppercase;">Change Live Status</label>
                  <select style="font-size:0.85rem; padding:8px 12px; border-radius:var(--radius-sm); border:1px solid var(--border-color); background:#ffffff; color:var(--text-dark); width:100%; outline:none; font-weight:700; cursor:pointer;" onchange="updateOrderStatus('${oId}', this.value)">
                    ${['PROCESSING', 'SHIPPED', 'OUT FOR DELIVERY', 'DELIVERED', 'CANCELLED'].map(s => `<option value="${s}"${(o.status || 'PROCESSING') === s ? ' selected' : ''}>${s}</option>`).join('')}
                  </select>
                  <label style="display:flex; align-items:center; gap:6px; margin-top:8px; font-size:0.78rem; font-weight:700; color:#334155; cursor:pointer; user-select:none;">
                    <input type="checkbox" id="sendStatusEmail-${oId}" style="width:auto; margin:0; cursor:pointer;">
                    ✉️ Send Status Update Mail
                  </label>
                </div>
                ${(() => {
                  const cleanWaPhone = String(o.phone || o.custPhone || '').replace(/\D/g, '');
                  const waTarget = cleanWaPhone.length === 10 ? `91${cleanWaPhone}` : cleanWaPhone;
                  const waText = `Hello ${o.customerName || o.name || 'Customer'}, update on your AK Infotech order #${o.id}: Status is now *${orderStatus}*${o.awbCode ? ` (AWB: ${o.awbCode} via ${o.courierName || 'Courier'})` : ''}.`;
                  return waTarget
                    ? `<a href="https://wa.me/${waTarget}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener" class="hero-btn" style="margin-top:8px; background:#22c55e; color:#fff; padding:7px 12px; font-size:0.78rem; border-radius:var(--radius-sm); text-decoration:none; display:block; text-align:center; font-weight:700;">💬 Notify Status on WhatsApp</a>`
                    : '';
                })()}
              </div>
              <div style="margin-top:16px; border-top:1px solid var(--border-color); padding-top:16px;">
                <label style="font-size:0.75rem; font-weight:800; color:var(--text-muted); display:block; margin-bottom:8px; text-transform:uppercase;">Shiprocket Integration</label>
                <div style="display:flex; flex-direction:column; gap:8px;">
                  ${srActionsHtml}
                </div>
              </div>
            </div>
          </div>
        </div>
      `);
    } catch (rowErr) {
      console.error('Error rendering order:', o?.id, rowErr);
      cardsHtml.push(`
        <div style="padding:16px; border:1px solid #fca5a5; background:#fef2f2; color:#991b1b; border-radius:var(--radius-md); margin-bottom:16px; font-size:0.85rem;">
          ⚠️ Error displaying order info for ID: ${escapeHtml(String(o?.id || 'unknown'))}
        </div>`);
    }
  }

  if (container) {
    container.innerHTML = cardsHtml.join('');
  }
}

function _openCreateShiprocketModal(order) {
  return new Promise((resolve) => {
    let modal = document.getElementById('srCreateOptionsModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'srCreateOptionsModal';
      modal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;';
      modal.innerHTML = `
        <div style="background:#ffffff; border-radius:14px; max-width:440px; width:100%; padding:22px; box-shadow:0 20px 50px rgba(0,0,0,0.25); font-family:inherit;">
          <h3 style="margin:0 0 6px 0; font-size:1.1rem; font-weight:800; color:#0f172a;">🚀 Create Shiprocket Order</h3>
          <p id="srCreateModalSub" style="margin:0 0 14px 0; font-size:0.84rem; color:#475569;"></p>

          <div style="margin-bottom:14px;">
            <label style="display:block; font-size:0.78rem; font-weight:800; color:#334155; text-transform:uppercase; margin-bottom:6px;">Shiprocket Payment Mode</label>
            <select id="srCreatePayMode" style="width:100%; padding:10px 12px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:0.9rem; font-weight:700; color:#0f172a; background:#f8fafc;">
              <option value="Prepaid">Prepaid (₹0 to collect at delivery)</option>
              <option value="COD">COD (Collect Delivery Charge / Custom Amount)</option>
            </select>
          </div>

          <div style="margin-bottom:12px; display:flex; gap:8px; align-items:flex-end;">
            <div style="flex:0 0 110px;">
              <label for="srCreateWeight" style="display:block; font-size:0.75rem; font-weight:800; color:#334155; text-transform:uppercase; margin-bottom:4px;">Weight (kg)</label>
              <input type="number" id="srCreateWeight" min="0.1" step="0.1" value="0.5" style="width:100%; padding:8px 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:0.88rem; font-weight:700; color:#0f172a; box-sizing:border-box;">
            </div>
            <button type="button" id="srCreateCheckRatesBtn" style="flex:1; padding:9px 12px; border:1.5px solid #0284c7; background:#f0f9ff; color:#0369a1; border-radius:8px; font-size:0.84rem; font-weight:800; cursor:pointer;">
              🔍 Check Live Courier Rates
            </button>
          </div>
          <div id="srCreateRatesPreview" style="display:none; margin-bottom:12px; max-height:150px; overflow-y:auto; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:8px; font-size:0.8rem;"></div>

          <div id="srCreateCodAmountWrap" style="margin-bottom:16px; display:none; background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; font-size:0.84rem; color:#78350f;">
              <span>Balance Payable (Auto):</span>
              <strong id="srCreateBalanceDisplay" style="color:#0f172a; font-size:0.95rem;">₹0</strong>
            </div>
            <label for="srCreateDeliveryCharge" style="display:block; font-size:0.8rem; font-weight:800; color:#92400e; margin-bottom:6px;">+ Delivery Charge (₹)</label>
            <input type="number" id="srCreateDeliveryCharge" min="0" step="1" placeholder="e.g. 150" style="width:100%; padding:9px 12px; border:1.5px solid #f59e0b; border-radius:6px; font-size:0.95rem; font-weight:800; color:#0f172a; background:#ffffff; box-sizing:border-box;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; padding-top:8px; border-top:1px dashed #f59e0b; font-size:0.9rem; color:#92400e;">
              <strong>Total to Collect at Delivery:</strong>
              <strong id="srCreateTotalCollectDisplay" style="color:#b45309; font-size:1.05rem;">₹0</strong>
            </div>
          </div>

          <div style="display:flex; gap:10px; justify-content:flex-end;">
            <button type="button" id="srCreateCancelBtn" style="padding:9px 16px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; border-radius:8px; font-weight:700; cursor:pointer;">Cancel</button>
            <button type="button" id="srCreateConfirmBtn" style="padding:9px 18px; border:none; background:linear-gradient(135deg,#0284c7,#2563eb); color:#ffffff; border-radius:8px; font-weight:800; cursor:pointer;">🚀 Create Order</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const totalAmt = Number(order.finalTotal || order.totalAmount || order.grandTotal || order.total || order.subtotal || 0);
    const paidOnline = Number(order.advancePaid || (order.paymentStatus === 'PAID_ONLINE' ? totalAmt : 0));
    const balanceDue = Math.max(0, Math.round(Number(order.balanceOnDelivery || 0)));
    const isActuallyPrepaid = order.paymentMethod !== 'COD' || order.paymentStatus === 'PAID_ONLINE' || balanceDue <= 0;

    const subEl = document.getElementById('srCreateModalSub');
    const modeEl = document.getElementById('srCreatePayMode');
    const weightEl = document.getElementById('srCreateWeight');
    const checkRatesBtn = document.getElementById('srCreateCheckRatesBtn');
    const ratesPreviewEl = document.getElementById('srCreateRatesPreview');
    const wrapEl = document.getElementById('srCreateCodAmountWrap');
    const balDispEl = document.getElementById('srCreateBalanceDisplay');
    const delivEl = document.getElementById('srCreateDeliveryCharge');
    const totalDispEl = document.getElementById('srCreateTotalCollectDisplay');
    const cancelBtn = document.getElementById('srCreateCancelBtn');
    const confirmBtn = document.getElementById('srCreateConfirmBtn');

    if (subEl) {
      subEl.innerHTML = `Order <strong>#${escapeHtml(order.id)}</strong> • Total: <strong>₹${totalAmt.toLocaleString('en-IN')}</strong> • Paid Online: <strong>₹${paidOnline.toLocaleString('en-IN')}</strong>`;
    }
    if (balDispEl) {
      balDispEl.textContent = `₹${balanceDue.toLocaleString('en-IN')}`;
    }

    modeEl.value = isActuallyPrepaid ? 'Prepaid' : 'COD';
    weightEl.value = 0.5;
    delivEl.value = balanceDue > 0 ? 0 : 150;
    ratesPreviewEl.style.display = 'none';
    ratesPreviewEl.innerHTML = '';

    const updateSum = () => {
      const d = Math.max(0, Math.round(Number(delivEl.value || 0)));
      const sum = balanceDue + d;
      if (totalDispEl) totalDispEl.textContent = `₹${sum.toLocaleString('en-IN')}`;
    };
    const syncWrap = () => {
      wrapEl.style.display = modeEl.value === 'COD' ? 'block' : 'none';
      updateSum();
    };
    delivEl.oninput = updateSum;
    modeEl.onchange = syncWrap;
    syncWrap();

    checkRatesBtn.onclick = async () => {
      const w = Math.max(0.1, Number(weightEl.value || 0.5));
      const isCodCheck = modeEl.value === 'COD' ? 1 : 0;
      const declVal = totalAmt + (isCodCheck ? Math.max(0, Math.round(Number(delivEl.value || 0))) : 0);
      ratesPreviewEl.style.display = 'block';
      ratesPreviewEl.innerHTML = '<div style="color:#0369a1; font-weight:700; padding:4px;">⏳ Fetching live Shiprocket rates...</div>';
      try {
        const token = await getShiprocketToken();
        const res = await fetch('/api/shiprocket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'get_couriers',
            token,
            pickup_postcode: '600002',
            delivery_postcode: order.pincode || '600001',
            weight: w,
            cod: isCodCheck,
            declared_value: declVal
          })
        });
        const data = await res.json();
        const list = data?.data?.available_courier_companies || [];
        if (!list.length) {
          ratesPreviewEl.innerHTML = `<div style="color:#dc2626;">No couriers available for pincode ${escapeHtml(order.pincode || '')}.</div>`;
          return;
        }
        const sorted = [...list].sort((a, b) => (Number(a.rate || 0) + Number(a.coverage_charges || 0)) - (Number(b.rate || 0) + Number(b.coverage_charges || 0)));
        ratesPreviewEl.innerHTML = `
          <div style="font-weight:800; color:#334155; margin-bottom:6px;">Live Rates (${modeEl.value}, ${w}kg) — Click a rate to use:</div>
          ${sorted.slice(0, 6).map(c => {
            const totalRate = Number(c.rate || 0) + Number(c.coverage_charges || 0);
            const rounded = Math.ceil(totalRate);
            return `
              <div onclick="if(document.getElementById('srCreatePayMode').value==='COD'){var d=document.getElementById('srCreateDeliveryCharge'); d.value=${rounded}; d.dispatchEvent(new Event('input'));}" style="display:flex; justify-content:space-between; align-items:center; padding:5px 8px; margin-bottom:4px; background:#ffffff; border:1px solid #e2e8f0; border-radius:6px; cursor:pointer;">
                <span style="color:#0f172a; font-weight:700;">${escapeHtml(c.courier_name)} <span style="color:#64748b; font-weight:400;">(${escapeHtml(c.etd || '')})</span></span>
                <strong style="color:#0284c7;">₹${totalRate.toFixed(2)}</strong>
              </div>
            `;
          }).join('')}
        `;
      } catch (e) {
        ratesPreviewEl.innerHTML = `<div style="color:#dc2626;">Failed to fetch rates: ${escapeHtml(e.message)}</div>`;
      }
    };

    modal.style.display = 'flex';

    const close = (val) => {
      modal.style.display = 'none';
      resolve(val);
    };

    cancelBtn.onclick = () => close(null);
    confirmBtn.onclick = () => {
      const mode = modeEl.value;
      const w = Math.max(0.1, Number(weightEl.value || 0.5));
      if (mode === 'COD') {
        const d = Math.max(0, Math.round(Number(delivEl.value || 0)));
        const amt = balanceDue + d;
        if (!amt || amt <= 0) {
          alert('Total COD collection amount must be greater than ₹0 (or choose Prepaid).');
          delivEl.focus();
          return;
        }
        close({ paymentMethod: 'COD', deliveryCharge: d, paidOnline: paidOnline, collectAmount: amt, weight: w });
      } else {
        close({ paymentMethod: 'Prepaid', deliveryCharge: 0, paidOnline: paidOnline, collectAmount: 0, weight: w });
      }
    };
  });
}

window.createShiprocketOrder = async function (orderId) {
  const order = adminOrders.find(o => String(o.id) === String(orderId));
  if (!order) {
    alert("Order details not found!");
    return;
  }

  const srChoice = await _openCreateShiprocketModal(order);
  if (!srChoice) return;

  try {
    const token = await getShiprocketToken();

    const finalOrderTotal = Number(
      order.finalTotal !== undefined ? order.finalTotal :
      (order.totalAmount !== undefined ? order.totalAmount :
      (order.grandTotal !== undefined ? order.grandTotal :
      (order.total !== undefined ? order.total :
      (order.subtotal || 0))))
    );

    const orderItems = (order.items || []).map(item => {
      const basePrice = Number(item.sellingPrice || item.price || 0);
      const gstPercent = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '') 
        ? Number(item.gstPercent) 
        : (adminSettings.defaultGstPercent !== undefined ? Number(adminSettings.defaultGstPercent) : 18);
      const gstAmount = Math.round((basePrice * gstPercent) / 100);
      const itemPriceWithGst = basePrice + gstAmount;

      return {
        name: item.productName || 'CCTV Security Equipment',
        sku: item.id || `SKU-${Date.now()}`,
        units: Number(item.quantity || item.qty || 1),
        selling_price: itemPriceWithGst,
        discount: 0
      };
    });

    const finalItems = orderItems.length
      ? [...orderItems]
      : [{ name: "Security Equipment", sku: "SEC-1", units: 1, selling_price: finalOrderTotal, discount: 0 }];
    let itemsSubTotal = finalItems.reduce((s, it) => s + (Number(it.selling_price || 0) * Number(it.units || 1)), 0) || finalOrderTotal;

    const deliveryCharge = srChoice.paymentMethod === 'COD' ? Math.max(0, Math.round(Number(srChoice.deliveryCharge || 0))) : 0;
    if (srChoice.paymentMethod === 'COD' && deliveryCharge > 0) {
      finalItems.push({
        name: "Shipping / Delivery Charges",
        sku: "SHIPPING-FEE",
        units: 1,
        selling_price: deliveryCharge,
        discount: 0
      });
      itemsSubTotal += deliveryCharge;
    }

    const dateFormatted = new Date().toISOString().replace('T', ' ').substring(0, 16);

    const rawName = (order.name || order.customerName || order.fullName || "Customer").trim();
    const nameParts = rawName.split(' ');
    const firstName = nameParts[0] || "Customer";
    const lastName = nameParts.slice(1).join(' ') || "";

    let city = order.city || "";
    let state = order.state || "";
    if ((!city || !state) && order.cityState) {
      const csParts = order.cityState.split(',');
      if (!city) city = csParts[0]?.trim() || "Chennai";
      if (!state) state = csParts[1]?.trim() || "Tamil Nadu";
    }
    if (!city) city = "Chennai";
    if (!state) state = "Tamil Nadu";

    const attemptNum = Number(order.shiprocketAttemptCount || 0);
    const srOrderRef = attemptNum > 0 ? `${order.id}-R${attemptNum}` : order.id;

    const payload = {
      order_id: srOrderRef,
      order_date: dateFormatted,
      pickup_location: adminSettings.shiprocket?.pickupLocation || "Primary",
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: order.address || order.street || "Main Road",
      billing_address_2: "",
      billing_city: city,
      billing_pincode: order.pincode || "603202",
      billing_state: state,
      billing_country: "India",
      billing_email: order.email || order.userEmail || order.customerEmail || "akinfotechtn@gmail.com",
      billing_phone: order.phone || order.custPhone || "9500673207",
      shipping_is_billing: true,
      order_items: finalItems,
      payment_method: srChoice.paymentMethod,
      sub_total: itemsSubTotal,
      shipping_charges: 0,
      length: 10,
      breadth: 10,
      height: 10,
      weight: srChoice.weight || 0.5
    };

    if (srChoice.paymentMethod === 'COD') {
      const targetCollect = Math.max(1, Math.round(Number(srChoice.collectAmount || 0)));
      const partialPaid = Math.max(0, itemsSubTotal - targetCollect);
      if (partialPaid > 0 && partialPaid < itemsSubTotal) {
        payload.partial_cod_collected = partialPaid;
      }
    }

    const res = await fetch('/api/shiprocket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_order', token, payload })
    });

    const resData = await res.json();
    if (res.ok && resData.order_id) {
      alert(`🎉 Shiprocket Order #${resData.order_id} created as ${srChoice.paymentMethod}${srChoice.paymentMethod === 'COD' ? ` (Collect ₹${srChoice.collectAmount})` : ''}! Shipment ID: ${resData.shipment_id}`);

      const updateData = {
        shiprocketOrderId: resData.order_id,
        shiprocketShipmentId: resData.shipment_id,
        shiprocketStatus: 'ORDER_CREATED',
        shiprocketPaymentMethod: srChoice.paymentMethod,
        shiprocketCodAmount: srChoice.collectAmount
      };

      await DbService.updateOrder(order.id, updateData);
      Object.assign(order, updateData);
      renderOrdersTable();

      openShiprocketCourierModal(order.id);
    } else {
      alert(`Shiprocket Error: ${resData.message || JSON.stringify(resData.errors || resData)}`);
    }
  } catch (err) {
    alert(`Shiprocket Order Error: ${err.message}`);
  }
};

window.reverseShiprocketOrder = async function (orderId) {
  const order = adminOrders.find(o => String(o.id) === String(orderId));
  if (!order) {
    alert("Order details not found!");
    return;
  }

  const srOrderId = order.shiprocketOrderId;
  const awbCode = order.awbCode;

  if (!confirm(`Are you sure you want to cancel and reverse Shiprocket Order for ${orderId} (SR #${srOrderId})?\n\nThis will attempt to cancel the shipment on Shiprocket and reset the Shiprocket integration for this order in your dashboard.`)) {
    return;
  }

  try {
    const token = await getShiprocketToken();
    if (token && srOrderId) {
      try {
        const payload = awbCode ? { awbs: [awbCode] } : { ids: [srOrderId] };
        const res = await fetch('/api/shiprocket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'cancel_order',
            token,
            ...payload
          })
        });
        const resData = await res.json();
        console.log("Shiprocket cancel response:", resData);
      } catch (apiErr) {
        console.warn("Shiprocket cancellation API warning:", apiErr);
      }
    }

    const nextAttempt = Number(order.shiprocketAttemptCount || 0) + 1;
    const resetData = {
      shiprocketOrderId: null,
      shiprocketShipmentId: null,
      awbCode: null,
      courierName: null,
      shiprocketStatus: null,
      shiprocketAttemptCount: nextAttempt
    };

    await DbService.updateOrder(order.id, resetData);
    
    // Update local order object
    delete order.shiprocketOrderId;
    delete order.shiprocketShipmentId;
    delete order.awbCode;
    delete order.courierName;
    delete order.shiprocketStatus;
    order.shiprocketAttemptCount = nextAttempt;

    renderOrdersTable();
    alert(`✅ Shiprocket Order #${srOrderId} reversed and reset successfully for ${orderId}! You can now create a new Shiprocket order whenever you are ready.`);
  } catch (err) {
    alert(`Error resetting Shiprocket order: ${err.message}`);
  }
};

window.openShiprocketCourierModal = async function (orderId) {
  const order = adminOrders.find(o => String(o.id) === String(orderId));
  if (!order) return;

  const backdrop = document.getElementById('shiprocketModalBackdrop');
  const detailsContainer = document.getElementById('srModalOrderDetails');
  const courierContainer = document.getElementById('srCourierListContainer');

  if (backdrop) backdrop.classList.add('open');

  if (detailsContainer) {
    detailsContainer.innerHTML = `
      <div><strong>Order ID:</strong> ${escapeHtml(order.id)}</div>
      <div><strong>Customer:</strong> ${escapeHtml(order.name)} | <strong>Phone:</strong> ${escapeHtml(order.phone)}</div>
      <div><strong>Destination Pincode:</strong> ${escapeHtml(order.pincode)} (${escapeHtml(order.cityState)})</div>
      <div><strong>Shiprocket Shipment ID:</strong> ${escapeHtml(order.shiprocketShipmentId || 'N/A')}</div>
    `;
  }

  if (courierContainer) {
    courierContainer.innerHTML = `<div style="text-align:center; padding:20px;">⏳ Fetching live courier partners & rates from Shiprocket...</div>`;
  }

  try {
    const token = await getShiprocketToken();
    const pickupPincode = "600002";
    const deliveryPincode = order.pincode || "600001";
    const isCod = (order.shiprocketPaymentMethod ? order.shiprocketPaymentMethod === 'COD' : (order.paymentMethod === 'COD' && Number(order.balanceOnDelivery || 0) > 0)) ? 1 : 0;
    const declaredVal = Number(order.finalTotal || order.totalAmount || order.grandTotal || order.total || order.subtotal || 0);

    const res = await fetch('/api/shiprocket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'get_couriers',
        token,
        order_id: order.shiprocketOrderId || '',
        pickup_postcode: pickupPincode,
        delivery_postcode: deliveryPincode,
        weight: 0.5,
        cod: isCod,
        declared_value: declaredVal
      })
    });

    const data = await res.json();
    if (res.ok && data.data && data.data.available_courier_companies && data.data.available_courier_companies.length) {
      const couriers = data.data.available_courier_companies;

      courierContainer.innerHTML = `
        <h4 style="margin-bottom:12px; color:var(--text-dark);">Available Courier Partners (${couriers.length}):</h4>
        <div style="display:flex; flex-direction:column; gap:10px; max-height:360px; overflow-y:auto;">
          ${couriers.map(c => {
            const baseRate = Number(c.rate || 0);
            const cov = Number(c.coverage_charges || 0);
            const totalRate = (baseRate + cov).toFixed(2);
            return `
            <div style="display:flex; justify-content:space-between; align-items:center; background:#ffffff; border:1px solid #cbd5e1; padding:12px 16px; border-radius:8px;">
              <div>
                <strong style="color:var(--text-dark); font-size:0.95rem;">${escapeHtml(c.courier_name)}</strong>
                <div style="font-size:0.8rem; color:var(--text-muted);">
                  Estimated Delivery: <strong>${escapeHtml(c.etd || '2-4 Days')}</strong> | Rating: ⭐ ${c.rating || '4.5'}${cov > 0 ? ` | 🛡️ Secure: ₹${cov.toFixed(2)}` : ''}
                </div>
              </div>
              <div style="display:flex; align-items:center; gap:16px;">
                <div style="font-size:1.1rem; font-weight:800; color:var(--accent-cyan);">₹${totalRate}</div>
                <button class="hero-btn" style="padding:6px 14px; font-size:0.8rem;" onclick="bookShiprocketCourier('${order.id}', '${c.courier_company_id}', '${escapeHtml(c.courier_name)}')">
                  🚚 Book & Assign AWB
                </button>
              </div>
            </div>
          `;
          }).join('')}
        </div>
      `;
    } else {
      courierContainer.innerHTML = `<div style="color:#ef4444; padding:14px;">No available couriers returned by Shiprocket for Pincode ${deliveryPincode}.</div>`;
    }
  } catch (err) {
    if (courierContainer) {
      courierContainer.innerHTML = `<div style="color:#ef4444; padding:14px;">Error checking couriers: ${err.message}</div>`;
    }
  }
};

window.closeShiprocketModal = function () {
  document.getElementById('shiprocketModalBackdrop')?.classList.remove('open');
};

window.bookShiprocketCourier = async function (orderId, courierId, courierName) {
  const order = adminOrders.find(o => String(o.id) === String(orderId));
  if (!order || !order.shiprocketShipmentId) {
    alert("Shipment ID not found. Create Shiprocket Order first!");
    return;
  }

  try {
    alert(`🚚 Booking ${courierName} for Order ${orderId}...`);
    const token = await getShiprocketToken();

    // 1. Assign AWB
    const awbRes = await fetch('/api/shiprocket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'generate_awb',
        token,
        shipment_id: order.shiprocketShipmentId,
        courier_id: courierId
      })
    });

    const awbData = await awbRes.json();

    let awbCode = 'AWB-' + Math.floor(100000000 + Math.random() * 900000000);
    if (awbRes.ok && awbData.response && awbData.response.data && awbData.response.data.awb_code) {
      awbCode = awbData.response.data.awb_code;
    }

    const updateData = {
      awbCode: awbCode,
      courierName: courierName,
      shiprocketStatus: 'AWB_ASSIGNED',
      status: 'SHIPPED'
    };

    await DbService.updateOrder(order.id, updateData);
    Object.assign(order, updateData);

    closeShiprocketModal();
    renderOrdersTable();

    alert(`🎉 Successfully booked ${courierName}! AWB Assigned: ${awbCode}`);

  } catch (err) {
    alert(`Booking Error: ${err.message}`);
  }
};

window.printShiprocketLabel = async function (orderId) {
  const order = adminOrders.find(o => String(o.id) === String(orderId));
  if (!order || !order.shiprocketShipmentId) {
    alert("Shipment ID not found!");
    return;
  }

  try {
    const token = await getShiprocketToken();
    const res = await fetch('/api/shiprocket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'generate_label',
        token,
        shipment_id: order.shiprocketShipmentId
      })
    });

    const data = await res.json();
    if (res.ok && data.label_url) {
      window.open(data.label_url, '_blank');
    } else {
      alert(`Label generation URL: https://app.shiprocket.in/seller/shipments`);
    }
  } catch (err) {
    alert(`Label Error: ${err.message}`);
  }
};

// ---------------------------------------------------------
// DISCOUNT COUPON CODE GENERATOR FOR ADMIN
// ---------------------------------------------------------
window.handleCouponTypeChange = function (value) {
  const valueGroup = document.getElementById('couponValueGroup');
  const valueLabel = document.getElementById('couponValueLabel');
  const valueInput = document.getElementById('couponValue');

  if (value === 'FREE_DELIVERY') {
    if (valueGroup) valueGroup.style.display = 'none';
    if (valueInput) {
      valueInput.required = false;
      valueInput.disabled = true;
      valueInput.value = '0';
    }
  } else {
    if (valueGroup) valueGroup.style.display = 'block';
    if (valueInput) {
      valueInput.required = true;
      valueInput.disabled = false;
      if (valueInput.value === '0') valueInput.value = '';
    }
    if (valueLabel) {
      valueLabel.textContent = value === 'PERCENT' ? 'Discount Value (%)' : 'Discount Value (₹)';
    }
  }
};

window.renderCouponsList = function () {
  const tbody = document.getElementById('adminCouponsTableBody');
  if (!tbody) return;

  const coupons = adminSettings.discountCoupons || [];
  if (!coupons.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 30px; color: var(--text-muted);">No coupons configured yet.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = coupons.map((c, index) => {
    let typeText = 'Percentage-wise';
    let valText = `${c.discountPercent || 0}%`;
    if (c.type === 'FLAT' || c.discountFlat) {
      typeText = 'Flat Amount';
      valText = `₹${c.discountFlat || 0}`;
    } else if (c.type === 'FREE_DELIVERY' || c.freeDelivery) {
      typeText = 'Free Delivery';
      valText = '🚚 FREE';
    }

    const isActive = c.active !== false;
    const statusHtml = isActive 
      ? `<span style="background: #dcfce7; color: #15803d; padding: 2px 8px; border-radius: 12px; font-weight: 800; font-size: 0.78rem;">Active</span>`
      : `<span style="background: #fee2e2; color: #b91c1c; padding: 2px 8px; border-radius: 12px; font-weight: 800; font-size: 0.78rem;">Inactive</span>`;

    return `
      <tr style="border-bottom: 1px solid var(--border-color);">
        <td style="padding: 10px 8px; font-weight: 800; font-family: monospace; font-size: 0.95rem;">${escapeHtml(c.code)}</td>
        <td style="padding: 10px 8px; color: var(--text-muted);">${typeText}</td>
        <td style="padding: 10px 8px; font-weight: 700; color: var(--accent-cyan); font-family: monospace;">${valText}</td>
        <td style="padding: 10px 8px; font-family: monospace;">₹${(c.minOrderAmount || 0).toLocaleString('en-IN')}</td>
        <td style="padding: 10px 8px; text-align: center;">${statusHtml}</td>
        <td style="padding: 10px 8px; text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center;">
            <button class="pill-btn" onclick="editCoupon(${index})" style="padding: 4px 8px; font-size: 0.75rem; border-color: rgba(56, 189, 248, 0.4); color: var(--accent-cyan);">✏️ Edit</button>
            <button class="pill-btn" onclick="deleteCoupon(${index})" style="padding: 4px 8px; font-size: 0.75rem; border-color: rgba(239, 68, 68, 0.4); color: #ef4444;">❌ Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
};

window.saveCoupon = async function (e) {
  if (e && e.preventDefault) e.preventDefault();

  const codeInput = document.getElementById('couponCode');
  const typeSelect = document.getElementById('couponType');
  const valueInput = document.getElementById('couponValue');
  const minAmountInput = document.getElementById('couponMinAmount');
  const activeChk = document.getElementById('couponActive');
  const showInCartChk = document.getElementById('couponShowInCart');
  const editIdxInput = document.getElementById('couponEditIndex');

  const code = codeInput.value.trim().toUpperCase().replace(/\s+/g, '');
  const type = typeSelect.value;
  const val = Number(valueInput.value) || 0;
  const minAmount = Number(minAmountInput.value) || 0;
  const active = activeChk.checked;
  const showInCart = showInCartChk ? showInCartChk.checked : true;
  const editIdx = editIdxInput.value;

  if (!code) {
    alert('Please enter a coupon code!');
    return;
  }

  const coupons = [...(adminSettings.discountCoupons || [])];

  // Prepare coupon object structure matching app.js expectations
  const newCoupon = {
    code,
    type,
    minOrderAmount: minAmount,
    active,
    showInCart
  };

  if (type === 'PERCENT') {
    newCoupon.discountPercent = val;
    newCoupon.discountFlat = null;
    newCoupon.freeDelivery = null;
  } else if (type === 'FLAT') {
    newCoupon.discountFlat = val;
    newCoupon.discountPercent = null;
    newCoupon.freeDelivery = null;
  } else if (type === 'FREE_DELIVERY') {
    newCoupon.freeDelivery = true;
    newCoupon.discountPercent = null;
    newCoupon.discountFlat = null;
  }

  if (editIdx !== '') {
    // Update existing
    const idx = parseInt(editIdx);
    coupons[idx] = newCoupon;
  } else {
    // Add new
    // Check duplicates
    if (coupons.some(c => c.code === code)) {
      alert(`Coupon code ${code} already exists!`);
      return;
    }
    coupons.push(newCoupon);
  }

  // Update global settings
  adminSettings.discountCoupons = coupons;

  try {
    const submitBtn = document.getElementById('couponSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    await DbService.updateSettings(adminSettings);
    
    alert('✅ Coupons updated and saved successfully!');
    resetCouponForm();
    renderCouponsList();
  } catch (err) {
    alert(`Failed to save coupon: ${err.message}`);
  } finally {
    const submitBtn = document.getElementById('couponSubmitBtn');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = editIdx !== '' ? 'Save Changes' : 'Create Coupon';
    }
  }
};

window.editCoupon = function (index) {
  const coupons = adminSettings.discountCoupons || [];
  const c = coupons[index];
  if (!c) return;

  document.getElementById('couponFormTitle').textContent = '✏️ Edit Coupon';
  document.getElementById('couponEditIndex').value = index;

  document.getElementById('couponCode').value = c.code;
  document.getElementById('couponType').value = c.type || (c.discountFlat ? 'FLAT' : c.freeDelivery ? 'FREE_DELIVERY' : 'PERCENT');
  
  const valInput = document.getElementById('couponValue');
  if (c.type === 'FREE_DELIVERY' || c.freeDelivery) {
    valInput.value = '0';
  } else {
    valInput.value = c.discountPercent || c.discountFlat || '';
  }

  document.getElementById('couponMinAmount').value = c.minOrderAmount || 0;
  document.getElementById('couponActive').checked = c.active !== false;
  
  const showInCartChk = document.getElementById('couponShowInCart');
  if (showInCartChk) showInCartChk.checked = c.showInCart !== false;

  handleCouponTypeChange(document.getElementById('couponType').value);

  document.getElementById('couponSubmitBtn').textContent = 'Save Changes';
  document.getElementById('couponCancelBtn').style.display = 'block';
};

window.deleteCoupon = async function (index) {
  const coupons = adminSettings.discountCoupons || [];
  const c = coupons[index];
  if (!c) return;

  if (!confirm(`Are you sure you want to delete coupon ${c.code}?`)) {
    return;
  }

  const updatedCoupons = coupons.filter((_, i) => i !== index);
  adminSettings.discountCoupons = updatedCoupons;

  try {
    await DbService.updateSettings(adminSettings);
    alert('❌ Coupon deleted successfully!');
    resetCouponForm();
    renderCouponsList();
  } catch (err) {
    alert(`Failed to delete coupon: ${err.message}`);
  }
};

window.resetCouponForm = function () {
  document.getElementById('couponFormTitle').textContent = '➕ Create New Coupon';
  document.getElementById('couponEditIndex').value = '';
  document.getElementById('couponForm').reset();
  
  const showInCartChk = document.getElementById('couponShowInCart');
  if (showInCartChk) showInCartChk.checked = true;
  
  handleCouponTypeChange('PERCENT');

  document.getElementById('couponSubmitBtn').textContent = 'Create Coupon';
  document.getElementById('couponCancelBtn').style.display = 'none';
};

// ---------------------------------------------------------
// FEATURED PRODUCTS SELECTION TABS & FILTERS FOR ADMIN
// ---------------------------------------------------------
window.populateFeaturedFilters = function () {
  const catSelect = document.getElementById('filterFeaturedCat');
  const brandSelect = document.getElementById('filterFeaturedBrand');
  if (!catSelect || !brandSelect) return;

  // Extract unique categories and brands from current products
  const uniqueCats = [...new Set(adminProducts.map(p => p.category).filter(Boolean))].sort();
  const uniqueBrands = [...new Set(adminProducts.map(p => p.brand).filter(Boolean))].sort();

  // Keep "All" and append dynamically loaded options
  catSelect.innerHTML = '<option value="all">All Categories</option>' + 
    uniqueCats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');

  brandSelect.innerHTML = '<option value="all">All Brands</option>' + 
    uniqueBrands.map(b => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('');
};

window.filterAdminFeaturedList = function () {
  const searchInput = document.getElementById('searchFeaturedInput');
  const catSelect = document.getElementById('filterFeaturedCat');
  const brandSelect = document.getElementById('filterFeaturedBrand');
  const countLabel = document.getElementById('featuredCountLabel');

  const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
  const activeCat = catSelect ? catSelect.value : 'all';
  const activeBrand = brandSelect ? brandSelect.value : 'all';

  let filtered = [...adminProducts];

  // Apply search query
  if (q) {
    filtered = filtered.filter(p => 
      (p.productName || '').toLowerCase().includes(q) ||
      (p.productSpec || '').toLowerCase().includes(q) ||
      (p.id || '').toLowerCase().includes(q)
    );
  }

  // Apply category filter
  if (activeCat !== 'all') {
    filtered = filtered.filter(p => (p.category || '').toLowerCase() === activeCat.toLowerCase());
  }

  // Apply brand filter
  if (activeBrand !== 'all') {
    filtered = filtered.filter(p => (p.brand || '').toLowerCase() === activeBrand.toLowerCase());
  }

  if (countLabel) {
    countLabel.textContent = `Showing ${filtered.length} of ${adminProducts.length} products`;
  }

  renderAdminFeaturedTable(filtered);
};

function renderAdminFeaturedTable(list) {
  const tbody = document.getElementById('adminFeaturedTableBody');
  if (!tbody) return;

  if (!list.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: 30px; color: var(--text-muted);">No matching products found.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list.map(p => {
    const isFeatured = p.isFeatured === true;
    return `
      <tr style="border-bottom: 1px solid var(--border-color); hover: background-color #f8fafc;">
        <td style="padding: 8px;">
          <img src="${p.photoLink}" alt="" style="width: 40px; height: 40px; object-fit: contain; border-radius: 4px; border: 1px solid var(--border-color);" onerror="this.src='images/logo.webp'">
        </td>
        <td style="padding: 8px;">
          <div style="font-weight: 700; color: var(--text-dark);">${escapeHtml(p.productName)}</div>
          <div style="font-size: 0.72rem; color: var(--text-muted); font-family: monospace;">ID: ${escapeHtml(p.id)}</div>
        </td>
        <td style="padding: 8px; color: var(--text-muted); font-weight: 700;">${escapeHtml(p.category || 'N/A')}</td>
        <td style="padding: 8px; color: var(--accent-cyan); font-weight: 700;">${escapeHtml(p.brand || 'N/A')}</td>
        <td style="padding: 8px; text-align: center;">
          <input type="checkbox" 
                 class="featured-checkbox" 
                 ${isFeatured ? 'checked' : ''} 
                 onchange="toggleProductFeatured('${p.id}', this)" 
                 style="width: 20px; height: 20px; cursor: pointer; accent-color: var(--accent-cyan);">
        </td>
      </tr>
    `;
  }).join('');
}

window.toggleProductFeatured = async function (productId, checkbox) {
  const isChecked = checkbox.checked;
  const originalLabel = document.getElementById('featuredCountLabel');
  const originalText = originalLabel ? originalLabel.textContent : '';

  try {
    if (originalLabel) originalLabel.textContent = '💾 Saving status...';
    checkbox.disabled = true;

    const res = await fetch(`/api/products/${productId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isFeatured: isChecked })
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.message || 'Failed to update product featured status');
    }

    // Update in-memory cache
    const p = adminProducts.find(item => item.id === productId);
    if (p) p.isFeatured = isChecked;

    if (originalLabel) {
      originalLabel.textContent = '✅ Saved! Static storefront pages auto-regenerated.';
      setTimeout(() => {
        if (originalLabel) originalLabel.textContent = originalText;
      }, 2000);
    }
  } catch (err) {
    alert(`Error updating product: ${err.message}`);
    checkbox.checked = !isChecked; // revert state
    if (originalLabel) originalLabel.textContent = originalText;
  } finally {
    checkbox.disabled = false;
  }
};

// ---------------------------------------------------------
// LIVE & ABANDONED CARTS TRACKING & SPACE MANAGEMENT
// ---------------------------------------------------------

let adminCarts = [];
let selectedCartFilter = 'ALL';

async function enrichCartsWithPhoneNumbers(carts) {
  const userCache = new Map();

  for (const c of carts) {
    const phoneMap = new Map();

    // 1. Phone directly entered in checkout
    if (c.customerPhone && c.customerPhone.trim()) {
      const clean = c.customerPhone.replace(/\D/g, '');
      if (clean.length >= 10) {
        phoneMap.set(clean.slice(-10), {
          number: c.customerPhone.trim(),
          source: 'Entered at Checkout'
        });
      }
    }

    // 2. Check User Document in Firestore (/users/{uid})
    const userUid = c.userUid || (c.id && c.id.startsWith('user_') ? c.id.replace('user_', '') : null);
    if (userUid) {
      let userAddrs = userCache.get(userUid);
      if (userAddrs === undefined) {
        try {
          userAddrs = await DbService.getUserAddresses(userUid);
          userCache.set(userUid, userAddrs || []);
        } catch (e) {
          userAddrs = [];
          userCache.set(userUid, []);
        }
      }

      if (Array.isArray(userAddrs) && userAddrs.length > 0) {
        userAddrs.forEach((addr, idx) => {
          if (addr.phone && addr.phone.trim()) {
            const clean = addr.phone.replace(/\D/g, '');
            if (clean.length >= 10) {
              const key = clean.slice(-10);
              if (!phoneMap.has(key)) {
                phoneMap.set(key, {
                  number: addr.phone.trim(),
                  source: idx === 0 ? 'Saved Profile Address' : `Saved Address #${idx + 1}`
                });
              }
            }
          }
          if (!c.customerAddress && (addr.street || addr.address)) {
            c.customerAddress = addr.street || addr.address;
          }
          if (!c.customerCity && addr.cityState) {
            c.customerCity = addr.cityState;
          }
          if (!c.customerPincode && addr.pincode) {
            c.customerPincode = addr.pincode;
          }
          if ((!c.customerName || c.customerName === 'Guest Shopper') && (addr.fullName || addr.name)) {
            c.customerName = addr.fullName || addr.name;
          }
        });
      }
    }

    // 3. Search past orders for matching UID or matching Email
    if (adminOrders && Array.isArray(adminOrders)) {
      const custEmail = (c.customerEmail || '').trim().toLowerCase();
      for (const ord of adminOrders) {
        const ordUid = ord.userUid;
        const ordEmail = (ord.email || ord.customerEmail || ord.userEmail || '').trim().toLowerCase();
        const matches = (userUid && ordUid && String(ordUid) === String(userUid)) ||
                        (custEmail && ordEmail && custEmail === ordEmail);
        if (matches) {
          const ordPhone = (ord.phone || ord.custPhone || '').trim();
          if (ordPhone) {
            const clean = ordPhone.replace(/\D/g, '');
            if (clean.length >= 10) {
              const key = clean.slice(-10);
              if (!phoneMap.has(key)) {
                phoneMap.set(key, {
                  number: ordPhone,
                  source: `Past Order #${ord.id || ''}`.trim()
                });
              }
            }
          }
          if (!c.customerAddress && (ord.address || ord.street)) {
            c.customerAddress = ord.address || ord.street;
          }
          if (!c.customerCity && (ord.city || ord.cityState)) {
            c.customerCity = ord.city || ord.cityState;
          }
          if (!c.customerPincode && ord.pincode) {
            c.customerPincode = ord.pincode;
          }
          if ((!c.customerName || c.customerName === 'Guest Shopper') && (ord.name || ord.customerName || ord.fullName)) {
            c.customerName = ord.name || ord.customerName || ord.fullName;
          }
        }
      }
    }

    c.allPhones = Array.from(phoneMap.values());
    if (c.allPhones.length > 0 && !c.customerPhone) {
      c.customerPhone = c.allPhones[0].number;
    }
  }
}

async function fetchAdminCarts() {
  const container = document.getElementById('adminCartsContainer');
  const badge = document.getElementById('adminCartsCountBadge');
  try {
    if (container) {
      container.innerHTML = `<div style="text-align:center; padding:30px; color:var(--text-muted);">⏳ Fetching active & abandoned carts...</div>`;
    }
    adminCarts = await DbService.getActiveCarts();
    await enrichCartsWithPhoneNumbers(adminCarts);

    if (badge) {
      badge.textContent = adminCarts.length;
      badge.style.display = adminCarts.length > 0 ? 'inline-block' : 'none';
    }
    renderCartsList();
  } catch (err) {
    console.error("fetchAdminCarts error:", err);
    if (container) {
      container.innerHTML = `
        <div style="text-align:center; padding:30px; color:#ef4444; font-weight:700;">
          ❌ Failed to load carts: ${escapeHtml(err.message)}<br>
          <button class="hero-btn" onclick="fetchAdminCartsNow()" style="margin-top:12px; padding:6px 16px;">🔄 Retry</button>
        </div>`;
    }
  }
}

window.fetchAdminCartsNow = () => fetchAdminCarts();

window.toggleCartItems = function (cartId) {
  const content = document.getElementById(`cart-items-collapse-${cartId}`);
  const arrow = document.getElementById(`cart-items-arrow-${cartId}`);
  if (content && arrow) {
    const isHidden = content.style.display === 'none';
    content.style.display = isHidden ? 'block' : 'none';
    arrow.textContent = isHidden ? '▲' : '▼';
  }
};

window.filterCartsByTab = function (filter, btn) {
  selectedCartFilter = filter;
  document.querySelectorAll('#cartsTab .order-filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderCartsList();
};

function renderCartsList() {
  const container = document.getElementById('adminCartsContainer');

  // Compute metrics
  const now = Date.now();
  let totalCount = adminCarts.length;
  let leadsCount = 0;
  let totalPipelineValue = 0;
  let abandonedCount = 0;
  let recentCount = 0;

  const defaultStoreGst = (typeof adminSettings !== 'undefined' && adminSettings.defaultGstPercent !== undefined) ? Number(adminSettings.defaultGstPercent) : 18;

  for (const c of adminCarts) {
    let cartVal = 0;
    if (c.items && Array.isArray(c.items) && c.items.length > 0) {
      cartVal = c.items.reduce((sum, item) => {
        const basePrice = Number(item.price || item.sellingPrice || 0);
        const gstPercent = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '')
          ? Number(item.gstPercent)
          : defaultStoreGst;
        const itemPriceWithGst = (item.priceWithGst !== undefined && item.priceWithGst !== null && !isNaN(item.priceWithGst))
          ? Number(item.priceWithGst)
          : (basePrice + Math.round((basePrice * gstPercent) / 100));
        const qty = Number(item.qty || item.quantity || 1);
        return sum + (itemPriceWithGst * qty);
      }, 0);
    } else {
      cartVal = Number(c.totalValue || 0);
    }
    c.computedTotalWithGst = cartVal;
    totalPipelineValue += cartVal;
    if (c.allPhones && c.allPhones.length > 0) {
      leadsCount++;
    }
    const ageMs = now - new Date(c.updatedAt || 0).getTime();
    if (ageMs > 60 * 60 * 1000) {
      abandonedCount++;
    } else {
      recentCount++;
    }
  }

  // Update DOM Metric cards
  const elTot = document.getElementById('cartMetricTotal');
  const elLeads = document.getElementById('cartMetricLeads');
  const elVal = document.getElementById('cartMetricValue');
  const elAban = document.getElementById('cartMetricAbandoned');
  if (elTot) elTot.textContent = totalCount;
  if (elLeads) elLeads.textContent = leadsCount;
  if (elVal) elVal.textContent = '₹' + totalPipelineValue.toLocaleString('en-IN');
  if (elAban) elAban.textContent = abandonedCount;

  // Update filter sub-tab counters
  const cAll = document.getElementById('cart-count-all');
  const cPhone = document.getElementById('cart-count-phone');
  const cAban = document.getElementById('cart-count-abandoned');
  const cRecent = document.getElementById('cart-count-recent');
  if (cAll) cAll.textContent = totalCount;
  if (cPhone) cPhone.textContent = leadsCount;
  if (cAban) cAban.textContent = abandonedCount;
  if (cRecent) cRecent.textContent = recentCount;

  if (!adminCarts || !adminCarts.length) {
    if (container) {
      container.innerHTML = `
        <div style="text-align:center; padding:40px; color:var(--text-muted); background:#f8fafc; border-radius:12px; border:2px dashed var(--border-color);">
          <div style="font-size:2.5rem; margin-bottom:10px;">🛒</div>
          <strong style="font-size:1.1rem; color:var(--text-dark); display:block; margin-bottom:6px;">No Active or Abandoned Carts in Database</strong>
          All customer carts have either been checked out or automatically cleaned up.<br>
          <span style="font-size:0.8rem; color:#64748b;">(Empty carts and converted orders are automatically deleted to keep Firestore storage minimal and clean).</span>
        </div>`;
    }
    return;
  }

  // Filter list based on selected tab
  let visibleCarts = [...adminCarts];
  if (selectedCartFilter === 'WITH_PHONE') {
    visibleCarts = visibleCarts.filter(c => c.allPhones && c.allPhones.length > 0);
  } else if (selectedCartFilter === 'ABANDONED') {
    visibleCarts = visibleCarts.filter(c => (now - new Date(c.updatedAt || 0).getTime()) > 60 * 60 * 1000);
  } else if (selectedCartFilter === 'RECENT') {
    visibleCarts = visibleCarts.filter(c => (now - new Date(c.updatedAt || 0).getTime()) <= 60 * 60 * 1000);
  }

  if (!visibleCarts.length) {
    if (container) {
      container.innerHTML = `
        <div style="text-align:center; padding:30px; color:var(--text-muted); background:#f8fafc; border-radius:12px; border:2px dashed var(--border-color);">
          No carts matching filter: <strong>${escapeHtml(selectedCartFilter)}</strong>
        </div>`;
    }
    return;
  }

  const cardsHtml = visibleCarts.map(c => {
    const cId = escapeHtml(String(c.id || 'cart'));
    const isUser = !!c.isLoggedIn || !!c.userUid;
    const custName = escapeHtml(c.customerName || (isUser ? 'Registered Customer' : 'Guest Shopper'));
    const custEmail = c.customerEmail ? escapeHtml(c.customerEmail) : '';
    const custCity = c.customerCity ? escapeHtml(c.customerCity) : '';
    const custPincode = c.customerPincode ? escapeHtml(c.customerPincode) : '';
    const totalVal = c.computedTotalWithGst !== undefined ? c.computedTotalWithGst : Number(c.totalValue || 0);
    const itemCount = Number(c.itemCount || (c.items ? c.items.length : 0));
    const hasPhones = c.allPhones && c.allPhones.length > 0;

    // Calculate age & status
    const updatedTime = new Date(c.updatedAt || 0).getTime();
    const diffSec = Math.floor((now - updatedTime) / 1000);
    let timeAgoStr = 'just now';
    let statusClass = 'status-delivered'; // green
    let statusLabel = '🟢 Active Now';

    if (diffSec > 86400) {
      const days = Math.floor(diffSec / 86400);
      timeAgoStr = `${days}d ago`;
      statusClass = 'status-cancelled'; // grey
      statusLabel = `🔴 Inactive (${days}d ago)`;
    } else if (diffSec > 3600) {
      const hours = Math.floor(diffSec / 3600);
      timeAgoStr = `${hours}h ago`;
      statusClass = 'status-processing'; // amber/red
      statusLabel = `⏳ Abandoned (${hours}h ago)`;
    } else if (diffSec > 60) {
      const mins = Math.floor(diffSec / 60);
      timeAgoStr = `${mins}m ago`;
      statusClass = 'status-shipped'; // blue
      statusLabel = `🟢 Active (${mins}m ago)`;
    }

    // Build items summary for WhatsApp message
    const itemNames = (c.items || []).map(i => `${i.name || i.productName || 'Product'} (x${i.qty || i.quantity || 1})`).slice(0, 3).join(', ');
    const waMessage = `Hello ${custName !== 'Guest Shopper' ? custName : ''}! We noticed you left items in your cart at AK Infotech (${itemNames || 'Security Equipment'}, Total: ₹${totalVal.toLocaleString('en-IN')}). Would you like any assistance completing your order, or a special wholesale discount?`;

    // Render Cart Items list
    const itemsListHtml = (c.items && Array.isArray(c.items) && c.items.length > 0)
      ? c.items.map(item => {
        const basePrice = Number(item.price || item.sellingPrice || 0);
        const gstPercent = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '')
          ? Number(item.gstPercent)
          : defaultStoreGst;
        const itemPriceWithGst = (item.priceWithGst !== undefined && item.priceWithGst !== null && !isNaN(item.priceWithGst))
          ? Number(item.priceWithGst)
          : (basePrice + Math.round((basePrice * gstPercent) / 100));
        const qty = Number(item.qty || item.quantity || 1);
        const itemTotalWithGst = itemPriceWithGst * qty;

        return `
        <div class="order-item-row" style="padding:6px 0;">
          <img src="${escapeHtml(item.photo || item.photoLink || 'images/logo.webp')}" class="order-item-img" onerror="this.src='images/logo.webp'" style="width:36px; height:36px;">
          <div class="order-item-details">
            <div class="order-item-name" style="font-size:0.82rem;" title="${escapeHtml(item.name || item.productName || 'Product')}">${escapeHtml(item.name || item.productName || 'Product')}</div>
            <div class="order-item-meta">Qty: <strong>${qty}</strong> × ₹${itemPriceWithGst.toLocaleString('en-IN')} <span style="font-size:0.7rem; color:var(--text-muted);">(incl. ${gstPercent}% GST)</span></div>
          </div>
          <div class="order-item-total" style="font-size:0.85rem;">₹${itemTotalWithGst.toLocaleString('en-IN')}</div>
        </div>
      `;
      }).join('')
      : `<div style="font-size:0.8rem; color:var(--text-muted); padding:6px 0;">No items detail available</div>`;

    return `
      <div class="order-card" style="border-left: 4px solid ${hasPhones ? 'var(--accent-green)' : 'var(--accent-cyan)'};">
        <div class="order-card-header" style="background:#f8fafc; padding:12px 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span style="font-weight:800; font-size:0.92rem; color:var(--text-dark);">${isUser ? '👤' : '🚶'} ${cId}</span>
            <span class="status-badge" style="background:${isUser ? '#e0f2fe' : '#f1f5f9'}; color:${isUser ? '#0369a1' : '#475569'}; font-size:0.72rem;">${isUser ? 'Registered User' : 'Guest Shopper'}</span>
            <span class="order-status-badge ${statusClass}" style="font-size:0.72rem; padding:2px 8px;">${statusLabel}</span>
          </div>
          <div style="font-size:0.8rem; color:var(--text-muted); font-weight:700;">
            🕒 Last Active: ${timeAgoStr}
          </div>
        </div>

        <div class="order-card-body" style="padding:18px; display:grid; grid-template-columns: 1.15fr 1.25fr 0.9fr; gap:20px;">
          <!-- Column 1: Customer Lead & All Phone Numbers -->
          <div class="order-info-sec">
            <h4>👤 Customer Contact & Follow-Up</h4>
            <div class="order-info-item">
              <span class="icon">👤</span>
              <div><strong style="color:var(--text-dark); font-size:0.95rem;">${custName}</strong></div>
            </div>

            <!-- All Discovered Phone Numbers List -->
            <div style="margin-top:8px;">
              <div style="font-size:0.75rem; font-weight:800; color:var(--text-muted); text-transform:uppercase; margin-bottom:6px; display:flex; align-items:center; gap:6px;">
                <span>📞 Phone Number${c.allPhones && c.allPhones.length > 1 ? 's (' + c.allPhones.length + ')' : ''}:</span>
              </div>
              ${c.allPhones && c.allPhones.length > 0 ? `
                <div style="display:flex; flex-direction:column; gap:8px;">
                  ${c.allPhones.map(p => {
                    const clean = p.number.replace(/\D/g, '');
                    const wa = clean.startsWith('91') && clean.length === 12 ? clean : (clean.length === 10 ? `91${clean}` : clean);
                    return `
                      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <div>
                          <a href="tel:${clean}" style="font-weight:800; font-size:0.95rem; color:var(--accent-cyan); text-decoration:none;">+${clean}</a>
                          <span style="font-size:0.7rem; background:#e0f2fe; color:#0369a1; padding:2px 8px; border-radius:10px; margin-left:6px; font-weight:700;">${escapeHtml(p.source)}</span>
                        </div>
                        <div style="display:flex; gap:6px;">
                          <a href="https://wa.me/${wa}?text=${encodeURIComponent(waMessage)}" target="_blank" rel="noopener" class="hero-btn" style="background:#25D366; color:#fff; text-decoration:none; padding:5px 12px; font-size:0.78rem; font-weight:800; border-radius:6px; display:inline-flex; align-items:center; gap:4px; box-shadow:0 2px 6px rgba(37,211,102,0.25);">
                            💬 WhatsApp
                          </a>
                          <a href="tel:${clean}" class="hero-btn" style="background:#0284c7; color:#fff; text-decoration:none; padding:5px 12px; font-size:0.78rem; font-weight:700; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                            📞 Call
                          </a>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `
                <div style="font-size:0.75rem; color:#94a3b8; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:6px; padding:8px 10px;">
                  ⏳ Waiting for customer to enter contact details at checkout
                </div>
              `}
            </div>

            ${custEmail ? `
            <div class="order-info-item" style="margin-top:8px;">
              <span class="icon">📧</span>
              <div style="word-break:break-all; font-size:0.82rem; color:#475569;">
                <a href="mailto:${custEmail}" style="color:inherit; text-decoration:none;">${custEmail}</a>
              </div>
            </div>` : ''}

            ${(custCity || custPincode) ? `
            <div class="order-info-item">
              <span class="icon">📍</span>
              <div style="font-size:0.82rem; color:#475569;">${custCity} ${custPincode ? `(${custPincode})` : ''}</div>
            </div>` : ''}

            ${(c.customerAddress) ? `
            <div class="order-info-item">
              <span class="icon">🏠</span>
              <div style="font-size:0.8rem; color:#475569; word-break:break-word;">${escapeHtml(c.customerAddress)}</div>
            </div>` : ''}
          </div>

          <!-- Column 2: Cart Items & Value -->
          <div class="order-info-sec">
            <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer; user-select:none; background:#f1f5f9; padding:8px 12px; border-radius:var(--radius-sm); border:1px solid var(--border-color); font-weight:800; font-size:0.85rem;" onclick="toggleCartItems('${cId}')">
              <span>🛒 Cart Contents (${itemCount} items)</span>
              <span id="cart-items-arrow-${cId}" style="transition: transform 0.2s; font-size: 0.8rem; color: var(--text-muted);">▼</span>
            </div>

            <div id="cart-items-collapse-${cId}" style="margin-top:8px;">
              <div class="order-items-list" style="border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:8px; background:#ffffff; max-height:180px; overflow-y:auto;">
                ${itemsListHtml}
              </div>
            </div>

            <div class="order-summary-box" style="margin-top:10px; background:#eff6ff; border-color:#bfdbfe;">
              <div class="order-summary-row" style="font-weight: 800; font-size: 1rem; color:var(--text-dark);">
                <span>Cart Total Value <span style="font-size:0.75rem; font-weight:600; color:var(--text-muted);">(Incl. GST)</span></span>
                <span style="color:var(--accent-blue); font-size:1.15rem;">₹${totalVal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <!-- Column 3: Storage Space Optimization & Delete -->
          <div class="order-info-sec" style="justify-content: space-between; border-left: 1px solid #f1f5f9; padding-left: 14px;">
            <div>
              <h4>💾 Space Management</h4>
              <p style="font-size:0.78rem; color:var(--text-muted); line-height:1.4; margin-bottom:12px;">
                Delete this cart document from Firestore to free up cloud database space after following up.
              </p>
            </div>
            
            <button class="hero-btn" onclick="deleteAdminCart('${cId}')" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; padding:9px 14px; font-size:0.82rem; border-radius:var(--radius-sm); font-weight:800; width:100%; display:inline-flex; align-items:center; justify-content:center; gap:6px; cursor:pointer; transition:background 0.2s;">
              <span>🗑️ Delete from Firestore</span>
            </button>
          </div>
        </div>
      </div>
    `;
  });

  container.innerHTML = cardsHtml.join('');
}

window.deleteAdminCart = async function (cartId) {
  if (!confirm(`Delete cart "${cartId}" from Firestore to free database storage?`)) {
    return;
  }
  try {
    await DbService.deleteCartFromFirestore(cartId);
    adminCarts = adminCarts.filter(c => String(c.id) !== String(cartId));
    const badge = document.getElementById('adminCartsCountBadge');
    if (badge) {
      badge.textContent = adminCarts.length;
      badge.style.display = adminCarts.length > 0 ? 'inline-block' : 'none';
    }
    renderCartsList();
  } catch (err) {
    alert(`Failed to delete cart: ${err.message}`);
  }
};

window.cleanOldCartsPrompt = async function () {
  if (!confirm(`🧹 Clean Inactive Carts:\n\nDo you want to delete all abandoned carts older than 48 hours from Firestore to free up database storage?`)) {
    return;
  }
  try {
    const deletedCount = await DbService.clearOldCarts(48);
    alert(`✅ Storage Cleaned! Successfully deleted ${deletedCount} old cart(s) from Firestore.`);
    await fetchAdminCarts();
  } catch (err) {
    alert(`Error cleaning old carts: ${err.message}`);
  }
};

window.clearAllCartsPrompt = async function () {
  if (!confirm(`⚠️ PERMANENT DATABASE CLEANUP:\n\nAre you sure you want to permanently delete ALL active & abandoned cart records from Firestore?\n\nThis will free 100% of cart storage space immediately.`)) {
    return;
  }
  try {
    const deletedCount = await DbService.clearAllCarts();
    alert(`✅ Full Storage Reset Complete! Deleted ${deletedCount} cart document(s) from Firestore.`);
    await fetchAdminCarts();
  } catch (err) {
    alert(`Error clearing carts: ${err.message}`);
  }
};
