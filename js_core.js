/* ============================================================================
   JS_CORE.JS - STATE, NAVIGASI, SHIFT, INVOICE HARIAN, SCANNER & DASHBOARD
   ============================================================================ */
let DB = {};
let USER = null;
let CURRENT_PAGE = 'dashboard';
let SUB_TAB = 'form';
let POS_CART = [];
let EDIT_POS_ID = null;
let SELECTED_POS_ITEM = null;
let CURRENT_SHIFT = sessionStorage.getItem('jumpos_active_shift') || '';

const STOCK_POLICY_KEY = 'jumpos_stock_sell_policy'; // 'block' | 'warn'

function getStockSellPolicy() {
  return localStorage.getItem(STOCK_POLICY_KEY) || 'block';
}

function setStockSellPolicy(policy) {
  localStorage.setItem(STOCK_POLICY_KEY, policy === 'warn' ? 'warn' : 'block');
}

const MENU_CONFIG = [
  { group: 'Utama', items: [
    { id: 'dashboard', label: 'Dashboard', icon: 'fa-gauge-high' }
  ]},
  { group: 'Transaksi', items: [
    { id: 'kasir', label: 'Kasir Penjualan', icon: 'fa-cart-shopping' },
    { id: 'retur_jual', label: 'Retur Penjualan', icon: 'fa-rotate-left' },
    { id: 'pembelian', label: 'Input Pembelian', icon: 'fa-truck-ramp-box' },
    { id: 'retur_beli', label: 'Retur Pembelian', icon: 'fa-arrow-up-from-bracket' },
    { id: 'setoran_kasir', label: 'Setoran Kasir', icon: 'fa-cash-register' }
  ]},
  { group: 'Master Data', items: [
    { id: 'kategori', label: 'Kategori Produk', icon: 'fa-layer-group' },
    { id: 'produk', label: 'Data Produk', icon: 'fa-boxes-stacked' },
    { id: 'customer', label: 'Data Customer', icon: 'fa-users' },
    { id: 'supplier', label: 'Data Supplier', icon: 'fa-truck' },
    { id: 'cek_harga', label: 'Cek Harga Pelanggan', icon: 'fa-barcode' }
  ]},
  { group: 'Inventori & PO', items: [
    { id: 'reset_stock', label: 'Reset Stock', icon: 'fa-eraser' },
    { id: 'opname', label: 'Stock Opname', icon: 'fa-clipboard-check' },
    { id: 'revisi', label: 'Revisi Stock', icon: 'fa-sliders' },
    { id: 'po_pareto', label: 'PO & Analisis Pareto', icon: 'fa-chart-line' }
  ]},
  { group: 'Laporan', items: [
    { id: 'lap_kasir', label: 'Laporan Kasir', icon: 'fa-file-invoice-dollar' },
    { id: 'lap_penjualan', label: 'Penjualan per Periode', icon: 'fa-calendar-days' },
    { id: 'lap_barang', label: 'Barang Terjual (Kat/Sup)', icon: 'fa-tags' },
    { id: 'lap_customer', label: 'Penjualan per Customer', icon: 'fa-user-tag' },
    { id: 'lap_mutasi', label: 'Mutasi / Kartu Stok', icon: 'fa-arrows-left-right' },
    { id: 'lap_harga', label: 'Perubahan Harga', icon: 'fa-money-bill-trend-up' },
    { id: 'lap_logproduk', label: 'Produk Baru / Dihapus', icon: 'fa-clock-rotate-left' },
    { id: 'lap_nilaistok', label: 'Nilai Stok Barang', icon: 'fa-vault' }
  ]},
  { group: 'Pengaturan', items: [
    { id: 'setting_pembayaran', label: 'Setting Pembayaran', icon: 'fa-credit-card' },
    { id: 'setting_stok', label: 'Setting Stok & Jual', icon: 'fa-sliders' },
    { id: 'printer', label: 'Setting Printer', icon: 'fa-print' },
    { id: 'users', label: 'User Akses', icon: 'fa-user-shield' },
    { id: 'ganti_password', label: 'Setting Password', icon: 'fa-key' }
  ]}
];

const rp = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/* --- NOMOR INVOICE HARIAN OTOMATIS (FORMAT: DD/MM/YY/001, BESOK RESET KE 001) --- */
function getNextDailyInvoiceNo(tglStr) {
  const tgl = String(tglStr || today()).slice(0, 10);
  const parts = tgl.split('-');
  const prefix = parts.length === 3
    ? `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}/`
    : '';

  const todayList = (DB.Penjualan || []).filter(r =>
    String(r.Tanggal || '').slice(0, 10) === tgl ||
    (prefix && String(r.NoFaktur || '').startsWith(prefix))
  );

  let maxNum = 0;
  todayList.forEach(r => {
    const raw = String(r.NoFaktur || '').trim();
    const m = raw.match(/(\d+)$/);
    if (m) {
      const num = parseInt(m[1], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

/* --- MODAL PILIH SHIFT SAAT MASUK KASIR PENJUALAN --- */
function openShiftPromptModal(onSelected) {
  let modal = document.getElementById('shiftPromptModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'shiftPromptModal';
    document.body.appendChild(modal);
  }
  const active = CURRENT_SHIFT || 'Shift 1';
  modal.className = 'shift-modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="shift-modal-card">
      <div style="font-size:34px; color:var(--primary); margin-bottom:6px;"><i class="fa-solid fa-clock-rotate-left"></i></div>
      <h3 style="font-size:18px; color:var(--secondary); margin-bottom:4px;">Pilih Shift Kasir</h3>
      <p style="font-size:12.5px; color:var(--muted);">Silakan pilih shift kerja sebelum memulai transaksi penjualan:</p>
      <div class="shift-btn-grid">
        <button type="button" class="shift-choice-btn ${active === 'Shift 1' ? 'active' : ''}" onclick="confirmShiftChoice('Shift 1')">
          <i class="fa-solid fa-sun" style="font-size:20px; color:#f59e0b;"></i>
          <b>Shift 1</b>
          <span>Pagi (Tekan 1)</span>
        </button>
        <button type="button" class="shift-choice-btn ${active === 'Shift 2' ? 'active' : ''}" onclick="confirmShiftChoice('Shift 2')">
          <i class="fa-solid fa-cloud-sun" style="font-size:20px; color:#2563eb;"></i>
          <b>Shift 2</b>
          <span>Siang/Sore (Tekan 2)</span>
        </button>
        <button type="button" class="shift-choice-btn ${active === 'Shift 3' ? 'active' : ''}" onclick="confirmShiftChoice('Shift 3')">
          <i class="fa-solid fa-moon" style="font-size:20px; color:#6366f1;"></i>
          <b>Shift 3</b>
          <span>Malam (Tekan 3)</span>
        </button>
      </div>
      <div style="font-size:11.5px; color:var(--muted);">Kasir aktif: <b>${USER ? USER.Nama : '-'}</b> • Tanggal: <b>${today()}</b></div>
    </div>
  `;
  window._onShiftChosenCallback = onSelected;
}

function confirmShiftChoice(shiftName) {
  CURRENT_SHIFT = shiftName;
  sessionStorage.setItem('jumpos_active_shift', shiftName);
  const modal = document.getElementById('shiftPromptModal');
  if (modal) modal.style.display = 'none';
  const badge = document.getElementById('posShiftBadge');
  if (badge) badge.innerHTML = `<i class="fa-solid fa-clock"></i> ${shiftName}`;
  toast(`Shift aktif: ${shiftName}`);
  if (typeof window._onShiftChosenCallback === 'function') {
    const cb = window._onShiftChosenCallback;
    window._onShiftChosenCallback = null;
    cb(shiftName);
  }
  setTimeout(() => document.getElementById('pos_scan')?.focus(), 60);
}

document.addEventListener('keydown', function(e) {
  const modal = document.getElementById('shiftPromptModal');
  if (!modal || modal.style.display !== 'flex') return;
  if (e.key === '1') { e.preventDefault(); confirmShiftChoice('Shift 1'); }
  else if (e.key === '2') { e.preventDefault(); confirmShiftChoice('Shift 2'); }
  else if (e.key === '3') { e.preventDefault(); confirmShiftChoice('Shift 3'); }
  else if (e.key === 'Enter') { e.preventDefault(); confirmShiftChoice(CURRENT_SHIFT || 'Shift 1'); }
});

function cleanJumPosCloudText() {
  document.querySelectorAll('.env-badge').forEach(el => {
    if (/jumpos\s*cloud/i.test(el.textContent || '')) el.remove();
  });
  const loginView = document.getElementById('loginView');
  if (loginView) {
    loginView.querySelectorAll('h1, h2, h3, p, span, div').forEach(el => {
      if (el.children.length === 0 && /JumPos Cloud/i.test(el.textContent || '')) {
        el.textContent = el.textContent.replace(/JumPos Cloud/gi, 'JumPos');
      }
    });
  }
}

function showLoader(show, text = 'Memproses data...') {
  document.getElementById('loaderText').innerText = text;
  document.getElementById('loader').style.display = show ? 'flex' : 'none';
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.innerText = msg;
  el.style.display = 'block';
  setTimeout(() => el.style.display = 'none', 3000);
}

function showAlertModal(msg, title = 'Perhatian') {
  const modal = document.getElementById('customDialogModal');
  document.getElementById('dialogTitle').innerText = title;
  document.getElementById('dialogMessage').innerText = msg;
  document.getElementById('dialogActions').innerHTML = `
    <button type="button" class="btn btn-primary btn-sm" onclick="closeCustomDialog()">OK</button>
  `;
  modal.style.display = 'flex';
}

function showConfirmModal(msg, onConfirm, title = 'Konfirmasi') {
  const modal = document.getElementById('customDialogModal');
  document.getElementById('dialogTitle').innerText = title;
  document.getElementById('dialogMessage').innerText = msg;
  document.getElementById('dialogActions').innerHTML = `
    <button type="button" class="btn btn-outline btn-sm" onclick="closeCustomDialog()">Batal</button>
    <button type="button" class="btn btn-danger btn-sm" id="btnConfirmDialogOk">Ya, Lanjutkan</button>
  `;
  document.getElementById('btnConfirmDialogOk').onclick = () => {
    closeCustomDialog();
    if (typeof onConfirm === 'function') onConfirm();
  };
  modal.style.display = 'flex';
}

function closeCustomDialog() {
  document.getElementById('customDialogModal').style.display = 'none';
}

function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); }

function exportTableCSV(tableId, filename) {
  const table = document.getElementById(tableId);
  if (!table) return;
  let csv = [];
  for (let row of table.rows) {
    let cols = [];
    for (let cell of row.cells) {
      cols.push('"' + cell.innerText.replace(/"/g, '""') + '"');
    }
    csv.push(cols.join(','));
  }
  const blob = new Blob([csv.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename + '_' + today() + '.csv';
  a.click();
}

function getLastSupplierForProduct(produkId) {
  const list = DB.Pembelian || [];
  for (let i = list.length - 1; i >= 0; i--) {
    if (String(list[i].ProdukID) === String(produkId) && String(list[i].Supplier || '').trim() !== '') {
      return String(list[i].Supplier).trim();
    }
    let items = [];
    try { items = JSON.parse(list[i].ItemsJSON || '[]'); } catch (e) {}
    if (items.some(it => String(it.produkId) === String(produkId)) && String(list[i].Supplier || '').trim() !== '') {
      return String(list[i].Supplier).trim();
    }
  }
  return '';
}

function refreshGlobalProdDatalist() {
  const dl = document.getElementById('globalProdDatalist');
  if (dl) {
    const prodOpts = (DB.Produk || []).map(p => {
      const skuText = p.SKU ? ` | SKU: ${p.SKU}` : '';
      return `<option value="${p.SKU || p.Kode}">${p.Kode}${skuText} - ${p.Nama} (${rp(p.HargaJualSesudahPPN || p.HargaNormal)})</option>`;
    });
    const bndOpts = (DB.Bundling || []).filter(b => b.Status === 'Aktif').map(b => {
      const codeVal = b.Barcode || b.KodeBundling;
      return `<option value="${codeVal}">[BUNDLING] ${b.KodeBundling} - ${b.NamaBundling} (${rp(b.HargaBundling)})</option>`;
    });
    dl.innerHTML = prodOpts.concat(bndOpts).join('');
  }

  let custDl = document.getElementById('globalCustDatalist');
  if (!custDl) {
    custDl = document.createElement('datalist');
    custDl.id = 'globalCustDatalist';
    document.body.appendChild(custDl);
  }
  custDl.innerHTML = (DB.Customer || []).map(c => {
    const disc = typeof getGroupDiscount === 'function' ? getGroupDiscount(c.Kelompok) : (Number(c.DiskonPersen) || 0);
    return `<option value="${c.Kode}">${c.Kode} - ${c.Nama} (${c.Kelompok} ${disc}%)</option>`;
  }).join('');
}

function findCustomerByCodeOrName(rawInput) {
  const q = String(rawInput || '').trim();
  if (!q) return null;
  const ql = q.toLowerCase();
  const list = DB.Customer || [];
  let found = list.find(c => c.Kode && String(c.Kode).trim().toLowerCase() === ql);
  if (found) return found;
  found = list.find(c => c.Nama && String(c.Nama).trim().toLowerCase() === ql);
  if (found) return found;
  found = list.find(c => c.Telepon && String(c.Telepon).trim().toLowerCase() === ql);
  if (found) return found;
  const partials = list.filter(c =>
    (c.Kode && String(c.Kode).toLowerCase().includes(ql)) ||
    (c.Nama && String(c.Nama).toLowerCase().includes(ql))
  );
  return partials.length === 1 ? partials[0] : null;
}

function findProductByCodeOrBarcode(rawInput) {
  const q = String(rawInput || '').trim();
  if (!q) return null;
  const ql = q.toLowerCase();
  const prods = DB.Produk || [];

  let found = prods.find(p => p.SKU && String(p.SKU).trim().toLowerCase() === ql);
  if (found) return found;
  found = prods.find(p => p.Kode && String(p.Kode).trim().toLowerCase() === ql);
  if (found) return found;
  found = prods.find(p => {
    let gList = [];
    try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}
    return gList.some(g => g.barcode && String(g.barcode).trim().toLowerCase() === ql);
  });
  if (found) return found;
  found = prods.find(p => p.Nama && String(p.Nama).trim().toLowerCase() === ql);
  if (found) return found;

  const partials = prods.filter(p =>
    (p.SKU && String(p.SKU).toLowerCase().includes(ql)) ||
    (p.Kode && String(p.Kode).toLowerCase().includes(ql)) ||
    (p.Nama && String(p.Nama).toLowerCase().includes(ql))
  );
  return partials.length === 1 ? partials[0] : null;
}

function findBundlingByCodeOrBarcode(rawInput) {
  const q = String(rawInput || '').trim();
  if (!q) return null;
  const ql = q.toLowerCase();
  const tgl = today();
  const validList = (DB.Bundling || []).filter(b => {
    if (b.Status !== 'Aktif') return false;
    if (b.TanggalMulai && tgl < b.TanggalMulai) return false;
    if (b.TanggalSelesai && tgl > b.TanggalSelesai) return false;
    return true;
  });

  let found = validList.find(b => b.Barcode && String(b.Barcode).trim().toLowerCase() === ql);
  if (found) return found;
  found = validList.find(b => b.KodeBundling && String(b.KodeBundling).trim().toLowerCase() === ql);
  if (found) return found;
  return validList.find(b => b.NamaBundling && String(b.NamaBundling).trim().toLowerCase() === ql) || null;
}

function renderFormProductCells(prefix, prodOpts, focusTargetId, extraCallbackName = '') {
  return `
    <td class="td-wide">
      <input id="${prefix}_scan" list="globalProdDatalist" class="form-control scan-input"
        placeholder="Scan Barcode / Kode / SKU..."
        onkeydown="handleGenericScanKey(event, '${prefix}', '${focusTargetId}', '${extraCallbackName}')"
        onchange="handleGenericScanChange('${prefix}', '${focusTargetId}', '${extraCallbackName}')">
    </td>
    <td class="td-wide">
      <select id="${prefix}_ProdukID" class="form-control" onchange="syncScanFromSelect('${prefix}', '${extraCallbackName}')">
        ${prodOpts}
      </select>
    </td>
  `;
}

function handleGenericScanKey(e, prefix, focusTargetId, extraCallbackName) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const input = document.getElementById(prefix + '_scan');
  const p = findProductByCodeOrBarcode(input.value);
  if (!p) {
    toast('Barcode / Kode produk tidak ditemukan!');
    input.select();
    return;
  }
  applyScannedProductToForm(p, prefix, focusTargetId, extraCallbackName);
}

function handleGenericScanChange(prefix, focusTargetId, extraCallbackName) {
  const input = document.getElementById(prefix + '_scan');
  if (!input || !input.value.trim()) return;
  const p = findProductByCodeOrBarcode(input.value);
  if (p) applyScannedProductToForm(p, prefix, focusTargetId, extraCallbackName);
}

function applyScannedProductToForm(p, prefix, focusTargetId, extraCallbackName) {
  const sel = document.getElementById(prefix + '_ProdukID');
  const scanEl = document.getElementById(prefix + '_scan');
  if (sel) sel.value = p.ID;
  if (scanEl) scanEl.value = p.SKU || p.Kode || '';
  if (extraCallbackName && typeof window[extraCallbackName] === 'function') {
    window[extraCallbackName](p);
  }
  toast(`${p.Nama} (${p.SKU || p.Kode})`);
  const target = document.getElementById(focusTargetId);
  if (target) {
    target.focus();
    if (typeof target.select === 'function') target.select();
  }
}

function syncScanFromSelect(prefix, extraCallbackName) {
  const sel = document.getElementById(prefix + '_ProdukID');
  const scanEl = document.getElementById(prefix + '_scan');
  const p = (DB.Produk || []).find(x => x.ID === sel?.value);
  if (p) {
    if (scanEl) scanEl.value = p.SKU || p.Kode || '';
    if (extraCallbackName && typeof window[extraCallbackName] === 'function') {
      window[extraCallbackName](p);
    }
  }
}

/* --- UNIFIED TAB BAR (SERAGAM DI SEMUA MENU) --- */
function renderSubTabBar(listTitle, count = 0, formTitle = 'Input Data') {
  return `
    <div class="prod-tabs-bar">
      <button type="button" id="tabBtn_list" class="prod-tab-btn ${SUB_TAB === 'list' ? 'active' : ''}" onclick="switchSubTab('list')">
        <i class="fa-solid fa-list"></i>
        <span>${listTitle}</span>
        <span class="badge ${SUB_TAB === 'list' ? 'badge-amber' : 'badge-blue'}">${count}</span>
      </button>
      <button type="button" id="tabBtn_form" class="prod-tab-btn ${SUB_TAB === 'form' ? 'active' : ''}" onclick="switchSubTab('form')">
        <i class="fa-solid fa-pen-to-square"></i>
        <span id="tabFormLabel">${formTitle}</span>
      </button>
    </div>
  `;
}

function switchSubTab(tab, isEdit = false) {
  SUB_TAB = tab;
  const btnList = document.getElementById('tabBtn_list');
  const btnForm = document.getElementById('tabBtn_form');
  const panList = document.getElementById('tabPanel_list');
  const panForm = document.getElementById('tabPanel_form');
  const lbl = document.getElementById('tabFormLabel');
  if (btnList && btnForm && panList && panForm) {
    btnList.classList.toggle('active', tab === 'list');
    btnForm.classList.toggle('active', tab === 'form');
    panList.style.display = tab === 'list' ? 'block' : 'none';
    panForm.style.display = tab === 'form' ? 'block' : 'none';
    if (lbl) lbl.innerText = isEdit ? 'Edit Data' : 'Input Data';
  }
}

function closeFormTab() {
  EDIT_POS_ID = null;
  POS_CART = [];
  SELECTED_POS_ITEM = null;
  SUB_TAB = 'list';
  navigate(CURRENT_PAGE, true);
}

/* --- AUTH & SESSION --- */
function updateUserBadge() {
  const badge = document.getElementById('userBadge');
  if (badge && USER) {
    badge.innerText = USER.Nama || USER.Username || 'User';
  }
}

function enterApp(userObj) {
  USER = userObj;
  cleanJumPosCloudText();
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('appView').style.display = 'block';
  updateUserBadge();
  renderSidebar();
  refreshAllData();
}

async function handleLogin(e) {
  e.preventDefault();
  showLoader(true, 'Memverifikasi akun database...');
  const email = document.getElementById('loginEmail').value;
  const pass = document.getElementById('loginPass').value;
  const res = await API.login(email, pass);
  if (res.success) {
    enterApp(res.user);
  } else {
    showLoader(false);
    showAlertModal(res.message, 'Login Gagal');
  }
}

async function logout() {
  await API.logout();
  USER = null;
  if (typeof closeCekHarga === 'function') closeCekHarga(true);
  document.getElementById('appView').style.display = 'none';
  document.getElementById('loginView').style.display = 'flex';
  document.getElementById('loginPass').value = '';
}

window.addEventListener('DOMContentLoaded', async () => {
  cleanJumPosCloudText();
  showLoader(true, 'Memeriksa sesi login...');
  const activeUser = await API.checkSession();
  showLoader(false);
  if (activeUser) enterApp(activeUser);
});

async function refreshAllData() {
  showLoader(true, 'Sinkronisasi data...');
  try {
    DB = await API.getAllData();
    refreshGlobalProdDatalist();
    if (USER && DB.Users) {
      const updatedMe = DB.Users.find(u => u.ID === USER.ID);
      if (updatedMe) {
        USER = updatedMe;
        updateUserBadge();
      }
    }
    showLoader(false);
    navigate(CURRENT_PAGE, true);
    toast('Data tersinkronisasi');
  } catch (err) {
    showLoader(false);
    showAlertModal('Gagal menarik data: ' + (err.message || err), 'Koneksi Error');
  }
}

function hasAccess(menuId) {
  if (!USER) return false;
  const akses = String(USER.AksesMenu ?? USER.akses_menu ?? '').trim();
  if (akses.toUpperCase() === 'ALL') return true;

  // Fallback kompatibilitas hanya jika akun lama belum pernah disetting AksesMenu-nya
  const legacyRole = String(USER.Role || USER.role || '').trim().toLowerCase();
  if (!akses && (legacyRole === 'admin' || legacyRole === 'owner')) return true;

  const allowed = akses.split(',').map(s => s.trim()).filter(Boolean);
  return allowed.includes(menuId);
}

function getFirstAllowedMenuId() {
  const allItems = MENU_CONFIG.flatMap(g => g.items);
  const first = allItems.find(it => hasAccess(it.id));
  return first ? first.id : null;
}

function renderSidebar() {
  let html = '';
  MENU_CONFIG.forEach(g => {
    const allowed = g.items.filter(it => hasAccess(it.id));
    if (allowed.length === 0) return;
    html += `<div class="nav-group">${g.group}</div>`;
    allowed.forEach(it => {
      html += `<div class="nav-item ${CURRENT_PAGE === it.id ? 'active' : ''}" onclick="navigate('${it.id}')">
        <i class="fa-solid ${it.icon}"></i> <span>${it.label}</span>
      </div>`;
    });
  });
  document.getElementById('sidebarMenu').innerHTML = html;
}

function navigate(pageId, keepSubTab = false) {
  if (!hasAccess(pageId)) {
    const fallbackId = getFirstAllowedMenuId();
    if (!fallbackId) {
      renderSidebar();
      document.getElementById('pageTitle').innerText = 'Akses Dibatasi';
      document.getElementById('mainContent').innerHTML = `
        <div class="card" style="max-width:480px; margin:20px auto; text-align:center;">
          <h3 style="margin-bottom:8px;">Belum Ada Fitur yang Diizinkan</h3>
          <p style="color:var(--muted); font-size:13.5px;">Akun Anda belum memiliki hak akses fitur apa pun. Hubungi Admin untuk mencentang fitur di menu <b>User Akses</b>.</p>
        </div>
      `;
      return;
    }
    pageId = fallbackId;
    keepSubTab = false;
  }

  if (!keepSubTab) {
    SUB_TAB = 'form';
    EDIT_POS_ID = null;
    POS_CART = [];
    SELECTED_POS_ITEM = null;
    if (pageId === 'produk' && typeof PROD_TAB !== 'undefined') PROD_TAB = 'form';
    if (pageId === 'customer' && typeof CUST_TAB !== 'undefined') CUST_TAB = 'form';
  }
  if (pageId !== 'cek_harga' && typeof closeCekHarga === 'function') {
    closeCekHarga(true);
  }
  CURRENT_PAGE = pageId;
  document.getElementById('sidebar').classList.remove('open');
  renderSidebar();
  refreshGlobalProdDatalist();
  const item = MENU_CONFIG.flatMap(g => g.items).find(i => i.id === pageId);
  document.getElementById('pageTitle').innerText = item ? item.label : 'Dashboard';

  const pages = {
    dashboard: renderDashboard,
    kategori: renderKategori,
    produk: renderProduk,
    customer: renderCustomer,
    supplier: renderSupplier,
    cek_harga: renderCekHarga,
    kasir: renderKasir,
    retur_jual: renderReturJual,
    pembelian: renderPembelian,
    retur_beli: renderReturBeli,
    setoran_kasir: renderSetoranKasir,
    reset_stock: renderResetStock,
    opname: renderOpname,
    revisi: renderRevisi,
    po_pareto: renderPOPareto,
    lap_kasir: renderLapKasir,
    lap_penjualan: renderLapPenjualan,
    lap_barang: renderLapBarang,
    lap_customer: renderLapCustomer,
    lap_mutasi: renderLapMutasi,
    lap_harga: renderLapHarga,
    lap_logproduk: renderLapLogProduk,
    lap_nilaistok: renderLapNilaiStok,
    setting_pembayaran: renderSettingPembayaran,
    setting_stok: renderSettingStok,
    printer: renderPrinter,
    users: renderUsers,
    ganti_password: renderGantiPassword
  };
  if (pages[pageId]) pages[pageId]();

  if (pageId === 'kasir' && !keepSubTab && !EDIT_POS_ID) {
    openShiftPromptModal();
  }
}

/* --- SETTING ATURAN PENJUALAN STOK <= 0 --- */
function renderSettingStok() {
  const policy = getStockSellPolicy();
  document.getElementById('mainContent').innerHTML = `
    <div class="card" style="max-width:720px;">
      <div class="card-header">
        <div class="card-title"><i class="fa-solid fa-sliders"></i> Setting Penjualan & Kontrol Stok</div>
      </div>
      <p style="color:var(--muted); margin-bottom:16px; line-height:1.6;">
        Atur perilaku kasir saat produk bertipe <b>Barang</b> memiliki stok <b>0 / minus</b> atau jumlah beli melebihi sisa stok di sistem.
      </p>
      <div style="display:flex; flex-direction:column; gap:12px;">
        <label class="policy-option-card ${policy === 'block' ? 'active' : ''}" onclick="selectStockPolicyRadio('block')">
          <input type="radio" name="stockPolicy" id="pol_block" value="block" ${policy === 'block' ? 'checked' : ''}>
          <div>
            <div style="font-weight:700; font-size:14px; color:var(--secondary);">1. Jangan jual jika stok &le; 0 (Blokir Otomatis)</div>
            <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">
              Kasir tidak dapat menambahkan barang ke keranjang atau menyelesaikan transaksi jika stok barang 0 atau kurang dari qty yang dibeli.
            </div>
          </div>
        </label>

        <label class="policy-option-card ${policy === 'warn' ? 'active' : ''}" onclick="selectStockPolicyRadio('warn')">
          <input type="radio" name="stockPolicy" id="pol_warn" value="warn" ${policy === 'warn' ? 'checked' : ''}>
          <div>
            <div style="font-weight:700; font-size:14px; color:var(--secondary);">2. Bisa jual jika stok &le; 0 dengan peringatan</div>
            <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">
              Transaksi tetap diperbolehkan (stok akan menjadi minus), namun kasir mendapat peringatan visual di keranjang serta konfirmasi sebelum cetak struk.
            </div>
          </div>
        </label>
      </div>
      <div class="form-actions" style="margin-top:18px;">
        <button type="button" class="btn btn-primary" onclick="saveSettingStok()"><i class="fa-solid fa-save"></i> Simpan Pengaturan</button>
      </div>
    </div>
  `;
}

function selectStockPolicyRadio(val) {
  const el = document.getElementById('pol_' + val);
  if (el) el.checked = true;
  document.querySelectorAll('.policy-option-card').forEach(c => c.classList.remove('active'));
  el?.closest('.policy-option-card')?.classList.add('active');
}

function saveSettingStok() {
  const isWarn = document.getElementById('pol_warn')?.checked;
  const val = isWarn ? 'warn' : 'block';
  setStockSellPolicy(val);
  toast(val === 'block' ? 'Pengaturan disimpan: Blokir penjualan jika stok <= 0' : 'Pengaturan disimpan: Izinkan jual dengan peringatan');
  renderSettingStok();
}

async function submitCRUD(sheetName, record, onDone) {
  showLoader(true, 'Menyimpan data...');
  const res = await API.saveRecord(sheetName, record, USER.Nama);
  showLoader(false);
  if (res.success) {
    DB = res.data;
    refreshGlobalProdDatalist();
    if (USER && DB.Users) {
      const updatedMe = DB.Users.find(u => u.ID === USER.ID);
      if (updatedMe) {
        USER = updatedMe;
        updateUserBadge();
      }
    }
    toast('Data berhasil disimpan!');
    if (onDone) {
      onDone(res);
    } else {
      SUB_TAB = 'list';
      navigate(CURRENT_PAGE, true);
    }
  } else {
    showAlertModal('Gagal menyimpan: ' + res.message, 'Error');
  }
}

function confirmDelete(sheetName, id) {
  showConfirmModal('Yakin ingin menghapus data ini?', async () => {
    showLoader(true, 'Menghapus data...');
    const res = await API.deleteRecord(sheetName, id, USER.Nama);
    showLoader(false);
    if (res.success) {
      DB = res.data;
      refreshGlobalProdDatalist();
      toast('Data berhasil dihapus!');
      SUB_TAB = 'list';
      navigate(CURRENT_PAGE, true);
    } else {
      showAlertModal('Gagal menghapus: ' + res.message, 'Error');
    }
  }, 'Konfirmasi Hapus');
}

function editSimple(sheetName, prefix, id) {
  const row = (DB[sheetName] || []).find(x => x.ID === id);
  if (!row) return;
  switchSubTab('form', true);
  Object.keys(row).forEach(k => {
    const el = document.getElementById(prefix + k);
    if (el) el.value = row[k];
  });
  if (row.ProdukID) {
    const p = (DB.Produk || []).find(x => x.ID === row.ProdukID);
    const scanEl = document.getElementById(prefix + 'scan');
    if (p && scanEl) scanEl.value = p.SKU || p.Kode || '';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderDashboard() {
  const totJual = (DB.Penjualan || []).reduce((s, r) => s + Number(r.Total || 0), 0);
  const totNilaiStok = (DB.Produk || []).filter(p => p.Tipe === 'Barang').reduce((s, p) => s + (Number(p.Stok) * Number(p.HPP)), 0);
  document.getElementById('mainContent').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Penjualan</div><div class="kpi-val">${rp(totJual)}</div></div>
      <div class="kpi-card" style="border-left-color:var(--success)"><div class="kpi-label">Nilai Aset Stok</div><div class="kpi-val">${rp(totNilaiStok)}</div></div>
      <div class="kpi-card" style="border-left-color:var(--warning)"><div class="kpi-label">Total Data Produk</div><div class="kpi-val">${(DB.Produk||[]).length}</div></div>
      <div class="kpi-card" style="border-left-color:#8b5cf6"><div class="kpi-label">Promo & Bundling</div><div class="kpi-val">${(DB.Promo||[]).length + (DB.Bundling||[]).length}</div></div>
    </div>
    <div class="card">
      <div class="card-header">
        <div class="card-title">Transaksi Penjualan Terbaru</div>
        ${hasAccess('cek_harga') ? `<button class="btn btn-primary btn-sm" onclick="navigate('cek_harga')"><i class="fa-solid fa-barcode"></i> Buka Mode Cek Harga Pelanggan</button>` : ''}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>No Invoice</th><th>Tgl Faktur</th><th>Shift</th><th>Customer</th><th>Metode</th><th>Kasir</th><th>Total</th></tr></thead>
          <tbody>
            ${(DB.Penjualan || []).slice(-5).reverse().map(r => `
              <tr><td><b>${r.NoFaktur}</b></td><td>${r.TanggalFaktur || r.Tanggal}</td><td><span class="badge badge-blue">${r.Shift || 'Shift 1'}</span></td><td>${r.CustomerNama}</td><td>${r.MetodeBayar || 'Tunai'}</td><td>${r.Kasir}</td><td><b>${rp(r.Total)}</b></td></tr>
            `).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Belum ada transaksi penjualan.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
