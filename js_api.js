/* ============================================================================
   JS_API.JS - JEMBATAN DATABASE SUPABASE (JUMPOS) + INLINE SAVE QUEUE MONITOR
   ============================================================================ */
const SUPABASE_URL = 'https://qlptfpzigrqrtezawxfo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rRmvmfizu79XJVqJjbc15A_pFFXHNSZ';
const SESSION_STORAGE_KEY = 'jumpos_logged_user_id';

let sbClient = null;
let soRealtimeChannel = null;

/* ============================================================================
   GLOBAL SAVE QUEUE & BUFFERING STATUS WIDGET (INLINE SAMPING TOMBOL SYNC)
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
  let rootEl = null;
  let popEl = null;
  let eventsBound = false;
  let dockObserver = null;

  const SVG_SPINNER = `<span class="jpq-spin" aria-hidden="true"></span>`;
  const SVG_CHECK = `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>`;
  const SVG_ERROR = `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 6.5v4.2"/><circle cx="10" cy="13.8" r="0.6" fill="currentColor"/></svg>`;
  const SVG_OFFLINE = `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l16 16"/><path d="M5.5 8.5a7 7 0 0 1 9 0"/><path d="M8.5 11.5a3 3 0 0 1 3 0"/><circle cx="10" cy="15" r="0.8" fill="currentColor"/></svg>`;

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
        display: inline-flex;
        align-items: center;
        vertical-align: middle;
        position: relative;
        flex-shrink: 0;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .jpq-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 32px;
        padding: 0 10px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
        transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
        user-select: none;
        white-space: nowrap;
      }
      .jpq-pill:hover { filter: brightness(0.97); }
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
        background: #f8fafc;
        border-color: #cbd5e1;
        color: #475569;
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
        max-width: 170px;
      }
      .jpq-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 17px;
        height: 17px;
        padding: 0 5px;
        border-radius: 999px;
        background: #2563eb;
        color: #fff;
        font-size: 10px;
        font-weight: 800;
      }
      .jpq-pill.is-error .jpq-badge { background: #dc2626; }
      .jpq-spin {
        width: 12px;
        height: 12px;
        border: 2px solid currentColor;
        border-top-color: transparent;
        border-radius: 50%;
        display: inline-block;
        animation: jpqRotate 0.7s linear infinite;
      }
      @keyframes jpqRotate { to { transform: rotate(360deg); } }
      .jpq-pop {
        position: fixed;
        z-index: 10060;
        width: 320px;
        max-width: calc(100vw - 16px);
        background: #fff;
        border: 1px solid #cbd5e1;
        border-radius: 12px;
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.18);
        overflow: hidden;
        display: none;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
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
      @media (max-width: 600px) {
        .jpq-pill { padding: 0 8px; height: 30px; font-size: 11px; }
        .jpq-txt { max-width: 96px; }
      }
    `;
    document.head.appendChild(st);
  }

  function findSyncButton() {
    const manualSlot = document.getElementById('jpqSlot');
    if (manualSlot) return { target: manualSlot, mode: 'slot' };

    const isMatch = (el) => {
      if (!el || el.id === 'jpqPill' || el.closest('#jpqRoot') || el.closest('#jpqPop')) return false;
      const txt = (el.textContent || '').trim();
      const title = (el.getAttribute('title') || '').trim();
      const id = (el.id || '').trim();
      const onclick = (el.getAttribute('onclick') || '').trim();
      return (
        /\bsync\b|sinkron/i.test(txt) ||
        /\bsync\b|sinkron/i.test(title) ||
        /sync/i.test(id) ||
        /sync|loadAllData|refreshAll|refreshData/i.test(onclick)
      );
    };

    // Prioritaskan tombol Sync yang ada di area header / topbar / navbar
    const headerButtons = Array.from(
      document.querySelectorAll('header button, nav button, .topbar button, .top-bar button, .navbar button, .header button, .app-header button, .header-right button, .header-actions button')
    );
    const inHeader = headerButtons.find(isMatch);
    if (inHeader) return { target: inHeader, mode: 'before' };

    // Fallback: cari tombol Sync di seluruh dokumen
    const allButtons = Array.from(document.querySelectorAll('button, a.btn, [role="button"]'));
    const anyBtn = allButtons.find(isMatch);
    if (anyBtn) return { target: anyBtn, mode: 'before' };

    return null;
  }

  function createElements() {
    if (!rootEl) {
      rootEl = document.createElement('span');
      rootEl.id = 'jpqRoot';
      rootEl.className = 'jpq-root';
      rootEl.innerHTML = `
        <button type="button" id="jpqPill" class="jpq-pill is-idle" title="Status Antrian Simpan Data">
          <span id="jpqIcon" class="jpq-ico">${SVG_CHECK}</span>
          <span id="jpqText" class="jpq-txt">Tersimpan</span>
          <span id="jpqBadge" class="jpq-badge" style="display:none;">0</span>
        </button>
      `;
      rootEl.querySelector('#jpqPill').addEventListener('click', (e) => {
        e.stopPropagation();
        popoverOpen = !popoverOpen;
        render();
        positionPopover();
      });
    }

    if (!popEl) {
      popEl = document.createElement('div');
      popEl.id = 'jpqPop';
      popEl.className = 'jpq-pop';
      popEl.innerHTML = `
        <div class="jpq-pop-head">
          <span>Antrian Proses Data</span>
          <button type="button" id="jpqClearBtn" class="jpq-clear-btn">Bersihkan</button>
        </div>
        <div id="jpqList" class="jpq-pop-list"></div>
      `;
      popEl.addEventListener('click', (e) => e.stopPropagation());
      popEl.querySelector('#jpqClearBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        historyJobs = [];
        render();
      });
    }

    if (!eventsBound) {
      eventsBound = true;
      document.addEventListener('click', () => {
        if (popoverOpen) {
          popoverOpen = false;
          render();
        }
      });
      window.addEventListener('resize', positionPopover);
      window.addEventListener('scroll', positionPopover, true);
      window.addEventListener('online', render);
      window.addEventListener('offline', render);
      window.addEventListener('beforeunload', (e) => {
        const pendingWrites = activeJobs.filter(j => j.type === 'write').length;
        if (pendingWrites > 0) {
          e.preventDefault();
          e.returnValue = 'Masih ada proses simpan data yang berjalan.';
        }
      });
    }
  }

  function dockToSyncButton() {
    if (!document.body) return false;
    injectStyles();
    createElements();

    if (!popEl.isConnected) {
      document.body.appendChild(popEl);
    }

    const found = findSyncButton();
    if (!found || !found.target || !found.target.parentNode) return false;

    if (found.mode === 'slot') {
      if (rootEl.parentNode !== found.target) {
        found.target.innerHTML = '';
        found.target.appendChild(rootEl);
      }
      rootEl.style.marginRight = '0';
      return true;
    }

    const syncBtn = found.target;
    const parent = syncBtn.parentNode;
    if (rootEl.parentNode !== parent || rootEl.nextSibling !== syncBtn) {
      parent.insertBefore(rootEl, syncBtn);
    }

    // Sesuaikan jarak otomatis: kalau parent sudah pakai flex/grid gap, tidak perlu margin ekstra
    try {
      const ps = window.getComputedStyle(parent);
      const hasGap = (ps.display.includes('flex') || ps.display.includes('grid')) && parseFloat(ps.columnGap || ps.gap || '0') > 0;
      rootEl.style.marginRight = hasGap ? '0' : '6px';

      // Samakan tinggi pill dengan tinggi tombol Sync bila terdeteksi wajar
      const btnH = syncBtn.getBoundingClientRect().height;
      const pill = rootEl.querySelector('#jpqPill');
      if (pill && btnH >= 26 && btnH <= 44) {
        pill.style.height = Math.round(btnH) + 'px';
      }
    } catch (e) {}

    return true;
  }

  function positionPopover() {
    if (!popoverOpen || !rootEl || !popEl || !rootEl.isConnected) return;
    const pill = rootEl.querySelector('#jpqPill');
    if (!pill) return;
    const rect = pill.getBoundingClientRect();
    const popW = Math.min(320, window.innerWidth - 16);
    popEl.style.width = popW + 'px';

    let left = rect.right - popW;
    if (left < 8) left = Math.max(8, rect.left);
    if (left + popW > window.innerWidth - 8) left = window.innerWidth - popW - 8;

    const top = Math.min(rect.bottom + 8, window.innerHeight - 120);
    popEl.style.left = Math.round(left) + 'px';
    popEl.style.top = Math.round(top) + 'px';
  }

  function ensureMount() {
    if (!document.body) return false;
    const docked = dockToSyncButton();

    if (!dockObserver) {
      dockObserver = new MutationObserver(() => {
        if (!rootEl || !rootEl.isConnected) {
          if (dockToSyncButton()) render();
        }
      });
      dockObserver.observe(document.body, { childList: true, subtree: true });
    }
    return docked;
  }

  function render() {
    try {
      ensureMount();
      if (!rootEl) return;
      const pill = rootEl.querySelector('#jpqPill');
      const iconEl = rootEl.querySelector('#jpqIcon');
      const textEl = rootEl.querySelector('#jpqText');
      const badgeEl = rootEl.querySelector('#jpqBadge');
      const listEl = popEl ? popEl.querySelector('#jpqList') : null;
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
          : `Menyimpan (${writeJobs.length})`; if (writeJobs.length > 1) { badgeEl.textContent = String(writeJobs.length); badgeEl.style.display = 'inline-flex'; } } else if (syncJobs.length > 0) { pill.classList.add('is-sync'); iconEl.innerHTML = SVG_SPINNER; textEl.textContent = `${syncJobs[0].label}...`;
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

      if (popEl) {
        popEl.classList.toggle('open', popoverOpen && rootEl.isConnected);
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
                    <div class="jpq-item-title">${j.label}</div>${j.error