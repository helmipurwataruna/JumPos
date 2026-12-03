/* ============================================================================
   JS_CORE.JS - STATE, NAVIGASI, SCANNER, DIALOG & DASHBOARD
   ============================================================================ */
let DB = {};
let USER = null;
let CURRENT_PAGE = 'dashboard';
let SUB_TAB = 'form';
let POS_CART = [];
let EDIT_POS_ID = null;
let SELECTED_POS_ITEM = null;

const MENU_CONFIG = [
  { group: 'Utama', items: [
    { id: 'dashboard', label: 'Dashboard', icon: 'fa-gauge-high' }
  ]},
  { group: 'Transaksi Kasir', items: [
    { id: 'kasir', label: 'Kasir Penjualan', icon: 'fa-cart-shopping' },
    { id: 'retur_jual', label: 'Retur Penjualan', icon: 'fa-rotate-left' },
    { id: 'pembelian', label: 'Input Pembelian', icon: 'fa-truck-ramp-box' },
    { id: 'retur_beli', label: 'Retur Pembelian', icon: 'fa-arrow-up-from-bracket' }
  ]},
  { group: 'Master Data', items: [
    { id: 'kategori', label: 'Kategori Produk', icon: 'fa-layer-group' },
    { id: 'produk', label: 'Data Produk', icon: 'fa-boxes-stacked' },
    { id: 'customer', label: 'Data Customer', icon: 'fa-users' },
    { id: 'supplier', label: 'Data Supplier', icon: 'fa-truck' }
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
    { id: 'printer', label: 'Setting Printer', icon: 'fa-print' },
    { id: 'users', label: 'User Akses', icon: 'fa-user-shield' },
    { id: 'ganti_password', label: 'Setting Password', icon: 'fa-key' }
  ]}
];

const rp = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
const today = () => new Date().toISOString().split('T')[0];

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
  }
  return '';
}

function refreshGlobalProdDatalist() {
  const dl = document.getElementById('globalProdDatalist');
  if (!dl) return;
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

function findProductByCodeOrBarcode(rawInput) {
  const q = String(rawInput || '').trim();
  if (!q) return null;
  const ql = q.toLowerCase();
  const prods = DB.Produk || [];

  let found = prods.find(p => p.SKU && String(p.SKU).trim().toLowerCase() === ql);
  if (found) return found;
  found = prods.find(p => p.Kode && String(p.Kode).trim().toLowerCase() === ql);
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

function renderSubTabBar(listTitle, count = 0) {
  return `
    <div class="acc-tab-bar">
      <div id="tabBtn_list" class="acc-tab-list ${SUB_TAB === 'list' ? 'active' : ''}" onclick="switchSubTab('list')">
        <i class="fa-solid fa-list-ul"></i>
        <span>${listTitle}</span>
        <span class="badge" style="background:rgba(0,0,0,0.12); color:inherit; margin-left:2px;">${count}</span>
      </div>
      <div id="tabBtn_form" class="acc-tab-form ${SUB_TAB === 'form' ? 'active' : ''}" onclick="switchSubTab('form')">
        <i class="fa-solid fa-file-circle-plus"></i>
        <span id="tabFormLabel">Data Baru</span>
        <span class="acc-tab-close" title="Tutup / Kembali ke Daftar" onclick="event.stopPropagation(); closeFormTab();">
          <i class="fa-solid fa-xmark"></i>
        </span>
      </div>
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
    if (lbl) lbl.innerText = isEdit ? 'Edit Data' : 'Data Baru';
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
function enterApp(userObj) {
  USER = userObj;
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('appView').style.display = 'block';
  document.getElementById('userBadge').innerText = `${USER.Nama} (${USER.Role})`;
  renderSidebar();
  refreshAllData();
}

async function handleLogin(e) {
  e.preventDefault();
  showLoader(true, 'Memverifikasi akun Supabase...');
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
  document.getElementById('appView').style.display = 'none';
  document.getElementById('loginView').style.display = 'flex';
  document.getElementById('loginPass').value = '';
}

window.addEventListener('DOMContentLoaded', async () => {
  showLoader(true, 'Memeriksa sesi login...');
  const activeUser = await API.checkSession();
  showLoader(false);
  if (activeUser) enterApp(activeUser);
});

async function refreshAllData() {
  showLoader(true, 'Sinkronisasi Supabase...');
  try {
    DB = await API.getAllData();
    refreshGlobalProdDatalist();
    if (USER && DB.Users) {
      const updatedMe = DB.Users.find(u => u.ID === USER.ID);
      if (updatedMe) {
        USER = updatedMe;
        document.getElementById('userBadge').innerText = `${USER.Nama} (${USER.Role})`;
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
  const role = String(USER.Role || USER.role || '').trim().toLowerCase();
  const akses = USER.AksesMenu ?? USER.akses_menu ?? '';
  if (role === 'admin' || role === 'owner' || String(akses).trim().toUpperCase() === 'ALL') {
    return true;
  }
  const allowed = String(akses).split(',').map(s => s.trim());
  if (menuId === 'kategori' && allowed.includes('produk')) return true;
  return allowed.includes(menuId);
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
  if (!keepSubTab) {
    SUB_TAB = 'form';
    EDIT_POS_ID = null;
    POS_CART = [];
    SELECTED_POS_ITEM = null;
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
    kasir: renderKasir,
    retur_jual: renderReturJual,
    pembelian: renderPembelian,
    retur_beli: renderReturBeli,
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
    printer: renderPrinter,
    users: renderUsers,
    ganti_password: renderGantiPassword
  };
  if (pages[pageId]) pages[pageId]();
}

async function submitCRUD(sheetName, record, onDone) {
  showLoader(true, 'Menyimpan data ke Supabase...');
  const res = await API.saveRecord(sheetName, record, USER.Nama);
  showLoader(false);
  if (res.success) {
    DB = res.data;
    refreshGlobalProdDatalist();
    if (USER && DB.Users) {
      const updatedMe = DB.Users.find(u => u.ID === USER.ID);
      if (updatedMe) {
        USER = updatedMe;
        document.getElementById('userBadge').innerText = `${USER.Nama} (${USER.Role})`;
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
      <div class="card-header"><div class="card-title">Transaksi Penjualan Terbaru</div></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>No Faktur</th><th>Tanggal</th><th>Customer</th><th>Kasir</th><th>Total</th></tr></thead>
          <tbody>
            ${(DB.Penjualan || []).slice(-5).reverse().map(r => `
              <tr><td><b>${r.NoFaktur}</b></td><td>${r.Tanggal}</td><td>${r.CustomerNama}</td><td>${r.Kasir}</td><td><b>${rp(r.Total)}</b></td></tr>
            `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">Belum ada transaksi penjualan.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

