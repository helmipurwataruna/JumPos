/* ============================================================================
   JS_INVENTORY.JS - RESET STOCK, STOCK OPNAME, REVISI STOCK,
   & PURCHASE ORDER BERBASIS ANALISIS PARETO (AUTO-REPLENISHMENT)
   ============================================================================ */

/* --- 1. RESET STOCK (SEMUA / PER KATEGORI / PILIH MANUAL) --- */
function renderResetStock() {
  const kats = [...new Set((DB.Kategori || []).map(k => k.Nama).concat((DB.Produk || []).map(p => p.Kategori)).filter(Boolean))];
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title"><i class="fa-solid fa-eraser"></i> Reset Stock Barang Menjadi 0</div></div>
      <div class="danger-banner">
        <b>Perhatian:</b> Fitur ini akan mengubah stok barang terpilih menjadi <b>0</b>. Seluruh perubahan otomatis dicatat ke riwayat <b>Stock Opname</b> dan <b>Mutasi / Kartu Stok</b> sehingga aman untuk audit.
      </div>
      <div class="form-grid-12" style="margin-bottom:14px;">
        <div class="form-group col-3">
          <label>Mode Reset</label>
          <select id="rst_mode" class="form-control" onchange="filterResetStockList()">
            <option value="all">Reset Semua Barang (Stok ≠ 0)</option>
            <option value="kategori">Reset Per Kategori</option>
            <option value="manual">Pilih Barang Manual</option>
          </select>
        </div>
        <div class="form-group col-3" id="rst_kat_wrap" style="display:none;">
          <label>Pilih Kategori</label>
          <select id="rst_kat" class="form-control" onchange="filterResetStockList()">
            <option value="">-- Pilih Kategori --</option>
            ${kats.map(k => `<option value="${k}">${k}</option>`).join('')}
          </select>
        </div>
        <div class="form-group col-2">
          <label>Tanggal Reset</label>
          <input type="date" id="rst_tgl" class="form-control" value="${today()}">
        </div>
        <div class="form-group col-4">
          <label>Alasan Reset (Wajib Diisi)</label>
          <input id="rst_alasan" class="form-control" placeholder="cth: Tutup buku akhir tahun / Opname massal">
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
        <div id="rst_summary" style="font-weight:600; color:var(--secondary);"></div>
        <button class="btn btn-danger" onclick="executeResetStock()"><i class="fa-solid fa-eraser"></i> Jalankan Reset Stock ke 0</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:40px;"><input type="checkbox" id="rst_chk_all" onchange="toggleAllResetChecks(this.checked)"></th>
              <th>Kode</th><th>SKU</th><th>Nama Barang</th><th>Kategori</th><th>Stok Saat Ini</th><th>Stok Setelah Reset</th>
            </tr>
          </thead>
          <tbody id="rst_tbody"></tbody>
        </table>
      </div>
    </div>
  `;
  filterResetStockList();
}

function filterResetStockList() {
  const mode = document.getElementById('rst_mode')?.value || 'all';
  const katWrap = document.getElementById('rst_kat_wrap');
  const katVal = document.getElementById('rst_kat')?.value || '';
  if (katWrap) katWrap.style.display = mode === 'kategori' ? 'flex' : 'none';

  let brg = (DB.Produk || []).filter(p => p.Tipe === 'Barang' && Number(p.Stok) !== 0);
  if (mode === 'kategori') {
    brg = katVal ? brg.filter(p => p.Kategori === katVal) : [];
  }

  const autoChecked = (mode !== 'manual');
  const tbody = document.getElementById('rst_tbody');
  if (!tbody) return;
  tbody.innerHTML = brg.length ? brg.map(p => `
    <tr>
      <td><input type="checkbox" class="rst-chk" data-id="${p.ID}" data-nama="${p.Nama}" data-stok="${p.Stok}" ${autoChecked ? 'checked' : ''} onchange="updateResetSummary()"></td>
      <td>${p.Kode}</td><td><code>${p.SKU || '-'}</code></td><td><b>${p.Nama}</b></td><td>${p.Kategori}</td>
      <td><span class="badge ${Number(p.Stok) < 0 ? 'badge-red' : 'badge-amber'}">${p.Stok} ${p.Satuan}</span></td>
      <td><span class="badge badge-green">0 ${p.Satuan}</span></td>
    </tr>
  `).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Tidak ada barang dengan stok ≠ 0 pada pilihan ini.</td></tr>';

  const chkAll = document.getElementById('rst_chk_all');
  if (chkAll) chkAll.checked = autoChecked && brg.length > 0;
  updateResetSummary();
}

function toggleAllResetChecks(checked) {
  document.querySelectorAll('.rst-chk').forEach(cb => cb.checked = checked);
  updateResetSummary();
}

function updateResetSummary() {
  const checked = Array.from(document.querySelectorAll('.rst-chk:checked'));
  const el = document.getElementById('rst_summary');
  if (el) el.innerHTML = `Dipilih: <span class="badge badge-red">${checked.length} barang</span> akan dinolkan menjadi 0.`;
}

function executeResetStock() {
  const checked = Array.from(document.querySelectorAll('.rst-chk:checked'));
  const alasan = (document.getElementById('rst_alasan')?.value || '').trim();
  const tgl = document.getElementById('rst_tgl')?.value || today();
  if (checked.length === 0) return showAlertModal('Pilih minimal 1 barang yang akan direset stoknya!');
  if (!alasan) return showAlertModal('Alasan Reset Stock wajib diisi untuk catatan audit!');

  const items = checked.map(cb => ({ id: cb.dataset.id, nama: cb.dataset.nama, stok: Number(cb.dataset.stok) }));
  showConfirmModal(`Yakin ingin mereset stok ${items.length} barang menjadi 0? Alasan: "${alasan}".`, async () => {
    showLoader(true, `Mereset stok ${items.length} barang...`);
    const res = await API.resetStockBulk(items, tgl, alasan, USER.Nama);
    showLoader(false);
    if (res.success) {
      DB = res.data;
      refreshGlobalProdDatalist();
      toast(`Berhasil reset ${res.count} barang (Ref: ${res.batchNo})`);
      renderResetStock();
    } else {
      showAlertModal('Gagal reset stok: ' + res.message, 'Error');
    }
  }, 'Konfirmasi Reset Stock');
}

/* --- 2. STOCK OPNAME --- */
function renderOpname() {
  const list = DB.StockOpname || [];
  const prodOpts = (DB.Produk || []).map(p => `<option value="${p.ID}">[${p.Kode}${p.SKU ? ' | ' + p.SKU : ''}] ${p.Nama} (Sistem: ${p.Stok})</option>`).join('');
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Riwayat Stock Opname', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Input Stock Opname</div></div>
        <form id="frmOP" onsubmit="saveOpname(event)">
          <input type="hidden" id="op_ID">
          <div class="table-wrap">
            <table class="form-table">
              <thead><tr><th>No Opname</th><th>Tanggal</th><th>Scan Barcode</th><th>Produk</th><th>Stok Sistem</th><th>Stok Fisik</th><th>Keterangan</th><th>Aksi</th></tr></thead>
              <tbody>
                <tr>
                  <td><input id="op_NoOpname" class="form-control" value="SO-${Date.now().toString().slice(-4)}" required></td>
                  <td><input type="date" id="op_Tanggal" class="form-control" value="${today()}" required></td>
                  ${renderFormProductCells('op', prodOpts, 'op_StokFisik', 'fillStokSistem')}
                  <td class="td-narrow"><input type="number" id="op_StokSistem" class="form-control" readonly></td>
                  <td class="td-narrow"><input type="number" id="op_StokFisik" class="form-control" required></td>
                  <td class="td-wide"><input id="op_Keterangan" class="form-control" placeholder="Keterangan"></td>
                  <td>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save"></i> Simpan</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('frmOP').reset(); document.getElementById('op_ID').value=''; fillStokSistem(); switchSubTab('form', false);">Reset</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Riwayat Stock Opname</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmOP').reset(); document.getElementById('op_ID').value=''; fillStokSistem(); switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Opname</th><th>Tanggal</th><th>Produk</th><th>Sistem</th><th>Fisik</th><th>Selisih</th><th>Keterangan</th><th>Petugas</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoOpname}</b></td><td>${r.Tanggal}</td><td>${r.ProdukNama}</td><td>${r.StokSistem}</td><td><b>${r.StokFisik}</b></td>
                <td><span class="badge ${r.Selisih<0?'badge-red':'badge-green'}">${r.Selisih}</span></td><td>${r.Keterangan || '-'}</td><td>${r.User || '-'}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  fillStokSistem();
}

function fillStokSistem() {
  const p = (DB.Produk || []).find(x => x.ID === document.getElementById('op_ProdukID')?.value);
  if (p) document.getElementById('op_StokSistem').value = p.Stok;
}

function saveOpname(e) {
  e.preventDefault();
  const pid = document.getElementById('op_ProdukID').value;
  const p = DB.Produk.find(x => x.ID === pid);
  const sys = Number(document.getElementById('op_StokSistem').value), fis = Number(document.getElementById('op_StokFisik').value);
  submitCRUD('StockOpname', {
    ID: document.getElementById('op_ID').value, NoOpname: document.getElementById('op_NoOpname').value,
    Tanggal: document.getElementById('op_Tanggal').value, ProdukID: pid, ProdukNama: p ? p.Nama : '',
    StokSistem: sys, StokFisik: fis, Selisih: fis - sys,
    Keterangan: document.getElementById('op_Keterangan').value, User: USER.Nama
  });
}

/* --- 3. REVISI STOCK --- */
function renderRevisi() {
  const list = DB.RevisiStock || [];
  const prodOpts = (DB.Produk || []).map(p => `<option value="${p.ID}">[${p.Kode}${p.SKU ? ' | ' + p.SKU : ''}] ${p.Nama} (Stok: ${p.Stok})</option>`).join('');
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Riwayat Revisi Stock', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Input Revisi Stock</div></div>
        <form id="frmRV" onsubmit="saveRevisi(event)">
          <input type="hidden" id="rv_ID">
          <div class="table-wrap">
            <table class="form-table">
              <thead><tr><th>No Revisi</th><th>Tanggal</th><th>Scan Barcode</th><th>Produk</th><th>Jenis</th><th>Qty</th><th>Alasan</th><th>Aksi</th></tr></thead>
              <tbody>
                <tr>
                  <td><input id="rv_NoRevisi" class="form-control" value="RV-${Date.now().toString().slice(-4)}" required></td>
                  <td><input type="date" id="rv_Tanggal" class="form-control" value="${today()}" required></td>
                  ${renderFormProductCells('rv', prodOpts, 'rv_Qty', '')}
                  <td><select id="rv_Jenis" class="form-control"><option value="Penambahan">Penambahan (+)</option><option value="Pengurangan">Pengurangan (-)</option></select></td>
                  <td class="td-narrow"><input type="number" id="rv_Qty" class="form-control" value="1" min="1" required></td>
                  <td class="td-wide"><input id="rv_Alasan" class="form-control" placeholder="Alasan revisi" required></td>
                  <td>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save"></i> Simpan</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('frmRV').reset(); document.getElementById('rv_ID').value=''; switchSubTab('form', false);">Reset</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Riwayat Revisi Stock</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmRV').reset(); document.getElementById('rv_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Revisi</th><th>Tanggal</th><th>Produk</th><th>Jenis</th><th>Qty</th><th>Alasan</th><th>Petugas</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoRevisi}</b></td><td>${r.Tanggal}</td><td>${r.ProdukNama}</td>
                <td><span class="badge ${r.Jenis==='Penambahan'?'badge-green':'badge-red'}">${r.Jenis}</span></td>
                <td><b>${r.Qty}</b></td><td>${r.Alasan}</td><td>${r.User || '-'}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function saveRevisi(e) {
  e.preventDefault();
  const pid = document.getElementById('rv_ProdukID').value;
  const p = DB.Produk.find(x => x.ID === pid);
  submitCRUD('RevisiStock', {
    ID: document.getElementById('rv_ID').value, NoRevisi: document.getElementById('rv_NoRevisi').value,
    Tanggal: document.getElementById('rv_Tanggal').value, ProdukID: pid, ProdukNama: p ? p.Nama : '',
    Jenis: document.getElementById('rv_Jenis').value, Qty: Number(document.getElementById('rv_Qty').value),
    Alasan: document.getElementById('rv_Alasan').value, User: USER.Nama
  });
}

/* ============================================================================
   4. PURCHASE ORDER BERBASIS ANALISIS PARETO (AUTO-REPLENISHMENT)
   ============================================================================ */
let PO_PARETO_MODE = 'omset'; // 'omset' | 'freq'
let PO_ACTIVE_FILTER = 'all'; // 'all' | 'A' | 'B' | 'C' | 'need_order' | 'kritis' | 'deadstock'
let PO_GRID_ROWS = [];
let PO_PREVIEW_SNAPSHOT = null;

function ensurePOParetoStyles() {
  if (document.getElementById('poParetoCustomStyle')) return;
  const st = document.createElement('style');
  st.id = 'poParetoCustomStyle';
  st.textContent = `
    .po-wrap { display:flex; flex-direction:column; gap:12px; padding-bottom:84px; }
    .po-panel { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:14px 16px; box-shadow:0 1px 3px rgba(15,23,42,0.04); }
    .po-param-grid { display:grid; grid-template-columns:repeat(12, 1fr); gap:10px; align-items:end; }
    .po-col-4 { grid-column:span 4; }
    .po-col-2 { grid-column:span 2; }
    @media (max-width: 960px) { .po-col-4, .po-col-2 { grid-column:span 6; } }
    @media (max-width: 560px) { .po-col-4, .po-col-2 { grid-column:span 12; } }
    .po-kpi-grid { display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; }
    @media (max-width: 820px) { .po-kpi-grid { grid-template-columns:repeat(2, 1fr); } }
    .po-kpi-card { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; cursor:pointer; transition:0.15s; }
    .po-kpi-card:hover { transform:translateY(-1px); box-shadow:0 4px 10px rgba(15,23,42,0.06); }
    .po-mode-toggle { display:inline-flex; background:#f1f5f9; padding:3px; border-radius:9px; gap:3px; }
    .po-mode-btn { border:none; background:transparent; padding:5px 11px; border-radius:7px; font-size:12px; font-weight:700; color:#475569; cursor:pointer; }
    .po-mode-btn.active { background:#fff; color:#1d4ed8; box-shadow:0 1px 2px rgba(0,0,0,0.08); }
    .po-safety-tag { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:8px; font-size:11.5px; font-weight:700; }
    .po-safety-tag input { width:44px; text-align:center; border-radius:5px; border:1px solid #cbd5e1; padding:2px 4px; font-weight:700; background:#fff; }
    .po-pill { border:1px solid #cbd5e1; background:#fff; color:#475569; padding:5px 11px; border-radius:9px; font-size:12px; font-weight:700; cursor:pointer; }
    .po-pill.active { background:#0f172a; color:#fff; border-color:#0f172a; }
    .po-qty-box { display:inline-flex; align-items:center; gap:4px; }
    .po-step-btn { width:26px; height:28px; border:1px solid #cbd5e1; background:#fff; border-radius:6px; font-weight:700; cursor:pointer; }
    .po-step-btn:hover { background:#f1f5f9; }
    .po-qty-inp { width:56px; height:28px; text-align:center; border:1px solid #cbd5e1; border-radius:6px; font-weight:700; font-size:13px; }
    .po-qty-inp.checked { border-color:#2563eb; color:#1e3a8a; background:#eff6ff; }
    .po-sticky-footer { position:sticky; bottom:0; z-index:20; background:rgba(255,255,255,0.97); backdrop-filter:blur(6px); border:1px solid #cbd5e1; border-radius:12px; padding:12px 16px; box-shadow:0 -4px 16px rgba(15,23,42,0.08); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
    .po-budget-track { width:100%; height:6px; background:#e2e8f0; border-radius:999px; overflow:hidden; margin-top:4px; }
    .po-budget-fill { height:100%; background:#2563eb; transition:width 0.25s; }
    .po-modal-bg { position:fixed; inset:0; z-index:999; background:rgba(15,23,42,0.6); display:none; align-items:center; justify-content:center; padding:16px; }
    .po-modal-box { background:#fff; border-radius:14px; width:100%; max-width:820px; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 20px 40px rgba(0,0,0,0.25); }
    @media print {
      body * { visibility:hidden !important; }
      #poPrintableDoc, #poPrintableDoc * { visibility:visible !important; }
      #poPrintableDoc { position:fixed !important; left:0 !important; top:0 !important; width:100% !important; padding:12px !important; background:#fff !important; }
    }
  `;
  document.head.appendChild(st);
}

function getGroupedPOHistory() {
  const raw = DB.PurchaseOrder || [];
  const map = {};
  raw.forEach(r => {
    const key = r.NoPO || r.ID;
    if (!map[key]) {
      map[key] = {
        noPO: r.NoPO || r.ID,
        tanggal: r.Tanggal || '-',
        supplier: r.Supplier || '-',
        status: r.Status || 'Aktif',
        totalEstimasi: 0,
        totalQtyPcs: 0,
        items: []
      };
    }
    map[key].items.push(r);
    map[key].totalEstimasi += Math.round(Number(r.TotalEstimasi) || 0);
    map[key].totalQtyPcs += Number(r.QtyOrder) || 0;
    if (r.Status === 'Diterima') map[key].status = 'Diterima';
    else if (r.Status === 'Dibatalkan' && map[key].status !== 'Diterima') map[key].status = 'Dibatalkan';
  });
  return Object.values(map).reverse();
}

function getActiveOnOrderMap() {
  const map = {};
  (DB.PurchaseOrder || []).forEach(r => {
    const st = String(r.Status || 'Aktif');
    if (st === 'Aktif' || st === 'Diajukan' || st === 'Disetujui') {
      map[r.ProdukID] = (map[r.ProdukID] || 0) + (Number(r.QtyOrder) || 0);
    }
  });
  return map;
}

function getAllKnownSuppliers() {
  const set = new Set();
  (DB.Supplier || []).forEach(s => { if (s.Nama) set.add(s.Nama.trim()); });
  (DB.Pembelian || []).forEach(pb => { if (pb.Supplier) set.add(pb.Supplier.trim()); });
  (DB.PurchaseOrder || []).forEach(po => { if (po.Supplier) set.add(po.Supplier.trim()); });
  return Array.from(set);
}

function renderPOPareto() {
  ensurePOParetoStyles();
  const groupedPOs = getGroupedPOHistory();
  const activePOs = groupedPOs.filter(g => g.status === 'Aktif' || g.status === 'Diajukan' || g.status === 'Disetujui');
  const suppliers = getAllKnownSuppliers();

  document.getElementById('mainContent').innerHTML = `
    <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap; align-items:center; justify-content:space-between;">
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" id="poTabBtn_form" class="btn ${SUB_TAB === 'form' ? 'btn-primary' : 'btn-outline'}" onclick="switchSubTab('form', false)">
          <i class="fa-solid fa-chart-line"></i> Buat PO & Analisis Pareto
        </button>
        <button type="button" id="poTabBtn_list" class="btn ${SUB_TAB === 'list' ? 'btn-primary' : 'btn-outline'}" onclick="switchSubTab('list', false)">
          <i class="fa-solid fa-truck-fast"></i> Riwayat PO Aktif (On Order)
          <span class="badge ${activePOs.length > 0 ? 'badge-amber' : 'badge-blue'}" style="margin-left:4px;">${activePOs.length} Aktif / ${groupedPOs.length} Total</span>
        </button>
      </div>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn btn-outline btn-sm" onclick="togglePOFormulaModal(true)"><i class="fa-solid fa-calculator"></i> Rumus Anti-Overstock</button>
      </div>
    </div>

    <!-- PANEL 1: FORM PO & ANALISIS PARETO -->
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="po-wrap">
        <!-- PARAMETER HEADER -->
        <div class="po-panel">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-bottom:10px; margin-bottom:12px; border-bottom:1px solid #f1f5f9;">
            <div style="font-weight:800; font-size:14px; color:#0f172a;">
              <i class="fa-solid fa-sliders" style="color:#2563eb; margin-right:6px;"></i>Parameter Pembuatan PO & Analisis Pareto
            </div>
            <div class="po-mode-toggle">
              <button type="button" id="poBtnModeOmset" class="po-mode-btn ${PO_PARETO_MODE === 'omset' ? 'active' : ''}" onclick="setPOParetoMode('omset')">
                <i class="fa-solid fa-rupiah-sign"></i> Pareto Omset
              </button>
              <button type="button" id="poBtnModeFreq" class="po-mode-btn ${PO_PARETO_MODE === 'freq' ? 'active' : ''}" onclick="setPOParetoMode('freq')">
                <i class="fa-solid fa-fire"></i> Pareto Frekuensi
              </button>
            </div>
          </div>

          <div class="po-param-grid">
            <div class="po-col-4">
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Filter / Tujuan Supplier</label>
              <select id="po_selSupplier" class="form-control" style="font-weight:700;" onchange="buildPOGridRows(true)">
                <option value="__ALL__">Semua Supplier (${(DB.Produk || []).filter(p => p.Tipe === 'Barang').length} Barang)</option>
                ${suppliers.map(s => `<option value="${s}">${s}</option>`).join('')}
              </select>
            </div>
            <div class="po-col-2">
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Lead Time (Hari)</label>
              <input type="number" id="po_inpLeadTime" class="form-control" min="0" max="60" value="2" oninput="recalcPOGrid(false)">
            </div>
            <div class="po-col-2">
              <label style="font-size:11.5px; font-weight:700; color:#1d4ed8; display:block; margin-bottom:4px;">Target Cover (Hari)</label>
              <input type="number" id="po_inpCoverDays" class="form-control" min="1" max="90" value="7" style="border-color:#93c5fd; background:#eff6ff; font-weight:700;" oninput="recalcPOGrid(false)">
            </div>
            <div class="po-col-2">
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Periode Analisis</label>
              <select id="po_selPeriode" class="form-control" onchange="buildPOGridRows(false)">
                <option value="14">14 Hari Terakhir</option>
                <option value="30" selected>30 Hari Terakhir</option>
                <option value="60">60 Hari Terakhir</option>
                <option value="90">90 Hari Terakhir</option>
              </select>
            </div>
            <div class="po-col-2">
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Batas Budget PO (Rp)</label>
              <input type="number" id="po_inpBudget" class="form-control" value="5000000" step="100000" min="0" oninput="updatePOFooterSummary()">
            </div>
          </div>

          <div style="margin-top:12px; padding-top:10px; border-top:1px solid #f1f5f9; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">
            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
              <span style="font-size:12px; font-weight:700; color:#475569;"><i class="fa-solid fa-shield-halved" style="color:#16a34a;"></i> Safety Stock per Kelas:</span>
              <span class="po-safety-tag" style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46;">
                Kelas A: <input type="number" id="po_safetyA" value="3" min="0" max="30" oninput="recalcPOGrid(false)"> hr
              </span>
              <span class="po-safety-tag" style="background:#fffbeb; border:1px solid #fde68a; color:#92400e;">
                Kelas B: <input type="number" id="po_safetyB" value="1" min="0" max="30" oninput="recalcPOGrid(false)"> hr
              </span>
              <span class="po-safety-tag" style="background:#f1f5f9; border:1px solid #cbd5e1; color:#334155;">
                Kelas C: <input type="number" id="po_safetyC" value="0" min="0" max="30" oninput="recalcPOGrid(false)"> hr
              </span>
            </div>
            <span id="po_supBadgeInfo" style="font-size:11.5px; color:#64748b;"></span>
          </div>
        </div>

        <!-- KPI RINGKASAN CEPAT -->
        <div class="po-kpi-grid">
          <div class="po-kpi-card" onclick="setPOQuickFilter('all')">
            <div style="font-size:11.5px; font-weight:700; color:#64748b;">Total SKU Dianalisis</div>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:4px;">
              <span id="po_kpiTotal" style="font-size:22px; font-weight:800; color:#0f172a;">0</span>
              <span id="po_kpiSplit" style="font-size:11.5px; font-weight:700; color:#64748b;">A:0 • B:0 • C:0</span>
            </div>
          </div>
          <div class="po-kpi-card" style="border-color:#fecdd3;" onclick="setPOQuickFilter('kritis')">
            <div style="font-size:11.5px; font-weight:700; color:#e11d48; display:flex; justify-content:space-between;">
              <span>Stok Kritis (&le; Lead Time)</span><i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:4px;">
              <span id="po_kpiKritis" style="font-size:22px; font-weight:800; color:#e11d48;">0</span>
              <span style="font-size:11px; color:#f43f5e; font-weight:600;">Klik filter &rarr;</span>
            </div>
          </div>
          <div class="po-kpi-card" style="border-color:#bfdbfe;" onclick="setPOQuickFilter('need_order')">
            <div style="font-size:11.5px; font-weight:700; color:#2563eb; display:flex; justify-content:space-between;">
              <span>Disarankan Order</span><i class="fa-solid fa-cart-plus"></i>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:4px;">
              <span id="po_kpiNeedOrder" style="font-size:22px; font-weight:800; color:#1d4ed8;">0</span>
              <span style="font-size:11px; color:#3b82f6; font-weight:600;">Item siap PO</span>
            </div>
          </div>
          <div class="po-kpi-card" onclick="setPOQuickFilter('deadstock')">
            <div style="font-size:11.5px; font-weight:700; color:#64748b; display:flex; justify-content:space-between;">
              <span>Aman / Dead Stock</span><i class="fa-solid fa-box-archive"></i>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:4px;">
              <span id="po_kpiDead" style="font-size:22px; font-weight:800; color:#334155;">0</span>
              <span style="font-size:11px; color:#94a3b8; font-weight:600;">Hindari order</span>
            </div>
          </div>
        </div>

        <!-- TOOLBAR FILTER, AKSI CEPAT & TABEL AUTO-REPLENISHMENT -->
        <div class="po-panel" style="padding:0; overflow:hidden;">
          <div style="padding:12px 14px; background:#f8fafc; border-bottom:1px solid #e2e8f0; display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px;">
              <div id="po_filterPills" style="display:flex; flex-wrap:wrap; gap:5px;">
                <button type="button" data-filter="all" class="po-pill active" onclick="setPOQuickFilter('all')">Semua</button>
                <button type="button" data-filter="A" class="po-pill" onclick="setPOQuickFilter('A')">Kelas A</button>
                <button type="button" data-filter="B" class="po-pill" onclick="setPOQuickFilter('B')">Kelas B</button>
                <button type="button" data-filter="C" class="po-pill" onclick="setPOQuickFilter('C')">Kelas C</button>
                <button type="button" data-filter="need_order" class="po-pill" style="border-color:#93c5fd; color:#1d4ed8;" onclick="setPOQuickFilter('need_order')">Perlu Order</button>
                <button type="button" data-filter="kritis" class="po-pill" style="border-color:#fda4af; color:#be123c;" onclick="setPOQuickFilter('kritis')">Kritis</button>
                <button type="button" data-filter="deadstock" class="po-pill" onclick="setPOQuickFilter('deadstock')">Dead Stock</button>
              </div>
              <div style="min-width:240px; flex:1; max-width:320px;">
                <input type="text" id="po_inpSearch" class="form-control" placeholder="Cari kode, SKU, atau nama barang..." oninput="renderPOGridTable()">
              </div>
            </div>

            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px;">
              <div style="display:flex; flex-wrap:wrap; gap:6px;">
                <button type="button" class="btn btn-success btn-sm" onclick="poQuickSelectClassACritical()"><i class="fa-solid fa-bolt"></i> Centang Kelas A Kritis</button>
                <button type="button" class="btn btn-primary btn-sm" onclick="poQuickSelectAllRecommended()"><i class="fa-solid fa-check-double"></i> Centang Semua Perlu Order</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="poResetQtyToSuggested()"><i class="fa-solid fa-wand-magic-sparkles"></i> Reset Qty ke Saran</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="poClearSelection()">Kosongkan Pilihan</button>
              </div>
              <span style="font-size:11px; color:#64748b;">Urutan otomatis: <b>Kelas A &rarr; B &rarr; C</b> lalu <b>Sisa Hari Paling Kritis</b></span>
            </div>
          </div>

          <div class="table-wrap" style="margin:0;">
            <table style="min-width:1050px;">
              <thead>
                <tr>
                  <th style="width:36px; text-align:center;"><input type="checkbox" id="po_chkAll" onchange="poToggleSelectAllVisible(this.checked)"></th>
                  <th>Produk & Indikator</th>
                  <th style="width:88px; text-align:center;">Pareto</th>
                  <th style="width:85px; text-align:right;">Jual/Hari<br><small style="font-weight:400; color:#64748b;">(ADS)</small></th>
                  <th style="width:115px; text-align:right;">Stok + PO Aktif<br><small style="font-weight:400; color:#64748b;">(On Hand + Order)</small></th>
                  <th style="width:110px; text-align:center;">Sisa Hari<br><small style="font-weight:400; color:#64748b;">(DoS)</small></th>
                  <th style="width:115px; text-align:right;">Saran Sistem</th>
                  <th style="width:130px; text-align:center;">Qty PO (Edit)</th>
                  <th style="width:135px;">Satuan Beli</th>
                  <th style="width:115px; text-align:right;">Harga Beli</th>
                  <th style="width:125px; text-align:right;">Subtotal</th>
                </tr>
              </thead>
              <tbody id="po_tableBody"></tbody>
            </table>
          </div>

          <div style="padding:10px 14px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; flex-wrap:wrap; gap:14px; font-size:11.5px; color:#475569;">
            <span><span class="badge badge-green">Kelas A</span> 70–80% Kontribusi (Pantang Kosong)</span>
            <span><span class="badge badge-amber">Kelas B</span> 15–20% Kontribusi (Seimbang)</span>
            <span><span class="badge badge-red">Kelas C</span> 5–10% Kontribusi (Hemat Modal)</span>
            <span><i class="fa-solid fa-clock-rotate-left" style="color:#d97706;"></i> <b>Pernah Kosong:</b> ADS dikoreksi dari hari stok kosong</span>
          </div>
        </div>

        <!-- STICKY FOOTER: KONTROL BUDGET & AKSI PO -->
        <div class="po-sticky-footer">
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:18px; flex:1;">
            <div>
              <div style="font-size:10.5px; font-weight:700; color:#64748b; text-transform:uppercase;">Item Terpilih</div>
              <div style="display:flex; align-items:center; gap:6px;">
                <span id="po_footSkuCount" style="font-size:16px; font-weight:800; color:#0f172a;">0 SKU</span>
                <span id="po_footClassDetail" class="badge badge-blue">A:0 • B:0 • C:0</span>
              </div>
            </div>

            <div style="flex:1; min-width:220px; max-width:360px;">
              <div style="display:flex; justify-content:space-between; font-size:11.5px;">
                <span style="font-weight:700; color:#475569;">Estimasi Total PO</span>
                <span id="po_footBudgetStatus" style="font-weight:700; color:#16a34a;">Aman dalam Budget</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px;">
                <span id="po_footGrandTotal" style="font-size:17px; font-weight:800; color:#1d4ed8;">Rp 0</span>
                <span id="po_footBudgetText" style="font-size:11px; color:#64748b;">dari Rp 5.000.000</span>
              </div>
              <div class="po-budget-track"><div id="po_footBudgetBar" class="po-budget-fill" style="width:0%;"></div></div>
            </div>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:8px;">
            <button type="button" class="btn btn-outline" onclick="exportCurrentPOToExcel()">
              <i class="fa-solid fa-file-excel" style="color:#16a34a;"></i> Download Excel
            </button>
            <button type="button" class="btn btn-outline" onclick="openPOPreviewModal()">
              <i class="fa-solid fa-print"></i> Preview & Cetak PO
            </button>
            <button type="button" class="btn btn-primary" onclick="saveActivePurchaseOrder()">
              <i class="fa-solid fa-floppy-disk"></i> Simpan PO Aktif (On Order)
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- PANEL 2: RIWAYAT PO AKTIF (STOK ON ORDER) & TERIMA BARANG OTOMATIS -->
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title"><i class="fa-solid fa-truck-fast" style="color:#2563eb;"></i> Riwayat Purchase Order & Stok On Order</div>
            <small style="color:#64748b;">PO berstatus <b>Aktif</b> otomatis dihitung sebagai <b>Stok On Order</b> pada kalkulasi Pareto agar tidak terjadi double-order.</small>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="switchSubTab('form', false)"><i class="fa-solid fa-plus"></i> Buat PO Baru</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No PO</th>
                <th>Tanggal</th>
                <th>Supplier</th>
                <th>Rincian Barang Dipesan</th>
                <th style="text-align:center;">Total SKU</th>
                <th style="text-align:right;">Total Qty (Pcs)</th>
                <th style="text-align:right;">Estimasi Total</th>
                <th style="text-align:center;">Status</th>
                <th>Aksi PO</th>
              </tr>
            </thead>
            <tbody>
              ${groupedPOs.length ? groupedPOs.map(g => {
                const isAktif = (g.status === 'Aktif' || g.status === 'Diajukan' || g.status === 'Disetujui');
                const stBadge = isAktif
                  ? `<span class="badge badge-blue"><i class="fa-solid fa-clock"></i> Aktif (On Order)</span>`
                  : (g.status === 'Diterima'
                    ? `<span class="badge badge-green"><i class="fa-solid fa-circle-check"></i> Diterima</span>`
                    : `<span class="badge badge-red">Dibatalkan</span>`);
                return `
                  <tr>
                    <td><b>${g.noPO}</b></td>
                    <td>${g.tanggal}</td>
                    <td><b>${g.supplier}</b></td>
                    <td>
                      <div style="max-width:340px; font-size:12px; line-height:1.45;">
                        ${g.items.map(it => `<div>• <b>${it.ProdukNama}</b> <span class="badge badge-amber" style="font-size:10px;">Kelas ${it.KelasPareto || 'C'}</span> (${it.QtyOrder} pcs @ ${rp(it.HargaEstimasi)})</div>`).join('')}
                      </div>
                    </td>
                    <td style="text-align:center;"><b>${g.items.length}</b></td>
                    <td style="text-align:right;"><b>${g.totalQtyPcs}</b></td>
                    <td style="text-align:right;"><b>${rp(g.totalEstimasi)}</b></td>
                    <td style="text-align:center;">${stBadge}</td>
                    <td>
                      <div style="display:flex; flex-wrap:wrap; gap:5px;">
                        ${isAktif ? `
                          <button type="button" class="btn btn-success btn-sm" title="Terima Barang & Otomatis Isi Input Pembelian" onclick="openPembelianFromPO('${g.noPO}')">
                            <i class="fa-solid fa-truck-ramp-box"></i> Terima Barang &rarr; Pembelian
                          </button>
                        ` : ''}
                        <button type="button" class="btn btn-primary btn-sm" title="Cetak / Salin WA PO" onclick="openSavedPOPreview('${g.noPO}')">
                          <i class="fa-solid fa-print"></i> Cetak
                        </button>
                        <button type="button" class="btn btn-outline btn-sm" title="Download Excel PO" onclick="exportSavedPOToExcel('${g.noPO}')">
                          <i class="fa-solid fa-file-excel" style="color:#16a34a;"></i> Excel
                        </button>
                        ${isAktif ? `
                          <button type="button" class="btn btn-danger btn-sm" title="Batalkan PO Aktif" onclick="cancelActivePO('${g.noPO}')">
                            <i class="fa-solid fa-ban"></i> Batal
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('') : '<tr><td colspan="9" style="text-align:center; color:#94a3b8; padding:24px;">Belum ada riwayat Purchase Order. Buat PO dari tab <b>Buat PO & Analisis Pareto</b>.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- MODAL PREVIEW & CETAK PO -->
    <div id="po_previewModal" class="po-modal-bg">
      <div class="po-modal-box">
        <div style="padding:14px 18px; border-bottom:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <b style="font-size:15px; color:#0f172a;"><i class="fa-solid fa-file-invoice" style="color:#2563eb; margin-right:6px;"></i>Preview Dokumen Purchase Order (PO)</b>
            <div style="font-size:11.5px; color:#64748b;">Siap cetak PDF, salin format WhatsApp ke supplier, download Excel, atau simpan ke PO Aktif</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="closePOPreviewModal()"><i class="fa-solid fa-xmark"></i></button>
        </div>

        <div id="poPrintableDoc" style="padding:20px; overflow-y:auto; flex:1; background:#fff; color:#0f172a; font-size:12.5px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; border-bottom:2px solid #0f172a; padding-bottom:12px; margin-bottom:14px;">
            <div>
              <div style="font-size:11px; font-weight:800; letter-spacing:1px; color:#2563eb;">PURCHASE ORDER (PO)</div>
              <div id="po_docToko" style="font-size:18px; font-weight:800; margin-top:2px;">TOKO JUMPOS</div>
              <div id="po_docTokoInfo" style="font-size:11.5px; color:#475569; margin-top:2px;">-</div>
            </div>
            <div style="text-align:right; font-size:12px; line-height:1.6;">
              <div>No. PO: <b id="po_docNo" style="font-size:13.5px;">-</b></div>
              <div>Tanggal PO: <b id="po_docTgl">-</b></div>
              <div>Est. Tiba: <b id="po_docEta">-</b></div>
            </div>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; margin-bottom:14px;">
            <div>
              <div style="font-size:10px; font-weight:700; color:#64748b; text-transform:uppercase;">Kepada Supplier:</div>
              <div id="po_docSupName" style="font-size:14px; font-weight:800; margin-top:2px;">-</div>
              <div id="po_docSupContact" style="font-size:11.5px; color:#475569; margin-top:2px;">-</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:10px; font-weight:700; color:#64748b; text-transform:uppercase;">Keterangan:</div>
              <div style="font-size:11.5px; color:#334155; margin-top:2px;">Mohon konfirmasi ketersediaan barang &amp; jadwal pengiriman.</div>
              <div id="po_docMeta" style="font-size:11.5px; font-weight:700; color:#1d4ed8; margin-top:4px;">-</div>
            </div>
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:12px;">
            <thead>
              <tr style="background:#1e293b; color:#fff;">
                <th style="padding:7px; border:1px solid #334155; width:36px; text-align:center;">No</th>
                <th style="padding:7px; border:1px solid #334155; text-align:left;">Kode / Nama Barang</th>
                <th style="padding:7px; border:1px solid #334155; width:64px; text-align:center;">Pareto</th>
                <th style="padding:7px; border:1px solid #334155; width:75px; text-align:center;">Qty Order</th>
                <th style="padding:7px; border:1px solid #334155; width:105px; text-align:center;">Satuan</th>
                <th style="padding:7px; border:1px solid #334155; width:105px; text-align:right;">Harga Est.</th>
                <th style="padding:7px; border:1px solid #334155; width:115px; text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody id="po_docItemsBody"></tbody>
            <tfoot>
              <tr style="background:#f1f5f9; font-weight:800;">
                <td colspan="6" style="padding:8px; border:1px solid #cbd5e1; text-align:right;">ESTIMASI TOTAL PO</td>
                <td id="po_docTotal" style="padding:8px; border:1px solid #cbd5e1; text-align:right; color:#1d4ed8; font-size:13.5px;">Rp 0</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div style="padding:12px 18px; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px;">
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            <button type="button" class="btn btn-success btn-sm" onclick="copyPOToWhatsApp()"><i class="fa-brands fa-whatsapp"></i> Salin Format WA</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="exportSnapshotPOToExcel()"><i class="fa-solid fa-file-excel" style="color:#16a34a;"></i> Download Excel</button>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="window.print()"><i class="fa-solid fa-print"></i> Cetak / PDF</button>
            <button type="button" id="po_btnSaveFromModal" class="btn btn-primary btn-sm" onclick="saveActivePurchaseOrder(true)"><i class="fa-solid fa-floppy-disk"></i> Simpan PO Aktif</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="closePOPreviewModal()">Tutup</button>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL RUMUS PERHITUNGAN -->
    <div id="po_formulaModal" class="po-modal-bg">
      <div class="po-modal-box" style="max-width:520px;">
        <div style="padding:14px 18px; border-bottom:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:space-between; align-items:center;">
          <b style="font-size:14px;"><i class="fa-solid fa-calculator" style="color:#2563eb; margin-right:6px;"></i>Logika Perhitungan Anti-Overstock</b>
          <button type="button" class="btn btn-outline btn-sm" onclick="togglePOFormulaModal(false)"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div style="padding:16px 18px; font-size:13px; line-height:1.6; color:#334155;">
          <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:10px 12px; font-family:monospace; font-size:12px; color:#1e3a8a; margin-bottom:10px;">
            Target Stok = ADS &times; (Lead Time + Target Cover + Safety Days)<br>
            Saran Order = Target Stok - (Stok Fisik + PO Aktif)
          </div>
          <ul style="padding-left:18px; margin:0; display:flex; flex-direction:column; gap:6px;">
            <li><b>Kelas A (Pantang Kosong):</b> Mendapat Safety Stock tertinggi &amp; pembulatan satuan beli ke atas (<i>ceil</i>) agar stok tidak pernah habis.</li>
            <li><b>Kelas B (Seimbang):</b> Pembulatan standar sesuai kebutuhan target hari stok.</li>
            <li><b>Kelas C (Anti Overstock):</b> Safety Stock 0 hari. Jika barang masuk kategori <i>Dead Stock</i> (0 terjual selama periode analisis), saran otomatis <b>0</b>.</li>
            <li><b>Koreksi Pernah Kosong:</b> Jika barang sempat habis beberapa hari di kartu stok, ADS dihitung dari hari aktif stok tersedia agar saran tidak kekecilan.</li>
          </ul>
        </div>
        <div style="padding:10px 18px; border-top:1px solid #e2e8f0; background:#f8fafc; text-align:right;">
          <button type="button" class="btn btn-primary btn-sm" onclick="togglePOFormulaModal(false)">Mengerti</button>
        </div>
      </div>
    </div>
  `;

  buildPOGridRows(true);
}

function setPOParetoMode(mode) {
  PO_PARETO_MODE = mode;
  document.getElementById('poBtnModeOmset')?.classList.toggle('active', mode === 'omset');
  document.getElementById('poBtnModeFreq')?.classList.toggle('active', mode === 'freq');
  recalcPOGrid(true);
  toast(mode === 'omset' ? 'Klasifikasi Pareto berdasarkan Omset (Rp)' : 'Klasifikasi Pareto berdasarkan Frekuensi/Qty Terjual');
}

function setPOQuickFilter(filter) {
  PO_ACTIVE_FILTER = filter;
  document.querySelectorAll('#po_filterPills .po-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  renderPOGridTable();
}

function buildPOGridRows(autoSyncQty = true) {
  const selectedSup = document.getElementById('po_selSupplier')?.value || '__ALL__';
  const periode = Math.max(1, Number(document.getElementById('po_selPeriode')?.value) || 30);
  const now = new Date();
  const cutoffDate = new Date(now.getTime() - periode * 86400000).toISOString().split('T')[0];

  // 1. Hitung penjualan & omset per produk selama periode (termasuk komponen bundling)
  const salesMap = {};
  (DB.Penjualan || []).forEach(trx => {
    const tgl = String(trx.TanggalFaktur || trx.Tanggal || '').slice(0, 10);
    if (tgl && tgl < cutoffDate) return;
    let items = [];
    try { items = JSON.parse(trx.ItemsJSON || '[]'); } catch (e) {}
    items.forEach(it => {
      if (it.isBundling && Array.isArray(it.bundleItems)) {
        const paketQty = Math.max(1, Number(it.qty) || 1);
        const totalPaketVal = Number(it.subtotal) || 0;
        const compCount = it.bundleItems.length || 1;
        it.bundleItems.forEach(comp => {
          const pid = comp.produkId;
          const q = (Number(comp.qty) || 1) * paketQty;
          if (!salesMap[pid]) salesMap[pid] = { qty: 0, omset: 0 };
          salesMap[pid].qty += q;
          salesMap[pid].omset += Math.round(totalPaketVal / compCount);
        });
      } else if (it.produkId) {
        if (!salesMap[it.produkId]) salesMap[it.produkId] = { qty: 0, omset: 0 };
        salesMap[it.produkId].qty += Number(it.qty) || 0;
        salesMap[it.produkId].omset += Number(it.subtotal) || 0;
      }
    });
  });

  // 2. Deteksi hari stok kosong dari MutasiStok dalam periode
  const stockoutDatesMap = {};
  (DB.MutasiStok || []).forEach(m => {
    const tgl = String(m.Tanggal || '').slice(0, 10);
    if (tgl && tgl >= cutoffDate && Number(m.SaldoAkhir) <= 0) {
      if (!stockoutDatesMap[m.ProdukID]) stockoutDatesMap[m.ProdukID] = new Set();
      stockoutDatesMap[m.ProdukID].add(tgl);
    }
  });

  // 3. Ambil Stok On Order dari PO Aktif
  const onOrderMap = getActiveOnOrderMap();

  // 4. Filter barang fisik & bangun satuan beli dari GrosirJSON + Satuan dasar
  const barangList = (DB.Produk || []).filter(p => (p.Tipe || 'Barang') === 'Barang');
  const rows = [];

  barangList.forEach(p => {
    const lastSup = getLastSupplierForProduct(p.ID) || '';
    if (selectedSup !== '__ALL__' && lastSup !== selectedSup) return;

    const basePrice = Math.max(0, Math.round(Number(p.HargaBeliSesudahPPN || p.HargaBeliSebelumPPN || p.HPP) || 0));
    const baseSatuan = p.Satuan || 'Pcs';

    // Susun opsi satuan beli (Kemasan grosir dulu jika ada, lalu satuan dasar)
    const units = [];
    let gList = [];
    try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}
    gList.forEach(g => {
      const isi = Number(g.isi) || 0;
      if (isi > 1 && g.kemasan) {
        const hrgKemasan = Math.round(Number(g.hargaBeli) || (basePrice * isi));
        units.push({ nama: g.kemasan, isi, harga: hrgKemasan, baseHarga: Math.round(hrgKemasan / isi) });
      }
    });
    units.push({ nama: baseSatuan, isi: 1, harga: basePrice, baseHarga: basePrice });

    const sData = salesMap[p.ID] || { qty: 0, omset: 0 };
    const stockoutDays = stockoutDatesMap[p.ID] ? stockoutDatesMap[p.ID].size : 0;
    const activeDays = Math.max(1, periode - Math.min(periode - 1, stockoutDays));
    const stokFisik = Number(p.Stok) || 0;
    const onOrder = onOrderMap[p.ID] || 0;

    rows.push({
      id: p.ID,
      kode: p.Kode || '',
      sku: p.SKU || '',
      nama: p.Nama || '',
      kategori: p.Kategori || 'Umum',
      supplier: lastSup || 'Umum',
      qtySold: sData.qty,
      omsetSold: sData.omset,
      activeDays,
      stockoutDays,
      stokFisik,
      onOrder,
      deadStock: sData.qty <= 0,
      units,
      selectedUnitIdx: 0,
      checked: false,
      qtyOrder: 0,
      userEdited: false
    });
  });

  // Update info supplier badge
  const badgeEl = document.getElementById('po_supBadgeInfo');
  if (badgeEl) {
    if (selectedSup === '__ALL__') {
      badgeEl.innerHTML = `<span class="badge badge-blue">Menampilkan semua ${rows.length} SKU barang</span>`;
    } else {
      const supObj = (DB.Supplier || []).find(s => s.Nama === selectedSup);
      badgeEl.innerHTML = `<span class="badge badge-blue"><i class="fa-solid fa-truck"></i> ${selectedSup}${supObj && supObj.Telepon ? ' • ' + supObj.Telepon : ''} (${rows.length} SKU)</span>`;
    }
  }

  PO_GRID_ROWS = rows;
  recalcPOGrid(autoSyncQty);
}

function recalcPOGrid(autoSyncQty = false) {
  const leadTime = Math.max(0, Number(document.getElementById('po_inpLeadTime')?.value) || 0);
  const coverDays = Math.max(1, Number(document.getElementById('po_inpCoverDays')?.value) || 7);
  const safetyA = Math.max(0, Number(document.getElementById('po_safetyA')?.value) || 0);
  const safetyB = Math.max(0, Number(document.getElementById('po_safetyB')?.value) || 0);
  const safetyC = Math.max(0, Number(document.getElementById('po_safetyC')?.value) || 0);

  const metricKey = PO_PARETO_MODE === 'omset' ? 'omsetSold' : 'qtySold';
  const totalMetric = PO_GRID_ROWS.reduce((s, r) => s + r[metricKey], 0) || 1;

  // Klasifikasi kumulatif ABC
  const sorted = [...PO_GRID_ROWS].sort((a, b) => b[metricKey] - a[metricKey]);
  let cum = 0;
  const classMap = {};
  sorted.forEach((item, idx) => {
    const val = item[metricKey];
    const sharePct = (val / totalMetric) * 100;
    const prevCum = cum;
    cum += sharePct;

    let pareto = 'C';
    if (val <= 0) pareto = 'C';
    else if (prevCum < 75 || idx === 0) pareto = 'A';
    else if (prevCum < 93) pareto = 'B';
    else pareto = 'C';

    classMap[item.id] = { pareto, sharePct };
  });

  PO_GRID_ROWS.forEach(row => {
    const abc = classMap[row.id] || { pareto: 'C', sharePct: 0 };
    row.pareto = abc.pareto;
    row.sharePct = abc.sharePct;
    row.ads = row.qtySold > 0 ? (row.qtySold / row.activeDays) : 0;
    row.effectiveStock = row.stokFisik + row.onOrder;
    row.dos = row.ads > 0 ? (row.effectiveStock / row.ads) : (row.effectiveStock > 0 ? 999 : 0);

    const safetyDays = row.pareto === 'A' ? safetyA : (row.pareto === 'B' ? safetyB : safetyC);
    const targetStockPcs = row.ads * (leadTime + coverDays + safetyDays);
    const rawGapPcs = Math.max(0, targetStockPcs - row.effectiveStock);

    if (row.deadStock || (row.ads === 0 && row.effectiveStock > 0)) {
      row.status = 'deadstock';
    } else if (row.dos <= leadTime) {
      row.status = 'kritis';
    } else if (row.dos <= leadTime + safetyDays + 2) {
      row.status = 'waspada';
    } else {
      row.status = 'aman';
    }

    const unit = row.units[row.selectedUnitIdx] || row.units[0];
    let suggestedUnits = 0;

    if (!row.deadStock && rawGapPcs > 0) {
      if (row.pareto === 'A') {
        suggestedUnits = Math.ceil(rawGapPcs / unit.isi);
      } else if (row.pareto === 'B') {
        suggestedUnits = Math.round(rawGapPcs / unit.isi);
        if (suggestedUnits === 0 && row.dos <= leadTime + safetyDays) suggestedUnits = 1;
      } else {
        if (row.dos <= leadTime + 2) {
          suggestedUnits = Math.max(1, Math.floor(rawGapPcs / unit.isi));
        } else {
          suggestedUnits = 0;
        }
      }
    }

    row.saranPcs = Math.ceil(rawGapPcs);
    row.saranUnits = suggestedUnits;

    if (autoSyncQty || !row.userEdited) {
      row.qtyOrder = suggestedUnits;
      if (autoSyncQty) {
        row.checked = suggestedUnits > 0 && (row.pareto === 'A' || row.pareto === 'B' || row.status === 'kritis');
      }
    }
  });

  const rank = { A: 1, B: 2, C: 3 };
  PO_GRID_ROWS.sort((a, b) => {
    if (rank[a.pareto] !== rank[b.pareto]) return rank[a.pareto] - rank[b.pareto];
    return a.dos - b.dos;
  });

  updatePOKPIs();
  renderPOGridTable();
  updatePOFooterSummary();
}

function updatePOKPIs() {
  const cA = PO_GRID_ROWS.filter(r => r.pareto === 'A').length;
  const cB = PO_GRID_ROWS.filter(r => r.pareto === 'B').length;
  const cC = PO_GRID_ROWS.filter(r => r.pareto === 'C').length;
  const kritis = PO_GRID_ROWS.filter(r => r.status === 'kritis').length;
  const needOrder = PO_GRID_ROWS.filter(r => r.saranUnits > 0).length;
  const amanDead = PO_GRID_ROWS.filter(r => r.status === 'aman' || r.status === 'deadstock').length;

  if (document.getElementById('po_kpiTotal')) document.getElementById('po_kpiTotal').innerText = PO_GRID_ROWS.length;
  if (document.getElementById('po_kpiSplit')) document.getElementById('po_kpiSplit').innerText = `A:${cA} • B:${cB} • C:${cC}`;
  if (document.getElementById('po_kpiKritis')) document.getElementById('po_kpiKritis').innerText = kritis;
  if (document.getElementById('po_kpiNeedOrder')) document.getElementById('po_kpiNeedOrder').innerText = needOrder;
  if (document.getElementById('po_kpiDead')) document.getElementById('po_kpiDead').innerText = amanDead;
}

function getFilteredPOGridRows() {
  const q = (document.getElementById('po_inpSearch')?.value || '').trim().toLowerCase();
  return PO_GRID_ROWS.filter(r => {
    if (q && !r.nama.toLowerCase().includes(q) && !r.kode.toLowerCase().includes(q) && !r.sku.toLowerCase().includes(q)) return false;
    if (PO_ACTIVE_FILTER === 'A' || PO_ACTIVE_FILTER === 'B' || PO_ACTIVE_FILTER === 'C') return r.pareto === PO_ACTIVE_FILTER;
    if (PO_ACTIVE_FILTER === 'need_order') return r.saranUnits > 0;
    if (PO_ACTIVE_FILTER === 'kritis') return r.status === 'kritis';
    if (PO_ACTIVE_FILTER === 'deadstock') return r.status === 'deadstock' || r.status === 'aman';
    return true;
  });
}

function renderPOGridTable() {
  const tbody = document.getElementById('po_tableBody');
  if (!tbody) return;
  const rows = getFilteredPOGridRows();

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:28px; color:#94a3b8;">Tidak ada barang yang cocok dengan filter atau pencarian saat ini.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const unit = r.units[r.selectedUnitIdx] || r.units[0];
    const subtotal = Math.round((Number(r.qtyOrder) || 0) * unit.harga);

    const paretoBadge = r.pareto === 'A'
      ? `<span class="badge badge-green">Kelas A</span>`
      : (r.pareto === 'B' ? `<span class="badge badge-amber">Kelas B</span>` : `<span class="badge badge-red">Kelas C</span>`);

    let dosHtml = '';
    if (r.status === 'deadstock') {
      dosHtml = `<span class="badge" style="background:#e2e8f0; color:#334155;">Dead Stock</span>`;
    } else if (r.status === 'kritis') {
      dosHtml = `<span class="badge badge-red">${r.dos.toFixed(1)} hr • Kritis</span>`;
    } else if (r.status === 'waspada') {
      dosHtml = `<span class="badge badge-amber">${r.dos.toFixed(1)} hr • Menipis</span>`;
    } else {
      dosHtml = `<span class="badge badge-green">${r.dos >= 99 ? '>99' : r.dos.toFixed(1)} hr • Aman</span>`;
    }

    const extraTags = [
      r.stockoutDays > 0 ? `<span class="badge badge-amber" style="font-size:10px;"><i class="fa-solid fa-clock-rotate-left"></i> Sempat kosong ${r.stockoutDays} hr</span>` : '',
      r.deadStock ? `<span class="badge" style="background:#f1f5f9; color:#475569; font-size:10px;">0 terjual</span>` : ''
    ].filter(Boolean).join(' ');

    return `
      <tr style="${r.checked ? 'background:#eff6ff;' : (r.deadStock ? 'opacity:0.78;' : '')}">
        <td style="text-align:center;">
          <input type="checkbox" ${r.checked ? 'checked' : ''} onchange="poToggleRowCheck('${r.id}', this.checked)">
        </td>
        <td>
          <b>${r.nama}</b>
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px; margin-top:2px;">
            <code style="font-size:11px;">${r.kode}</code>
            <small style="color:#64748b;">• ${r.kategori} • Sup: ${r.supplier}</small>
            ${extraTags}
          </div>
        </td>
        <td style="text-align:center;">
          ${paretoBadge}
          <div style="font-size:10.5px; color:#64748b; margin-top:2px;">${r.sharePct.toFixed(1)}%</div>
        </td>
        <td style="text-align:right;">
          <b>${r.ads.toFixed(1)}</b>
          <div style="font-size:10.5px; color:#64748b;">pcs/hr</div>
        </td>
        <td style="text-align:right;">
          <b>${r.stokFisik}</b> <small style="color:#64748b;">pcs</small>
          ${r.onOrder > 0
            ? `<div><span class="badge badge-blue" style="font-size:10px;">+${r.onOrder} PO Aktif</span></div>`
            : `<div style="font-size:10.5px; color:#94a3b8;">+0 PO Aktif</div>`}
        </td>
        <td style="text-align:center;">${dosHtml}</td>
        <td style="text-align:right;">
          ${r.saranUnits > 0
            ? `<b style="color:#1d4ed8;">${r.saranUnits} ${unit.nama}</b><div style="font-size:10.5px; color:#64748b;">(&plusmn; ${r.saranPcs} pcs)</div>`
            : `<span style="color:#94a3b8; font-weight:700;">0</span><div style="font-size:10.5px; color:#94a3b8;">Belum perlu</div>`}
        </td>
        <td style="text-align:center;">
          <div class="po-qty-box">
            <button type="button" class="po-step-btn" onclick="poStepRowQty('${r.id}', -1)">-</button>
            <input type="number" min="0" value="${r.qtyOrder}" class="po-qty-inp ${r.checked && r.qtyOrder > 0 ? 'checked' : ''}" oninput="poUpdateRowQty('${r.id}', this.value)">
            <button type="button" class="po-step-btn" onclick="poStepRowQty('${r.id}', 1)">+</button>
          </div>
        </td>
        <td>
          <select class="form-control" style="padding:4px 6px; font-size:11.5px; font-weight:700;" onchange="poUpdateRowUnit('${r.id}', this.value)">
            ${r.units.map((u, idx) => `<option value="${idx}" ${idx === r.selectedUnitIdx ? 'selected' : ''}>${u.nama} (${u.isi} pcs)</option>`).join('')}
          </select>
        </td>
        <td style="text-align:right;">
          <input type="number" min="0" value="${unit.harga}" class="trx-cell-input" style="text-align:right; font-size:12px;" onchange="poUpdateRowUnitPrice('${r.id}', this.value)">
        </td>
        <td style="text-align:right; font-weight:800; color:${r.checked && subtotal > 0 ? '#0f172a' : '#94a3b8'};">
          ${rp(subtotal)}
        </td>
      </tr>
    `;
  }).join('');

  const chkAll = document.getElementById('po_chkAll');
  if (chkAll) chkAll.checked = rows.length > 0 && rows.every(r => r.checked);
}

function poToggleRowCheck(id, checked) {
  const row = PO_GRID_ROWS.find(r => r.id === id);
  if (!row) return;
  row.checked = checked;
  if (checked && row.qtyOrder === 0) {
    row.qtyOrder = row.saranUnits > 0 ? row.saranUnits : 1;
  }
  renderPOGridTable();
  updatePOFooterSummary();
}

function poToggleSelectAllVisible(checked) {
  getFilteredPOGridRows().forEach(r => {
    r.checked = checked;
    if (checked && r.qtyOrder === 0 && r.saranUnits > 0) {
      r.qtyOrder = r.saranUnits;
    }
  });
  renderPOGridTable();
  updatePOFooterSummary();
}

function poUpdateRowQty(id, val) {
  const row = PO_GRID_ROWS.find(r => r.id === id);
  if (!row) return;
  const q = Math.max(0, parseInt(val, 10) || 0);
  row.qtyOrder = q;
  row.userEdited = true;
  row.checked = q > 0;
  renderPOGridTable();
  updatePOFooterSummary();
}

function poStepRowQty(id, delta) {
  const row = PO_GRID_ROWS.find(r => r.id === id);
  if (!row) return;
  poUpdateRowQty(id, Math.max(0, (Number(row.qtyOrder) || 0) + delta));
}

function poUpdateRowUnit(id, unitIdx) {
  const row = PO_GRID_ROWS.find(r => r.id === id);
  if (!row) return;
  row.selectedUnitIdx = Number(unitIdx) || 0;
  row.userEdited = false;
  recalcPOGrid(false);
}

function poUpdateRowUnitPrice(id, val) {
  const row = PO_GRID_ROWS.find(r => r.id === id);
  if (!row) return;
  const unit = row.units[row.selectedUnitIdx] || row.units[0];
  unit.harga = Math.max(0, Math.round(Number(val) || 0));
  unit.baseHarga = Math.round(unit.harga / (unit.isi || 1));
  renderPOGridTable();
  updatePOFooterSummary();
}

function poQuickSelectClassACritical() {
  let count = 0;
  PO_GRID_ROWS.forEach(r => {
    if (r.pareto === 'A' && (r.status === 'kritis' || r.status === 'waspada' || r.saranUnits > 0)) {
      r.checked = true;
      r.qtyOrder = Math.max(1, r.saranUnits);
      count++;
    } else {
      r.checked = false;
    }
  });
  renderPOGridTable();
  updatePOFooterSummary();
  toast(`${count} barang prioritas Kelas A dipilih!`);
}

function poQuickSelectAllRecommended() {
  let count = 0;
  PO_GRID_ROWS.forEach(r => {
    if (r.saranUnits > 0 && !r.deadStock) {
      r.checked = true;
      r.qtyOrder = r.saranUnits;
      r.userEdited = false;
      count++;
    } else {
      r.checked = false;
    }
  });
  renderPOGridTable();
  updatePOFooterSummary();
  toast(`${count} barang yang perlu order otomatis dicentang`);
}

function poResetQtyToSuggested() {
  PO_GRID_ROWS.forEach(r => {
    r.userEdited = false;
    r.qtyOrder = r.saranUnits;
  });
  recalcPOGrid(false);
  toast('Semua Qty dikembalikan ke saran sistem');
}

function poClearSelection() {
  PO_GRID_ROWS.forEach(r => { r.checked = false; });
  renderPOGridTable();
  updatePOFooterSummary();
  toast('Semua centang dikosongkan');
}

function getSelectedPORows() {
  return PO_GRID_ROWS.filter(r => r.checked && (Number(r.qtyOrder) || 0) > 0);
}

function updatePOFooterSummary() {
  const selected = getSelectedPORows();
  const cA = selected.filter(r => r.pareto === 'A').length;
  const cB = selected.filter(r => r.pareto === 'B').length;
  const cC = selected.filter(r => r.pareto === 'C').length;

  const grandTotal = Math.round(selected.reduce((s, r) => {
    const unit = r.units[r.selectedUnitIdx] || r.units[0];
    return s + (r.qtyOrder * unit.harga);
  }, 0));

  const budget = Math.max(0, Number(document.getElementById('po_inpBudget')?.value) || 0);
  if (document.getElementById('po_footSkuCount')) document.getElementById('po_footSkuCount').innerText = `${selected.length} SKU`;
  if (document.getElementById('po_footClassDetail')) document.getElementById('po_footClassDetail').innerText = `A:${cA} • B:${cB} • C:${cC}`;
  if (document.getElementById('po_footGrandTotal')) document.getElementById('po_footGrandTotal').innerText = rp(grandTotal);

  const bar = document.getElementById('po_footBudgetBar');
  const stEl = document.getElementById('po_footBudgetStatus');
  const txtEl = document.getElementById('po_footBudgetText');
  if (!bar || !stEl || !txtEl) return;

  if (budget > 0) {
    const rawPct = Math.round((grandTotal / budget) * 100);
    bar.style.width = `${Math.min(100, rawPct)}%`;
    txtEl.innerText = `dari ${rp(budget)} (${rawPct}%)`;
    if (grandTotal > budget) {
      bar.style.background = '#e11d48';
      stEl.style.color = '#e11d48';
      stEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Melebihi Budget (+${rp(grandTotal - budget)})`;
    } else if (rawPct >= 85) {
      bar.style.background = '#f59e0b';
      stEl.style.color = '#d97706';
      stEl.innerText = 'Mendekati Batas Budget';
    } else {
      bar.style.background = '#2563eb';
      stEl.style.color = '#16a34a';
      stEl.innerText = 'Aman dalam Budget';
    }
  } else {
    bar.style.width = '100%';
    bar.style.background = '#cbd5e1';
    txtEl.innerText = 'Tanpa batas budget';
    stEl.style.color = '#64748b';
    stEl.innerText = 'Fleksibel';
  }
}

function generateNextPONumber() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yy = String(now.getFullYear()).slice(-2);
  const prefix = `PO/${dd}/${mm}/${yy}/`;
  const existing = [...new Set((DB.PurchaseOrder || []).map(r => r.NoPO).filter(n => String(n).startsWith(prefix)))];
  return prefix + String(existing.length + 1).padStart(3, '0');
}

function buildCurrentPOSnapshot() {
  const selected = getSelectedPORows();
  if (selected.length === 0) return null;

  const supSel = document.getElementById('po_selSupplier')?.value || '__ALL__';
  const supplierName = supSel === '__ALL__'
    ? (selected[0].supplier && selected[0].supplier !== 'Umum' ? selected[0].supplier : 'Supplier Umum')
    : supSel;
  const supObj = (DB.Supplier || []).find(s => s.Nama === supplierName);
  const leadTime = Math.max(0, Number(document.getElementById('po_inpLeadTime')?.value) || 0);
  const now = new Date();
  const eta = new Date(now.getTime() + leadTime * 86400000);
  const fmt = d => d.toISOString().split('T')[0];

  const items = selected.map(r => {
    const unit = r.units[r.selectedUnitIdx] || r.units[0];
    const qtyUnits = Number(r.qtyOrder) || 1;
    const qtyBasePcs = qtyUnits * (unit.isi || 1);
    const subtotal = Math.round(qtyUnits * unit.harga);
    const baseHarga = Math.round(subtotal / Math.max(1, qtyBasePcs));
    return {
      produkId: r.id,
      kode: r.kode,
      nama: r.nama,
      pareto: r.pareto,
      qtyUnits,
      unitName: unit.nama,
      unitIsi: unit.isi || 1,
      unitHarga: unit.harga,
      qtyBasePcs,
      baseHarga,
      subtotal
    };
  });

  const total = items.reduce((s, it) => s + it.subtotal, 0);
  return {
    isSaved: false,
    noPO: generateNextPONumber(),
    tanggal: today(),
    etaText: `${fmt(eta)} (+${leadTime} hr)`,
    supplier: supplierName,
    supplierContact: supObj ? `${supObj.Kontak || ''} ${supObj.Telepon ? '• ' + supObj.Telepon : ''}`.trim() : '-',
    metaText: `Total ${items.length} SKU • Mode Pareto ${PO_PARETO_MODE === 'omset' ? 'Omset' : 'Frekuensi'}`,
    items,
    total
  };
}

function renderPOSnapshotToModal(snap) {
  PO_PREVIEW_SNAPSHOT = snap;
  const prt = (DB.SettingPrinter || [])[0] || { NamaToko: 'TOKO JUMPOS', AlamatToko: '', Telepon: '' };
  document.getElementById('po_docToko').innerText = prt.NamaToko || 'TOKO JUMPOS';
  document.getElementById('po_docTokoInfo').innerText = `${prt.AlamatToko || ''} ${prt.Telepon ? '• Telp: ' + prt.Telepon : ''}`.trim();
  document.getElementById('po_docNo').innerText = snap.noPO;
  document.getElementById('po_docTgl').innerText = snap.tanggal;
  document.getElementById('po_docEta').innerText = snap.etaText;
  document.getElementById('po_docSupName').innerText = snap.supplier;
  document.getElementById('po_docSupContact').innerText = snap.supplierContact || '-';
  document.getElementById('po_docMeta').innerText = snap.metaText;

  document.getElementById('po_docItemsBody').innerHTML = snap.items.map((it, idx) => `
    <tr>
      <td style="padding:6px; border:1px solid #cbd5e1; text-align:center;">${idx + 1}</td>
      <td style="padding:6px; border:1px solid #cbd5e1;"><b>${it.nama}</b><br><small style="color:#64748b;">${it.kode}</small></td>
      <td style="padding:6px; border:1px solid #cbd5e1; text-align:center; font-weight:700;">${it.pareto}</td>
      <td style="padding:6px; border:1px solid #cbd5e1; text-align:center; font-weight:800;">${it.qtyUnits}</td>
      <td style="padding:6px; border:1px solid #cbd5e1; text-align:center;">${it.unitName} (${it.unitIsi} pcs)</td>
      <td style="padding:6px; border:1px solid #cbd5e1; text-align:right;">${rp(it.unitHarga)}</td>
      <td style="padding:6px; border:1px solid #cbd5e1; text-align:right; font-weight:700;">${rp(it.subtotal)}</td>
    </tr>
  `).join('');

  document.getElementById('po_docTotal').innerText = rp(snap.total);
  const saveBtn = document.getElementById('po_btnSaveFromModal');
  if (saveBtn) saveBtn.style.display = snap.isSaved ? 'none' : 'inline-flex';

  const modal = document.getElementById('po_previewModal');
  if (modal) modal.style.display = 'flex';
}

function openPOPreviewModal() {
  const snap = buildCurrentPOSnapshot();
  if (!snap) return showAlertModal('Belum ada barang dipilih! Centang minimal 1 barang dengan Qty > 0.');
  renderPOSnapshotToModal(snap);
}

function openSavedPOPreview(noPO) {
  const rows = (DB.PurchaseOrder || []).filter(r => String(r.NoPO) === String(noPO));
  if (rows.length === 0) return;
  const first = rows[0];
  const supObj = (DB.Supplier || []).find(s => s.Nama === first.Supplier);

  const items = rows.map(r => {
    const p = (DB.Produk || []).find(x => x.ID === r.ProdukID);
    const m = String(r.ProdukNama || '').match(/\(Order:\s*(\d+)\s+(.+?)\s+@(\d+)\s+pcs\)/i);
    const qtyUnits = m ? Number(m[1]) : Number(r.QtyOrder) || 1;
    const unitName = m ? m[2] : (p ? p.Satuan : 'Pcs');
    const unitIsi = m ? Number(m[3]) : 1;
    const subtotal = Math.round(Number(r.TotalEstimasi) || 0);
    const unitHarga = Math.round(subtotal / Math.max(1, qtyUnits));
    return {
      produkId: r.ProdukID,
      kode: p ? p.Kode : '',
      nama: p ? p.Nama : String(r.ProdukNama || '').replace(/\s*\(Order:.*?\)/i, ''),
      pareto: r.KelasPareto || 'C',
      qtyUnits,
      unitName,
      unitIsi,
      unitHarga,
      qtyBasePcs: Number(r.QtyOrder) || qtyUnits,
      baseHarga: Number(r.HargaEstimasi) || unitHarga,
      subtotal
    };
  });

  renderPOSnapshotToModal({
    isSaved: true,
    noPO: first.NoPO,
    tanggal: first.Tanggal || '-',
    etaText: `Status: ${first.Status || 'Aktif'}`,
    supplier: first.Supplier || '-',
    supplierContact: supObj ? `${supObj.Kontak || ''} ${supObj.Telepon ? '• ' + supObj.Telepon : ''}`.trim() : '-',
    metaText: `Total ${items.length} SKU • Dokumen Tersimpan`,
    items,
    total: items.reduce((s, it) => s + it.subtotal, 0)
  });
}

function closePOPreviewModal() {
  const modal = document.getElementById('po_previewModal');
  if (modal) modal.style.display = 'none';
}

function togglePOFormulaModal(show) {
  const modal = document.getElementById('po_formulaModal');
  if (modal) modal.style.display = show ? 'flex' : 'none';
}

function copyPOToWhatsApp() {
  if (!PO_PREVIEW_SNAPSHOT) return;
  const s = PO_PREVIEW_SNAPSHOT;
  const prt = (DB.SettingPrinter || [])[0] || { NamaToko: 'TOKO JUMPOS' };
  const lines = [
    `*PURCHASE ORDER - ${prt.NamaToko || 'TOKO JUMPOS'}*`,
    `No PO: ${s.noPO}`,
    `Tanggal: ${s.tanggal}`,
    `Kepada: ${s.supplier}`,
    `--------------------------------`,
    ...s.items.map((it, idx) => `${idx + 1}. ${it.nama}\n   Qty: *${it.qtyUnits} ${it.unitName}* (Est. ${rp(it.subtotal)})`),
    `--------------------------------`,
    `*Estimasi Total: ${rp(s.total)}*`,
    `Mohon konfirmasi ketersediaan stok & jadwal kirim. Terima kasih.`
  ];
  const text = lines.join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast('Format pesanan WhatsApp berhasil disalin!')).catch(() => fallbackCopyText(text));
  } else {
    fallbackCopyText(text);
  }
}

function fallbackCopyText(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  toast('Format pesanan WhatsApp berhasil disalin!');
}

/* --- SIMPAN PO AKTIF (STOK ON ORDER) KE SUPABASE --- */
async function saveActivePurchaseOrder(fromModal = false) {
  const snap = fromModal && PO_PREVIEW_SNAPSHOT ? PO_PREVIEW_SNAPSHOT : buildCurrentPOSnapshot();
  if (!snap) return showAlertModal('Pilih minimal 1 barang dengan Qty > 0 untuk disimpan sebagai PO Aktif!');

  const records = snap.items.map(it => ({
    ID: '',
    NoPO: snap.noPO,
    Tanggal: snap.tanggal,
    Supplier: snap.supplier,
    ProdukID: it.produkId,
    ProdukNama: `${it.nama} (Order: ${it.qtyUnits} ${it.unitName} @${it.unitIsi} pcs)`,
    QtyOrder: it.qtyBasePcs,
    HargaEstimasi: it.baseHarga,
    TotalEstimasi: it.subtotal,
    KelasPareto: it.pareto,
    Status: 'Aktif'
  }));

  showLoader(true, `Menyimpan ${snap.noPO} (${records.length} item) ke PO Aktif...`);
  const res = await API.savePurchaseOrderBatch(records);
  showLoader(false);

  if (res.success) {
    DB = res.data;
    closePOPreviewModal();
    toast(`${snap.noPO} tersimpan! Stok On Order otomatis diperbarui.`);
    SUB_TAB = 'list';
    renderPOPareto();
  } else {
    showAlertModal('Gagal menyimpan PO: ' + res.message, 'Error');
  }
}

function cancelActivePO(noPO) {
  showConfirmModal(`Batalkan ${noPO}? Stok On Order dari PO ini akan dilepas dan status PO menjadi Dibatalkan.`, async () => {
    showLoader(true, `Membatalkan ${noPO}...`);
    const res = await API.updatePurchaseOrderStatus(noPO, 'Dibatalkan');
    showLoader(false);
    if (res.success) {
      DB = res.data;
      toast(`${noPO} berhasil dibatalkan.`);
      renderPOPareto();
    } else {
      showAlertModal('Gagal membatalkan PO: ' + res.message, 'Error');
    }
  }, 'Konfirmasi Batalkan PO');
}

/* --- EXPORT EXCEL (PO / ANALISIS PARETO) --- */
function downloadExcelTableFile(filename, sheetName, headers, rowsData) {
  if (window.XLSX && XLSX.utils) {
    const aoa = [headers, ...rowsData];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, filename.replace(/\.xls$/, '.xlsx'));
    return;
  }

  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
    <head><meta charset="UTF-8"></head>
    <body>
      <table border="1" style="border-collapse:collapse; font-family:Arial,sans-serif; font-size:11pt;">
        <thead>
          <tr style="background:#1e3a8a; color:#ffffff; font-weight:bold;">
            ${headers.map(h => `<th style="padding:6px 10px;">${esc(h)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rowsData.map(row => `<tr>${row.map(cell => `<td style="padding:5px 8px;">${esc(cell)}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </body>
    </html>
  `;
  const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportCurrentPOToExcel() {
  const targetRows = getSelectedPORows().length > 0 ? getSelectedPORows() : getFilteredPOGridRows();
  if (targetRows.length === 0) return showAlertModal('Tidak ada data untuk diunduh ke Excel.');

  const headers = ['Kode', 'SKU', 'Nama Barang', 'Supplier', 'Kelas Pareto', 'Kontribusi (%)', 'Jual/Hari (ADS)', 'Stok Fisik', 'PO Aktif (On Order)', 'Sisa Hari (DoS)', 'Saran Order', 'Qty PO', 'Satuan Beli', 'Isi (Pcs)', 'Harga Beli', 'Subtotal'];
  const rowsData = targetRows.map(r => {
    const unit = r.units[r.selectedUnitIdx] || r.units[0];
    const sub = Math.round((Number(r.qtyOrder) || 0) * unit.harga);
    return [
      r.kode, r.sku, r.nama, r.supplier, `Kelas ${r.pareto}`, Number(r.sharePct.toFixed(1)),
      Number(r.ads.toFixed(2)), r.stokFisik, r.onOrder, r.dos >= 99 ? 999 : Number(r.dos.toFixed(1)),
      r.saranUnits, r.qtyOrder, unit.nama, unit.isi, unit.harga, sub
    ];
  });

  downloadExcelTableFile(`PO_Pareto_${today()}.xls`, 'PO Analisis Pareto', headers, rowsData);
  toast('File Excel PO & Analisis Pareto berhasil diunduh!');
}

function exportSnapshotPOToExcel() {
  if (!PO_PREVIEW_SNAPSHOT) return;
  const s = PO_PREVIEW_SNAPSHOT;
  const headers = ['No PO', 'Tanggal', 'Supplier', 'Kode', 'Nama Barang', 'Pareto', 'Qty Order', 'Satuan', 'Isi (Pcs)', 'Total Pcs', 'Harga Estimasi', 'Subtotal'];
  const rowsData = s.items.map(it => [
    s.noPO, s.tanggal, s.supplier, it.kode, it.nama, `Kelas ${it.pareto}`,
    it.qtyUnits, it.unitName, it.unitIsi, it.qtyBasePcs, it.unitHarga, it.subtotal
  ]);
  downloadExcelTableFile(`${s.noPO.replace(/\//g, '-')}.xls`, 'Purchase Order', headers, rowsData);
  toast('File Excel PO berhasil diunduh!');
}

function exportSavedPOToExcel(noPO) {
  openSavedPOPreview(noPO);
  exportSnapshotPOToExcel();
  closePOPreviewModal();
}
