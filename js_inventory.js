/* ============================================================================
   JS_INVENTORY.JS - RESET STOCK, STOCK OPNAME PRO (FAST-ENTRY + KAMERA HP +
   RESUME REALTIME + TRACEABILITY + REVISI AUDIT), REVISI STOCK,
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

/* ============================================================================
   2. STOCK OPNAME PRO (FAST-ENTRY RAK + KAMERA HP + RESUME REALTIME +
      TRACEABILITY LOKASI RAK + REVISI STOK SO & AUDIT TRAIL)
   ============================================================================ */
const SO_DRAFT_STORAGE_KEY = 'jumpos_so_rak_draft_v1';
let SO_ACTIVE_TAB = 'input'; // 'input' | 'resume'
let SO_DRAFT_ITEMS = [];
let SO_SELECTED_PROD = null;
let SO_PENDING_DUP = null;
let SO_CAMERA_SCANNER = null;
let SO_CAMERA_RUNNING = false;
let SO_RESUME_DATE = '';
let SO_DETAIL_PROD_ID = null;
let SO_REALTIME_BOUND = false;
let SO_REALTIME_TIMER = null;

function ensureSOProStyles() {
  if (document.getElementById('soProCustomStyle')) return;
  const st = document.createElement('style');
  st.id = 'soProCustomStyle';
  st.textContent = `
    .so-wrap { display:flex; flex-direction:column; gap:12px; }
    .so-tabs { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; }
    .so-tab-group { display:flex; gap:8px; flex-wrap:wrap; }
    .so-card { background:#fff; border:1px solid #cbd5e1; border-radius:12px; padding:14px 16px; box-shadow:0 1px 4px rgba(15,23,42,0.05); }
    .so-header-grid { display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; }
    .so-fast-grid { display:grid; grid-template-columns: 1.4fr 1.5fr 110px auto; gap:10px; align-items:end; }
    .so-kpi-grid { display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; }
    .so-kpi-box { background:#fff; border:1px solid #cbd5e1; border-radius:12px; padding:12px 14px; }
    .so-kpi-label { font-size:11.5px; font-weight:700; color:#475569; text-transform:uppercase; letter-spacing:0.3px; }
    .so-kpi-val { font-size:22px; font-weight:800; color:#0f172a; margin-top:4px; }
    .so-scan-big { height:44px !important; font-size:15px !important; font-weight:700; border:2px solid #2563eb !important; background:#f8fafc !important; }
    .so-scan-big:focus { background:#fff !important; box-shadow:0 0 0 3px rgba(37,99,235,0.2); }
    .so-qty-big { height:44px !important; font-size:17px !important; font-weight:800; text-align:center; border:2px solid #0f172a !important; }
    .so-qty-big:focus { border-color:#16a34a !important; box-shadow:0 0 0 3px rgba(22,163,74,0.2); }
    .so-confirm-box { min-height:44px; padding:6px 10px; border-radius:8px; border:1.5px dashed #94a3b8; background:#f8fafc; display:flex; flex-direction:column; justify-content:center; }
    .so-confirm-box.found { border-style:solid; border-color:#16a34a; background:#ecfdf5; }
    .so-confirm-box.error { border-style:solid; border-color:#dc2626; background:#fef2f2; }
    .so-live-pill { display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:999px; background:#ecfdf5; border:1px solid #86efac; color:#15803d; font-size:11.5px; font-weight:700; }
    .so-live-dot { width:8px; height:8px; border-radius:50%; background:#16a34a; animation:soPulse 1.5s infinite; }
    @keyframes soPulse { 0%,100%{opacity:1; transform:scale(1);} 50%{opacity:0.4; transform:scale(0.85);} }
    .so-draft-scroll { max-height:460px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:10px; }
    .so-qty-ctrl { display:inline-flex; align-items:center; gap:4px; }
    .so-step-btn { width:30px; height:32px; border:1px solid #cbd5e1; background:#fff; border-radius:6px; font-weight:800; font-size:15px; cursor:pointer; }
    .so-step-btn:active { background:#e2e8f0; }
    .so-inline-qty { width:62px; height:32px; text-align:center; border:1px solid #94a3b8; border-radius:6px; font-weight:800; font-size:14px; }
    .so-row-click { cursor:pointer; transition:background 0.12s; }
    .so-row-click:hover { background:#eff6ff !important; }
    .so-modal-bg { position:fixed; inset:0; z-index:999; background:rgba(15,23,42,0.65); display:none; align-items:center; justify-content:center; padding:12px; }
    .so-modal-box { background:#fff; border-radius:14px; width:100%; max-width:860px; max-height:92vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 20px 45px rgba(0,0,0,0.3); }
    .so-filter-bar { display:grid; grid-template-columns:180px 180px 190px 1fr auto; gap:8px; align-items:end; }
    .so-sticky-save { position:sticky; bottom:8px; z-index:15; background:#0f172a; color:#fff; border-radius:12px; padding:12px 16px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 8px 20px rgba(15,23,42,0.28); }
    @media (max-width: 900px) {
      .so-header-grid { grid-template-columns:repeat(2, 1fr); }
      .so-fast-grid { grid-template-columns:1fr 1fr; }
      .so-kpi-grid { grid-template-columns:repeat(2, 1fr); }
      .so-filter-bar { grid-template-columns:1fr 1fr; }
    }
    @media (max-width: 560px) {
      .so-header-grid { grid-template-columns:1fr; }
      .so-fast-grid { grid-template-columns:1fr; }
      .so-kpi-grid { grid-template-columns:1fr 1fr; }
      .so-filter-bar { grid-template-columns:1fr; }
      .so-card { padding:12px; }
      .so-kpi-val { font-size:18px; }
    }
  `;
  document.head.appendChild(st);
}

/* --- CARI TANGGAL DEFAULT DARI RESET STOCK POS TERAKHIR --- */
function getDefaultSOTanggal() {
  const dates = [];
  (DB.StockOpname || []).forEach(r => {
    if (String(r.Keterangan || '').toUpperCase().includes('[RESET STOCK]') && r.Tanggal) {
      dates.push(String(r.Tanggal).slice(0, 10));
    }
  });
  (DB.MutasiStok || []).forEach(m => {
    if (String(m.Jenis || '').toLowerCase() === 'reset stock' && m.Tanggal) {
      dates.push(String(m.Tanggal).slice(0, 10));
    }
  });
  if (dates.length === 0) return today();
  dates.sort();
  return dates[dates.length - 1];
}

function loadSODraftState() {
  try {
    const raw = localStorage.getItem(SO_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function saveSODraftState() {
  try {
    const state = {
      tanggal: document.getElementById('so_tanggal')?.value || getDefaultSOTanggal(),
      petugasInput: document.getElementById('so_petugasInput')?.value || (USER ? USER.Nama : ''),
      petugasOpname: document.getElementById('so_petugasOpname')?.value || '',
      kodeRak: document.getElementById('so_kodeRak')?.value || '',
      items: SO_DRAFT_ITEMS
    };
    localStorage.setItem(SO_DRAFT_STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function playSOBeep(ok = true) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? 'sine' : 'sawtooth';
    osc.frequency.value = ok ? 1050 : 280;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.09 : 0.22));
  } catch (e) {}
}

function formatSOWaktu(isoStr) {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
}

/* --- PENCARIAN KETAT: HANYA KODE BARANG / BARCODE (NAMA DINONAKTIFKAN) --- */
function findProductStrictCodeOrBarcode(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return null;
  return (DB.Produk || []).find(p =>
    (p.Kode && String(p.Kode).trim().toLowerCase() === key) ||
    (p.SKU && String(p.SKU).trim().toLowerCase() === key)
  ) || null;
}

/* --- AKTIFKAN SUPABASE REALTIME UNTUK SYNC HP -> DESKTOP --- */
function initSORealtimeListener() {
  if (SO_REALTIME_BOUND) return;
  SO_REALTIME_BOUND = true;
  if (typeof API.subscribeSORealtime !== 'function') return;

  API.subscribeSORealtime((tableName) => {
    clearTimeout(SO_REALTIME_TIMER);
    SO_REALTIME_TIMER = setTimeout(async () => {
      const res = await API.refreshSOData();
      if (!res.success) return;
      DB.SORakItems = res.SORakItems;
      DB.SORevisiLog = res.SORevisiLog;

      if (CURRENT_PAGE === 'opname') {
        if (SO_ACTIVE_TAB === 'resume') {
          renderSOResumeBody();
          if (SO_DETAIL_PROD_ID && document.getElementById('so_detailModal')?.style.display === 'flex') {
            renderSODetailModalContent(SO_DETAIL_PROD_ID);
          }
        }
        const badge = document.getElementById('so_liveSyncTime');
        if (badge) {
          badge.innerText = 'Update ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
      }
    }, 350);
  });
}

function switchSOTab(tab) {
  stopSOCameraScanner();
  SO_ACTIVE_TAB = tab;
  SUB_TAB = tab === 'input' ? 'form' : 'list';
  renderOpname();
}

function renderOpname() {
  ensureSOProStyles();
  initSORealtimeListener();

  const savedDraft = loadSODraftState();
  if (SO_DRAFT_ITEMS.length === 0 && savedDraft && Array.isArray(savedDraft.items) && savedDraft.items.length > 0) {
    SO_DRAFT_ITEMS = savedDraft.items;
  }

  const defTgl = (savedDraft && savedDraft.tanggal) ? savedDraft.tanggal : getDefaultSOTanggal();
  if (!SO_RESUME_DATE) SO_RESUME_DATE = defTgl;
  const defPetugasInput = (savedDraft && savedDraft.petugasInput) ? savedDraft.petugasInput : (USER ? USER.Nama : '');
  const defPetugasOpname = (savedDraft && savedDraft.petugasOpname) ? savedDraft.petugasOpname : '';
  const defKodeRak = (savedDraft && savedDraft.kodeRak) ? savedDraft.kodeRak : '';

  const allDates = [...new Set([
    defTgl,
    today(),
    ...(DB.SORakItems || []).map(r => String(r.TanggalOpname || '').slice(0, 10)).filter(Boolean)
  ])].sort().reverse();

  const kats = [...new Set((DB.Kategori || []).map(k => k.Nama).concat((DB.Produk || []).map(p => p.Kategori)).filter(Boolean))].sort();

  document.getElementById('mainContent').innerHTML = `
    <div class="so-wrap">
      <!-- NAVIGASI TAB STOCK OPNAME -->
      <div class="so-tabs">
        <div class="so-tab-group">
          <button type="button" class="btn ${SO_ACTIVE_TAB === 'input' ? 'btn-primary' : 'btn-outline'}" onclick="switchSOTab('input')">
            <i class="fa-solid fa-barcode"></i> Input SO Lapangan (Per Rak)
            ${SO_DRAFT_ITEMS.length > 0 ? `<span class="badge badge-amber" style="margin-left:4px;">${SO_DRAFT_ITEMS.length} Draft</span>` : ''}
          </button>
          <button type="button" class="btn ${SO_ACTIVE_TAB === 'resume' ? 'btn-primary' : 'btn-outline'}" onclick="switchSOTab('resume')">
            <i class="fa-solid fa-chart-column"></i> Resume Opname & Analisis Selisih
          </button>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="so-live-pill">
            <span class="so-live-dot"></span>
            <span id="so_liveSyncTime">Realtime Aktif</span>
          </span>
          <button type="button" class="btn btn-outline btn-sm" onclick="manualRefreshSO()">
            <i class="fa-solid fa-rotate"></i> Sync SO
          </button>
        </div>
      </div>

      <!-- ================================================================
           TAB 1: INPUT STOCK OPNAME (FAST-ENTRY MODE & KAMERA HP)
           ================================================================ -->
      <div id="soPanel_input" style="display:${SO_ACTIVE_TAB === 'input' ? 'flex' : 'none'}; flex-direction:column; gap:12px;">
        <!-- HEADER WAJIB SEBELUM SCAN -->
        <div class="so-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
            <div style="font-weight:800; font-size:14px; color:#0f172a;">
              <i class="fa-solid fa-clipboard-user" style="color:#2563eb; margin-right:6px;"></i>1. Identitas Rak & Tim Opname (Wajib Diisi Sebelum Scan)
            </div>
            <span id="so_headerStatusBadge" class="badge badge-amber">Lengkapi Header Rak</span>
          </div>
          <div class="so-header-grid">
            <div class="form-group" style="margin:0;">
              <label style="font-weight:700; font-size:12px;">Tanggal Opname *</label>
              <input type="date" id="so_tanggal" class="form-control" value="${defTgl}" onchange="onSOHeaderChange()">
              <small style="color:#64748b; font-size:10.5px;">Default: Tgl Reset Stok POS terakhir</small>
            </div>
            <div class="form-group" style="margin:0;">
              <label style="font-weight:700; font-size:12px;">Petugas Input (Pemegang HP/PC) *</label>
              <input type="text" id="so_petugasInput" class="form-control" value="${defPetugasInput}" placeholder="Nama operator input" oninput="onSOHeaderChange()">
            </div>
            <div class="form-group" style="margin:0;">
              <label style="font-weight:700; font-size:12px;">Petugas Opname (Hitung Fisik) *</label>
              <input type="text" id="so_petugasOpname" class="form-control" value="${defPetugasOpname}" placeholder="cth: Budi / Tim 1" oninput="onSOHeaderChange()">
            </div>
            <div class="form-group" style="margin:0;">
              <label style="font-weight:700; font-size:12px; color:#1d4ed8;">Nomor / Kode Rak *</label>
              <input type="text" id="so_kodeRak" class="form-control" style="font-weight:800; text-transform:uppercase; border-color:#93c5fd; background:#eff6ff;" value="${defKodeRak}" placeholder="cth: RAK-A01" oninput="this.value=this.value.toUpperCase(); onSOHeaderChange()">
            </div>
          </div>
        </div>

        <!-- AREA FAST-ENTRY SCAN BARCODE / KODE BARANG -->
        <div class="so-card" style="border:2px solid #bfdbfe;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <div style="font-weight:800; font-size:14px; color:#0f172a;">
              <i class="fa-solid fa-bolt" style="color:#d97706; margin-right:6px;"></i>2. Input Cepat (Fast-Entry Mode)
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <span class="badge badge-red"><i class="fa-solid fa-lock"></i> Hanya Kode / Barcode (Cari Nama Dinonaktifkan)</span>
              <button type="button" id="so_btnCamera" class="btn btn-primary btn-sm" onclick="toggleSOCameraScanner()">
                <i class="fa-solid fa-camera"></i> Scan Kamera HP
              </button>
            </div>
          </div>

          <!-- CONTAINER KAMERA HTML5-QRCODE -->
          <div id="so_cameraWrap" style="display:none; margin-bottom:12px; background:#0f172a; border-radius:12px; padding:10px; color:#fff;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <span style="font-size:12.5px; font-weight:700;"><i class="fa-solid fa-camera"></i> Arahkan Kamera ke Barcode Produk</span>
              <button type="button" class="btn btn-danger btn-sm" onclick="stopSOCameraScanner()"><i class="fa-solid fa-xmark"></i> Tutup Kamera</button>
            </div>
            <div id="so_qrReader" style="width:100%; max-width:440px; margin:0 auto; border-radius:8px; overflow:hidden; background:#000;"></div>
          </div>

          <div class="so-fast-grid">
            <div>
              <label style="font-size:12px; font-weight:700; color:#1d4ed8; display:block; margin-bottom:4px;">Scan Barcode / Ketik Kode Barang lalu Enter</label>
              <input type="text" id="so_barcodeInput" class="form-control so-scan-big"
                placeholder="Scan barcode atau ketik KODE..."
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                onkeydown="handleSOBarcodeKey(event)">
            </div>
            <div>
              <label style="font-size:12px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Konfirmasi Barang (Otomatis & Read-Only)</label>
              <div id="so_prodConfirmBox" class="so-confirm-box">
                <span style="font-size:12.5px; color:#64748b;">Menunggu scan barcode / kode barang...</span>
              </div>
            </div>
            <div>
              <label style="font-size:12px; font-weight:700; color:#0f172a; display:block; margin-bottom:4px;">Qty Fisik (Enter)</label>
              <input type="number" id="so_qtyInput" class="form-control so-qty-big" min="0" step="any"
                placeholder="0" disabled
                onkeydown="handleSOQtyKey(event)">
            </div>
            <div>
              <button type="button" id="so_btnAddDraft" class="btn btn-success" style="height:44px; width:100%; justify-content:center; font-weight:800; padding:0 18px;" onclick="commitSOEntryToDraft()" disabled>
                <i class="fa-solid fa-plus"></i> Masuk Daftar
              </button>
            </div>
          </div>
          <div style="margin-top:8px; font-size:11.5px; color:#64748b;">
            Alur kilat: <b>Scan Barcode / Ketik Kode</b> &rarr; Enter &rarr; Kursor otomatis ke <b>Qty Fisik</b> &rarr; Ketik angka &rarr; <b>Enter</b> &rarr; Masuk daftar &amp; balik ke Barcode.
          </div>
        </div>

        <!-- DAFTAR SEMENTARA (DRAFT LIST PER RAK 50+ ITEM) -->
        <div class="so-card" style="padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <div>
              <b style="font-size:14px; color:#0f172a;"><i class="fa-solid fa-list-ol" style="color:#2563eb; margin-right:6px;"></i>3. Daftar Sementara Rak <span id="so_draftRakTitle" class="badge badge-blue">-</span></b>
              <div style="font-size:11.5px; color:#64748b;">Tersimpan otomatis di draft perangkat agar aman jika layar HP terkunci (mendukung 50+ item lancar).</div>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" onclick="clearSODraftList()">
                <i class="fa-solid fa-trash-can"></i> Kosongkan Draft
              </button>
            </div>
          </div>

          <div class="so-draft-scroll">
            <table style="min-width:640px;">
              <thead style="position:sticky; top:0; z-index:2;">
                <tr>
                  <th style="width:44px; text-align:center;">No</th>
                  <th style="width:130px;">Kode / Barcode</th>
                  <th>Nama Barang</th>
                  <th style="width:75px; text-align:center;">Satuan</th>
                  <th style="width:150px; text-align:center;">Qty Fisik (Edit Cepat)</th>
                  <th style="width:70px; text-align:center;">Jam</th>
                  <th style="width:52px; text-align:center;">Hapus</th>
                </tr>
              </thead>
              <tbody id="so_draftBody"></tbody>
            </table>
          </div>
        </div>

        <!-- STICKY FOOTER SIMPAN DATA RAK -->
        <div class="so-sticky-save">
          <div>
            <div style="font-size:11px; opacity:0.8; text-transform:uppercase;">Ringkasan Draft Rak Saat Ini</div>
            <div style="font-size:16px; font-weight:800;">
              <span id="so_draftBarisCount">0 Baris</span> &bull; <span id="so_draftQtyTotal" style="color:#4ade80;">0 Total Qty</span>
            </div>
          </div>
          <button type="button" class="btn btn-success" style="padding:11px 22px; font-size:14px; font-weight:800;" onclick="saveSORakToSupabase()">
            <i class="fa-solid fa-cloud-arrow-up"></i> Simpan Data Rak ke Database
          </button>
        </div>
      </div>

      <!-- ================================================================
           TAB 2: RESUME OPNAME (REKAPITULASI, ANALISIS SELISIH & AUDIT)
           ================================================================ -->
      <div id="soPanel_resume" style="display:${SO_ACTIVE_TAB === 'resume' ? 'flex' : 'none'}; flex-direction:column; gap:12px;">
        <!-- KPI RINGKASAN ATAS -->
        <div class="so-kpi-grid">
          <div class="so-kpi-box">
            <div class="so-kpi-label">Total Item di-SO</div>
            <div class="so-kpi-val" id="so_kpiTotalItem">0</div>
            <div id="so_kpiRakInfo" style="font-size:11.5px; color:#64748b; margin-top:2px;">0 Rak terinput</div>
          </div>
          <div class="so-kpi-box" style="border-color:#86efac;">
            <div class="so-kpi-label" style="color:#15803d;">Total Item Sesuai (Cocok)</div>
            <div class="so-kpi-val" style="color:#16a34a;" id="so_kpiCocok">0</div>
            <div style="font-size:11.5px; color:#15803d; margin-top:2px;">Selisih = 0</div>
          </div>
          <div class="so-kpi-box" style="border-color:#fca5a5;">
            <div class="so-kpi-label" style="color:#b91c1c;">Total Item Selisih</div>
            <div class="so-kpi-val" style="color:#dc2626;" id="so_kpiSelisih">0</div>
            <div id="so_kpiSelisihSplit" style="font-size:11.5px; color:#b91c1c; margin-top:2px;">Minus: 0 • Plus: 0</div>
          </div>
          <div class="so-kpi-box" style="border-color:#93c5fd;">
            <div class="so-kpi-label" style="color:#1d4ed8;">Total Nominal Selisih (Rp)</div>
            <div class="so-kpi-val" id="so_kpiNominalRp">Rp 0</div>
            <div style="font-size:11.5px; color:#64748b; margin-top:2px;">Selisih Qty &times; HPP</div>
          </div>
        </div>

        <!-- FILTER & AKSI RESUME -->
        <div class="so-card">
          <div class="so-filter-bar">
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Tanggal Opname</label>
              <input type="date" id="so_resumeDate" class="form-control" value="${SO_RESUME_DATE}" list="soDatesList" onchange="SO_RESUME_DATE=this.value; renderSOResumeBody();">
              <datalist id="soDatesList">${allDates.map(d => `<option value="${d}"></option>`).join('')}</datalist>
            </div>
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Filter Status Selisih</label>
              <select id="so_filterStatus" class="form-control" onchange="renderSOResumeBody()">
                <option value="all">Tampilkan Semua</option>
                <option value="selisih">Hanya yang Selisih</option>
                <option value="prioritas">Selisih Terbesar (Prioritas)</option>
                <option value="minus">Hanya Minus / Kurang</option>
                <option value="plus">Hanya Plus / Lebih</option>
                <option value="cocok">Hanya Cocok</option>
              </select>
            </div>
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Filter Kategori</label>
              <select id="so_filterKategori" class="form-control" onchange="renderSOResumeBody()">
                <option value="__ALL__">Semua Kategori</option>
                ${kats.map(k => `<option value="${k}">${k}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Cari Kode / Barcode / Nama Barang</label>
              <input type="text" id="so_resumeSearch" class="form-control" placeholder="Ketik untuk memfilter tabel resume..." oninput="renderSOResumeBody()">
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" style="height:38px;" onclick="exportSOResumeToExcel()">
                <i class="fa-solid fa-file-excel" style="color:#16a34a;"></i> Excel
              </button>
              <button type="button" class="btn btn-primary btn-sm" style="height:38px;" onclick="confirmApplySOToPOSStock()" title="Terapkan Total Qty Fisik (Opname + Revisi) menjadi Stok POS">
                <i class="fa-solid fa-check-double"></i> Terapkan ke Stok POS
              </button>
            </div>
          </div>
          <div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <label style="font-size:12px; color:#334155; display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600;">
              <input type="checkbox" id="so_chkIncludeUnscanned" onchange="renderSOResumeBody()">
              Tampilkan juga barang POS yang belum ter-scan (Stok Sistem &ne; 0)
            </label>
            <span style="font-size:11.5px; color:#64748b;"><i class="fa-solid fa-hand-pointer"></i> Klik baris barang mana saja untuk <b>Lacak Lokasi Rak &amp; Revisi Stok SO</b></span>
          </div>
        </div>

        <!-- TABEL RESUME OPNAME -->
        <div class="so-card" style="padding:0; overflow:hidden;">
          <div class="table-wrap" style="margin:0;">
            <table style="min-width:1120px;">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Barcode</th>
                  <th>Nama Barang</th>
                  <th style="text-align:right;">Stok Sistem<br><small style="font-weight:400;">(POS)</small></th>
                  <th style="text-align:right; background:#eff6ff; color:#1e3a8a;">Hasil Opname<br><small style="font-weight:400;">(Scan Rak)</small></th>
                  <th style="text-align:right; background:#fffbeb; color:#92400e;">Hasil Revisi<br><small style="font-weight:400;">(Adjustment)</small></th>
                  <th style="text-align:right; background:#f0fdf4; color:#14532d;">Total Qty Fisik<br><small style="font-weight:400;">(Opname+Rev)</small></th>
                  <th style="text-align:right;">Selisih Qty<br><small style="font-weight:400;">(Fisik-Sistem)</small></th>
                  <th style="text-align:right;">Selisih Rupiah<br><small style="font-weight:400;">(&times; HPP)</small></th>
                  <th style="text-align:center;">Status</th>
                  <th style="text-align:center;">Audit / Lacak</th>
                </tr>
              </thead>
              <tbody id="so_resumeBody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL DUPLIKAT BARCODE DI RAK YANG SAMA -->
    <div id="so_dupModal" class="so-modal-bg">
      <div class="so-modal-box" style="max-width:460px;">
        <div style="padding:14px 18px; border-bottom:1px solid #e2e8f0; background:#fffbeb;">
          <b style="font-size:15px; color:#92400e;"><i class="fa-solid fa-copy" style="margin-right:6px;"></i>Barang Sudah Ada di Rak Ini!</b>
        </div>
        <div style="padding:16px 18px; font-size:13.5px; color:#334155; line-height:1.55;" id="so_dupMessage"></div>
        <div style="padding:12px 18px; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; flex-direction:column; gap:8px;">
          <button type="button" class="btn btn-primary" style="justify-content:center; padding:10px; font-weight:700;" onclick="resolveSODuplicate('merge')">
            <i class="fa-solid fa-plus-circle"></i> Tambahkan ke Qty Sebelumnya
          </button>
          <button type="button" class="btn btn-outline" style="justify-content:center; padding:10px; font-weight:700;" onclick="resolveSODuplicate('newrow')">
            <i class="fa-solid fa-layer-group"></i> Buat Baris Baru di Rak Ini
          </button>
          <button type="button" class="btn btn-danger btn-sm" style="justify-content:center;" onclick="resolveSODuplicate('cancel')">Batal</button>
        </div>
      </div>
    </div>

    <!-- MODAL TRACEABILITY LOKASI RAK & REVISI STOK SO -->
    <div id="so_detailModal" class="so-modal-bg">
      <div class="so-modal-box">
        <div style="padding:14px 18px; border-bottom:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <b style="font-size:15px; color:#0f172a;"><i class="fa-solid fa-magnifying-glass-location" style="color:#2563eb; margin-right:6px;"></i>Detail Pelacakan Lokasi Rak &amp; Revisi Stok SO</b>
            <div id="so_detailSubtitle" style="font-size:12px; color:#64748b;">-</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="closeSODetailModal()"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div id="so_detailModalBody" style="padding:16px 18px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:14px;"></div>
        <div style="padding:10px 18px; border-top:1px solid #e2e8f0; background:#f8fafc; text-align:right;">
          <button type="button" class="btn btn-outline btn-sm" onclick="closeSODetailModal()">Tutup</button>
        </div>
      </div>
    </div>
  `;

  if (SO_ACTIVE_TAB === 'input') {
    onSOHeaderChange(false);
    renderSODraftTable();
    setTimeout(() => {
      const hdr = validateSOHeader(true);
      if (hdr.ok) document.getElementById('so_barcodeInput')?.focus();
    }, 80);
  } else {
    renderSOResumeBody();
  }
}

/* --- VALIDASI & SIMPAN HEADER RAK --- */
function validateSOHeader(silent = false) {
  const tanggal = (document.getElementById('so_tanggal')?.value || '').trim();
  const petugasInput = (document.getElementById('so_petugasInput')?.value || '').trim();
  const petugasOpname = (document.getElementById('so_petugasOpname')?.value || '').trim();
  const kodeRak = (document.getElementById('so_kodeRak')?.value || '').trim().toUpperCase();

  const ok = !!(tanggal && petugasInput && petugasOpname && kodeRak);
  const badge = document.getElementById('so_headerStatusBadge');
  if (badge) {
    badge.className = ok ? 'badge badge-green' : 'badge badge-amber';
    badge.innerHTML = ok ? `<i class="fa-solid fa-circle-check"></i> Siap Scan (${kodeRak})` : 'Lengkapi Header Rak Dulu';
  }
  const rakTitle = document.getElementById('so_draftRakTitle');
  if (rakTitle) rakTitle.innerText = kodeRak || '-';

  if (!ok && !silent) {
    if (!tanggal) { showAlertModal('Tanggal Opname wajib diisi sebelum mulai scan!'); document.getElementById('so_tanggal')?.focus(); }
    else if (!petugasInput) { showAlertModal('Nama Petugas Input wajib diisi!'); document.getElementById('so_petugasInput')?.focus(); }
    else if (!petugasOpname) { showAlertModal('Nama Petugas Opname (Tim Lapangan) wajib diisi sebelum mulai scan!'); document.getElementById('so_petugasOpname')?.focus(); }
    else if (!kodeRak) { showAlertModal('Nomor / Kode Rak wajib diisi sebelum mulai scan!'); document.getElementById('so_kodeRak')?.focus(); }
  }
  return { ok, tanggal, petugasInput, petugasOpname, kodeRak };
}

function onSOHeaderChange(persist = true) {
  validateSOHeader(true);
  if (persist) saveSODraftState();
}

/* --- KAMERA BARCODE SCANNER (HTML5-QRCODE) --- */
async function toggleSOCameraScanner() {
  if (SO_CAMERA_RUNNING) {
    await stopSOCameraScanner();
    return;
  }
  const hdr = validateSOHeader(false);
  if (!hdr.ok) return;

  if (!window.Html5Qrcode) {
    return showAlertModal('Library kamera barcode belum termuat. Periksa koneksi internet lalu refresh halaman.');
  }

  const wrap = document.getElementById('so_cameraWrap');
  if (wrap) wrap.style.display = 'block';

  try {
    SO_CAMERA_SCANNER = new Html5Qrcode('so_qrReader');
    SO_CAMERA_RUNNING = true;
    const btn = document.getElementById('so_btnCamera');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-video-slash"></i> Matikan Kamera';

    await SO_CAMERA_SCANNER.start(
      { facingMode: 'environment' },
      { fps: 12, qrbox: { width: 260, height: 150 }, aspectRatio: 1.5 },
      async (decodedText) => {
        if (!decodedText) return;
        await stopSOCameraScanner();
        const inp = document.getElementById('so_barcodeInput');
        if (inp) inp.value = decodedText.trim();
        processSOBarcodeLookup(decodedText.trim());
      },
      () => {}
    );
  } catch (err) {
    SO_CAMERA_RUNNING = false;
    if (wrap) wrap.style.display = 'none';
    const btn = document.getElementById('so_btnCamera');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-camera"></i> Scan Kamera HP';
    showAlertModal('Gagal membuka kamera HP: ' + (err?.message || err) + '. Pastikan izin kamera diaktifkan dan akses melalui HTTPS.', 'Kamera Tidak Tersedia');
  }
}

async function stopSOCameraScanner() {
  try {
    if (SO_CAMERA_SCANNER && SO_CAMERA_RUNNING) {
      await SO_CAMERA_SCANNER.stop();
      await SO_CAMERA_SCANNER.clear();
    }
  } catch (e) {}
  SO_CAMERA_SCANNER = null;
  SO_CAMERA_RUNNING = false;
  const wrap = document.getElementById('so_cameraWrap');
  if (wrap) wrap.style.display = 'none';
  const btn = document.getElementById('so_btnCamera');
  if (btn) btn.innerHTML = '<i class="fa-solid fa-camera"></i> Scan Kamera HP';
}

/* --- FAST-ENTRY SCAN -> AUTO-FOCUS QTY -> ENTER -> BALIK KE BARCODE --- */
function handleSOBarcodeKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const hdr = validateSOHeader(false);
  if (!hdr.ok) return;
  const raw = (document.getElementById('so_barcodeInput')?.value || '').trim();
  if (!raw) return;
  processSOBarcodeLookup(raw);
}

function processSOBarcodeLookup(codeText) {
  const prod = findProductStrictCodeOrBarcode(codeText);
  const box = document.getElementById('so_prodConfirmBox');
  const qtyInp = document.getElementById('so_qtyInput');
  const addBtn = document.getElementById('so_btnAddDraft');

  if (!prod) {
    SO_SELECTED_PROD = null;
    playSOBeep(false);
    if (box) {
      box.className = 'so-confirm-box error';
      box.innerHTML = `<b style="color:#b91c1c; font-size:13px;"><i class="fa-solid fa-circle-xmark"></i> Kode / Barcode "${codeText}" tidak ditemukan!</b><span style="font-size:11px; color:#991b1b;">Pencarian berdasarkan nama dinonaktifkan. Pastikan barcode/kode benar.</span>`;
    }
    if (qtyInp) { qtyInp.value = ''; qtyInp.disabled = true; }
    if (addBtn) addBtn.disabled = true;
    const bc = document.getElementById('so_barcodeInput');
    if (bc) { bc.focus(); bc.select(); }
    return;
  }

  SO_SELECTED_PROD = prod;
  playSOBeep(true);
  if (box) {
    box.className = 'so-confirm-box found';
    box.innerHTML = `
      <div style="font-weight:800; font-size:13.5px; color:#065f46; line-height:1.25;">${prod.Nama}</div>
      <div style="font-size:11.5px; color:#047857; margin-top:2px;">
        Kode: <b>${prod.Kode}</b> ${prod.SKU ? '• Barcode: <b>' + prod.SKU + '</b>' : ''} • Satuan: <b>${prod.Satuan || 'Pcs'}</b>
      </div>
    `;
  }
  if (qtyInp) {
    qtyInp.disabled = false;
    qtyInp.value = '';
    setTimeout(() => { qtyInp.focus(); qtyInp.select(); }, 20);
  }
  if (addBtn) addBtn.disabled = false;
}

function handleSOQtyKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  commitSOEntryToDraft();
}

function commitSOEntryToDraft() {
  const hdr = validateSOHeader(false);
  if (!hdr.ok) return;
  if (!SO_SELECTED_PROD) {
    document.getElementById('so_barcodeInput')?.focus();
    return;
  }

  const qtyRaw = document.getElementById('so_qtyInput')?.value;
  if (qtyRaw === '' || qtyRaw === null || isNaN(Number(qtyRaw)) || Number(qtyRaw) < 0) {
    toast('Masukkan Qty Fisik yang valid (minimal 0)!');
    document.getElementById('so_qtyInput')?.focus();
    return;
  }

  const qty = Number(qtyRaw);
  const prod = SO_SELECTED_PROD;
  const existingIdx = SO_DRAFT_ITEMS.findIndex(x => x.produkId === prod.ID);

  if (existingIdx !== -1) {
    const prev = SO_DRAFT_ITEMS[existingIdx];
    SO_PENDING_DUP = { prod, qty, existingIdx };
    const msgEl = document.getElementById('so_dupMessage');
    if (msgEl) {
      msgEl.innerHTML = `
        Barang <b>${prod.Nama}</b> (<code>${prod.Kode}</code>) sudah ada di daftar rak <b>${hdr.kodeRak}</b> dengan Qty sebelumnya <b>${prev.qty} ${prod.Satuan || 'Pcs'}</b>.<br><br>
        Scan baru: <b>${qty} ${prod.Satuan || 'Pcs'}</b>. Pilih tindakan:
      `;
    }
    const modal = document.getElementById('so_dupModal');
    if (modal) modal.style.display = 'flex';
    return;
  }

  pushSOItemToDraft(prod, qty);
}

function resolveSODuplicate(action) {
  const modal = document.getElementById('so_dupModal');
  if (modal) modal.style.display = 'none';
  const dup = SO_PENDING_DUP;
  SO_PENDING_DUP = null;

  if (!dup || action === 'cancel') {
    document.getElementById('so_qtyInput')?.focus();
    return;
  }

  if (action === 'merge') {
    SO_DRAFT_ITEMS[dup.existingIdx].qty = Number(SO_DRAFT_ITEMS[dup.existingIdx].qty) + Number(dup.qty);
    SO_DRAFT_ITEMS[dup.existingIdx].jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    toast(`Qty ${dup.prod.Nama} digabung menjadi ${SO_DRAFT_ITEMS[dup.existingIdx].qty}`);
    resetSOFastEntryAndRefocus();
  } else if (action === 'newrow') {
    pushSOItemToDraft(dup.prod, dup.qty);
  }
}

function pushSOItemToDraft(prod, qty) {
  SO_DRAFT_ITEMS.unshift({
    tempId: 'TMP-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    produkId: prod.ID,
    kode: prod.Kode || '',
    barcode: prod.SKU || '',
    nama: prod.Nama,
    satuan: prod.Satuan || 'Pcs',
    qty: Number(qty),
    hpp: Number(prod.HPP || prod.HargaBeliSesudahPPN || prod.HargaBeliSebelumPPN) || 0,
    stokSistem: Number(prod.Stok) || 0,
    jam: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  });
  resetSOFastEntryAndRefocus();
}

function resetSOFastEntryAndRefocus() {
  SO_SELECTED_PROD = null;
  const bc = document.getElementById('so_barcodeInput');
  const qtyInp = document.getElementById('so_qtyInput');
  const box = document.getElementById('so_prodConfirmBox');
  const addBtn = document.getElementById('so_btnAddDraft');

  if (bc) bc.value = '';
  if (qtyInp) { qtyInp.value = ''; qtyInp.disabled = true; }
  if (addBtn) addBtn.disabled = true;
  if (box) {
    box.className = 'so-confirm-box';
    box.innerHTML = `<span style="font-size:12.5px; color:#64748b;">Menunggu scan barcode / kode barang berikutnya...</span>`;
  }

  saveSODraftState();
  renderSODraftTable();
  setTimeout(() => bc?.focus(), 20);
}

function updateSODraftQty(idx, val) {
  const it = SO_DRAFT_ITEMS[idx];
  if (!it) return;
  const num = Number(val);
  it.qty = isNaN(num) || num < 0 ? 0 : num;
  saveSODraftState();
  updateSODraftSummary();
}

function stepSODraftQty(idx, delta) {
  const it = SO_DRAFT_ITEMS[idx];
  if (!it) return;
  it.qty = Math.max(0, Number(it.qty) + delta);
  saveSODraftState();
  renderSODraftTable();
}

function removeSODraftRow(idx) {
  SO_DRAFT_ITEMS.splice(idx, 1);
  saveSODraftState();
  renderSODraftTable();
}

function clearSODraftList() {
  if (SO_DRAFT_ITEMS.length === 0) return;
  showConfirmModal(`Kosongkan ${SO_DRAFT_ITEMS.length} item di daftar sementara rak ini?`, () => {
    SO_DRAFT_ITEMS = [];
    saveSODraftState();
    renderSODraftTable();
    document.getElementById('so_barcodeInput')?.focus();
  }, 'Kosongkan Draft Rak');
}

function updateSODraftSummary() {
  const totalQty = SO_DRAFT_ITEMS.reduce((s, it) => s + (Number(it.qty) || 0), 0);
  if (document.getElementById('so_draftBarisCount')) document.getElementById('so_draftBarisCount').innerText = `${SO_DRAFT_ITEMS.length} Baris`;
  if (document.getElementById('so_draftQtyTotal')) document.getElementById('so_draftQtyTotal').innerText = `${totalQty} Total Qty`;
}

function renderSODraftTable() {
  const tbody = document.getElementById('so_draftBody');
  if (!tbody) return;
  const totalRows = SO_DRAFT_ITEMS.length;

  tbody.innerHTML = totalRows ? SO_DRAFT_ITEMS.map((it, idx) => `
    <tr>
      <td style="text-align:center; font-weight:700; color:#64748b;">${totalRows - idx}</td>
      <td>
        <b>${it.kode}</b>
        ${it.barcode ? `<div style="font-size:11px; color:#64748b;"><code>${it.barcode}</code></div>` : ''}
      </td>
      <td><b>${it.nama}</b></td>
      <td style="text-align:center;">${it.satuan}</td>
      <td style="text-align:center;">
        <div class="so-qty-ctrl">
          <button type="button" class="so-step-btn" onclick="stepSODraftQty(${idx}, -1)">-</button>
          <input type="number" min="0" step="any" value="${it.qty}" class="so-inline-qty" onchange="updateSODraftQty(${idx}, this.value)">
          <button type="button" class="so-step-btn" onclick="stepSODraftQty(${idx}, 1)">+</button>
        </div>
      </td>
      <td style="text-align:center; font-size:11.5px; color:#64748b;">${it.jam || '-'}</td>
      <td style="text-align:center;">
        <button type="button" class="btn btn-danger btn-sm" style="padding:4px 8px;" onclick="removeSODraftRow(${idx})" title="Hapus item salah scan">
          <i class="fa-solid fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('') : `<tr><td colspan="7" style="text-align:center; padding:26px; color:#94a3b8;">Belum ada item di draft rak ini. Isi header di atas lalu mulai scan barcode / ketik kode barang.</td></tr>`;

  updateSODraftSummary();
}

async function saveSORakToSupabase() {
  const hdr = validateSOHeader(false);
  if (!hdr.ok) return;
  if (SO_DRAFT_ITEMS.length === 0) {
    return showAlertModal('Daftar sementara rak masih kosong! Scan minimal 1 barang terlebih dahulu.');
  }

  const noBatch = `RAK-${hdr.kodeRak}-${Date.now().toString().slice(-5)}`;
  const nowIso = new Date().toISOString();
  const records = SO_DRAFT_ITEMS.slice().reverse().map(it => ({
    ID: '',
    NoBatch: noBatch,
    TanggalOpname: hdr.tanggal,
    WaktuInput: nowIso,
    KodeRak: hdr.kodeRak,
    PetugasInput: hdr.petugasInput,
    PetugasOpname: hdr.petugasOpname,
    ProdukID: it.produkId,
    KodeBarang: it.kode,
    Barcode: it.barcode,
    ProdukNama: it.nama,
    Satuan: it.satuan,
    QtyOpname: Number(it.qty) || 0,
    HPPSnapshot: Number(it.hpp) || 0,
    StokSistemSnapshot: Number(it.stokSistem) || 0
  }));

  showLoader(true, `Menyimpan ${records.length} item Rak ${hdr.kodeRak}...`);
  const res = await API.saveSORakBatch(records);
  showLoader(false);

  if (res.success) {
    DB.SORakItems = res.SORakItems || DB.SORakItems;
    DB.SORevisiLog = res.SORevisiLog || DB.SORevisiLog;
    SO_RESUME_DATE = hdr.tanggal;
    SO_DRAFT_ITEMS = [];
    const rakEl = document.getElementById('so_kodeRak');
    if (rakEl) rakEl.value = '';
    saveSODraftState();
    renderSODraftTable();
    validateSOHeader(true);
    toast(`Rak ${hdr.kodeRak} (${records.length} item) tersimpan & live ke Desktop!`);
    rakEl?.focus();
  } else {
    showAlertModal('Gagal menyimpan data rak: ' + res.message, 'Error');
  }
}

/* ============================================================================
   BAGIAN 2: RESUME OPNAME, TRACEABILITY & REVISI STOK SO (AUDIT TRAIL)
   ============================================================================ */
async function manualRefreshSO() {
  showLoader(true, 'Menyinkronkan data Stock Opname...');
  const res = await API.refreshSOData();
  showLoader(false);
  if (res.success) {
    DB.SORakItems = res.SORakItems;
    DB.SORevisiLog = res.SORevisiLog;
    if (SO_ACTIVE_TAB === 'resume') renderSOResumeBody();
    if (SO_DETAIL_PROD_ID && document.getElementById('so_detailModal')?.style.display === 'flex') {
      renderSODetailModalContent(SO_DETAIL_PROD_ID);
    }
    toast('Data Stock Opname berhasil disinkronkan!');
  } else {
    showAlertModal('Gagal sync SO: ' + res.message);
  }
}

function buildSOResumeData(tglOpname, includeUnscanned = false) {
  const rakRows = (DB.SORakItems || []).filter(r => String(r.TanggalOpname || '').slice(0, 10) === tglOpname);
  const revRows = (DB.SORevisiLog || []).filter(r => String(r.TanggalOpname || '').slice(0, 10) === tglOpname);

  const prodById = {};
  (DB.Produk || []).forEach(p => { prodById[p.ID] = p; });

  const map = {};
  const rakSet = new Set();

  const ensureEntry = (pid, fallback = {}) => {
    if (!map[pid]) {
      const p = prodById[pid];
      map[pid] = {
        produkId: pid,
        kode: p ? (p.Kode || '') : (fallback.KodeBarang || ''),
        barcode: p ? (p.SKU || '') : (fallback.Barcode || ''),
        nama: p ? p.Nama : (fallback.ProdukNama || '-'),
        kategori: p ? (p.Kategori || 'Umum') : 'Umum',
        satuan: p ? (p.Satuan || 'Pcs') : (fallback.Satuan || 'Pcs'),
        hpp: p ? (Number(p.HPP || p.HargaBeliSesudahPPN || p.HargaBeliSebelumPPN) || 0) : (Number(fallback.HPPSnapshot) || 0),
        stokSistem: p ? (Number(p.Stok) || 0) : (Number(fallback.StokSistemSnapshot) || 0),
        qtyOpname: 0,
        qtyRevisi: 0,
        rakCount: 0,
        raks: new Set(),
        rakDetails: [],
        revDetails: []
      };
    }
    return map[pid];
  };

  rakRows.forEach(r => {
    if (r.KodeRak) rakSet.add(r.KodeRak);
    const e = ensureEntry(r.ProdukID, r);
    e.qtyOpname += Number(r.QtyOpname) || 0;
    if (r.KodeRak) e.raks.add(r.KodeRak);
    e.rakDetails.push(r);
  });

  revRows.forEach(rv => {
    const e = ensureEntry(rv.ProdukID, { ProdukNama: rv.ProdukNama });
    e.qtyRevisi += Number(rv.QtyRevisiDelta) || 0;
    if (rv.KodeRak) e.raks.add(rv.KodeRak);
    e.revDetails.push(rv);
  });

  if (includeUnscanned) {
    (DB.Produk || []).filter(p => (p.Tipe || 'Barang') === 'Barang' && Number(p.Stok) !== 0).forEach(p => {
      ensureEntry(p.ID);
    });
  }

  const list = Object.values(map).map(e => {
    const totalFisik = e.qtyOpname + e.qtyRevisi;
    const selisihQty = totalFisik - e.stokSistem;
    const selisihRp = Math.round(selisihQty * e.hpp);
    const status = selisihQty === 0 ? 'cocok' : (selisihQty < 0 ? 'minus' : 'plus');
    return {
      ...e,
      rakCount: e.raks.size,
      totalFisik,
      selisihQty,
      selisihRp,
      status
    };
  });

  return { list, totalRak: rakSet.size };
}

function renderSOResumeBody() {
  const tgl = document.getElementById('so_resumeDate')?.value || SO_RESUME_DATE || today();
  SO_RESUME_DATE = tgl;
  const includeUnscanned = !!document.getElementById('so_chkIncludeUnscanned')?.checked;
  const filterStatus = document.getElementById('so_filterStatus')?.value || 'all';
  const filterKat = document.getElementById('so_filterKategori')?.value || '__ALL__';
  const q = (document.getElementById('so_resumeSearch')?.value || '').trim().toLowerCase();

  const { list, totalRak } = buildSOResumeData(tgl, includeUnscanned);

  // KPI Ringkasan keseluruhan untuk tanggal SO ini
  const totalItem = list.length;
  const totalCocok = list.filter(x => x.status === 'cocok').length;
  const totalMinus = list.filter(x => x.status === 'minus').length;
  const totalPlus = list.filter(x => x.status === 'plus').length;
  const totalSelisih = totalMinus + totalPlus;
  const totalNominalRp = list.reduce((s, x) => s + x.selisihRp, 0);

  if (document.getElementById('so_kpiTotalItem')) document.getElementById('so_kpiTotalItem').innerText = totalItem;
  if (document.getElementById('so_kpiRakInfo')) document.getElementById('so_kpiRakInfo').innerText = `${totalRak} Rak terinput (${tgl})`;
  if (document.getElementById('so_kpiCocok')) document.getElementById('so_kpiCocok').innerText = totalCocok;
  if (document.getElementById('so_kpiSelisih')) document.getElementById('so_kpiSelisih').innerText = totalSelisih;
  if (document.getElementById('so_kpiSelisihSplit')) document.getElementById('so_kpiSelisihSplit').innerText = `Minus: ${totalMinus} • Plus: ${totalPlus}`;

  const nomEl = document.getElementById('so_kpiNominalRp');
  if (nomEl) {
    nomEl.innerText = (totalNominalRp > 0 ? '+' : '') + rp(totalNominalRp);
    nomEl.style.color = totalNominalRp < 0 ? '#dc2626' : (totalNominalRp > 0 ? '#16a34a' : '#0f172a');
  }

  // Terapkan filter tabel
  let filtered = list.filter(x => {
    if (filterKat !== '__ALL__' && x.kategori !== filterKat) return false;
    if (q && !x.kode.toLowerCase().includes(q) && !x.barcode.toLowerCase().includes(q) && !x.nama.toLowerCase().includes(q)) return false;
    if (filterStatus === 'selisih' || filterStatus === 'prioritas') return x.selisihQty !== 0;
    if (filterStatus === 'minus') return x.status === 'minus';
    if (filterStatus === 'plus') return x.status === 'plus';
    if (filterStatus === 'cocok') return x.status === 'cocok';
    return true;
  });

  if (filterStatus === 'prioritas') {
    filtered.sort((a, b) => Math.abs(b.selisihRp) - Math.abs(a.selisihRp));
  } else {
    filtered.sort((a, b) => a.nama.localeCompare(b.nama));
  }

  const tbody = document.getElementById('so_resumeBody');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(x => {
    const stBadge = x.status === 'cocok'
      ? `<span class="badge badge-green">Cocok</span>`
      : (x.status === 'minus'
        ? `<span class="badge badge-red">Minus / Kurang</span>`
        : `<span class="badge badge-blue">Plus / Lebih</span>`);

    const revText = x.qtyRevisi === 0
      ? `<span style="color:#94a3b8;">0</span>`
      : `<b style="color:${x.qtyRevisi > 0 ? '#15803d' : '#dc2626'};">${x.qtyRevisi > 0 ? '+' : ''}${x.qtyRevisi}</b>`;

    const selQtyColor = x.selisihQty < 0 ? '#dc2626' : (x.selisihQty > 0 ? '#1d4ed8' : '#16a34a');
    const selRpColor = x.selisihRp < 0 ? '#dc2626' : (x.selisihRp > 0 ? '#16a34a' : '#64748b');

    return `
      <tr class="so-row-click" onclick="openSODetailModal('${x.produkId}')">
        <td><b>${x.kode || '-'}</b></td>
        <td><code>${x.barcode || '-'}</code></td>
        <td>
          <b>${x.nama}</b>
          <div style="font-size:11px; color:#64748b;">${x.kategori} &bull; ${x.satuan} &bull; ${x.rakCount} Rak</div>
        </td>
        <td style="text-align:right; font-weight:700;">${x.stokSistem}</td>
        <td style="text-align:right; background:#f8fbff; font-weight:700; color:#1e3a8a;">${x.qtyOpname}</td>
        <td style="text-align:right; background:#fffdf5;">${revText}</td>
        <td style="text-align:right; background:#f4fdf7; font-weight:800; color:#14532d; font-size:14px;">${x.totalFisik}</td>
        <td style="text-align:right; font-weight:800; color:${selQtyColor};">${x.selisihQty > 0 ? '+' : ''}${x.selisihQty}</td>
        <td style="text-align:right; font-weight:800; color:${selRpColor};">${x.selisihRp > 0 ? '+' : ''}${rp(x.selisihRp)}</td>
        <td style="text-align:center;">${stBadge}</td>
        <td style="text-align:center;" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-primary btn-sm" onclick="openSODetailModal('${x.produkId}')">
            <i class="fa-solid fa-location-dot"></i> Lacak / Revisi
          </button>
        </td>
      </tr>
    `;
  }).join('') : `<tr><td colspan="11" style="text-align:center; padding:28px; color:#94a3b8;">Belum ada data opname pada tanggal <b>${tgl}</b> untuk filter ini.</td></tr>`;
}

/* --- MODAL DETAIL TRACEABILITY & REVISI STOK SO --- */
function openSODetailModal(produkId) {
  SO_DETAIL_PROD_ID = produkId;
  renderSODetailModalContent(produkId);
  const modal = document.getElementById('so_detailModal');
  if (modal) modal.style.display = 'flex';
}

function closeSODetailModal() {
  SO_DETAIL_PROD_ID = null;
  const modal = document.getElementById('so_detailModal');
  if (modal) modal.style.display = 'none';
}

function renderSODetailModalContent(produkId) {
  const tgl = SO_RESUME_DATE || today();
  const { list } = buildSOResumeData(tgl, true);
  const item = list.find(x => x.produkId === produkId);
  if (!item) return;

  const subEl = document.getElementById('so_detailSubtitle');
  if (subEl) subEl.innerText = `${item.kode} • ${item.barcode || 'Tanpa Barcode'} • ${item.nama} (Tgl SO: ${tgl})`;

  // Hitung total revisi per rak
  const revByRak = {};
  item.revDetails.forEach(rv => {
    const key = rv.SORakItemID || rv.KodeRak;
    revByRak[key] = (revByRak[key] || 0) + (Number(rv.QtyRevisiDelta) || 0);
  });

  const rakOptions = [
    ...item.rakDetails.map(r => {
      const rRev = revByRak[r.ID] || 0;
      const curQty = (Number(r.QtyOpname) || 0) + rRev;
      return `<option value="${r.ID}|${r.KodeRak}|${curQty}">Rak ${r.KodeRak} — Petugas: ${r.PetugasOpname} (Qty saat ini: ${curQty})</option>`;
    }),
    `<option value="NEW_RAK||0">+ Tambah Temuan di Rak / Gudang Baru</option>`
  ].join('');

  const body = document.getElementById('so_detailModalBody');
  if (!body) return;

  body.innerHTML = `
    <!-- RINGKASAN ANGKA PRODUK -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(125px, 1fr)); gap:8px;">
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px;">
        <div style="font-size:10.5px; color:#64748b; font-weight:700;">STOK SISTEM POS</div>
        <div style="font-size:18px; font-weight:800;">${item.stokSistem} ${item.satuan}</div>
      </div>
      <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:8px 10px;">
        <div style="font-size:10.5px; color:#1d4ed8; font-weight:700;">HASIL OPNAME</div>
        <div style="font-size:18px; font-weight:800; color:#1e3a8a;">${item.qtyOpname} ${item.satuan}</div>
      </div>
      <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:8px; padding:8px 10px;">
        <div style="font-size:10.5px; color:#92400e; font-weight:700;">HASIL REVISI</div>
        <div style="font-size:18px; font-weight:800; color:#b45309;">${item.qtyRevisi > 0 ? '+' : ''}${item.qtyRevisi} ${item.satuan}</div>
      </div>
      <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:8px 10px;">
        <div style="font-size:10.5px; color:#15803d; font-weight:700;">TOTAL QTY FISIK</div>
        <div style="font-size:18px; font-weight:800; color:#14532d;">${item.totalFisik} ${item.satuan}</div>
      </div>
      <div style="background:${item.selisihQty < 0 ? '#fef2f2' : '#f8fafc'}; border:1px solid ${item.selisihQty < 0 ? '#fca5a5' : '#cbd5e1'}; border-radius:8px; padding:8px 10px;">
        <div style="font-size:10.5px; color:#475569; font-weight:700;">SELISIH (QTY / RP)</div>
        <div style="font-size:15px; font-weight:800; color:${item.selisihQty < 0 ? '#dc2626' : (item.selisihQty > 0 ? '#16a34a' : '#0f172a')};">
          ${item.selisihQty > 0 ? '+' : ''}${item.selisihQty} (${item.selisihRp > 0 ? '+' : ''}${rp(item.selisihRp)})
        </div>
      </div>
    </div>

    <!-- 1. PELACAKAN LOKASI RAK (TRACEABILITY) -->
    <div>
      <div style="font-weight:800; font-size:13.5px; color:#0f172a; margin-bottom:6px;">
        <i class="fa-solid fa-boxes-stacked" style="color:#2563eb; margin-right:5px;"></i>Lokasi Rak Ditemukan (${item.rakDetails.length} Catatan Scan)
      </div>
      <div class="table-wrap" style="margin:0;">
        <table>
          <thead>
            <tr>
              <th>No Rak</th>
              <th style="text-align:right;">Qty Opname</th>
              <th style="text-align:right;">Revisi Rak</th>
              <th style="text-align:right;">Qty Akhir Rak</th>
              <th>Petugas Opname</th>
              <th>Petugas Input</th>
              <th>Waktu Input</th>
              <th style="text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${item.rakDetails.length ? item.rakDetails.map(r => {
              const rRev = revByRak[r.ID] || 0;
              const akhir = (Number(r.QtyOpname) || 0) + rRev;
              return `
                <tr>
                  <td><span class="badge badge-blue">${r.KodeRak}</span></td>
                  <td style="text-align:right; font-weight:700;">${r.QtyOpname}</td>
                  <td style="text-align:right; color:${rRev !== 0 ? '#b45309' : '#94a3b8'}; font-weight:700;">${rRev > 0 ? '+' : ''}${rRev}</td>
                  <td style="text-align:right; font-weight:800;">${akhir}</td>
                  <td>${r.PetugasOpname}</td>
                  <td>${r.PetugasInput}</td>
                  <td style="font-size:11.5px;">${formatSOWaktu(r.WaktuInput)}</td>
                  <td style="text-align:center;">
                    <button type="button" class="btn btn-outline btn-sm" onclick="selectRakForSORevisi('${r.ID}|${r.KodeRak}|${akhir}')">
                      <i class="fa-solid fa-pen"></i> Revisi
                    </button>
                  </td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="8" style="text-align:center; color:#94a3b8;">Barang ini belum pernah di-scan di rak mana pun pada tanggal ini.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <!-- 2. FORM REVISI STOK SO (ADJUSTMENT) -->
    <div style="background:#fffbeb; border:1.5px solid #fcd34d; border-radius:10px; padding:12px 14px;">
      <div style="font-weight:800; font-size:13.5px; color:#92400e; margin-bottom:8px;">
        <i class="fa-solid fa-sliders" style="margin-right:5px;"></i>Revisi Stok Setelah SO (Adjustment &amp; Audit Trail)
      </div>
      <div class="form-grid-12" style="gap:8px;">
        <div class="form-group col-5" style="margin:0;">
          <label style="font-size:11.5px; font-weight:700;">Target Rak yang Direvisi *</label>
          <select id="so_revTargetRak" class="form-control" onchange="onSORevTargetChange()">
            ${rakOptions}
          </select>
        </div>
        <div class="form-group col-3" id="so_revNewRakWrap" style="margin:0; display:none;">
          <label style="font-size:11.5px; font-weight:700;">Kode Rak / Gudang Baru *</label>
          <input type="text" id="so_revNewRakInput" class="form-control" placeholder="cth: GUDANG-01" oninput="this.value=this.value.toUpperCase()">
        </div>
        <div class="form-group col-2" style="margin:0;">
          <label style="font-size:11.5px; font-weight:700;">Qty Sebelum</label>
          <input type="number" id="so_revQtySebelum" class="form-control" readonly>
        </div>
        <div class="form-group col-2" style="margin:0;">
          <label style="font-size:11.5px; font-weight:700; color:#1d4ed8;">Qty Benar Baru *</label>
          <input type="number" id="so_revQtySesudah" class="form-control" min="0" step="any" placeholder="0" oninput="updateSORevDeltaPreview()">
        </div>
        <div class="form-group col-3" style="margin:0;">
          <label style="font-size:11.5px; font-weight:700;">Selisih Revisi (+/-)</label>
          <input type="text" id="so_revDeltaPreview" class="form-control" readonly value="0" style="font-weight:800;">
        </div>
        <div class="form-group col-6" style="margin:0;">
          <label style="font-size:11.5px; font-weight:700;">Alasan Revisi (Wajib Diisi) *</label>
          <input type="text" id="so_revAlasan" class="form-control" placeholder="cth: Ada 1 dus di gudang belakang belum terhitung / salah ketik">
        </div>
        <div class="form-group col-3" style="margin:0;">
          <label style="font-size:11.5px; font-weight:700;">Nama Perevisi</label>
          <input type="text" id="so_revPerevisi" class="form-control" value="${USER ? USER.Nama : 'Admin'}" readonly>
        </div>
        <div class="form-group col-3" style="margin:0; display:flex; align-items:flex-end;">
          <button type="button" class="btn btn-primary" style="width:100%; justify-content:center; height:38px;" onclick="submitSORevisi('${item.produkId}')">
            <i class="fa-solid fa-save"></i> Simpan Revisi SO
          </button>
        </div>
      </div>
    </div>

    <!-- 3. RIWAYAT LOG REVISI (AUDIT TRAIL) -->
    <div>
      <div style="font-weight:800; font-size:13.5px; color:#0f172a; margin-bottom:6px;">
        <i class="fa-solid fa-clock-rotate-left" style="color:#64748b; margin-right:5px;"></i>Audit Trail / Riwayat Revisi SO (${item.revDetails.length})
      </div>
      <div class="table-wrap" style="margin:0;">
        <table>
          <thead>
            <tr>
              <th>Waktu Revisi</th>
              <th>Kode Rak</th>
              <th style="text-align:right;">Sebelum</th>
              <th style="text-align:right;">Delta Revisi</th>
              <th style="text-align:right;">Sesudah</th>
              <th>Alasan Revisi</th>
              <th>Nama Perevisi</th>
            </tr>
          </thead>
          <tbody>
            ${item.revDetails.length ? item.revDetails.slice().reverse().map(rv => `
              <tr>
                <td style="font-size:11.5px;">${formatSOWaktu(rv.WaktuRevisi)}</td>
                <td><span class="badge badge-amber">${rv.KodeRak}</span></td>
                <td style="text-align:right;">${rv.QtySebelum}</td>
                <td style="text-align:right; font-weight:800; color:${Number(rv.QtyRevisiDelta) >= 0 ? '#16a34a' : '#dc2626'};">${Number(rv.QtyRevisiDelta) > 0 ? '+' : ''}${rv.QtyRevisiDelta}</td>
                <td style="text-align:right; font-weight:800;">${rv.QtySesudah}</td>
                <td>${rv.AlasanRevisi}</td>
                <td><b>${rv.NamaPerevisi}</b></td>
              </tr>
            `).join('') : '<tr><td colspan="7" style="text-align:center; color:#94a3b8;">Belum ada revisi untuk barang ini.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  onSORevTargetChange();
}

function selectRakForSORevisi(val) {
  const sel = document.getElementById('so_revTargetRak');
  if (sel) {
    sel.value = val;
    onSORevTargetChange();
    const qtyEl = document.getElementById('so_revQtySesudah');
    if (qtyEl) { qtyEl.focus(); qtyEl.select(); }
  }
}

function onSORevTargetChange() {
  const val = document.getElementById('so_revTargetRak')?.value || '';
  const parts = val.split('|');
  const isNew = parts[0] === 'NEW_RAK';
  const curQty = Number(parts[2]) || 0;

  const newWrap = document.getElementById('so_revNewRakWrap');
  if (newWrap) newWrap.style.display = isNew ? 'block' : 'none';
  if (document.getElementById('so_revQtySebelum')) document.getElementById('so_revQtySebelum').value = curQty;
  if (document.getElementById('so_revQtySesudah')) document.getElementById('so_revQtySesudah').value = curQty;
  updateSORevDeltaPreview();
}

function updateSORevDeltaPreview() {
  const sebelum = Number(document.getElementById('so_revQtySebelum')?.value) || 0;
  const sesudah = Number(document.getElementById('so_revQtySesudah')?.value) || 0;
  const delta = sesudah - sebelum;
  const el = document.getElementById('so_revDeltaPreview');
  if (el) {
    el.value = (delta > 0 ? '+' : '') + delta;
    el.style.color = delta > 0 ? '#16a34a' : (delta < 0 ? '#dc2626' : '#64748b');
  }
}

async function submitSORevisi(produkId) {
  const targetVal = document.getElementById('so_revTargetRak')?.value || '';
  const [rakItemId, rakKodeRaw] = targetVal.split('|');
  const isNew = rakItemId === 'NEW_RAK';
  const kodeRak = isNew
    ? (document.getElementById('so_revNewRakInput')?.value || '').trim().toUpperCase()
    : rakKodeRaw;

  const qtySebelum = Number(document.getElementById('so_revQtySebelum')?.value) || 0;
  const qtySesudahRaw = document.getElementById('so_revQtySesudah')?.value;
  const alasan = (document.getElementById('so_revAlasan')?.value || '').trim();
  const perevisi = (document.getElementById('so_revPerevisi')?.value || (USER ? USER.Nama : 'Admin')).trim();

  if (!kodeRak) return showAlertModal('Kode Rak / Gudang baru wajib diisi!');
  if (qtySesudahRaw === '' || isNaN(Number(qtySesudahRaw)) || Number(qtySesudahRaw) < 0) {
    return showAlertModal('Masukkan Qty Benar Baru yang valid!');
  }
  const qtySesudah = Number(qtySesudahRaw);
  const delta = qtySesudah - qtySebelum;
  if (delta === 0) return showAlertModal('Qty baru sama dengan Qty sebelumnya (selisih revisi = 0).');
  if (!alasan) return showAlertModal('Alasan Revisi wajib diisi untuk catatan Audit Trail!');

  const p = (DB.Produk || []).find(x => x.ID === produkId);
  const rec = {
    ID: '',
    TanggalOpname: SO_RESUME_DATE || today(),
    WaktuRevisi: new Date().toISOString(),
    SORakItemID: isNew ? '' : rakItemId,
    KodeRak: kodeRak,
    ProdukID: produkId,
    ProdukNama: p ? p.Nama : '-',
    QtySebelum: qtySebelum,
    QtyRevisiDelta: delta,
    QtySesudah: qtySesudah,
    AlasanRevisi: alasan,
    NamaPerevisi: perevisi
  };

  showLoader(true, 'Menyimpan Revisi Stok SO...');
  const res = await API.saveSORevisi(rec);
  showLoader(false);

  if (res.success) {
    DB.SORakItems = res.SORakItems || DB.SORakItems;
    DB.SORevisiLog = res.SORevisiLog || DB.SORevisiLog;
    renderSOResumeBody();
    renderSODetailModalContent(produkId);
    toast(`Revisi SO (${delta > 0 ? '+' : ''}${delta}) tersimpan & Resume langsung terupdate!`);
  } else {
    showAlertModal('Gagal menyimpan revisi: ' + res.message, 'Error');
  }
}

/* --- TERAPKAN HASIL FINAL RESUME SO KE STOK POS (OPSIONAL SETELAH AUDIT SELESAI) --- */
function confirmApplySOToPOSStock() {
  const tgl = SO_RESUME_DATE || today();
  const includeUnscanned = !!document.getElementById('so_chkIncludeUnscanned')?.checked;
  const { list } = buildSOResumeData(tgl, includeUnscanned);
  const diffItems = list.filter(x => x.selisihQty !== 0);

  if (diffItems.length === 0) {
    return showAlertModal(`Tidak ada barang dengan selisih pada tanggal SO ${tgl}. Stok POS sudah cocok semua.`);
  }

  showConfirmModal(
    `Terapkan hasil final SO tanggal ${tgl} untuk ${diffItems.length} barang berselisih ke Stok POS?\n\nStok POS akan disesuaikan dengan Total Qty Fisik (Hasil Opname + Hasil Revisi) dan tercatat resmi di Mutasi Stok.`,
    async () => {
      showLoader(true, `Menerapkan hasil SO untuk ${diffItems.length} barang ke Stok POS...`);
      const res = await API.applySOToPOSStock(diffItems, tgl, USER ? USER.Nama : 'Admin');
      showLoader(false);
      if (res.success) {
        DB = res.data;
        refreshGlobalProdDatalist();
        renderSOResumeBody();
        toast(`Berhasil menerapkan ${res.updatedCount} barang ke Stok POS (Ref: ${res.batchNo})`);
      } else {
        showAlertModal('Gagal menerapkan ke stok POS: ' + res.message, 'Error');
      }
    },
    'Terapkan Hasil SO ke Stok POS'
  );
}

function exportSOResumeToExcel() {
  const tgl = SO_RESUME_DATE || today();
  const includeUnscanned = !!document.getElementById('so_chkIncludeUnscanned')?.checked;
  const { list } = buildSOResumeData(tgl, includeUnscanned);
  if (list.length === 0) return showAlertModal('Belum ada data Resume Opname untuk diunduh.');

  const headers = ['Kode Barang', 'Barcode', 'Nama Barang', 'Kategori', 'Satuan', 'HPP', 'Stok Sistem (POS)', 'Hasil Opname', 'Hasil Revisi', 'Total Qty Fisik', 'Selisih Qty', 'Selisih Rupiah', 'Status'];
  const rows = list.map(x => [
    x.kode, x.barcode, x.nama, x.kategori, x.satuan, x.hpp,
    x.stokSistem, x.qtyOpname, x.qtyRevisi, x.totalFisik, x.selisihQty, x.selisihRp,
    x.status === 'cocok' ? 'Cocok' : (x.status === 'minus' ? 'Minus/Kurang' : 'Plus/Lebih')
  ]);
  downloadExcelTableFile(`Resume_SO_${tgl}.xls`, 'Resume Stock Opname', headers, rows);
  toast('File Excel Resume Stock Opname berhasil diunduh!');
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

  const stockoutDatesMap = {};
  (DB.MutasiStok || []).forEach(m => {
    const tgl = String(m.Tanggal || '').slice(0, 10);
    if (tgl && tgl >= cutoffDate && Number(m.SaldoAkhir) <= 0) {
      if (!stockoutDatesMap[m.ProdukID]) stockoutDatesMap[m.ProdukID] = new Set();
      stockoutDatesMap[m.ProdukID].add(tgl);
    }
  });

  const onOrderMap = getActiveOnOrderMap();
  const barangList = (DB.Produk || []).filter(p => (p.Tipe || 'Barang') === 'Barang');
  const rows = [];

  barangList.forEach(p => {
    const lastSup = getLastSupplierForProduct(p.ID) || '';
    if (selectedSup !== '__ALL__' && lastSup !== selectedSup) return;

    const basePrice = Math.max(0, Math.round(Number(p.HargaBeliSesudahPPN || p.HargaBeliSebelumPPN || p.HPP) || 0));
    const baseSatuan = p.Satuan || 'Pcs';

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