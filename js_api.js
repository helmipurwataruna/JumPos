/* ============================================================================
   JS_API.JS - JEMBATAN DATABASE SUPABASE (JUMPOS) + GLOBAL SAVE QUEUE MONITOR
   ============================================================================ */
const SUPABASE_URL = 'https://qlptfpzigrqrtezawxfo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rRmvmfizu79XJVqJjbc15A_pFFXHNSZ';
const SESSION_STORAGE_KEY = 'jumpos_logged_user_id';

let sbClient = null;
let soRealtimeChannel = null;

/* ============================================================================
   GLOBAL SAVE QUEUE & BUFFERING STATUS WIDGET (SELURUH PROSES JUMPOS)
   ============================================================================ */
const SHEET_LABEL_MAP = {
  Users: 'User',
  Kategori: 'Kategori',
  Produk: 'Produk',
  Promo: 'Promo',
  Bundling: 'Bundling',
  Customer: 'Customer',
  Supplier: 'Supplier',
  Penjualan: 'Penjualan',
  ReturPenjualan: 'Retur Penjualan',
  Pembelian: 'Pembelian',
  ReturPembelian: 'Retur Pembelian',
  StockOpname: 'Stock Opname',
  RevisiStock: 'Revisi Stock',
  PurchaseOrder: 'Purchase Order',
  SettingPrinter: 'Setting Printer',
  MetodePembayaran: 'Metode Pembayaran',
  SetoranKasir: 'Setoran Kasir'
};

function getSheetLabel(sheetName) {
  return SHEET_LABEL_MAP[sheetName] || sheetName || 'Data';
}

const SaveQueueUI = (() => {
  const MAX_HISTORY = 10;
  let seq = 0;
  let activeJobs = [];   // { id, label, type: 'write'|'sync', status: 'queued'|'running', time }
  let historyJobs = [];  // { id, label, type, status: 'done'|'error', error, time }
  let popoverOpen = false;
  let justSavedTimer = null;
  let isJustSaved = false;
  let mounted = false;

  const SVG_SPINNER = `<span class="jpq-spin" aria-hidden="true"></span>`;
  const SVG_CHECK = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>`;
  const SVG_ERROR = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 6.5v4.2"/><circle cx="10" cy="13.8" r="0.6" fill="currentColor"/></svg>`;
  const SVG_OFFLINE = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l16 16"/><path d="M5.5 8.5a7 7 0 0 1 9 0"/><path d="M8.5 11.5a3 3 0 0 1 3 0"/><circle cx="10" cy="15" r="0.8" fill="currentColor"/></svg>`;

  function nowTime() {
    const d = new Date();
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function injectStyles() {
    if (document.getElementById('jpQueueMonitorStyle')) return;
    const st = document.createElement('style');
    st.id = 'jpQueueMonitorStyle';
    st.textContent = `
      .jpq-root {
        position: fixed;
        top: 10px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10050;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        display: flex;
        flex-direction: column;
        align-items: center;
        pointer-events: none;
      }
      .jpq-pill {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 32px;
        max-width: calc(100vw - 24px);
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid #cbd5e1;
        background: rgba(255, 255, 255, 0.96);
        color: #334155;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
        backdrop-filter: blur(8px);
        transition: all 0.2s ease;
        user-select: none;
        white-space: nowrap;
      }
      .jpq-pill:hover { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16); }
      .jpq-pill.is-busy {
        background: #eff6ff;
        border-color: #60a5fa;
        color: #1d4ed8;
      }
      .jpq-pill.is-sync {
        background: #f0f9ff;
        border-color: #7dd3fc;
        color: #0369a1;
      }
      .jpq-pill.is-saved {
        background: #ecfdf5;
        border-color: #86efac;
        color: #15803d;
      }
      .jpq-pill.is-idle {
        background: rgba(255, 255, 255, 0.9);
        border-color: #cbd5e1;
        color: #475569;
        opacity: 0.9;
      }
      .jpq-pill.is-idle .jpq-ico { color: #16a34a; }
      .jpq-pill.is-error {
        background: #fef2f2;
        border-color: #f87171;
        color: #b91c1c;
      }
      .jpq-pill.is-offline {
        background: #1e293b;
        border-color: #475569;
        color: #f8fafc;
      }
      .jpq-ico {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .jpq-txt {
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 240px;
      }
      .jpq-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #2563eb;
        color: #fff;
        font-size: 10.5px;
        font-weight: 800;
      }
      .jpq-pill.is-error .jpq-badge { background: #dc2626; }
      .jpq-spin {
        width: 13px;
        height: 13px;
        border: 2px solid currentColor;
        border-top-color: transparent;
        border-radius: 50%;
        display: inline-block;
        animation: jpqRotate 0.7s linear infinite;
      }
      @keyframes jpqRotate { to { transform: rotate(360deg); } }
      .jpq-pop {
        pointer-events: auto;
        margin-top: 8px;
        width: 320px;
        max-width: calc(100vw - 24px);
        background: #fff;
        border: 1px solid #cbd5e1;
        border-radius: 12px;
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.18);
        overflow: hidden;
        display: none;
      }
      .jpq-pop.open { display: block; }
      .jpq-pop-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 12px;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
        font-size: 12px;
        font-weight: 800;
        color: #0f172a;
      }
      .jpq-clear-btn {
        border: none;
        background: transparent;
        color: #64748b;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .jpq-clear-btn:hover { background: #e2e8f0; color: #0f172a; }
      .jpq-pop-list {
        max-height: 260px;
        overflow-y: auto;
        padding: 6px 0;
      }
      .jpq-item {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 12px;
        font-size: 12px;
        border-bottom: 1px solid #f1f5f9;
      }
      .jpq-item:last-child { border-bottom: none; }
      .jpq-item-l { display: flex; align-items: flex-start; gap: 8px; min-width: 0; flex: 1; }
      .jpq-item-title { font-weight: 700; color: #0f172a; word-break: break-word; }
      .jpq-item-err { font-size: 11px; color: #dc2626; margin-top: 2px; word-break: break-word; }
      .jpq-item-sub { font-size: 10.5px; color: #64748b; white-space: nowrap; flex-shrink: 0; }
      .jpq-empty { padding: 18px 12px; text-align: center; font-size: 12px; color: #94a3b8; }
      @media (max-width: 560px) {
        .jpq-txt { max-width: 170px; }
      }
    `;
    document.head.appendChild(st);
  }

  function ensureMount() {
    if (mounted && document.getElementById('jpqRoot')) return true;
    if (!document.body) return false;
    injectStyles();

    const root = document.createElement('div');
    root.id = 'jpqRoot';
    root.className = 'jpq-root';
    root.innerHTML = `
      <button type="button" id="jpqPill" class="jpq-pill is-idle" title="Status Antrian Simpan Data">
        <span id="jpqIcon" class="jpq-ico">${SVG_CHECK}</span>
        <span id="jpqText" class="jpq-txt">Tersimpan</span>
        <span id="jpqBadge" class="jpq-badge" style="display:none;">0</span>
      </button>
      <div id="jpqPop" class="jpq-pop">
        <div class="jpq-pop-head">
          <span>Antrian Proses Data</span>
          <button type="button" id="jpqClearBtn" class="jpq-clear-btn">Bersihkan</button>
        </div>
        <div id="jpqList" class="jpq-pop-list"></div>
      </div>
    `;
    document.body.appendChild(root);

    document.getElementById('jpqPill').addEventListener('click', (e) => {
      e.stopPropagation();
      popoverOpen = !popoverOpen;
      render();
    });

    document.getElementById('jpqClearBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      historyJobs = [];
      render();
    });

    document.getElementById('jpqPop').addEventListener('click', (e) => {
      e.stopPropagation();
    });

    document.addEventListener('click', () => {
      if (popoverOpen) {
        popoverOpen = false;
        render();
      }
    });

    window.addEventListener('online', render);
    window.addEventListener('offline', render);
    window.addEventListener('beforeunload', (e) => {
      const pendingWrites = activeJobs.filter(j => j.type === 'write').length;
      if (pendingWrites > 0) {
        e.preventDefault();
        e.returnValue = 'Masih ada proses simpan data yang berjalan.';
      }
    });

    mounted = true;
    render();
    return true;
  }

  function render() {
    try {
      if (!ensureMount()) return;
      const pill = document.getElementById('jpqPill');
      const iconEl = document.getElementById('jpqIcon');
      const textEl = document.getElementById('jpqText');
      const badgeEl = document.getElementById('jpqBadge');
      const popEl = document.getElementById('jpqPop');
      const listEl = document.getElementById('jpqList');
      if (!pill) return;

      const writeJobs = activeJobs.filter(j => j.type === 'write');
      const syncJobs = activeJobs.filter(j => j.type === 'sync');
      const failedCount = historyJobs.filter(j => j.status === 'error').length;
      const isOffline = (typeof navigator !== 'undefined' && navigator.onLine === false);

      pill.className = 'jpq-pill';
      badgeEl.style.display = 'none';

      if (writeJobs.length > 0) {
        pill.classList.add('is-busy');
        iconEl.innerHTML = SVG_SPINNER;
        const current = writeJobs.find(j => j.status === 'running') || writeJobs[0];
        textEl.textContent = writeJobs.length === 1
          ? `${current.label}...`
          : `Menyimpan (${writeJobs.length} antrian)...`;
        if (writeJobs.length > 1) {
          badgeEl.textContent = String(writeJobs.length);
          badgeEl.style.display = 'inline-flex';
        }
      } else if (syncJobs.length > 0) {
        pill.classList.add('is-sync');
        iconEl.innerHTML = SVG_SPINNER;
        textEl.textContent = `${syncJobs[0].label}...`;
      } else if (isOffline) {
        pill.classList.add('is-offline');
        iconEl.innerHTML = SVG_OFFLINE;
        textEl.textContent = 'Offline';
      } else if (failedCount > 0 && !isJustSaved) {
        pill.classList.add('is-error');
        iconEl.innerHTML = SVG_ERROR;
        textEl.textContent = 'Gagal Simpan';
        badgeEl.textContent = String(failedCount);
        badgeEl.style.display = 'inline-flex';
      } else if (isJustSaved) {
        pill.classList.add('is-saved');
        iconEl.innerHTML = SVG_CHECK;
        textEl.textContent = 'Tersimpan';
      } else {
        pill.classList.add('is-idle');
        iconEl.innerHTML = SVG_CHECK;
        textEl.textContent = 'Tersimpan';
      }

      popEl.classList.toggle('open', popoverOpen);
      if (popoverOpen && listEl) {
        const rows = [...activeJobs, ...historyJobs];
        listEl.innerHTML = rows.length ? rows.map(j => {
          let ico = SVG_CHECK;
          let color = '#16a34a';
          let stText = j.time;
          if (j.status === 'running') { ico = SVG_SPINNER; color = '#2563eb'; stText = 'Proses...'; }
          else if (j.status === 'queued') { ico = SVG_SPINNER; color = '#d97706'; stText = 'Antri'; }
          else if (j.status === 'error') { ico = SVG_ERROR; color = '#dc2626'; stText = j.time; }
          return `
            <div class="jpq-item">
              <div class="jpq-item-l">
                <span class="jpq-ico" style="color:${color}; margin-top:2px;">${ico}</span>
                <div style="min-width:0;">
                  <div class="jpq-item-title">${j.label}</div>
                  ${j.error ? `<div class="jpq-item-err">${j.error}</div>` : ''}
                </div>
              </div>
              <span class="jpq-item-sub">${stText}</span>
            </div>
          `;
        }).join('') : `<div class="jpq-empty">Semua data sudah tersimpan.</div>`;
      }
    } catch (e) {}
  }

  function add(label, type = 'write') {
    const id = ++seq;
    activeJobs.push({ id, label, type, status: 'queued', time: nowTime() });
    render();
    return id;
  }

  function start(id) {
    const j = activeJobs.find(x => x.id === id);
    if (j) j.status = 'running';
    render();
  }

  function finish(id, ok = true, errorMsg = '') {
    const idx = activeJobs.findIndex(x => x.id === id);
    if (idx === -1) return;
    const job = activeJobs.splice(idx, 1)[0];

    if (job.type === 'write' || !ok) {
      historyJobs.unshift({
        id: job.id,
        label: job.label,
        type: job.type,
        status: ok ? 'done' : 'error',
        error: ok ? '' : String(errorMsg || 'Gagal menyimpan data'),
        time: nowTime()
      });
      if (historyJobs.length > MAX_HISTORY) historyJobs.length = MAX_HISTORY;
    }

    if (ok && job.type === 'write' && activeJobs.filter(x => x.type === 'write').length === 0) {
      isJustSaved = true;
      clearTimeout(justSavedTimer);
      justSavedTimer = setTimeout(() => {
        isJustSaved = false;
        render();
      }, 2800);
    } else if (!ok) {
      isJustSaved = false;
    }
    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', ensureMount);
    } else {
      ensureMount();
    }
  }

  return { add, start, finish };
})();

let writeQueueChain = Promise.resolve();

function enqueueWrite(label, taskFn) {
  const jobId = SaveQueueUI.add(label, 'write');
  const exec = async () => {
    SaveQueueUI.start(jobId);
    try {
      const res = await taskFn();
      if (res && res.success === false) {
        SaveQueueUI.finish(jobId, false, res.message || 'Gagal menyimpan');
      } else {
        SaveQueueUI.finish(jobId, true);
      }
      return res;
    } catch (err) {
      SaveQueueUI.finish(jobId, false, err?.message || 'Koneksi terputus');
      throw err;
    }
  };
  const next = writeQueueChain.then(exec, exec);
  writeQueueChain = next.catch(() => {});
  return next;
}

async function trackSync(label, taskFn, silent = false) {
  if (silent) return taskFn();
  const jobId = SaveQueueUI.add(label, 'sync');
  SaveQueueUI.start(jobId);
  try {
    const res = await taskFn();
    if (res && res.success === false) {
      SaveQueueUI.finish(jobId, false, res.message || 'Gagal sinkronisasi');
    } else {
      SaveQueueUI.finish(jobId, true);
    }
    return res;
  } catch (err) {
    SaveQueueUI.finish(jobId, false, err?.message || 'Koneksi error');
    throw err;
  }
}

/* ============================================================================
   KONEKSI & PEMETAAN SUPABASE
   ============================================================================ */
function getSB() {
  if (!sbClient) {
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error('SDK Supabase belum termuat. Periksa koneksi internet.');
    }
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return sbClient;
}

const TABLE_MAP = {
  Users:            { table: 'users',             cols: { ID:'id', AuthUID:'auth_uid', Username:'username', Email:'email', Password:'password', Nama:'nama', Role:'role', AksesMenu:'akses_menu' } },
  Kategori:         { table: 'kategori',          cols: { ID:'id', Kode:'kode', Nama:'nama', Keterangan:'keterangan' } },
  Produk:           { table: 'produk',            cols: { ID:'id', Kode:'kode', SKU:'sku', Nama:'nama', Tipe:'tipe', Kategori:'kategori', Satuan:'satuan', PakaiPPN:'pakai_ppn', PPNPersen:'ppn_persen', HargaBeliSebelumPPN:'harga_beli_sebelum_ppn', HargaBeliSesudahPPN:'harga_beli_sesudah_ppn', DiskonBeli:'diskon_beli', MarginSetelahDisc:'margin_setelah_disc', DasarMarginSebelumPPN:'dasar_margin_sebelum_ppn', DasarMarginSesudahPPN:'dasar_margin_sesudah_ppn', PatokanMargin:'patokan_margin', MarginRiil:'margin_riil', HargaJualSebelumPPN:'harga_jual_sebelum_ppn', HargaJualSesudahPPN:'harga_jual_sesudah_ppn', HPP:'hpp', HargaNormal:'harga_normal', GrosirJSON:'grosir_json', Stok:'stok' }, jsonCols: ['GrosirJSON'], numCols: ['PPNPersen','HargaBeliSebelumPPN','HargaBeliSesudahPPN','DiskonBeli','MarginSetelahDisc','DasarMarginSebelumPPN','DasarMarginSesudahPPN','MarginRiil','HargaJualSebelumPPN','HargaJualSesudahPPN','HPP','HargaNormal','Stok'] },
  Promo:            { table: 'promo',             cols: { ID:'id', KodePromo:'kode_promo', NamaPromo:'nama_promo', ProdukID:'produk_id', ProdukNama:'produk_nama', HargaNormal:'harga_normal', HargaPromo:'harga_promo', TanggalMulai:'tanggal_mulai', TanggalSelesai:'tanggal_selesai', Status:'status', Keterangan:'keterangan' }, dateCols: ['TanggalMulai', 'TanggalSelesai'], numCols: ['HargaNormal','HargaPromo'] },
  Bundling:         { table: 'bundling',          cols: { ID:'id', KodeBundling:'kode_bundling', Barcode:'barcode', NamaBundling:'nama_bundling', ItemsJSON:'items_json', TotalNormal:'total_normal', HargaBundling:'harga_bundling', TanggalMulai:'tanggal_mulai', TanggalSelesai:'tanggal_selesai', Status:'status', Keterangan:'keterangan' }, jsonCols: ['ItemsJSON'], dateCols: ['TanggalMulai', 'TanggalSelesai'], numCols: ['TotalNormal','HargaBundling'] },
  Customer:         { table: 'customer',          cols: { ID:'id', Kode:'kode', Nama:'nama', Kelompok:'kelompok', DiskonPersen:'diskon_persen', Telepon:'telepon', Alamat:'alamat' }, numCols: ['DiskonPersen'] },
  Supplier:         { table: 'supplier',          cols: { ID:'id', Kode:'kode', Nama:'nama', Kontak:'kontak', Telepon:'telepon', Alamat:'alamat' } },
  Penjualan:        { table: 'penjualan',         cols: { ID:'id', NoFaktur:'no_faktur', Tanggal:'tanggal', TanggalFaktur:'tanggal_faktur', Shift:'shift', Kasir:'kasir', CustomerID:'customer_id', CustomerNama:'customer_nama', DiskonPersen:'diskon_persen', Subtotal:'subtotal', DiskonNominal:'diskon_nominal', Total:'total', MetodeBayar:'metode_bayar', Bayar:'bayar', Kembali:'kembali', ItemsJSON:'items_json' }, jsonCols: ['ItemsJSON'], dateCols: ['Tanggal', 'TanggalFaktur'], numCols: ['DiskonPersen','Subtotal','DiskonNominal','Total','Bayar','Kembali'] },
  ReturPenjualan:   { table: 'retur_penjualan',   cols: { ID:'id', NoRetur:'no_retur', Tanggal:'tanggal', NoFaktur:'no_faktur', CustomerNama:'customer_nama', ProdukID:'produk_id', ProdukNama:'produk_nama', Qty:'qty', Harga:'harga', Total:'total', Alasan:'alasan', Kasir:'kasir', ItemsJSON:'items_json' }, jsonCols: ['ItemsJSON'], dateCols: ['Tanggal'], numCols: ['Qty','Harga','Total'] },
  Pembelian:        { table: 'pembelian',         cols: { ID:'id', NoPembelian:'no_pembelian', Tanggal:'tanggal', TanggalFaktur:'tanggal_faktur', Supplier:'supplier', Petugas:'petugas', TermasukPPN:'termasuk_ppn', ProdukID:'produk_id', ProdukNama:'produk_nama', Qty:'qty', HargaBeli:'harga_beli', JumlahFaktur:'jumlah_faktur', DiskonFaktur:'diskon_faktur', PPNNominal:'ppn_nominal', Total:'total', Keterangan:'keterangan', ItemsJSON:'items_json' }, jsonCols: ['ItemsJSON'], dateCols: ['Tanggal','TanggalFaktur'], numCols: ['Qty','HargaBeli','JumlahFaktur','DiskonFaktur','PPNNominal','Total'] },
  ReturPembelian:   { table: 'retur_pembelian',   cols: { ID:'id', NoReturBeli:'no_retur_beli', Tanggal:'tanggal', NoPembelian:'no_pembelian', Supplier:'supplier', Petugas:'petugas', ProdukID:'produk_id', ProdukNama:'produk_nama', Qty:'qty', HargaBeli:'harga_beli', Total:'total', Alasan:'alasan', ItemsJSON:'items_json' }, jsonCols: ['ItemsJSON'], dateCols: ['Tanggal'], numCols: ['Qty','HargaBeli','Total'] },
  StockOpname:      { table: 'stock_opname',      cols: { ID:'id', NoOpname:'no_opname', Tanggal:'tanggal', ProdukID:'produk_id', ProdukNama:'produk_nama', StokSistem:'stok_sistem', StokFisik:'stok_fisik', Selisih:'selisih', Keterangan:'keterangan', User:'user_nama' }, dateCols: ['Tanggal'], numCols: ['StokSistem','StokFisik','Selisih'] },
  SORakItems:       { table: 'so_rak_items',      cols: { ID:'id', NoBatch:'no_batch', TanggalOpname:'tanggal_opname', WaktuInput:'waktu_input', KodeRak:'kode_rak', PetugasInput:'petugas_input', PetugasOpname:'petugas_opname', ProdukID:'produk_id', KodeBarang:'kode_barang', Barcode:'barcode', ProdukNama:'produk_nama', Satuan:'satuan', QtyOpname:'qty_opname', HPPSnapshot:'hpp_snapshot', StokSistemSnapshot:'stok_sistem_snapshot' }, dateCols: ['TanggalOpname'], numCols: ['QtyOpname','HPPSnapshot','StokSistemSnapshot'] },
  SORevisiLog:      { table: 'so_revisi_log',     cols: { ID:'id', TanggalOpname:'tanggal_opname', WaktuRevisi:'waktu_revisi', SORakItemID:'so_rak_item_id', KodeRak:'kode_rak', ProdukID:'produk_id', ProdukNama:'produk_nama', QtySebelum:'qty_sebelum', QtyRevisiDelta:'qty_revisi_delta', QtySesudah:'qty_sesudah', AlasanRevisi:'alasan_revisi', NamaPerevisi:'nama_perevisi' }, dateCols: ['TanggalOpname'], numCols: ['QtySebelum','QtyRevisiDelta','QtySesudah'] },
  RevisiStock:      { table: 'revisi_stock',      cols: { ID:'id', NoRevisi:'no_revisi', Tanggal:'tanggal', ProdukID:'produk_id', ProdukNama:'produk_nama', Jenis:'jenis', Qty:'qty', Alasan:'alasan', User:'user_nama' }, dateCols: ['Tanggal'], numCols: ['Qty'] },
  PurchaseOrder:    { table: 'purchase_order',    cols: { ID:'id', NoPO:'no_po', Tanggal:'tanggal', Supplier:'supplier', ProdukID:'produk_id', ProdukNama:'produk_nama', QtyOrder:'qty_order', HargaEstimasi:'harga_estimasi', TotalEstimasi:'total_estimasi', KelasPareto:'kelas_pareto', Status:'status' }, dateCols: ['Tanggal'], numCols: ['QtyOrder','HargaEstimasi','TotalEstimasi'] },
  MutasiStok:       { table: 'mutasi_stok',       cols: { ID:'id', Tanggal:'tanggal', ProdukID:'produk_id', ProdukNama:'produk_nama', Jenis:'jenis', Masuk:'masuk', Keluar:'keluar', SaldoAkhir:'saldo_akhir', Referensi:'referensi', Keterangan:'keterangan' }, dateCols: ['Tanggal'], numCols: ['Masuk','Keluar','SaldoAkhir'] },
  LogHarga:         { table: 'log_harga',         cols: { ID:'id', Tanggal:'tanggal', ProdukID:'produk_id', ProdukNama:'produk_nama', HargaLama:'harga_lama', HargaBaru:'harga_baru', User:'user_nama' }, dateCols: ['Tanggal'], numCols: ['HargaLama','HargaBaru'] },
  LogProduk:        { table: 'log_produk',        cols: { ID:'id', Tanggal:'tanggal', ProdukID:'produk_id', ProdukNama:'produk_nama', Aksi:'aksi', User:'user_nama', Keterangan:'keterangan' }, dateCols: ['Tanggal'] },
  SettingPrinter:   { table: 'setting_printer',   cols: { ID:'id', NamaProfile:'nama_profile', NamaToko:'nama_toko', AlamatToko:'alamat_toko', Telepon:'telepon', UkuranKertas:'ukuran_kertas', FooterStruk:'footer_struk', AutoPrint:'auto_print' } },
  MetodePembayaran: { table: 'metode_pembayaran', cols: { ID:'id', Nama:'nama', Tipe:'tipe', Keterangan:'keterangan', Aktif:'aktif' } },
  SetoranKasir:     { table: 'setoran_kasir',     cols: { ID:'id', NoSetoran:'no_setoran', Tanggal:'tanggal', Shift:'shift', Kasir:'kasir', ModalAwal:'modal_awal', TotalPenjualan:'total_penjualan', TotalTunai:'total_tunai', TotalNonTunai:'total_nontunai', RincianMetodeJSON:'rincian_metode_json', PengeluaranJSON:'pengeluaran_json', TotalPengeluaran:'total_pengeluaran', KasSeharusnya:'kas_seharusnya', KasFisik:'kas_fisik', Selisih:'selisih', Catatan:'catatan' }, jsonCols: ['RincianMetodeJSON', 'PengeluaranJSON'], dateCols: ['Tanggal'], numCols: ['ModalAwal','TotalPenjualan','TotalTunai','TotalNonTunai','TotalPengeluaran','KasSeharusnya','KasFisik','Selisih'] }
};

function rowFromDb(sheetName, row) {
  const cfg = TABLE_MAP[sheetName];
  const out = {};
  const jsonCols = cfg.jsonCols || [];
  for (const [appKey, dbCol] of Object.entries(cfg.cols)) {
    let val = row[dbCol];
    if (jsonCols.includes(appKey)) {
      val = typeof val === 'string' ? val : JSON.stringify(val || []);
    } else if (val === null || val === undefined) {
      val = '';
    }
    out[appKey] = val;
  }
  return out;
}

function rowToDb(sheetName, rec) {
  const cfg = TABLE_MAP[sheetName];
  const out = {};
  const jsonCols = cfg.jsonCols || [];
  const dateCols = cfg.dateCols || [];
  const numCols = cfg.numCols || [];
  for (const [appKey, dbCol] of Object.entries(cfg.cols)) {
    if (rec[appKey] === undefined) continue;
    let val = rec[appKey];
    if (jsonCols.includes(appKey)) {
      val = typeof val === 'string' ? val : JSON.stringify(val || []);
    } else if (numCols.includes(appKey)) {
      val = (val === '' || val === null || isNaN(Number(val))) ? 0 : Number(val);
    } else if (dateCols.includes(appKey)) {
      val = val ? String(val) : null;
    } else if (appKey === 'AuthUID' && !val) {
      val = null;
    }
    out[dbCol] = val;
  }
  return out;
}

async function rpcAdjustStock(produkId, delta, tanggal, jenis, referensi, keterangan) {
  if (!produkId || Number(delta) === 0) return;
  const sb = getSB();
  const { error } = await sb.rpc('adjust_product_stock', {
    p_produk_id: String(produkId),
    p_delta: Number(delta),
    p_tanggal: tanggal || new Date().toISOString().split('T')[0],
    p_jenis: String(jenis || 'Mutasi'),
    p_referensi: String(referensi || '-'),
    p_keterangan: String(keterangan || '')
  });
  if (error) throw error;
}

async function fetchTable(sheetName) {
  const sb = getSB();
  const cfg = TABLE_MAP[sheetName];
  const { data, error } = await sb.from(cfg.table).select('*');
  if (error) throw error;
  return (data || []).map(r => rowFromDb(sheetName, r));
}

const API = {
  async checkSession() {
    try {
      const uid = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!uid) return null;
      const sb = getSB();
      const { data, error } = await sb.from('users').select('*').eq('id', uid).maybeSingle();
      if (error || !data) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }
      return rowFromDb('Users', data);
    } catch (e) {
      return null;
    }
  },

  async login(identifier, password) {
    try {
      const sb = getSB();
      const key = String(identifier || '').trim().toLowerCase();
      const pass = String(password || '');
      if (!key || !pass) return { success: false, message: 'Username dan password wajib diisi.' };

      const { data, error } = await sb.from('users').select('*');
      if (error) return { success: false, message: error.message };

      const found = (data || []).find(u =>
        String(u.username || '').trim().toLowerCase() === key ||
        (u.email && String(u.email).trim().toLowerCase() === key)
      );

      if (!found || String(found.password || '') !== pass) {
        return { success: false, message: 'Username/Email atau Password salah!' };
      }

      const user = rowFromDb('Users', found);
      localStorage.setItem(SESSION_STORAGE_KEY, user.ID);
      return { success: true, user };
    } catch (e) {
      return { success: false, message: e.message || 'Gagal terhubung ke database JumPos.' };
    }
  },

  async logout() {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  },

  async changePassword(userKey, oldPass, newPass) {
    return enqueueWrite('Ubah Password', async () => {
      try {
        const sb = getSB();
        const uid = localStorage.getItem(SESSION_STORAGE_KEY);
        const { data, error } = await sb.from('users').select('*');
        if (error) return { success: false, message: error.message };

        const targetKey = String(userKey || '').trim().toLowerCase();
        const found = (data || []).find(u =>
          (uid && u.id === uid) ||
          String(u.id || '').toLowerCase() === targetKey ||
          String(u.username || '').toLowerCase() === targetKey ||
          String(u.email || '').toLowerCase() === targetKey
        );

        if (!found) return { success: false, message: 'Akun user tidak ditemukan.' };
        if (String(found.password || '') !== String(oldPass || '')) {
          return { success: false, message: 'Password lama tidak sesuai!' };
        }

        const { error: updErr } = await sb.from('users').update({ password: String(newPass) }).eq('id', found.id);
        if (updErr) return { success: false, message: updErr.message };
        return { success: true, message: 'Password berhasil diperbarui!' };
      } catch (e) {
        return { success: false, message: e.message };
      }
    });
  },

  async getAllData(silent = false) {
    return trackSync('Sinkronisasi Data', async () => {
      const names = Object.keys(TABLE_MAP);
      const results = await Promise.all(names.map(n => fetchTable(n)));
      const dbObj = {};
      names.forEach((n, i) => { dbObj[n] = results[i]; });
      return dbObj;
    }, silent);
  },

  async refreshSOData(silent = false) {
    return trackSync('Sync Stock Opname', async () => {
      try {
        const [rakItems, revLogs, produk, mutasi, stockOpname] = await Promise.all([
          fetchTable('SORakItems'),
          fetchTable('SORevisiLog'),
          fetchTable('Produk'),
          fetchTable('MutasiStok'),
          fetchTable('StockOpname')
        ]);
        return { success: true, SORakItems: rakItems, SORevisiLog: revLogs, Produk: produk, MutasiStok: mutasi, StockOpname: stockOpname };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal sinkron data Stock Opname.' };
      }
    }, silent);
  },

  async saveSORakBatch(records) {
    const rakCode = records && records[0] && records[0].KodeRak ? ` ${records[0].KodeRak}` : '';
    return enqueueWrite(`Simpan SO Rak${rakCode} (${(records || []).length} item)`, async () => {
      try {
        const sb = getSB();
        const nowIso = new Date().toISOString();
        const payloads = records.map((rec, idx) => {
          if (!rec.ID) rec.ID = `SOR-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
          if (!rec.WaktuInput) rec.WaktuInput = nowIso;
          return rowToDb('SORakItems', rec);
        });
        const { error } = await sb.from('so_rak_items').insert(payloads);
        if (error) throw error;

        for (const rec of records) {
          const qty = Number(rec.QtyOpname) || 0;
          if (qty !== 0) {
            await rpcAdjustStock(
              rec.ProdukID,
              qty,
              rec.TanggalOpname,
              'Stock Opname',
              rec.NoBatch,
              `Rak ${rec.KodeRak} | Opname: ${rec.PetugasOpname}`
            );
          }
        }

        const synced = await this.refreshSOData(true);
        return { success: true, count: payloads.length, ...synced };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal menyimpan data rak ke Supabase.' };
      }
    });
  },

  async saveSORevisi(record) {
    const rakCode = record && record.KodeRak ? ` ${record.KodeRak}` : '';
    return enqueueWrite(`Revisi SO${rakCode}`, async () => {
      try {
        const sb = getSB();
        if (!record.ID) record.ID = `SOREV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (!record.WaktuRevisi) record.WaktuRevisi = new Date().toISOString();
        const payload = rowToDb('SORevisiLog', record);
        const { error } = await sb.from('so_revisi_log').insert(payload);
        if (error) throw error;

        const delta = Number(record.QtyRevisiDelta) || 0;
        if (delta !== 0) {
          await rpcAdjustStock(
            record.ProdukID,
            delta,
            record.TanggalOpname,
            'Revisi Stock SO',
            `REV-${record.KodeRak}`,
            `${record.AlasanRevisi} (${record.NamaPerevisi})`
          );
        }

        const synced = await this.refreshSOData(true);
        return { success: true, id: record.ID, ...synced };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal menyimpan revisi SO.' };
      }
    });
  },

  subscribeSORealtime(onChange) {
    try {
      const sb = getSB();
      if (soRealtimeChannel) {
        return soRealtimeChannel;
      }
      soRealtimeChannel = sb
        .channel('jumpos-so-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'so_rak_items' }, payload => {
          if (typeof onChange === 'function') onChange('so_rak_items', payload);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'so_revisi_log' }, payload => {
          if (typeof onChange === 'function') onChange('so_revisi_log', payload);
        })
        .subscribe();
      return soRealtimeChannel;
    } catch (e) {
      return null;
    }
  },

  async saveRecord(sheetName, record, userName) {
    const actionLabel = record && record.ID ? `Update ${getSheetLabel(sheetName)}` : `Simpan ${getSheetLabel(sheetName)}`;
    return enqueueWrite(actionLabel, async () => {
      try {
        const sb = getSB();
        const cfg = TABLE_MAP[sheetName];
        const tglNow = new Date().toISOString().split('T')[0];

        let oldRec = null;
        if (record.ID) {
          const { data: oldRow } = await sb.from(cfg.table).select('*').eq('id', record.ID).maybeSingle();
          if (oldRow) oldRec = rowFromDb(sheetName, oldRow);
        } else {
          record.ID = sheetName.slice(0, 3).toUpperCase() + '-' + Date.now();
        }

        if (sheetName === 'Users') {
          const { data: allUsers } = await sb.from('users').select('id, username');
          const uname = String(record.Username || '').trim().toLowerCase();
          const dup = (allUsers || []).find(u => u.id !== record.ID && String(u.username || '').trim().toLowerCase() === uname);
          if (dup) {
            return { success: false, message: `Username "${record.Username}" sudah dipakai user lain!` };
          }
          if (oldRec && !record.Password) {
            record.Password = oldRec.Password;
          }
          if (!record.Role) {
            record.Role = oldRec?.Role || 'User';
          }
        }

        if (sheetName === 'Produk') {
          record.Stok = oldRec ? (Number(oldRec.Stok) || 0) : 0;
        }
        if (sheetName === 'StockOpname') {
          record.Selisih = (Number(record.StokFisik) || 0) - (Number(record.StokSistem) || 0);
        }
        if (sheetName === 'Penjualan') {
          if (oldRec && oldRec.Tanggal) {
            record.Tanggal = oldRec.Tanggal;
          } else if (!record.Tanggal) {
            record.Tanggal = tglNow;
          }
          if (!record.TanggalFaktur) {
            record.TanggalFaktur = record.Tanggal;
          }
        }

        const payload = rowToDb(sheetName, record);
        const { error } = await sb.from(cfg.table).upsert(payload, { onConflict: 'id' });
        if (error) throw error;

        if (sheetName === 'Produk') {
          if (!oldRec) {
            await sb.from('log_produk').insert({
              id: 'LPR-' + Date.now(), tanggal: tglNow, produk_id: record.ID, produk_nama: record.Nama,
              aksi: 'BARU', user_nama: userName || 'System',
              keterangan: 'Kode: ' + record.Kode + (record.SKU ? ' | SKU: ' + record.SKU : '')
            });
          } else if (Number(oldRec.HargaNormal) !== Number(record.HargaNormal)) {
            await sb.from('log_harga').insert({
              id: 'LHG-' + Date.now(), tanggal: tglNow, produk_id: record.ID, produk_nama: record.Nama,
              harga_lama: Number(oldRec.HargaNormal), harga_baru: Number(record.HargaNormal), user_nama: userName || 'System'
            });
          }
        } else if (sheetName === 'Penjualan') {
          const tglFaktur = record.TanggalFaktur || record.Tanggal;
          if (oldRec) {
            let oldItems = [];
            try { oldItems = JSON.parse(oldRec.ItemsJSON || '[]'); } catch (e) {}
            for (const it of oldItems) {
              if (it.isBundling && Array.isArray(it.bundleItems)) {
                for (const comp of it.bundleItems) {
                  await rpcAdjustStock(comp.produkId, Number(comp.qty) * Number(it.qty), tglFaktur, 'Revisi Penjualan', oldRec.NoFaktur, 'Batal bundling edit faktur');
                }
              } else {
                await rpcAdjustStock(it.produkId, Number(it.qty), tglFaktur, 'Revisi Penjualan', oldRec.NoFaktur, 'Batal item edit faktur');
              }
            }
          }
          let newItems = [];
          try { newItems = JSON.parse(record.ItemsJSON || '[]'); } catch (e) {}
          for (const it of newItems) {
            if (it.isBundling && Array.isArray(it.bundleItems)) {
              for (const comp of it.bundleItems) {
                await rpcAdjustStock(comp.produkId, -(Number(comp.qty) * Number(it.qty)), tglFaktur, 'Penjualan Bundling', record.NoFaktur, 'Paket: ' + it.nama);
              }
            } else {
              await rpcAdjustStock(it.produkId, -Number(it.qty), tglFaktur, 'Penjualan', record.NoFaktur, 'Customer: ' + record.CustomerNama);
            }
          }
        } else if (sheetName === 'ReturPenjualan') {
          const parseItems = r => {
            let arr = []; try { arr = JSON.parse(r.ItemsJSON || '[]'); } catch (e) {}
            return arr.length ? arr : (r.ProdukID ? [{ produkId: r.ProdukID, qty: r.Qty }] : []);
          };
          if (oldRec) {
            for (const it of parseItems(oldRec)) {
              await rpcAdjustStock(it.produkId, -Number(it.qty), record.Tanggal, 'Edit Retur Jual', oldRec.NoRetur, 'Koreksi edit retur');
            }
          }
          for (const it of parseItems(record)) {
            await rpcAdjustStock(it.produkId, Number(it.qty), record.Tanggal, 'Retur Penjualan', record.NoRetur, record.Alasan);
          }
        } else if (sheetName === 'Pembelian') {
          const parseItems = r => {
            let arr = []; try { arr = JSON.parse(r.ItemsJSON || '[]'); } catch (e) {}
            return arr.length ? arr : (r.ProdukID ? [{ produkId: r.ProdukID, qty: r.Qty }] : []);
          };
          if (oldRec) {
            for (const it of parseItems(oldRec)) {
              await rpcAdjustStock(it.produkId, -Number(it.qty), record.Tanggal, 'Edit Pembelian', oldRec.NoPembelian, 'Koreksi edit pembelian');
            }
          }
          for (const it of parseItems(record)) {
            await rpcAdjustStock(it.produkId, Number(it.qty), record.Tanggal, 'Pembelian', record.NoPembelian, 'Supplier: ' + record.Supplier);
          }
        } else if (sheetName === 'ReturPembelian') {
          const parseItems = r => {
            let arr = []; try { arr = JSON.parse(r.ItemsJSON || '[]'); } catch (e) {}
            return arr.length ? arr : (r.ProdukID ? [{ produkId: r.ProdukID, qty: r.Qty }] : []);
          };
          if (oldRec) {
            for (const it of parseItems(oldRec)) {
              await rpcAdjustStock(it.produkId, Number(it.qty), record.Tanggal, 'Edit Retur Beli', oldRec.NoReturBeli, 'Koreksi edit retur beli');
            }
          }
          for (const it of parseItems(record)) {
            await rpcAdjustStock(it.produkId, -Number(it.qty), record.Tanggal, 'Retur Pembelian', record.NoReturBeli, record.Alasan);
          }
        } else if (sheetName === 'StockOpname') {
          const delta = oldRec ? (Number(record.Selisih) - Number(oldRec.Selisih)) : Number(record.Selisih);
          await rpcAdjustStock(record.ProdukID, delta, record.Tanggal, 'Stock Opname', record.NoOpname, record.Keterangan);
        } else if (sheetName === 'RevisiStock') {
          if (oldRec) {
            const oldDelta = oldRec.Jenis === 'Penambahan' ? -Number(oldRec.Qty) : Number(oldRec.Qty);
            await rpcAdjustStock(oldRec.ProdukID, oldDelta, record.Tanggal, 'Edit Revisi Stok', oldRec.NoRevisi, 'Koreksi edit revisi');
          }
          const delta = record.Jenis === 'Penambahan' ? Number(record.Qty) : -Number(record.Qty);
          await rpcAdjustStock(record.ProdukID, delta, record.Tanggal, 'Revisi Stock (' + record.Jenis + ')', record.NoRevisi, record.Alasan);
        }

        const freshDB = await this.getAllData(true);
        return { success: true, id: record.ID, data: freshDB };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal menyimpan ke Supabase.' };
      }
    });
  },

  async savePurchaseOrderBatch(records) {
    const noPO = records && records[0] && records[0].NoPO ? ` ${records[0].NoPO}` : '';
    return enqueueWrite(`Simpan PO${noPO}`, async () => {
      try {
        const sb = getSB();
        const payloads = records.map((rec, idx) => {
          if (!rec.ID) rec.ID = `PO-${Date.now()}-${idx}`;
          return rowToDb('PurchaseOrder', rec);
        });
        const { error } = await sb.from('purchase_order').upsert(payloads, { onConflict: 'id' });
        if (error) throw error;
        const freshDB = await this.getAllData(true);
        return { success: true, data: freshDB };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal menyimpan Purchase Order.' };
      }
    });
  },

  async updatePurchaseOrderStatus(noPO, status) {
    return enqueueWrite(`Update PO ${noPO}`, async () => {
      try {
        const sb = getSB();
        const { error } = await sb.from('purchase_order').update({ status: String(status) }).eq('no_po', String(noPO));
        if (error) throw error;
        const freshDB = await this.getAllData(true);
        return { success: true, data: freshDB };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal memperbarui status PO.' };
      }
    });
  },

  async deleteRecord(sheetName, id, userName) {
    return enqueueWrite(`Hapus ${getSheetLabel(sheetName)}`, async () => {
      try {
        const sb = getSB();
        const cfg = TABLE_MAP[sheetName];
        const tglNow = new Date().toISOString().split('T')[0];

        const { data: oldRow } = await sb.from(cfg.table).select('*').eq('id', id).maybeSingle();
        if (!oldRow) return { success: false, message: 'Data tidak ditemukan.' };
        const rec = rowFromDb(sheetName, oldRow);

        if (sheetName === 'Produk') {
          await sb.from('log_produk').insert({
            id: 'LPR-' + Date.now(), tanggal: tglNow, produk_id: rec.ID, produk_nama: rec.Nama,
            aksi: 'HAPUS', user_nama: userName || 'System', keterangan: 'Produk dihapus dari master'
          });
        } else if (sheetName === 'Penjualan') {
          let items = [];
          try { items = JSON.parse(rec.ItemsJSON || '[]'); } catch (e) {}
          for (const it of items) {
            if (it.isBundling && Array.isArray(it.bundleItems)) {
              for (const comp of it.bundleItems) {
                await rpcAdjustStock(comp.produkId, Number(comp.qty) * Number(it.qty), tglNow, 'Hapus Penjualan', rec.NoFaktur, 'Faktur bundling dihapus');
              }
            } else {
              await rpcAdjustStock(it.produkId, Number(it.qty), tglNow, 'Hapus Penjualan', rec.NoFaktur, 'Faktur dihapus');
            }
          }
        } else if (sheetName === 'ReturPenjualan') {
          let items = []; try { items = JSON.parse(rec.ItemsJSON || '[]'); } catch (e) {}
          if (!items.length && rec.ProdukID) items = [{ produkId: rec.ProdukID, qty: rec.Qty }];
          for (const it of items) await rpcAdjustStock(it.produkId, -Number(it.qty), tglNow, 'Hapus Retur Jual', rec.NoRetur, 'Retur dihapus');
        } else if (sheetName === 'Pembelian') {
          let items = []; try { items = JSON.parse(rec.ItemsJSON || '[]'); } catch (e) {}
          if (!items.length && rec.ProdukID) items = [{ produkId: rec.ProdukID, qty: rec.Qty }];
          for (const it of items) await rpcAdjustStock(it.produkId, -Number(it.qty), tglNow, 'Hapus Pembelian', rec.NoPembelian, 'Pembelian dihapus');
        } else if (sheetName === 'ReturPembelian') {
          let items = []; try { items = JSON.parse(rec.ItemsJSON || '[]'); } catch (e) {}
          if (!items.length && rec.ProdukID) items = [{ produkId: rec.ProdukID, qty: rec.Qty }];
          for (const it of items) await rpcAdjustStock(it.produkId, Number(it.qty), tglNow, 'Hapus Retur Beli', rec.NoReturBeli, 'Retur beli dihapus');
        } else if (sheetName === 'RevisiStock') {
          const revDelta = rec.Jenis === 'Penambahan' ? -Number(rec.Qty) : Number(rec.Qty);
          await rpcAdjustStock(rec.ProdukID, revDelta, tglNow, 'Hapus Revisi Stok', rec.NoRevisi, 'Revisi dihapus');
        }

        const { error } = await sb.from(cfg.table).delete().eq('id', id);
        if (error) throw error;

        const freshDB = await this.getAllData(true);
        return { success: true, data: freshDB };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal menghapus data.' };
      }
    });
  },

  async resetStockBulk(items, tanggal, alasan, userName) {
    return enqueueWrite(`Reset Stock (${(items || []).length} barang)`, async () => {
      try {
        const sb = getSB();
        const batchNo = 'RST-' + Date.now().toString().slice(-6);
        const tgl = tanggal || new Date().toISOString().split('T')[0];
        const ket = '[RESET STOCK] ' + (alasan || 'Reset stok menjadi 0');

        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const stokLama = Number(it.stok) || 0;
          if (stokLama === 0) continue;
          const delta = -stokLama;
          const opId = 'RST-' + Date.now() + '-' + i;

          await sb.from('stock_opname').insert({
            id: opId,
            no_opname: batchNo,
            tanggal: tgl,
            produk_id: it.id,
            produk_nama: it.nama,
            stok_sistem: stokLama,
            stok_fisik: 0,
            selisih: delta,
            keterangan: ket,
            user_nama: userName || 'System'
          });
          await rpcAdjustStock(it.id, delta, tgl, 'Reset Stock', batchNo, ket);
        }

        const freshDB = await this.getAllData(true);
        return { success: true, batchNo, count: items.length, data: freshDB };
      } catch (e) {
        return { success: false, message: e.message || 'Gagal melakukan reset stok.' };
      }
    });
  }
};