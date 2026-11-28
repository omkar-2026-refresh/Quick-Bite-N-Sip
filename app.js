const PUBLIC_MENU_API_URL = "https://script.google.com/macros/s/AKfycbyT5tFW23Ck2fF5It-9Uat5RGAj3ISiLiz59iugtyLq3Q6jhwH_wVgkn2gmWQIGv4BxZw/exec";
const CAFE_WHATSAPP_NUMBER = "919921554194";

let allItems = [];
let currency = "₹";
let selectedCategory = "All";
let vegOnly = false;
let searchQuery = "";
let cart = JSON.parse(localStorage.getItem("qbs_cart") || "{}");

function saveCart() {
  localStorage.setItem("qbs_cart", JSON.stringify(cart));
}

async function initCafeSite() {
  updateCartBar();
  try {
    const res = await fetch(PUBLIC_MENU_API_URL);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Unable to fetch menu");

    const s = data.settings || {};
    currency = s.currencySymbol || "₹";

    if (s.cafeName) {
      const navName = document.getElementById("navCafeName");
      const heroTitle = document.getElementById("heroTitle");
      if (navName) navName.textContent = s.cafeName;
      if (heroTitle) heroTitle.textContent = s.cafeName;
    }
    if (s.tagline) {
      const heroTagline = document.getElementById("heroTagline");
      if (heroTagline) heroTagline.textContent = s.tagline;
    }
    if (s.address) {
      const contactAddress = document.getElementById("contactAddress");
      if (contactAddress) contactAddress.textContent = s.address;
    }
    if (s.footerNote) {
      const footerNote = document.getElementById("footerNote");
      if (footerNote) footerNote.textContent = s.footerNote;
    }
    if (s.logoUrl) {
      const imgHtml = `<img src="${s.logoUrl}" alt="Cafe Logo" />`;
      const navLogo = document.getElementById("navLogo");
      const heroLogo = document.getElementById("heroLogo");
      if (navLogo) navLogo.innerHTML = imgHtml;
      if (heroLogo) heroLogo.innerHTML = imgHtml;
    }

    allItems = Array.isArray(data.items) ? data.items : [];
    if (document.getElementById("homePopularGrid")) renderHomePopular();
    if (document.getElementById("categoryTabs")) renderCategories();
    if (document.getElementById("menuContainer")) renderMenu();
  } catch (err) {
    const errMsg = `<div class="state-box" style="grid-column: 1/-1;">Unable to load live menu right now. Please refresh or order via WhatsApp.</div>`;
    const menuEl = document.getElementById("menuContainer");
    const popEl = document.getElementById("homePopularGrid");
    if (menuEl) menuEl.innerHTML = errMsg;
    if (popEl) popEl.innerHTML = errMsg;
  }
}

function renderHomePopular() {
  const grid = document.getElementById("homePopularGrid");
  if (!grid) return;
  const popular = allItems.filter(i => i.isAvailable).slice(0, 4);
  if (popular.length === 0) {
    grid.innerHTML = `<div class="state-box" style="grid-column: 1/-1;">Explore our full menu on the Menu page!</div>`;
    return;
  }
  grid.innerHTML = popular.map(item => buildItemCardHtml(item)).join("");
}

function renderCategories() {
  const tabsEl = document.getElementById("categoryTabs");
  if (!tabsEl) return;
  const cats = ["All", ...new Set(allItems.map(i => i.category || "General"))];
  tabsEl.innerHTML = cats.map(cat => `
    <button class="cat-pill ${cat === selectedCategory ? 'active' : ''}" onclick="selectCategory('${escapeAttr(cat)}')">
      ${escapeHtml(cat)}
    </button>
  `).join("");
}

function selectCategory(cat) {
  selectedCategory = cat;
  renderCategories();
  renderMenu();
}

function renderMenu() {
  const container = document.getElementById("menuContainer");
  if (!container) return;

  const filtered = allItems.filter(item => {
    if (vegOnly && !item.isVeg) return false;
    if (selectedCategory !== "All" && item.category !== selectedCategory) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = item.name.toLowerCase().includes(q);
      const matchDesc = (item.description || "").toLowerCase().includes(q);
      const matchCat = (item.category || "").toLowerCase().includes(q);
      if (!matchName && !matchDesc && !matchCat) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="state-box">No items match your search or filter.</div>`;
    return;
  }

  const grouped = {};
  filtered.forEach(item => {
    const c = item.category || "General";
    if (!grouped[c]) grouped[c] = [];
    grouped[c].push(item);
  });

  container.innerHTML = Object.keys(grouped).map(cat => {
    const list = grouped[cat];
    return `
      <div>
        <div class="cat-heading">
          <span>${escapeHtml(cat)}</span>
          <span class="cat-count">${list.length} items</span>
        </div>
        <div class="menu-grid">
          ${list.map(item => buildItemCardHtml(item)).join("")}
        </div>
      </div>
    `;
  }).join("");
}

function buildItemCardHtml(item) {
  const id = String(item.id);
  const qty = cart[id] ? cart[id].qty : 0;
  let actionHtml = "";

  if (!item.isAvailable) {
    actionHtml = `<span class="sold-out-tag">Sold Out</span>`;
  } else if (qty > 0) {
    actionHtml = `
      <div class="qty-control">
        <button class="qty-btn" onclick="updateQty('${escapeAttr(id)}', -1)">−</button>
        <span style="font-weight: 700; min-width: 16px; text-align: center;">${qty}</span>
        <button class="qty-btn" onclick="updateQty('${escapeAttr(id)}', 1)">+</button>
      </div>
    `;
  } else {
    actionHtml = `<button class="add-btn" onclick="updateQty('${escapeAttr(id)}', 1)">+ Add</button>`;
  }

  return `
    <article class="menu-card ${item.isAvailable ? '' : 'unavailable'}">
      <div>
        <div class="card-top">
          <span class="diet-badge ${item.isVeg ? '' : 'nonveg'}" title="${item.isVeg ? 'Veg' : 'Non-Veg'}"></span>
          <div class="item-name">${escapeHtml(item.name)}</div>
        </div>
        ${item.description ? `<p class="item-desc">${escapeHtml(item.description)}</p>` : ''}
      </div>
      <div class="card-bottom">
        <span class="price">${currency}${Number(item.price).toFixed(2)}</span>
        ${actionHtml}
      </div>
    </article>
  `;
}

function updateQty(itemId, delta) {
  const item = allItems.find(i => String(i.id) === String(itemId));
  if (!item) return;

  const current = cart[itemId] ? cart[itemId].qty : 0;
  const next = current + delta;
  if (next <= 0) {
    delete cart[itemId];
  } else {
    cart[itemId] = { item, qty: next };
  }

  saveCart();
  if (document.getElementById("homePopularGrid")) renderHomePopular();
  if (document.getElementById("menuContainer")) renderMenu();
  updateCartBar();
}

function updateCartBar() {
  const bar = document.getElementById("floatingCart");
  const summary = document.getElementById("cartSummaryText");
  if (!bar || !summary) return;

  const entries = Object.values(cart);
  if (entries.length === 0) {
    bar.classList.remove("visible");
    return;
  }

  let totalItems = 0;
  let totalPrice = 0;
  entries.forEach(e => {
    totalItems += e.qty;
    totalPrice += e.qty * Number(e.item.price || 0);
  });

  summary.innerHTML = `${totalItems} Item${totalItems > 1 ? 's' : ''} • ${currency}${totalPrice.toFixed(2)} <span>Ready to send on WhatsApp</span>`;
  bar.classList.add("visible");
}

function sendWhatsAppOrder() {
  const entries = Object.values(cart);
  if (entries.length === 0) return;

  let lines = ["Hello *Quick Bite N Sip*! ☕", "I would like to order:", ""];
  let total = 0;
  entries.forEach((e, idx) => {
    const sub = e.qty * Number(e.item.price || 0);
    total += sub;
    lines.push(`${idx + 1}. ${e.item.name} x ${e.qty} = ${currency}${sub.toFixed(2)}`);
  });
  lines.push("", `*Estimated Total: ${currency}${total.toFixed(2)}*`);

  const msg = encodeURIComponent(lines.join("\n"));
  window.open(`https://wa.me/${CAFE_WHATSAPP_NUMBER}?text=${msg}`, "_blank", "noopener");
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

function escapeAttr(str) {
  return String(str || "").replace(/'/g, "\'");
}

const searchEl = document.getElementById("searchInput");
if (searchEl) {
  searchEl.addEventListener("input", e => {
    searchQuery = e.target.value.trim();
    renderMenu();
  });
}

const vegBtnEl = document.getElementById("vegBtn");
if (vegBtnEl) {
  vegBtnEl.addEventListener("click", () => {
    vegOnly = !vegOnly;
    vegBtnEl.classList.toggle("active", vegOnly);
    renderMenu();
  });
}

initCafeSite();
