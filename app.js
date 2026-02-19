// ═══════════════════════════════════════════════════════════════════════════
// INVENTORY MANAGEMENT SYSTEM - Vanilla JavaScript
// ═══════════════════════════════════════════════════════════════════════════

// ─── Constants ───────────────────────────────────────────────────────────────
const LOW_STOCK_THRESHOLD = 5;
const PAYMENT_TYPES = [
  { id: "cash",   icon: "💵", label: "Cash"   },
  { id: "card",   icon: "💳", label: "Card"   },
  { id: "credit", icon: "🏦", label: "Credit" },
];

// ─── State Management ────────────────────────────────────────────────────────
let state = {
  currentPage: 'dashboard',
  products: [],
  sales: [],
  expandedSales: {},
  inventorySearch: '',          // ← persisted search term
  dateFilter: 'today',
  customDateStart: new Date().toISOString().slice(0, 10),
  customDateEnd:   new Date().toISOString().slice(0, 10),
};

// ─── Utility Functions ────────────────────────────────────────────────────────
function uid() { return Math.random().toString(36).substr(2, 9); }

function fmt(num) {
  return `SAR ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(iso) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ─── LocalStorage ─────────────────────────────────────────────────────────────
const LS = {
  get(key, defaultValue) {
    try { const item = localStorage.getItem(key); return item ? JSON.parse(item) : defaultValue; }
    catch { return defaultValue; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch(e) { console.error('LocalStorage error:', e); }
  },
};

// ─── Toast System ─────────────────────────────────────────────────────────────
function showToast(message, type = 'success') {
  const toastArea = document.getElementById('toast-area');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = `${type === 'success' ? '✓' : '✕'} ${message}`;
  toastArea.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 200);
  }, 3000);
}

// ─── Modal System ─────────────────────────────────────────────────────────────
function showModal(content) {
  document.getElementById('modal-container').innerHTML = `
    <div class="overlay" onclick="if(event.target===this) closeModal()">
      <div class="modal">${content}</div>
    </div>`;
}

function closeModal() {
  document.getElementById('modal-container').innerHTML = '';
}

// ─── Navigation ───────────────────────────────────────────────────────────────
function navigateTo(page) {
  state.currentPage = page;

  document.querySelectorAll('.nav-btn').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.page === page));
  document.querySelectorAll('.bottom-nav-btn').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.page === page));

  const indicator = document.getElementById('mobile-page-indicator');
  if (indicator) {
    const names = { dashboard: 'Dashboard', inventory: 'Inventory', sales: 'Sales' };
    indicator.textContent = names[page] || '';
  }

  document.querySelectorAll('.page').forEach(p => (p.style.display = 'none'));
  document.getElementById(`${page}-page`).style.display = 'block';

  renderCurrentPage();
}

// ─── Data Operations ──────────────────────────────────────────────────────────
function loadData() {
  state.products = LS.get('inv_products', []);
  state.sales    = LS.get('inv_sales',    []);
  updateSidebarProductCount();
}

function saveData() {
  LS.set('inv_products', state.products);
  LS.set('inv_sales',    state.sales);
  updateSidebarProductCount();
}

function updateSidebarProductCount() {
  const el = document.getElementById('sidebar-product-count');
  if (el) el.textContent = `${state.products.length} Product${state.products.length !== 1 ? 's' : ''}`;
}

// ─── Product Operations ───────────────────────────────────────────────────────
function addProduct(data) {
  state.products.push({ id: uid(), ...data });
  saveData();
  closeModal();
  showToast('Product added successfully');
  renderInventoryTable();   // only re-render the table portion
}

function editProduct(id, data) {
  const index = state.products.findIndex(p => p.id === id);
  if (index !== -1) {
    state.products[index] = { id, ...data };
    saveData();
    closeModal();
    showToast('Product updated');
    renderInventoryTable();
  }
}

function deleteProduct(id) {
  state.products = state.products.filter(p => p.id !== id);
  saveData();
  closeModal();
  showToast('Product deleted');
  renderInventoryTable();
}

// ─── Sale Operations ──────────────────────────────────────────────────────────
function recordSale(data) {
  const sale = { id: uid(), ...data, timestamp: new Date().toISOString() };
  state.sales.push(sale);

  data.items.forEach(item => {
    const product = state.products.find(p => p.id === item.productId);
    if (product) product.quantity -= item.quantity;
  });

  saveData();
  closeModal();
  const names = data.items.map(it => it.productName).join(', ');
  showToast(`Sale recorded — ${data.items.length} item${data.items.length > 1 ? 's' : ''}: ${names}`);
  renderCurrentPage();
}

// ─── Form Builders ────────────────────────────────────────────────────────────
function productFormHTML(product = null) {
  const isEdit = product !== null;
  return `
    <div class="modal-title">${isEdit ? '✎ Edit Product' : '➕ Add New Product'}</div>
    <form id="product-form" onsubmit="return handleProductSubmit(event, ${isEdit ? `'${product.id}'` : 'null'})">
      <div class="form-grid">
        <div class="field">
          <label>Product Name <span class="req">*</span></label>
          <input type="text" name="name" value="${product?.name || ''}" placeholder="e.g. Apple AirPods" required>
        </div>
        <div class="form-row">
          <div class="field">
            <label>Quantity <span class="req">*</span></label>
            <input type="number" name="quantity" value="${product?.quantity ?? ''}" min="0" placeholder="0" required>
          </div>
          <div class="field">
            <label>Buying Price (optional)</label>
            <input type="number" name="costPrice" value="${product?.costPrice ?? ''}" min="0" step="0.01" placeholder="0.00">
          </div>
        </div>
        <div class="field">
          <label>Selling Price (optional)</label>
          <input type="number" name="price" value="${product?.price ?? ''}" min="0" step="0.01" placeholder="0.00">
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-amber">${isEdit ? '✓ Save Changes' : '+ Add Product'}</button>
        </div>
      </div>
    </form>`;
}

function handleProductSubmit(event, productId) {
  event.preventDefault();
  const form = event.target;
  const data = {
    name:      form.name.value.trim(),
    quantity:  parseInt(form.quantity.value),
    costPrice: form.costPrice.value ? parseFloat(form.costPrice.value) : null,
    price:     form.price.value     ? parseFloat(form.price.value)     : null,
  };
  productId ? editProduct(productId, data) : addProduct(data);
  return false;
}

function saleFormHTML() {
  return `
    <div class="modal-title">⚡ Record New Sale</div>
    <div id="sale-form-content" style="max-height: 75vh; overflow-y: auto; padding-right: 4px;">
      <!-- Customer Info -->
      <div style="margin-bottom: 20px;">
        <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
          <span>👤</span> Customer Information
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
          <div class="field">
            <label>Full Name <span class="req">*</span></label>
            <input type="text" id="customer-name" placeholder="Ahmed Al-Rashid">
            <span class="err-msg" id="err-customer-name"></span>
          </div>
          <div class="field">
            <label>Phone <span class="req">*</span></label>
            <input type="text" id="customer-phone" placeholder="+966 5XX XXX XXXX">
            <span class="err-msg" id="err-phone"></span>
          </div>
        </div>
      </div>

      <div style="border-top: 1px solid var(--border); margin: 20px 0;"></div>

      <!-- Products -->
      <div style="margin-bottom: 20px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
          <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); display: flex; align-items: center; gap: 8px;">
            <span>📦</span> Products (<span id="item-count">1</span>)
          </div>
          <button type="button" onclick="addSaleItem()" style="display: flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: 6px; border: 1px dashed var(--amber-dim); background: var(--amber-glow); color: var(--amber); font-family: var(--mono); font-size: 11px; font-weight: 600; cursor: pointer; letter-spacing: 1px;">
            + ADD ITEM
          </button>
        </div>
        <div style="display: grid; grid-template-columns: 2fr 80px 100px 32px; gap: 8px; margin-bottom: 6px; padding: 0 4px;">
          <span style="font-family: var(--mono); font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: var(--text3);">Product</span>
          <span style="font-family: var(--mono); font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: var(--text3);">Qty</span>
          <span style="font-family: var(--mono); font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: var(--text3);">Price/Unit</span>
          <span></span>
        </div>
        <div id="sale-items-container"></div>
      </div>

      <div style="border-top: 1px solid var(--border); margin: 20px 0;"></div>

      <!-- VAT & Payment -->
      <div style="margin-bottom: 20px;">
        <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
          <span>💰</span> Payment &amp; Tax
        </div>
        <div style="margin-bottom: 16px;">
          <label style="display: flex; align-items: center; gap: 10px; padding: 12px 16px; background: var(--bg3); border: 1px solid var(--border); border-radius: 10px; cursor: pointer;">
            <input type="checkbox" id="vat-included" checked style="width: 18px; height: 18px; cursor: pointer; accent-color: var(--amber);">
            <div style="flex: 1;">
              <div style="font-weight: 600; font-size: 13px; color: var(--text); margin-bottom: 2px;">VAT Included in Price</div>
              <div id="vat-description" style="font-family: var(--mono); font-size: 11px; color: var(--text3);">Prices already include 15% VAT</div>
            </div>
          </label>
        </div>
        <div id="payment-types" style="display: flex; gap: 10px;"></div>
      </div>

      <!-- Order Summary -->
      <div id="order-summary"></div>

      <!-- Actions -->
      <div style="display: flex; gap: 10px; justify-content: flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="button" class="btn btn-amber" onclick="submitSale()" style="padding: 10px 24px; font-size: 14px;">
          ⚡ Record Sale
        </button>
      </div>
    </div>`;
}

// ─── Sale Form State ──────────────────────────────────────────────────────────
let saleFormState = {
  items: [{ id: uid(), productId: '', qty: '', price: '' }],
  paymentType: 'cash',
  vatIncluded: true,
};

function initSaleForm() {
  saleFormState = {
    items: [{ id: uid(), productId: '', qty: '', price: '' }],
    paymentType: 'cash',
    vatIncluded: true,
  };
  renderSaleItems();
  renderPaymentTypes();
  updateSaleFormSummary();

  document.getElementById('vat-included')?.addEventListener('change', e => {
    saleFormState.vatIncluded = e.target.checked;
    const desc = document.getElementById('vat-description');
    if (desc) desc.textContent = saleFormState.vatIncluded
      ? 'Prices already include 15% VAT'
      : '15% VAT will be added to total';
    updateSaleFormSummary();
  });
}

function addSaleItem() {
  saleFormState.items.push({ id: uid(), productId: '', qty: '', price: '' });
  renderSaleItems();
  updateSaleFormSummary();
}

function removeSaleItem(itemId) {
  if (saleFormState.items.length > 1) {
    saleFormState.items = saleFormState.items.filter(it => it.id !== itemId);
    renderSaleItems();
    updateSaleFormSummary();
  }
}

function updateSaleItem(itemId, field, value) {
  const item = saleFormState.items.find(it => it.id === itemId);
  if (item) {
    item[field] = value;
    if (field === 'productId') {
      const product = state.products.find(p => p.id === value);
      item.price = product?.price != null ? String(product.price) : '';
      item.qty   = '';
    }
    renderSaleItems();
    updateSaleFormSummary();
  }
}

function renderSaleItems() {
  const container = document.getElementById('sale-items-container');
  if (!container) return;

  const usedIds = saleFormState.items.map(it => it.productId).filter(Boolean);

  container.innerHTML = saleFormState.items.map(item => {
    const product  = state.products.find(p => p.id === item.productId);
    const lineTotal = item.qty && item.price && !isNaN(item.qty) && !isNaN(item.price)
      ? Number(item.qty) * Number(item.price) : null;

    const productOptions = state.products.map(p => {
      const disabled = p.quantity === 0 || (usedIds.includes(p.id) && p.id !== item.productId);
      return `<option value="${p.id}" ${item.productId === p.id ? 'selected' : ''} ${disabled ? 'disabled' : ''}>
        ${p.name}${p.quantity === 0 ? ' (out)' : ''}
      </option>`;
    }).join('');

    return `
      <div style="margin-bottom: 8px;">
        <div style="display: grid; grid-template-columns: 2fr 80px 100px 32px; gap: 8px; align-items: start;">
          <select onchange="updateSaleItem('${item.id}', 'productId', this.value)" style="background: var(--bg3); border: 1px solid var(--border); border-radius: 7px; padding: 9px 12px; color: var(--text); font-family: var(--sans); font-size: 13px; cursor: pointer;">
            <option value="">— Select —</option>
            ${productOptions}
          </select>
          <input type="number" min="1" max="${product?.quantity ?? ''}" value="${item.qty}"
            onchange="updateSaleItem('${item.id}', 'qty', this.value)" placeholder="0"
            ${!item.productId ? 'disabled' : ''}
            style="background: var(--bg3); border: 1px solid var(--border); border-radius: 7px; padding: 9px 12px; color: var(--text); font-family: var(--sans); font-size: 13px;">
          <div style="position: relative;">
            <span style="position: absolute; left: 8px; top: 50%; transform: translateY(-50%); font-family: var(--mono); font-size: 10px; color: var(--text3); pointer-events: none;">SAR</span>
            <input type="number" min="0" step="0.01" value="${item.price}"
              onchange="updateSaleItem('${item.id}', 'price', this.value)" placeholder="0.00"
              ${!item.productId ? 'disabled' : ''}
              style="background: var(--bg3); border: 1px solid var(--border); border-radius: 7px; padding: 9px 12px 9px 38px; color: var(--text); font-family: var(--sans); font-size: 13px; width: 100%;">
          </div>
          <button type="button" onclick="removeSaleItem('${item.id}')" ${saleFormState.items.length === 1 ? 'disabled' : ''}
            style="width: 32px; height: 38px; border-radius: 7px; border: 1px solid var(--border);
            background: ${saleFormState.items.length === 1 ? 'transparent' : 'var(--red-dim)'};
            color: ${saleFormState.items.length === 1 ? 'var(--text3)' : 'var(--red)'};
            cursor: ${saleFormState.items.length === 1 ? 'not-allowed' : 'pointer'};
            font-size: 14px; display: flex; align-items: center; justify-content: center;">✕</button>
        </div>
        ${lineTotal !== null ? `
          <div style="display: flex; justify-content: flex-end; margin-top: 4px; padding-right: 40px;">
            <span style="font-family: var(--mono); font-size: 11px; color: var(--text3);">
              ${item.qty} × ${fmt(Number(item.price))} = <strong style="color: var(--amber);">${fmt(lineTotal)}</strong>
            </span>
          </div>` : ''}
        ${product ? `<div style="font-family: var(--mono); font-size: 10px; color: var(--text3); margin-top: 2px; padding-left: 2px;">${product.quantity} in stock</div>` : ''}
      </div>`;
  }).join('');

  const itemCountEl = document.getElementById('item-count');
  if (itemCountEl) itemCountEl.textContent = saleFormState.items.length;
}

function renderPaymentTypes() {
  const container = document.getElementById('payment-types');
  if (!container) return;

  container.innerHTML = PAYMENT_TYPES.map(pt => `
    <button type="button" onclick="saleFormState.paymentType = '${pt.id}'; renderPaymentTypes();" style="
      flex: 1; padding: 11px 8px; border-radius: 10px; cursor: pointer;
      font-family: var(--sans); font-size: 13px; font-weight: 600;
      transition: all 0.15s; display: flex; flex-direction: column; align-items: center; gap: 5px; border: 2px solid;
      border-color: ${saleFormState.paymentType === pt.id ? 'var(--amber)' : 'var(--border)'};
      background: ${saleFormState.paymentType === pt.id ? 'var(--amber-glow)' : 'var(--bg3)'};
      color: ${saleFormState.paymentType === pt.id ? 'var(--amber)' : 'var(--text2)'};
    ">
      <span style="font-size: 20px;">${pt.icon}</span>
      ${pt.label}
    </button>`).join('');
}

function updateSaleFormSummary() {
  const container = document.getElementById('order-summary');
  if (!container) return;

  const subtotal = saleFormState.items.reduce((sum, item) => {
    const val = Number(item.qty) * Number(item.price);
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const vatAmount  = saleFormState.vatIncluded ? 0 : subtotal * 0.15;
  const grandTotal = subtotal + vatAmount;

  container.innerHTML = `
    <div style="background: linear-gradient(135deg, rgba(217,119,6,0.10), rgba(217,119,6,0.04)); border: 1px solid var(--amber-dim); border-radius: 10px; padding: 16px 20px; margin-bottom: 20px;">
      <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 12px;">Order Summary</div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <span style="font-size: 13px; color: var(--text2);">Subtotal (${saleFormState.items.length} item${saleFormState.items.length !== 1 ? 's' : ''})</span>
        <span style="font-family: var(--mono); font-size: 14px; font-weight: 600; color: var(--text);">${fmt(subtotal)}</span>
      </div>
      ${!saleFormState.vatIncluded ? `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <span style="font-size: 13px; color: var(--text2);">VAT (15%)</span>
          <span style="font-family: var(--mono); font-size: 14px; font-weight: 600; color: var(--text);">${fmt(vatAmount)}</span>
        </div>` : ''}
      <div style="border-top: 1px solid var(--amber-dim); padding-top: 12px; margin-top: 8px; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-family: var(--mono); font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3);">Grand Total</span>
        <span style="font-family: var(--mono); font-size: 26px; font-weight: 700; color: var(--amber);">${fmt(grandTotal)}</span>
      </div>
    </div>`;
}

function submitSale() {
  const customerName  = document.getElementById('customer-name').value.trim();
  const phone         = document.getElementById('customer-phone').value.trim();
  let errors = {};

  if (!customerName) errors.customerName = 'Customer name is required';
  if (!phone)        errors.phone = 'Phone number is required';
  else if (!/^\+?[\d\s\-().]{7,15}$/.test(phone)) errors.phone = 'Enter a valid phone number';

  saleFormState.items.forEach((item, i) => {
    const product = state.products.find(p => p.id === item.productId);
    if (!item.productId)                                    errors[`p_${i}`] = 'Select a product';
    if (!item.qty || isNaN(item.qty) || Number(item.qty) <= 0) errors[`q_${i}`] = 'Enter qty > 0';
    else if (product && Number(item.qty) > product.quantity)   errors[`q_${i}`] = `Max ${product.quantity}`;
    if (!item.price || isNaN(item.price) || Number(item.price) < 0) errors[`s_${i}`] = 'Enter price';
  });

  document.getElementById('err-customer-name').textContent = errors.customerName || '';
  document.getElementById('err-phone').textContent         = errors.phone        || '';

  if (Object.keys(errors).length > 0) { showToast('Please fix validation errors', 'error'); return; }

  const lineItems = saleFormState.items.map(item => {
    const product = state.products.find(p => p.id === item.productId);
    return {
      productId:   item.productId,
      productName: product.name,
      quantity:    Number(item.qty),
      priceAtSale: Number(item.price),
    };
  });

  recordSale({
    customerName,
    customerPhone: phone,
    paymentType:   saleFormState.paymentType,
    vatIncluded:   saleFormState.vatIncluded,
    items: lineItems,
  });
}

// ─── Date Filter Helpers ──────────────────────────────────────────────────────
function getFilteredSales() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return state.sales.filter(s => {
    const saleDate = new Date(s.timestamp);
    saleDate.setHours(0, 0, 0, 0);

    switch (state.dateFilter) {
      case 'today':
        return saleDate.getTime() === today.getTime();
      case 'month':
        return saleDate.getMonth() === today.getMonth() &&
               saleDate.getFullYear() === today.getFullYear();
      case 'year':
        return saleDate.getFullYear() === today.getFullYear();
      case 'custom': {
        const start = new Date(state.customDateStart);
        const end   = new Date(state.customDateEnd);
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        return saleDate >= start && saleDate <= end;
      }
      default:
        return true;
    }
  });
}

function calculateSaleStats(sales) {
  const saleTotal = s =>
    (s.items ?? [{ priceAtSale: s.priceAtSale, quantity: s.quantity }])
      .reduce((sum, it) => sum + (it.priceAtSale ?? 0) * it.quantity, 0);

  const saleProfit = s => {
    const items = s.items ?? [{ productId: s.productId, priceAtSale: s.priceAtSale, quantity: s.quantity }];
    return items.reduce((sum, it) => {
      const product     = state.products.find(p => p.id === it.productId);
      const costPrice   = product?.costPrice ?? 0;
      const sellingPrice = it.priceAtSale ?? 0;
      return sum + (sellingPrice - costPrice) * it.quantity;
    }, 0);
  };

  return {
    totalRevenue: sales.reduce((sum, s) => sum + saleTotal(s), 0),
    totalProfit:  sales.reduce((sum, s) => sum + saleProfit(s), 0),
    invoiceCount: sales.length,
  };
}

function getDateFilterLabel() {
  const today = new Date();
  switch (state.dateFilter) {
    case 'today':  return today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    case 'month':  return today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    case 'year':   return today.getFullYear().toString();
    case 'custom': {
      const s = new Date(state.customDateStart);
      const e = new Date(state.customDateEnd);
      return `${s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    default: return '';
  }
}

function setDateFilter(filter) {
  state.dateFilter = filter;
  renderDashboard();
}

function updateCustomDate() {
  state.customDateStart = document.getElementById('custom-start-date')?.value || state.customDateStart;
  state.customDateEnd   = document.getElementById('custom-end-date')?.value   || state.customDateEnd;
  renderDashboard();
}

// ─── Dashboard Rendering ──────────────────────────────────────────────────────
function renderDashboard() {
  const container = document.getElementById('dashboard-page');
  const total    = state.products.length;
  const lowStock = state.products.filter(p => p.quantity > 0 && p.quantity <= LOW_STOCK_THRESHOLD);

  const filteredSales = getFilteredSales();
  const stats         = calculateSaleStats(filteredSales);
  const recent        = [...state.sales].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 5);

  const saleTotal      = s => (s.items ?? [{ priceAtSale: s.priceAtSale, quantity: s.quantity }]).reduce((sum, it) => sum + (it.priceAtSale ?? 0) * it.quantity, 0);
  const allTimeRevenue = state.sales.reduce((sum, s) => sum + saleTotal(s), 0);

  container.innerHTML = `
    <div class="page-header">
      <div class="page-title">Dashboard</div>
      <div class="page-sub">SYSTEM_OVERVIEW // ${new Date().toLocaleDateString()}</div>
    </div>

    <!-- Date Filter & Sales Stats -->
    <div class="card" style="margin-bottom: 24px; padding: 24px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
        <div>
          <div style="font-family: var(--mono); font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 4px;">📊 Sales Analytics</div>
          <div style="font-size: 15px; font-weight: 600; color: var(--text);">${getDateFilterLabel()}</div>
        </div>
        <div class="date-filter-buttons" style="display: flex; background: var(--bg3); border-radius: 8px; padding: 4px; gap: 2px;">
          ${['today','month','year','custom'].map(filter => `
            <button onclick="setDateFilter('${filter}')" style="
              padding: 6px 14px; border-radius: 6px; border: none; cursor: pointer;
              font-family: var(--sans); font-size: 13px; font-weight: 500; transition: all 0.15s;
              background: ${state.dateFilter === filter ? 'var(--amber)' : 'transparent'};
              color: ${state.dateFilter === filter ? '#000' : 'var(--text2)'};
            ">${filter.charAt(0).toUpperCase() + filter.slice(1)}</button>`).join('')}
        </div>
      </div>

      ${state.dateFilter === 'custom' ? `
        <div class="custom-date-wrapper" style="margin-bottom: 20px; padding: 16px; background: var(--bg3); border-radius: 8px; border: 1px solid var(--border);">
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;">
            <div class="field" style="margin: 0;">
              <label style="font-size: 10px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 1.5px;">Start Date</label>
              <input type="date" id="custom-start-date" value="${state.customDateStart}" onchange="updateCustomDate()" style="padding: 8px 10px; font-size: 13px;">
            </div>
            <div class="field" style="margin: 0;">
              <label style="font-size: 10px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 1.5px;">End Date</label>
              <input type="date" id="custom-end-date" value="${state.customDateEnd}" onchange="updateCustomDate()" style="padding: 8px 10px; font-size: 13px;">
            </div>
          </div>
          <button onclick="updateCustomDate()" class="btn btn-amber" style="width: 100%; padding: 10px 16px; font-size: 13px; justify-content: center;">Apply Filter</button>
        </div>` : ''}

      <div class="sales-analytics-grid" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;">
        <div style="padding: 20px; background: linear-gradient(135deg, rgba(22,163,74,0.08) 0%, rgba(22,163,74,0.02) 100%); border: 1px solid rgba(22,163,74,0.15); border-radius: 10px; position: relative; overflow: hidden;">
          <div style="position: absolute; top: 0; left: 0; right: 0; height: 3px; background: var(--green);"></div>
          <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 10px;">💰 Total Revenue</div>
          <div style="font-family: var(--mono); font-size: 28px; font-weight: 700; color: var(--green); line-height: 1; margin-bottom: 8px;">${fmt(stats.totalRevenue)}</div>
          <div style="font-size: 12px; color: var(--text3);">${stats.invoiceCount} transaction${stats.invoiceCount !== 1 ? 's' : ''}</div>
        </div>
        <div style="padding: 20px; background: linear-gradient(135deg, rgba(59,130,246,0.08) 0%, rgba(59,130,246,0.02) 100%); border: 1px solid rgba(59,130,246,0.15); border-radius: 10px; position: relative; overflow: hidden;">
          <div style="position: absolute; top: 0; left: 0; right: 0; height: 3px; background: #3b82f6;"></div>
          <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 10px;">🧾 Invoices Created</div>
          <div style="font-family: var(--mono); font-size: 28px; font-weight: 700; color: #3b82f6; line-height: 1; margin-bottom: 8px;">${stats.invoiceCount}</div>
          <div style="font-size: 12px; color: var(--text3);">${state.dateFilter === 'today' ? 'Today' : state.dateFilter === 'month' ? 'This month' : state.dateFilter === 'year' ? 'This year' : 'Selected period'}</div>
        </div>
        <div style="padding: 20px; background: linear-gradient(135deg, rgba(217,119,6,0.08) 0%, rgba(217,119,6,0.02) 100%); border: 1px solid rgba(217,119,6,0.15); border-radius: 10px; position: relative; overflow: hidden;">
          <div style="position: absolute; top: 0; left: 0; right: 0; height: 3px; background: var(--amber);"></div>
          <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 10px;">📈 Total Profit</div>
          <div style="font-family: var(--mono); font-size: 28px; font-weight: 700; color: var(--amber); line-height: 1; margin-bottom: 8px;">${fmt(stats.totalProfit)}</div>
          <div style="font-size: 12px; color: var(--text3);">${stats.totalRevenue > 0 ? `${((stats.totalProfit / stats.totalRevenue) * 100).toFixed(1)}% margin` : 'No sales'}</div>
          <div style="font-size: 10px; color: var(--text3); margin-top: 6px; font-family: var(--mono); opacity: 0.7;">Selling Price − Buying Price</div>
        </div>
      </div>
    </div>

    <!-- Inventory Stats -->
    <div class="stats-grid">
      <div class="stat-card amber">
        <div class="stat-label">Total Products</div>
        <div class="stat-value">${total}</div>
        <div class="stat-desc">${state.products.filter(p => p.quantity === 0).length} out of stock</div>
      </div>
      <div class="stat-card red">
        <div class="stat-label">Low Stock Alert</div>
        <div class="stat-value">${lowStock.length}</div>
        <div class="stat-desc">Items ≤ ${LOW_STOCK_THRESHOLD} units remaining</div>
      </div>
      <div class="stat-card green">
        <div class="stat-label">All-Time Sales</div>
        <div class="stat-value">${state.sales.length}</div>
        <div class="stat-desc">${allTimeRevenue > 0 ? `${fmt(allTimeRevenue)} total` : 'No revenue tracked'}</div>
      </div>
    </div>

    <!-- Dashboard Grid -->
    <div class="dash-grid">
      <div class="card">
        <div class="card-title">⚠ Low Stock Items</div>
        ${lowStock.length === 0 ? `
          <div class="empty">
            <div class="empty-icon">✓</div>
            <div class="empty-text">All products well stocked!</div>
          </div>` : `
          <div class="low-list">
            ${lowStock.map(p => `
              <div class="low-item">
                <span class="low-item-name">${p.name}</span>
                <span class="low-item-qty">${p.quantity} left</span>
              </div>`).join('')}
          </div>`}
      </div>

      <div class="card" style="padding: 0; overflow: hidden;">
        <div style="padding: 18px 24px; background: linear-gradient(135deg, rgba(217,119,6,0.05) 0%, transparent 100%); border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="width: 32px; height: 32px; border-radius: 8px; background: var(--amber-glow); border: 1px solid var(--amber-dim); display: flex; align-items: center; justify-content: center; font-size: 16px;">↯</div>
            <div>
              <div style="font-family: var(--mono); font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3);">Recent Activity</div>
              <div style="font-size: 13px; color: var(--text2); margin-top: 2px;">Latest ${recent.length} transaction${recent.length !== 1 ? 's' : ''}</div>
            </div>
          </div>
          ${recent.length > 0 ? `<div style="font-family: var(--mono); font-size: 10px; color: var(--amber); background: var(--amber-glow); border: 1px solid var(--amber-dim); border-radius: 6px; padding: 4px 10px; font-weight: 600; letter-spacing: 1px;">LIVE</div>` : ''}
        </div>
        ${recent.length === 0 ? `
          <div class="empty" style="padding: 64px 24px;">
            <div style="font-size: 48px; margin-bottom: 12px; opacity: 0.4;">📊</div>
            <div style="font-size: 15px; font-weight: 600; color: var(--text2); margin-bottom: 6px;">No sales yet</div>
            <div style="font-size: 13px; color: var(--text3);">Your recent transactions will appear here</div>
          </div>` : `
          <div style="padding: 8px 0;">${recent.map(s => renderRecentSaleCard(s)).join('')}</div>`}
      </div>
    </div>`;
}

function renderRecentSaleCard(s) {
  const lineItems  = s.items ?? [{ productName: s.productName, quantity: s.quantity, priceAtSale: s.priceAtSale }];
  const tot        = lineItems.reduce((sum, it) => sum + (it.priceAtSale ?? 0) * it.quantity, 0);
  const pt         = s.paymentType ?? 'cash';
  const payColor   = { cash: '#16a34a', card: '#3b82f6', credit: '#a855f7' };
  const payBg      = { cash: 'rgba(22,163,74,0.10)', card: 'rgba(59,130,246,0.10)', credit: 'rgba(168,85,247,0.10)' };
  const payIcon    = { cash: '💵', card: '💳', credit: '🏦' };

  const diff = Date.now() - new Date(s.timestamp);
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  const timeAgo = m < 1 ? 'just now' : m < 60 ? `${m}m ago` : h < 24 ? `${h}h ago` : `${d}d ago`;

  return `
    <div style="margin: 8px 16px; padding: 16px; background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; transition: all 0.2s ease; cursor: pointer;"
         onmouseenter="this.style.background='var(--bg3)'; this.style.borderColor='var(--amber-dim)'; this.style.transform='translateX(4px)';"
         onmouseleave="this.style.background='var(--bg2)'; this.style.borderColor='var(--border)'; this.style.transform='translateX(0)';">
      <div style="display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 12px; gap: 12px;">
        <div style="flex: 1; min-width: 0;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
            <div style="width: 40px; height: 40px; border-radius: 10px; background: ${payBg[pt]}; border: 1px solid ${payColor[pt]}20; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;">${payIcon[pt]}</div>
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 700; font-size: 15px; color: var(--text); margin-bottom: 2px;">${s.customerName || 'Unknown Customer'}</div>
              <div style="font-family: var(--mono); font-size: 11px; color: var(--text3);">${s.customerPhone}</div>
            </div>
          </div>
        </div>
        <div style="text-align: right; flex-shrink: 0;">
          <div style="font-family: var(--mono); font-size: 18px; font-weight: 800; color: var(--green); margin-bottom: 2px; letter-spacing: -0.5px;">${fmt(tot)}</div>
          <div style="font-family: var(--mono); font-size: 10px; color: var(--text3); background: var(--bg3); border-radius: 4px; padding: 2px 6px; display: inline-block;">🕐 ${timeAgo}</div>
        </div>
      </div>
      <div style="height: 1px; background: var(--border); margin: 12px 0;"></div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
        <div style="display: flex; gap: 6px; flex-wrap: wrap; flex: 1; min-width: 0;">
          ${lineItems.slice(0, 2).map(it => `
            <div style="display: inline-flex; align-items: center; gap: 4px; font-family: var(--mono); font-size: 11px; background: var(--bg3); border: 1px solid var(--border); border-radius: 6px; padding: 4px 8px; color: var(--text2); font-weight: 500;">
              <span>📦</span><span>${it.productName}</span>
              <span style="background: var(--amber-glow); color: var(--amber); border-radius: 3px; padding: 1px 4px; font-size: 10px; font-weight: 700;">×${it.quantity}</span>
            </div>`).join('')}
          ${lineItems.length > 2 ? `<span style="font-family: var(--mono); font-size: 11px; color: var(--text3); padding: 4px 6px; background: var(--bg3); border-radius: 6px; font-weight: 600;">+${lineItems.length - 2}</span>` : ''}
        </div>
        <div style="display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: 8px; font-size: 11px; font-weight: 700; font-family: var(--mono); background: ${payBg[pt]}; color: ${payColor[pt]}; border: 1px solid ${payColor[pt]}30; white-space: nowrap; letter-spacing: 0.5px;">${pt.toUpperCase()}</div>
      </div>
    </div>`;
}

// ─── Inventory Rendering ──────────────────────────────────────────────────────
// The inventory PAGE SHELL (header + search box + table skeleton) lives in
// index.html as static HTML.  Only the tbody and the sub-title are updated here
// so the input never gets torn down while the user is typing.

function renderInventory() {
  // Update subtitle
  const sub = document.getElementById('inventory-sub');
  if (sub) sub.textContent = `PRODUCT_DATABASE // ${state.products.length} items`;

  // Attach search listener once (guard against duplicate listeners)
  const searchInput = document.getElementById('inventory-search');
  if (searchInput && !searchInput._listenerAttached) {
    searchInput.addEventListener('input', () => {
      state.inventorySearch = searchInput.value;
      renderInventoryTable();
    });
    searchInput._listenerAttached = true;
    // Restore any previous search value
    searchInput.value = state.inventorySearch;
  }

  renderInventoryTable();
}

function renderInventoryTable() {
  // Keep subtitle in sync after add/edit/delete
  const sub = document.getElementById('inventory-sub');
  if (sub) sub.textContent = `PRODUCT_DATABASE // ${state.products.length} items`;

  const searchTerm = state.inventorySearch.toLowerCase();
  const filtered   = state.products.filter(p => p.name.toLowerCase().includes(searchTerm));

  const tbody = document.getElementById('inventory-tbody');
  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="empty">
            <div class="empty-icon">📦</div>
            <div class="empty-text">${state.products.length === 0 ? 'No products yet. Add your first product!' : 'No products match your search.'}</div>
          </div>
        </td>
      </tr>`;
  } else {
    tbody.innerHTML = filtered.map(p => {
      const status     = p.quantity === 0 ? 'out' : p.quantity <= LOW_STOCK_THRESHOLD ? 'low' : 'ok';
      const statusText = p.quantity === 0 ? 'Out of Stock' : p.quantity <= LOW_STOCK_THRESHOLD ? 'Low Stock' : 'In Stock';
      return `
        <tr>
          <td style="font-weight: 500;">${p.name}</td>
          <td class="mono">${p.quantity}</td>
          <td class="mono">${p.costPrice != null ? fmt(p.costPrice) : '—'}</td>
          <td class="mono">${p.price     != null ? fmt(p.price)     : '—'}</td>
          <td><span class="badge badge-${status}">${statusText}</span></td>
          <td>
            <div style="display: flex; gap: 6px;">
              <button class="btn btn-ghost btn-sm" onclick='showModal(productFormHTML(${JSON.stringify(p)})); return false;'>✎ Edit</button>
              <button class="btn btn-danger btn-sm" onclick="confirmDeleteProduct('${p.id}', '${p.name.replace(/'/g, "\\'")}'); return false;">✕ Delete</button>
            </div>
          </td>
        </tr>`;
    }).join('');
  }
}

function confirmDeleteProduct(id, name) {
  showModal(`
    <div class="modal-title" style="color: var(--red);">🗑 Delete Product</div>
    <p style="font-size: 14px; color: var(--text2); margin-bottom: 6px;">Are you sure you want to delete:</p>
    <div style="background: var(--red-dim); border: 1px solid rgba(220,38,38,0.2); border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-weight: 600; color: var(--text); font-size: 15px;">${name}</div>
    <p style="font-size: 12px; color: var(--text3); margin-bottom: 24px; font-family: var(--mono);">This action cannot be undone.</p>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-danger" onclick="deleteProduct('${id}')">✕ Yes, Delete</button>
    </div>`);
}

// ─── Sales Rendering ──────────────────────────────────────────────────────────
function renderSales() {
  const container = document.getElementById('sales-page');

  const saleTotal      = s => (s.items ?? [{ priceAtSale: s.priceAtSale, quantity: s.quantity }]).reduce((sum, it) => sum + (it.priceAtSale ?? 0) * it.quantity, 0);
  const totalRevenue   = state.sales.reduce((sum, s) => sum + saleTotal(s), 0);

  container.innerHTML = `
    <div style="display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
      <div>
        <div class="page-title">Transaction Log</div>
        <div class="page-sub">SALES_HISTORY // ${state.sales.length} transactions · ${fmt(totalRevenue)} total revenue</div>
      </div>
      <button class="btn btn-amber" style="padding: 10px 20px; font-size: 14px;" onclick="showModal(saleFormHTML()); initSaleForm(); return false;">⚡ New Sale</button>
    </div>
    <div style="position: relative; margin-bottom: 24px;">
      <span style="position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--text3); font-size: 15px; pointer-events: none;">🔍</span>
      <input type="text" id="sales-search" placeholder="Search by customer name, phone or product..."
        oninput="renderSalesList()"
        style="padding-left: 42px; background: var(--bg2); border: 1px solid var(--border); border-radius: 10px; padding: 11px 14px 11px 42px; font-size: 14px; color: var(--text); width: 100%; outline: none;">
    </div>
    <div id="sales-list-container"></div>`;

  renderSalesList();
}

function renderSalesList() {
  const container  = document.getElementById('sales-list-container');
  if (!container) return;

  const searchTerm = document.getElementById('sales-search')?.value.toLowerCase() || '';
  const filtered   = [...state.sales]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .filter(s => {
      const lineItems = s.items ?? [{ productName: s.productName }];
      return (s.customerName ?? '').toLowerCase().includes(searchTerm) ||
             (s.customerPhone ?? '').includes(searchTerm) ||
             lineItems.some(it => (it.productName ?? '').toLowerCase().includes(searchTerm));
    });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 64px 24px; color: var(--text3);">
        <div style="font-size: 48px; margin-bottom: 16px;">🧾</div>
        <div style="font-size: 16px; font-weight: 600; color: var(--text2); margin-bottom: 8px;">
          ${state.sales.length === 0 ? 'No transactions yet' : 'No results found'}
        </div>
        <div style="font-size: 13px;">${state.sales.length === 0 ? 'Record your first sale to get started' : 'Try adjusting your search'}</div>
      </div>`;
    return;
  }

  container.innerHTML = `<div style="display: flex; flex-direction: column; gap: 12px;">${filtered.map(s => renderSaleCard(s)).join('')}</div>`;
}

function renderSaleCard(s) {
  const lineItems  = s.items ?? [{ productName: s.productName, quantity: s.quantity, priceAtSale: s.priceAtSale }];
  const grandTotal = lineItems.reduce((sum, it) => sum + (it.priceAtSale ?? 0) * it.quantity, 0);
  const isOpen     = state.expandedSales[s.id];
  const pt         = s.paymentType ?? 'cash';
  const txnNum     = String(state.sales.length - state.sales.findIndex(x => x.id === s.id)).padStart(4, '0');

  const payColor = { cash: '#16a34a', card: '#3b82f6', credit: '#a855f7' };
  const payBg    = { cash: 'rgba(22,163,74,0.08)', card: 'rgba(59,130,246,0.08)', credit: 'rgba(168,85,247,0.08)' };
  const payIcon  = { cash: '💵', card: '💳', credit: '🏦' };

  return `
    <div class="txn-card" style="box-shadow: ${isOpen ? '0 4px 20px rgba(0,0,0,0.06)' : 'none'};">
      <div class="txn-card-header" onclick="toggleSaleExpand('${s.id}')">
        <div style="font-family: var(--mono); font-size: 11px; color: var(--text3); background: var(--bg3); border: 1px solid var(--border); border-radius: 6px; padding: 4px 8px; white-space: nowrap;">#${txnNum}</div>
        <div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-weight: 600; font-size: 14px; color: var(--text);">${s.customerName || 'Unknown'}</span>
            <span style="font-family: var(--mono); font-size: 11px; color: var(--text3);">${s.customerPhone}</span>
          </div>
          <div style="display: flex; gap: 6px; margin-top: 4px; flex-wrap: wrap;">
            ${lineItems.slice(0, 3).map(it => `
              <span style="font-family: var(--mono); font-size: 11px; background: var(--bg3); border: 1px solid var(--border); border-radius: 4px; padding: 2px 7px; color: var(--text2);">
                ${it.productName} ×${it.quantity}
              </span>`).join('')}
            ${lineItems.length > 3 ? `<span style="font-family: var(--mono); font-size: 11px; color: var(--text3); padding: 2px 4px;">+${lineItems.length - 3} more</span>` : ''}
          </div>
        </div>
        <span style="display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 7px; font-size: 12px; font-weight: 600; font-family: var(--mono); background: ${payBg[pt]}; color: ${payColor[pt]}; white-space: nowrap;">
          ${payIcon[pt]} ${pt.charAt(0).toUpperCase() + pt.slice(1)}
        </span>
        <div style="font-family: var(--mono); font-size: 16px; font-weight: 700; color: var(--green); white-space: nowrap;">${fmt(grandTotal)}</div>
        <div style="font-size: 12px; color: var(--text3); transition: transform 0.2s; transform: rotate(${isOpen ? '180' : '0'}deg);">▾</div>
      </div>
      ${isOpen ? `
        <div style="border-top: 1px solid var(--border);">
          <div style="background: var(--bg3); padding: 8px 20px; display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 13px;">🕐</span>
            <span style="font-family: var(--mono); font-size: 12px; color: var(--text3);">${new Date(s.timestamp).toLocaleString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            <span style="margin-left: auto; font-family: var(--mono); font-size: 11px; color: var(--text3);">TXN-${s.id.toUpperCase()}</span>
          </div>
          <div style="padding: 16px 20px;">
            <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3); margin-bottom: 10px;">Order Items</div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${lineItems.map(it => `
                <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: var(--bg3); border-radius: 8px; border: 1px solid var(--border);">
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="width: 32px; height: 32px; border-radius: 8px; background: var(--amber-glow); border: 1px solid var(--amber-dim); display: flex; align-items: center; justify-content: center; font-size: 14px; flex-shrink: 0;">📦</div>
                    <div>
                      <div style="font-weight: 600; font-size: 13px; color: var(--text);">${it.productName}</div>
                      <div style="font-family: var(--mono); font-size: 11px; color: var(--text3); margin-top: 1px;">${it.quantity} unit${it.quantity > 1 ? 's' : ''} × ${it.priceAtSale != null ? fmt(it.priceAtSale) : '—'}</div>
                    </div>
                  </div>
                  <div style="font-family: var(--mono); font-size: 14px; font-weight: 700; color: var(--text);">${it.priceAtSale != null ? fmt(it.priceAtSale * it.quantity) : '—'}</div>
                </div>`).join('')}
            </div>
            <div style="margin-top: 12px; padding: 12px 14px; background: linear-gradient(135deg, rgba(217,119,6,0.07), rgba(217,119,6,0.03)); border: 1px solid var(--amber-dim); border-radius: 8px; display: flex; justify-content: space-between; align-items: center;">
              <div>
                <div style="font-family: var(--mono); font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--text3);">Grand Total</div>
                <div style="font-size: 12px; color: var(--text3); margin-top: 2px;">${lineItems.length} item${lineItems.length > 1 ? 's' : ''} · paid by ${pt}</div>
              </div>
              <div style="font-family: var(--mono); font-size: 22px; font-weight: 800; color: var(--amber);">${fmt(grandTotal)}</div>
            </div>
          </div>
        </div>` : ''}
    </div>`;
}

function toggleSaleExpand(id) {
  state.expandedSales[id] = !state.expandedSales[id];
  renderSalesList();
}

// ─── Page Renderer ────────────────────────────────────────────────────────────
function renderCurrentPage() {
  switch (state.currentPage) {
    case 'dashboard': renderDashboard(); break;
    case 'inventory': renderInventory(); break;
    case 'sales':     renderSales();     break;
  }
}

// ─── Initialization ───────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadData();

  document.querySelectorAll('.nav-btn, .bottom-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  renderCurrentPage();
});
