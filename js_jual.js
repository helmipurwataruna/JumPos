/* ============================================================================
   JS_JUAL.JS - KASIR PENJUALAN (1 LAYAR, SHIFT, INVOICE HARIAN, DISKON MARGIN,
   CUSTOMER SCANNER, METODE BAYAR), RETUR JUAL MULTI-ITEM & SETORAN KASIR
   ============================================================================ */
let RJ_ITEMS = [];
let SETORAN_PENGELUARAN = [];

function getActivePromoForProduct(produkId) {
  const tgl = today();
  return (DB.Promo || []).find(pr =>
    String(pr.ProdukID) === String(produkId) && pr.Status === 'Aktif' &&
    (!pr.TanggalMulai || tgl >= pr.TanggalMulai) && (!pr.TanggalSelesai || tgl <= pr.TanggalSelesai)
  );
}

function getEffectiveAvailableStock(produkId) {
  const p = (DB.Produk || []).find(x => x.ID === produkId);
  if (!p) return 0;
  let stok = Number(p.Stok) || 0;
  if (EDIT_POS_ID) {
    const oldInv = (DB.Penjualan || []).find(x => x.ID === EDIT_POS_ID);
    if (oldInv) {
      let oldItems = [];
      try { oldItems = JSON.parse(oldInv.ItemsJSON || '[]'); } catch (e) {}
      oldItems.forEach(it => {
        if (it.isBundling && Array.isArray(it.bundleItems)) {
          it.bundleItems.forEach(comp => {
            if (comp.produkId === produkId) stok += (Number(comp.qty) || 0) * (Number(it.qty) || 0);
          });
        } else if (it.produkId === produkId) {
          stok += Number(it.qty) || 0;
        }
      });
    }
  }
  return stok;
}

function hitungHargaProduk(p, qty) {
  const hargaNormal = Math.round(Number(p.HargaJualSesudahPPN || p.HargaNormal) || 0);
  const activePromo = getActivePromoForProduct(p.ID);
  if (activePromo && Number(activePromo.HargaPromo) > 0) {
    const hp = Math.round(Number(activePromo.HargaPromo));
    return { hargaSatuan: hp, subtotal: Math.round(hp * qty), info: `Promo (${activePromo.NamaPromo})` };
  }
  let gList = [];
  try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}
  if (gList.length > 0) {
    const matched = gList
      .filter(g => Number(g.isi) > 0 && qty >= Number(g.isi) && Number(g.hargaSatuan) > 0)
      .sort((a, b) => Number(b.isi) - Number(a.isi))[0];
    if (matched) {
      const hs = Math.round(Number(matched.hargaSatuan));
      return { hargaSatuan: hs, subtotal: Math.round(hs * qty), info: `Grosir ${matched.kemasan} (≥${matched.isi})` };
    }
  }
  return { hargaSatuan: hargaNormal, subtotal: Math.round(hargaNormal * qty), info: 'Normal' };
}

function getActivePaymentMethods() {
  const list = (DB.MetodePembayaran || []).filter(m => String(m.Aktif || 'Ya') === 'Ya');
  if (list.length > 0) return list;
  return [
    { ID: 'PAY-001', Nama: 'Tunai', Tipe: 'Tunai' },
    { ID: 'PAY-002', Nama: 'QRIS', Tipe: 'Non-Tunai' },
    { ID: 'PAY-003', Nama: 'TF Bank BNI', Tipe: 'Non-Tunai' }
  ];
}

/* --- KASIR PENJUALAN --- */
function renderKasir() {
  const list = DB.Penjualan || [];
  const activeBundles = (DB.Bundling || []).filter(b => b.Status === 'Aktif');
  const policy = typeof getStockSellPolicy === 'function' ? getStockSellPolicy() : 'block';
  const shiftNow = CURRENT_SHIFT || 'Shift 1';
  const payMethods = getActivePaymentMethods();
  const tglNow = today();
  const invNo = typeof getNextDailyInvoiceNo === 'function' ? getNextDailyInvoiceNo(tglNow) : '001';

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Riwayat Penjualan', list.length, 'Kasir Penjualan')}
    <div id="tabPanel_form" class="acc-panel trx-screen" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="trx-layout">
        <!-- KIRI: SCAN BARANG & DAFTAR BELANJA -->
        <div class="card">
          <div class="card-header">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="card-title">${EDIT_POS_ID ? 'Edit Transaksi Kasir' : 'Kasir Penjualan'}</span>
              <span id="posShiftBadge" class="badge badge-blue" style="cursor:pointer;" onclick="openShiftPromptModal()" title="Klik untuk ganti Shift">
                <i class="fa-solid fa-clock"></i> ${shiftNow}
              </span>
              <span class="badge ${policy === 'block' ? 'badge-red' : 'badge-amber'}" style="cursor:pointer;" onclick="navigate('setting_stok')">
                ${policy === 'block' ? 'Stok <= 0: Blokir' : 'Stok <= 0: Peringatan'}
              </span>
            </div>
            <div style="display:flex; gap:4px; flex-wrap:wrap;">
              <span class="kbd-hint">F2: Barang</span>
              <span class="kbd-hint">F3: Customer</span>
              <span class="kbd-hint">F4: Bayar</span>
            </div>
          </div>

          <div class="trx-scan-strip">
            <input id="pos_scan" list="globalProdDatalist" class="form-control scan-input" placeholder="Scan Barcode / Ketik Kode / SKU / Nama Barang (Enter)..." autocomplete="off" onkeydown="handlePosScanKey(event)" onchange="handlePosScanChange()">
            <input type="number" id="pos_qty" class="form-control" value="1" min="1" style="font-weight:700; text-align:center;" onkeydown="handlePosQtyKey(event)">
            <button type="button" class="btn btn-primary btn-sm" onclick="commitPosItem()"><i class="fa-solid fa-plus"></i> Tambah</button>
          </div>

          ${activeBundles.length > 0 ? `
            <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; margin-bottom:6px;">
              <span style="font-size:11px; font-weight:700; color:var(--muted);">Bundling:</span>
              ${activeBundles.map(b => `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px; border-color:#93c5fd; background:#eff6ff; color:#1e40af;" onclick="quickAddBundlingToCart('${b.ID}')">+ ${b.NamaBundling} (${rp(b.HargaBundling)})</button>`).join('')}
            </div>
          ` : ''}

          <div id="pos_scan_preview" class="pos-preview-bar">
            <span><i class="fa-solid fa-circle-info"></i> Scan barcode atau ketik kode/SKU lalu <b>Enter</b>, isi Qty lalu <b>Enter</b>.</span>
          </div>

          <div class="trx-items-wrap">
            <table>
              <thead><tr><th>Produk / Paket</th><th style="width:78px; text-align:center;">Qty</th><th>Harga</th><th>Info</th><th>Subtotal</th><th style="width:36px;"></th></tr></thead>
              <tbody id="posCartBody"></tbody>
            </table>
          </div>
        </div>

        <!-- KANAN: IDENTITAS TRANSAKSI & PEMBAYARAN -->
        <div class="card trx-side">
          <div class="total-box">
            <div style="display:flex; justify-content:space-between; font-size:11px; opacity:0.85;">
              <span>TOTAL TAGIHAN (DIBULATKAN)</span>
              <span>Kasir: <b>${USER ? USER.Nama : '-'}</b></span>
            </div>
            <div class="big" id="posGrandTotal">Rp 0</div>
          </div>

          <div class="table-wrap">
            <table class="form-table">
              <tbody>
                <tr>
                  <td class="td-label">No Invoice</td>
                  <td><input id="pos_faktur" class="form-control" value="${invNo}" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Tanggal Input</td>
                  <td><input type="date" id="pos_tgl_input" class="form-control" value="${tglNow}" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Tanggal Faktur</td>
                  <td><input type="date" id="pos_tgl" class="form-control" value="${tglNow}"></td>
                </tr>
                <tr>
                  <td class="td-label">Customer (F3)</td>
                  <td>
                    <input type="hidden" id="pos_cust" value="">
                    <div style="display:flex; gap:4px; align-items:center;">
                      <input id="pos_cust_input" list="globalCustDatalist" class="form-control scan-input"
                        placeholder="Scan / Ketik Kode atau Nama (Kosong = Umum)..."
                        autocomplete="off"
                        onkeydown="handlePosCustomerKey(event)"
                        onchange="handlePosCustomerChange()">
                      <button type="button" class="btn btn-outline btn-sm" style="padding:3px 7px;" title="Reset ke Umum" onclick="clearPosCustomer()"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div id="pos_cust_info" style="font-size:11px; color:#1e40af; font-weight:600; margin-top:2px;">Umum (Diskon Margin 0%)</div>
                  </td>
                </tr>
                <tr>
                  <td class="td-label">Subtotal</td>
                  <td><input id="pos_sub" class="form-control" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Diskon (dr Margin)</td>
                  <td><input id="pos_disc" class="form-control" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Metode Bayar</td>
                  <td>
                    <select id="pos_metode" class="form-control" onchange="onPosPaymentMethodChange()">
                      ${payMethods.map(m => `<option value="${m.Nama}" data-tipe="${m.Tipe}">${m.Nama} (${m.Tipe})</option>`).join('')}
                    </select>
                  </td>
                </tr>
                <tr>
                  <td class="td-label">Bayar (F4)</td>
                  <td><input type="number" id="pos_bayar" class="form-control" style="font-weight:700;" oninput="updatePosSummary()" onkeydown="if(event.key==='Enter'){ event.preventDefault(); savePenjualan(); }" value="0"></td>
                </tr>
                <tr>
                  <td class="td-label">Kembalian</td>
                  <td><input id="pos_kembali" class="form-control" readonly></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="form-actions">
            <button type="button" class="btn btn-success" style="flex:1; justify-content:center;" onclick="savePenjualan()">
              <i class="fa-solid fa-check"></i> Simpan & Cetak Struk
            </button>
            <button type="button" class="btn btn-outline" onclick="resetKasir()">Batal</button>
          </div>
        </div>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Riwayat Penjualan</div>
          <button class="btn btn-primary btn-sm" onclick="resetKasir()"><i class="fa-solid fa-plus"></i> Transaksi Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Invoice</th><th>Tgl Input</th><th>Tgl Faktur</th><th>Shift</th><th>Customer</th><th>Kasir</th><th>Subtotal</th><th>Diskon</th><th>Total</th><th>Metode</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoFaktur}</b></td>
                <td>${r.Tanggal || '-'}</td>
                <td>${r.TanggalFaktur || r.Tanggal || '-'}</td>
                <td><span class="badge badge-blue">${r.Shift || 'Shift 1'}</span></td>
                <td>${r.CustomerNama}</td><td>${r.Kasir}</td>
                <td>${rp(r.Subtotal)}</td><td>${rp(r.DiskonNominal)} (${r.DiskonPersen}%)</td><td><b>${rp(r.Total)}</b></td>
                <td><span class="badge badge-green">${r.MetodeBayar || 'Tunai'}</span></td>
                <td>
                  <button class="btn btn-primary btn-sm" onclick="openReceipt('${r.ID}')"><i class="fa-solid fa-print"></i></button>
                  <button class="btn btn-warning btn-sm" onclick="editPenjualan('${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('Penjualan','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  if (EDIT_POS_ID && document.getElementById('tabFormLabel')) document.getElementById('tabFormLabel').innerText = 'Edit Data';
  renderPosCart();
  if (SUB_TAB === 'form') setTimeout(() => document.getElementById('pos_scan')?.focus(), 60);
}

/* --- KEYBOARD SHORTCUTS KASIR (F2: BARANG, F3: CUSTOMER, F4: BAYAR) --- */
document.addEventListener('keydown', function(e) {
  if (CURRENT_PAGE !== 'kasir' || SUB_TAB !== 'form') return;
  if (e.key === 'F2') {
    e.preventDefault();
    const el = document.getElementById('pos_scan');
    if (el) { el.focus(); el.select(); }
  } else if (e.key === 'F3') {
    e.preventDefault();
    const el = document.getElementById('pos_cust_input');
    if (el) { el.focus(); el.select(); }
  } else if (e.key === 'F4') {
    e.preventDefault();
    const el = document.getElementById('pos_bayar');
    if (el) { el.focus(); el.select(); }
  }
});

/* --- CUSTOMER SCAN / KETIK KODE ATAU NAMA --- */
function applyPosCustomer(c) {
  const idEl = document.getElementById('pos_cust');
  const inpEl = document.getElementById('pos_cust_input');
  const infoEl = document.getElementById('pos_cust_info');
  if (!c) {
    if (idEl) idEl.value = '';
    if (infoEl) infoEl.innerText = 'Umum (Diskon Margin 0%)';
    updatePosSummary();
    return;
  }
  const disc = typeof getGroupDiscount === 'function' ? getGroupDiscount(c.Kelompok) : (Number(c.DiskonPersen) || 0);
  if (idEl) idEl.value = c.ID;
  if (inpEl) inpEl.value = `${c.Kode} - ${c.Nama}`;
  if (infoEl) infoEl.innerText = `${c.Nama} • Kelompok: ${c.Kelompok} (Diskon ${disc}% dari Margin)`;
  toast(`Customer: ${c.Nama} (Diskon ${disc}% dr Margin)`);
  updatePosSummary();
}

function clearPosCustomer() {
  const inpEl = document.getElementById('pos_cust_input');
  if (inpEl) inpEl.value = '';
  applyPosCustomer(null);
}

function handlePosCustomerKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const inp = document.getElementById('pos_cust_input');
  const raw = (inp?.value || '').trim();
  if (!raw) {
    applyPosCustomer(null);
    document.getElementById('pos_scan')?.focus();
    return;
  }
  const codeOnly = raw.includes(' - ') ? raw.split(' - ')[0].trim() : raw;
  const found = findCustomerByCodeOrName(codeOnly) || findCustomerByCodeOrName(raw);
  if (!found) {
    toast(`Customer "${raw}" tidak ditemukan!`);
    inp.select();
    return;
  }
  applyPosCustomer(found);
  document.getElementById('pos_scan')?.focus();
}

function handlePosCustomerChange() {
  const inp = document.getElementById('pos_cust_input');
  const raw = (inp?.value || '').trim();
  if (!raw) {
    applyPosCustomer(null);
    return;
  }
  const codeOnly = raw.includes(' - ') ? raw.split(' - ')[0].trim() : raw;
  const found = findCustomerByCodeOrName(codeOnly) || findCustomerByCodeOrName(raw);
  if (found) applyPosCustomer(found);
}

function onPosPaymentMethodChange() {
  const sel = document.getElementById('pos_metode');
  const opt = sel?.options[sel.selectedIndex];
  const tipe = opt?.dataset?.tipe || 'Tunai';
  const s = updatePosSummary();
  const bayarEl = document.getElementById('pos_bayar');
  if (bayarEl && tipe !== 'Tunai') {
    bayarEl.value = s.total;
    updatePosSummary();
  }
}

function setPosPreviewItem(item) {
  SELECTED_POS_ITEM = item;
  const box = document.getElementById('pos_scan_preview');
  const qtyEl = document.getElementById('pos_qty');
  if (!box) return;
  if (!item) {
    box.className = 'pos-preview-bar';
    box.innerHTML = `<span><i class="fa-solid fa-circle-info"></i> Scan barcode atau ketik kode/SKU lalu <b>Enter</b>, isi Qty lalu <b>Enter</b>.</span>`;
    return;
  }
  box.className = 'pos-preview-bar found';
  if (item.type === 'bundling') {
    const bd = item.data;
    box.innerHTML = `<div><span class="badge badge-blue">${bd.KodeBundling}</span> <span class="badge badge-amber">BUNDLING</span> <b>${bd.NamaBundling}</b></div><div>Harga: <b>${rp(bd.HargaBundling)}</b></div>`;
  } else {
    const p = item.data, calc = hitungHargaProduk(p, 1);
    const avail = getEffectiveAvailableStock(p.ID);
    const stokBadge = (p.Tipe === 'Barang' && avail <= 0)
      ? `<span class="badge badge-red">Stok: ${avail} ${p.Satuan || ''}</span>`
      : `<b>${avail} ${p.Satuan || ''}</b>`;
    box.innerHTML = `<div><span class="badge badge-blue">${p.Kode}</span> <b>${p.Nama}</b></div><div>Harga: <b>${rp(calc.hargaSatuan)}</b> (${calc.info}) | Stok: ${stokBadge}</div>`;
  }
  if (qtyEl) { qtyEl.value = 1; qtyEl.focus(); qtyEl.select(); }
}

function handlePosScanKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const scanEl = document.getElementById('pos_scan'), raw = scanEl.value.trim();
  if (!raw) return;
  const bd = findBundlingByCodeOrBarcode(raw);
  if (bd) return setPosPreviewItem({ type: 'bundling', data: bd });
  const p = findProductByCodeOrBarcode(raw);
  if (!p) { SELECTED_POS_ITEM = null; toast(`"${raw}" tidak ditemukan!`); scanEl.select(); return; }
  setPosPreviewItem({ type: 'produk', data: p });
}

function handlePosScanChange() {
  const raw = document.getElementById('pos_scan')?.value.trim();
  if (!raw) return;
  const bd = findBundlingByCodeOrBarcode(raw);
  if (bd) return setPosPreviewItem({ type: 'bundling', data: bd });
  const p = findProductByCodeOrBarcode(raw);
  if (p) setPosPreviewItem({ type: 'produk', data: p });
}

function handlePosQtyKey(e) { if (e.key === 'Enter') { e.preventDefault(); commitPosItem(); } }

function quickAddBundlingToCart(bundlingId) {
  const bd = (DB.Bundling || []).find(b => b.ID === bundlingId);
  if (!bd) return;
  SELECTED_POS_ITEM = { type: 'bundling', data: bd };
  document.getElementById('pos_qty').value = 1;
  commitPosItem();
}

function validateStockBeforeCartChange(produkId, targetTotalQty) {
  const p = (DB.Produk || []).find(x => x.ID === produkId);
  if (!p || p.Tipe !== 'Barang') return { ok: true, warning: false };
  const avail = getEffectiveAvailableStock(produkId);
  const policy = typeof getStockSellPolicy === 'function' ? getStockSellPolicy() : 'block';

  if (avail <= 0 || targetTotalQty > avail) {
    if (policy === 'block') {
      showAlertModal(
        `Stok tidak mencukupi!\nProduk: "${p.Nama}"\nSisa Stok: ${avail} ${p.Satuan || ''}\nQty Diminta: ${targetTotalQty}\n\nPenjualan diblokir sesuai pengaturan stok <= 0.`,
        'Stok Kosong / Kurang'
      );
      return { ok: false, warning: false };
    } else {
      toast(`Peringatan: Stok "${p.Nama}" tersisa ${avail} (akan menjadi minus)!`);
      return { ok: true, warning: true, avail, nama: p.Nama };
    }
  }
  return { ok: true, warning: false };
}

function commitPosItem() {
  const scanEl = document.getElementById('pos_scan');
  let item = SELECTED_POS_ITEM;
  if (!item && scanEl && scanEl.value.trim()) {
    const bd = findBundlingByCodeOrBarcode(scanEl.value.trim());
    if (bd) item = { type: 'bundling', data: bd };
    else { const p = findProductByCodeOrBarcode(scanEl.value.trim()); if (p) item = { type: 'produk', data: p }; }
  }
  if (!item) { toast('Scan barcode atau pilih produk dahulu!'); scanEl?.focus(); return; }

  const qty = Math.max(1, Number(document.getElementById('pos_qty')?.value) || 1);
  if (item.type === 'bundling') {
    const bd = item.data;
    const exist = POS_CART.find(c => c.isBundling && c.bundlingId === bd.ID);
    const newQty = exist ? exist.qty + qty : qty;
    let bItems = []; try { bItems = JSON.parse(bd.ItemsJSON || '[]'); } catch (e) {}

    for (const comp of bItems) {
      const check = validateStockBeforeCartChange(comp.produkId, (Number(comp.qty) || 1) * newQty);
      if (!check.ok) return;
    }

    const hargaBnd = Math.round(Number(bd.HargaBundling) || 0);
    if (exist) { exist.qty = newQty; exist.subtotal = Math.round(hargaBnd * newQty); }
    else POS_CART.push({ isBundling: true, bundlingId: bd.ID, produkId: bd.ID, kode: bd.KodeBundling, sku: bd.Barcode || '', nama: bd.NamaBundling, kategori: 'Bundling', supplier: 'Bundling', tipe: 'Bundling', qty: newQty, harga: hargaBnd, subtotal: Math.round(hargaBnd * newQty), info: 'Paket Bundling', bundleItems: bItems });
  } else {
    const p = item.data;
    const exist = POS_CART.find(c => !c.isBundling && c.produkId === p.ID);
    const newQty = exist ? exist.qty + qty : qty;

    const check = validateStockBeforeCartChange(p.ID, newQty);
    if (!check.ok) return;

    const calc = hitungHargaProduk(p, newQty);
    const lastSup = getLastSupplierForProduct(p.ID) || 'Umum';
    if (exist) { exist.qty = newQty; exist.harga = calc.hargaSatuan; exist.subtotal = calc.subtotal; exist.info = calc.info; exist.supplier = lastSup; }
    else POS_CART.push({ isBundling: false, produkId: p.ID, kode: p.Kode, sku: p.SKU || '', nama: p.Nama, kategori: p.Kategori, supplier: lastSup, tipe: p.Tipe, qty: newQty, harga: calc.hargaSatuan, subtotal: calc.subtotal, info: calc.info });
  }
  renderPosCart();
  SELECTED_POS_ITEM = null;
  setPosPreviewItem(null);
  if (scanEl) { scanEl.value = ''; scanEl.focus(); }
  const qtyEl = document.getElementById('pos_qty');
  if (qtyEl) qtyEl.value = 1;
}

function updatePosCartQty(idx, val) {
  const item = POS_CART[idx];
  if (!item) return;
  const newQty = Math.max(1, Number(val) || 1);
  if (item.isBundling) {
    for (const comp of (item.bundleItems || [])) {
      const check = validateStockBeforeCartChange(comp.produkId, (Number(comp.qty) || 1) * newQty);
      if (!check.ok) { renderPosCart(); return; }
    }
    item.qty = newQty; item.subtotal = Math.round(item.harga * newQty);
  } else {
    const check = validateStockBeforeCartChange(item.produkId, newQty);
    if (!check.ok) { renderPosCart(); return; }
    const p = (DB.Produk || []).find(x => x.ID === item.produkId);
    if (p) { const calc = hitungHargaProduk(p, newQty); item.qty = newQty; item.harga = calc.hargaSatuan; item.subtotal = calc.subtotal; item.info = calc.info; }
    else { item.qty = newQty; item.subtotal = Math.round(item.harga * newQty); }
  }
  renderPosCart();
}

function removePosCart(idx) { POS_CART.splice(idx, 1); renderPosCart(); }

function renderPosCart() {
  const tbody = document.getElementById('posCartBody');
  if (!tbody) return;
  tbody.innerHTML = POS_CART.map((it, idx) => {
    let stockWarnTag = '';
    if (!it.isBundling && it.tipe === 'Barang') {
      const avail = getEffectiveAvailableStock(it.produkId);
      if (avail <= 0 || it.qty > avail) {
        stockWarnTag = ` <span class="badge badge-red"><i class="fa-solid fa-triangle-exclamation"></i> Stok: ${avail}</span>`;
      }
    }
    return `
      <tr>
        <td><b>${it.nama}</b>${stockWarnTag}<br><small style="color:var(--muted);">${it.kode}${it.sku ? ' | ' + it.sku : ''}</small></td>
        <td style="width:78px;"><input type="number" min="1" value="${it.qty}" class="trx-cell-input" style="text-align:center;" onchange="updatePosCartQty(${idx}, this.value)"></td>
        <td>${rp(it.harga)}</td>
        <td><span class="badge ${it.isBundling ? 'badge-amber' : 'badge-green'}">${it.info}</span></td>
        <td><b>${rp(it.subtotal)}</b></td>
        <td><button class="btn btn-danger btn-sm" style="padding:2px 6px;" onclick="removePosCart(${idx})"><i class="fa-solid fa-xmark"></i></button></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:18px;">Keranjang masih kosong</td></tr>';
  updatePosSummary();
}

/* --- HITUNG TOTAL & DISKON CUSTOMER DARI MARGIN KEUNTUNGAN (BULAT TANPA KOMA) --- */
function updatePosSummary() {
  const sub = Math.round(POS_CART.reduce((s, it) => s + Number(it.subtotal), 0));
  const cid = document.getElementById('pos_cust')?.value;
  const cust = (DB.Customer || []).find(c => c.ID === cid);
  const discPct = cust ? (typeof getGroupDiscount === 'function' ? getGroupDiscount(cust.Kelompok) : Number(cust.DiskonPersen)) : 0;

  // Hitung total margin keuntungan seluruh item di keranjang
  let totalMargin = 0;
  POS_CART.forEach(it => {
    if (it.isBundling) {
      let modalPaket = 0;
      (it.bundleItems || []).forEach(comp => {
        const pComp = (DB.Produk || []).find(x => x.ID === comp.produkId);
        const hppComp = pComp ? (Number(pComp.HPP || pComp.DasarMarginSesudahPPN || pComp.HargaBeliSesudahPPN) || 0) : 0;
        modalPaket += hppComp * (Number(comp.qty) || 1);
      });
      const marginItem = Math.max(0, Number(it.subtotal) - (modalPaket * Number(it.qty)));
      totalMargin += marginItem;
    } else {
      const p = (DB.Produk || []).find(x => x.ID === it.produkId);
      const hpp = p ? (Number(p.HPP || p.DasarMarginSesudahPPN || p.HargaBeliSesudahPPN) || 0) : 0;
      const marginItem = Math.max(0, Number(it.subtotal) - (hpp * Number(it.qty)));
      totalMargin += marginItem;
    }
  });
  totalMargin = Math.round(totalMargin);

  // Diskon customer dihitung dari margin keuntungan sehingga harga jual akhir selalu > modal (> 0)
  const discNom = Math.round(totalMargin * discPct / 100);
  const total = Math.max(0, Math.round(sub - discNom));

  const selMetode = document.getElementById('pos_metode');
  const metode = selMetode ? selMetode.value : 'Tunai';
  const tipeMetode = selMetode?.options[selMetode.selectedIndex]?.dataset?.tipe || 'Tunai';

  const bayarEl = document.getElementById('pos_bayar');
  if (bayarEl && tipeMetode !== 'Tunai') {
    bayarEl.value = total;
  }
  const bayar = Math.round(Number(bayarEl?.value) || 0);
  const kembali = Math.round(bayar - total);

  if (document.getElementById('pos_sub')) {
    document.getElementById('pos_sub').value = rp(sub);
    document.getElementById('pos_disc').value = `${rp(discNom)} (${discPct}% dr Margin ${rp(totalMargin)})`;
    document.getElementById('posGrandTotal').innerText = rp(total);
    document.getElementById('pos_kembali').value = rp(kembali > 0 ? kembali : 0);
  }
  return { sub, cust, discPct, discNom, totalMargin, total, metode, tipeMetode, bayar, kembali };
}

function executeSavePenjualan() {
  const s = updatePosSummary();
  const oldInv = EDIT_POS_ID ? (DB.Penjualan || []).find(x => x.ID === EDIT_POS_ID) : null;
  // Edit penjualan tidak mengubah Tanggal (tanggal input), tapi bisa mengubah TanggalFaktur
  const tglInput = oldInv && oldInv.Tanggal
    ? oldInv.Tanggal
    : (document.getElementById('pos_tgl_input')?.value || today());
  const tglFaktur = document.getElementById('pos_tgl')?.value || tglInput;
  const invNo = EDIT_POS_ID
    ? document.getElementById('pos_faktur').value
    : (typeof getNextDailyInvoiceNo === 'function' ? getNextDailyInvoiceNo(tglInput) : document.getElementById('pos_faktur').value);

  submitCRUD('Penjualan', {
    ID: EDIT_POS_ID || '',
    NoFaktur: invNo,
    Tanggal: tglInput,
    TanggalFaktur: tglFaktur,
    Shift: CURRENT_SHIFT || 'Shift 1',
    Kasir: USER.Nama,
    CustomerID: s.cust ? s.cust.ID : '',
    CustomerNama: s.cust ? s.cust.Nama : 'Umum',
    DiskonPersen: s.discPct,
    Subtotal: s.sub,
    DiskonNominal: s.discNom,
    Total: s.total,
    MetodeBayar: s.metode,
    Bayar: s.bayar,
    Kembali: s.kembali > 0 ? s.kembali : 0,
    ItemsJSON: JSON.stringify(POS_CART)
  }, res => {
    POS_CART = []; EDIT_POS_ID = null; SELECTED_POS_ITEM = null; SUB_TAB = 'form';
    renderKasir();
    openReceipt(res.id);
  });
}

function savePenjualan() {
  if (POS_CART.length === 0) return showAlertModal('Keranjang masih kosong!');
  const s = updatePosSummary();
  if (s.bayar < s.total) {
    return showAlertModal(`Nominal Bayar (${rp(s.bayar)}) kurang dari Total Tagihan (${rp(s.total)})!`, 'Pembayaran Kurang');
  }

  const policy = typeof getStockSellPolicy === 'function' ? getStockSellPolicy() : 'block';
  const minusItems = [];

  for (const it of POS_CART) {
    if (it.isBundling) {
      for (const comp of (it.bundleItems || [])) {
        const avail = getEffectiveAvailableStock(comp.produkId);
        const req = (Number(comp.qty) || 1) * Number(it.qty);
        if (avail <= 0 || req > avail) minusItems.push(`${comp.nama} (Stok: ${avail}, Jual: ${req})`);
      }
    } else if (it.tipe === 'Barang') {
      const avail = getEffectiveAvailableStock(it.produkId);
      if (avail <= 0 || Number(it.qty) > avail) minusItems.push(`${it.nama} (Stok: ${avail}, Jual: ${it.qty})`);
    }
  }

  if (minusItems.length > 0) {
    if (policy === 'block') {
      return showAlertModal(
        `Transaksi ditolak karena stok <= 0 / kurang pada item:\n• ${minusItems.join('\n• ')}`,
        'Penjualan Diblokir'
      );
    } else {
      return showConfirmModal(
        `Peringatan Stok <= 0 / Minus:\n${minusItems.join(', ')}.\n\nTetap lanjutkan transaksi penjualan ini?`,
        () => executeSavePenjualan(),
        'Peringatan Stok Minus'
      );
    }
  }

  executeSavePenjualan();
}

function editPenjualan(id) {
  const r = DB.Penjualan.find(x => x.ID === id);
  if (!r) return;
  EDIT_POS_ID = r.ID; SELECTED_POS_ITEM = null; SUB_TAB = 'form';
  if (r.Shift) CURRENT_SHIFT = r.Shift;
  try { POS_CART = JSON.parse(r.ItemsJSON || '[]'); } catch(e) { POS_CART = []; }
  renderKasir();
  document.getElementById('pos_faktur').value = r.NoFaktur;
  if (document.getElementById('pos_tgl_input')) {
    document.getElementById('pos_tgl_input').value = r.Tanggal || today();
  }
  document.getElementById('pos_tgl').value = r.TanggalFaktur || r.Tanggal || today();
  if (r.CustomerID) {
    const c = (DB.Customer || []).find(x => x.ID === r.CustomerID);
    if (c) applyPosCustomer(c);
  }
  if (r.MetodeBayar && document.getElementById('pos_metode')) {
    document.getElementById('pos_metode').value = r.MetodeBayar;
  }
  document.getElementById('pos_bayar').value = Math.round(Number(r.Bayar) || 0);
  updatePosSummary();
}

function resetKasir() { POS_CART = []; EDIT_POS_ID = null; SELECTED_POS_ITEM = null; SUB_TAB = 'form'; renderKasir(); }

function openReceipt(id) {
  const r = DB.Penjualan.find(x => x.ID === id);
  if (!r) return;
  const prt = (DB.SettingPrinter || [])[0] || { NamaToko: 'JumPos', AlamatToko: '', Telepon: '', UkuranKertas: '58mm', FooterStruk: 'Terima kasih' };
  const width = prt.UkuranKertas === '80mm' ? '300px' : (prt.UkuranKertas === 'A4' ? '500px' : '220px');
  let items = []; try { items = JSON.parse(r.ItemsJSON || '[]'); } catch(e) {}
  document.getElementById('receiptContent').style.width = width;
  document.getElementById('receiptContent').innerHTML = `
    <div style="text-align:center; border-bottom:1px dashed #000; padding-bottom:8px; margin-bottom:8px;"><b>${prt.NamaToko}</b><br>${prt.AlamatToko}<br>Telp: ${prt.Telepon}</div>
    <div>No: ${r.NoFaktur}<br>Tgl: ${r.TanggalFaktur || r.Tanggal} (${r.Shift || 'Shift 1'})<br>Kasir: ${r.Kasir}<br>Cust: ${r.CustomerNama}</div>
    <div style="border-top:1px dashed #000; border-bottom:1px dashed #000; margin:8px 0; padding:6px 0;">
      ${items.map(it => `<div>${it.nama}<br>${it.qty} x ${rp(it.harga)} = <b>${rp(it.subtotal)}</b></div>`).join('')}
    </div>
    <div>Subtotal: ${rp(r.Subtotal)}<br>Diskon: ${rp(r.DiskonNominal)}<br><b>TOTAL: ${rp(r.Total)}</b><br>Metode: ${r.MetodeBayar || 'Tunai'}<br>Bayar: ${rp(r.Bayar)}<br>Kembali: ${rp(r.Kembali)}</div>
    <div style="text-align:center; border-top:1px dashed #000; margin-top:8px; padding-top:8px;">${prt.FooterStruk}</div>
  `;
  document.getElementById('printModal').style.display = 'flex';
}

/* ============================================================================
   RETUR PENJUALAN (WAJIB AMBIL DARI RIWAYAT TRANSAKSI JUAL & MULTI-ITEM >20)
   ============================================================================ */
function renderReturJual() {
  const list = DB.ReturPenjualan || [];
  const invList = (DB.Penjualan || []).slice().reverse();

  let invDl = document.getElementById('rjInvoiceDatalist');
  if (!invDl) {
    invDl = document.createElement('datalist');
    invDl.id = 'rjInvoiceDatalist';
    document.body.appendChild(invDl);
  }
  invDl.innerHTML = invList.map(inv => `<option value="${inv.NoFaktur}">${inv.NoFaktur} | ${inv.TanggalFaktur || inv.Tanggal} | ${inv.CustomerNama} (${rp(inv.Total)})</option>`).join('');

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Retur Penjualan', list.length, 'Input Retur Jual')}
    <div id="tabPanel_form" class="acc-panel trx-screen" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="trx-layout">
        <!-- KIRI: PILIH INVOICE RIWAYAT & DAFTAR BARANG DIRETUR -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Input Retur Penjualan (Dari Riwayat Transaksi)</div>
            <button type="button" class="btn btn-outline btn-sm" onclick="returSemuaItemJual()">Isi Retur Semua Qty</button>
          </div>

          <div class="trx-top-meta">
            <div class="form-grid-12">
              <div class="form-group col-3">
                <label>No Retur</label>
                <input id="rj_NoRetur" class="form-control" value="RJ-${Date.now().toString().slice(-4)}" readonly>
              </div>
              <div class="form-group col-3">
                <label>Tanggal Retur</label>
                <input type="date" id="rj_Tanggal" class="form-control" value="${today()}" readonly>
              </div>
              <div class="form-group col-6">
                <label>Pilih / Cari No Invoice Penjualan *</label>
                <div style="display:flex; gap:5px;">
                  <input id="rj_NoFaktur" list="rjInvoiceDatalist" class="form-control scan-input" placeholder="Ketik / Pilih No Invoice (cth: 01/12/26/001)..." onkeydown="if(event.key==='Enter'){ event.preventDefault(); loadInvoiceForReturJual(); }" onchange="loadInvoiceForReturJual()">
                  <button type="button" class="btn btn-primary btn-sm" onclick="loadInvoiceForReturJual()"><i class="fa-solid fa-magnifying-glass"></i> Ambil</button>
                </div>
              </div>
              <div class="form-group col-4">
                <label>Customer (Otomatis dr Invoice)</label>
                <input id="rj_CustomerNama" class="form-control" readonly placeholder="-">
              </div>
              <div class="form-group col-8">
                <label>Alasan Retur *</label>
                <input id="rj_Alasan" class="form-control" placeholder="cth: Barang cacat / salah ukuran / tukar barang" required>
              </div>
            </div>
          </div>

          <div class="trx-items-wrap">
            <table>
              <thead>
                <tr>
                  <th>Produk</th>
                  <th style="width:75px; text-align:center;">Qty Beli</th>
                  <th style="width:90px; text-align:center;">Qty Retur</th>
                  <th>Harga Satuan</th>
                  <th>Subtotal Retur</th>
                </tr>
              </thead>
              <tbody id="rjItemsBody">
                <tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:22px;">Pilih No Invoice penjualan di atas untuk memuat daftar barang yang dibeli.</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- KANAN: RINGKASAN RETUR PENJUALAN -->
        <div class="card trx-side">
          <div class="total-box">
            <div style="font-size:11px; opacity:0.85;">TOTAL NILAI RETUR PENJUALAN</div>
            <div class="big" id="rjGrandTotal">Rp 0</div>
          </div>
          <div class="table-wrap">
            <table class="form-table">
              <tbody>
                <tr><td class="td-label">Petugas / Kasir</td><td><input class="form-control" value="${USER ? USER.Nama : '-'}" readonly></td></tr>
                <tr><td class="td-label">Total Item Diretur</td><td><input id="rj_TotalItem" class="form-control" value="0 item (0 qty)" readonly></td></tr>
                <tr><td class="td-label">Status Stok</td><td><input class="form-control" value="Otomatis Bertambah (+)" readonly></td></tr>
              </tbody>
            </table>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-primary" style="flex:1; justify-content:center;" onclick="saveRJ()">
              <i class="fa-solid fa-save"></i> Simpan Retur Penjualan
            </button>
            <button type="button" class="btn btn-outline" onclick="resetReturJual()">Reset</button>
          </div>
        </div>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Data Retur Penjualan</div>
          <button class="btn btn-primary btn-sm" onclick="resetReturJual()"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Retur</th><th>Tanggal</th><th>No Invoice</th><th>Customer</th><th>Produk Diretur</th><th>Total Qty</th><th>Total Retur</th><th>Alasan</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoRetur}</b></td><td>${r.Tanggal}</td><td>${r.NoFaktur}</td><td>${r.CustomerNama || '-'}</td>
                <td>${r.ProdukNama}</td><td>${r.Qty}</td><td><b>${rp(r.Total)}</b></td><td>${r.Alasan || '-'}</td>
                <td>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('ReturPenjualan','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  renderRJItemsTable();
}

function loadInvoiceForReturJual() {
  const noInv = (document.getElementById('rj_NoFaktur')?.value || '').trim();
  if (!noInv) return;
  const inv = (DB.Penjualan || []).find(x => String(x.NoFaktur).trim().toLowerCase() === noInv.toLowerCase());
  if (!inv) {
    RJ_ITEMS = [];
    document.getElementById('rj_CustomerNama').value = '';
    renderRJItemsTable();
    return showAlertModal(`No Invoice "${noInv}" tidak ditemukan di riwayat penjualan! Retur wajib diambil dari transaksi penjualan yang ada.`, 'Invoice Tidak Ditemukan');
  }

  document.getElementById('rj_NoFaktur').value = inv.NoFaktur;
  document.getElementById('rj_CustomerNama').value = inv.CustomerNama || 'Umum';

  let invItems = [];
  try { invItems = JSON.parse(inv.ItemsJSON || '[]'); } catch (e) {}

  // Uraikan item (jika bundling, hitung harga komponen secara pro-rata terhadap harga paket aktual)
  const expanded = [];
  invItems.forEach(it => {
    if (it.isBundling && Array.isArray(it.bundleItems) && it.bundleItems.length > 0) {
      const hargaPaket = Math.round(Number(it.harga) || 0);
      const compWeights = it.bundleItems.map(comp => {
        const pComp = (DB.Produk || []).find(x => x.ID === comp.produkId);
        const normUnit = pComp ? Math.round(Number(pComp.HargaJualSesudahPPN || pComp.HargaNormal) || 0) : 0;
        const compQty = Math.max(1, Number(comp.qty) || 1);
        return { comp, compQty, normVal: normUnit * compQty };
      });
      const totalNormPaket = compWeights.reduce((s, w) => s + w.normVal, 0);
      let allocatedSum = 0;

      compWeights.forEach((w, idx) => {
        let allocPaketUnit = 0;
        if (idx === compWeights.length - 1) {
          allocPaketUnit = Math.max(0, hargaPaket - allocatedSum);
        } else {
          allocPaketUnit = totalNormPaket > 0
            ? Math.round((w.normVal / totalNormPaket) * hargaPaket)
            : Math.round(hargaPaket / compWeights.length);
          allocatedSum += allocPaketUnit;
        }
        const hrgComp = Math.round(allocPaketUnit / w.compQty);
        expanded.push({
          produkId: w.comp.produkId,
          kode: w.comp.kode || '',
          nama: `${w.comp.nama} (Paket ${it.nama})`,
          qtyBeli: w.compQty * (Number(it.qty) || 1),
          qtyRetur: 0,
          harga: hrgComp
        });
      });
    } else {
      expanded.push({
        produkId: it.produkId,
        kode: it.kode || '',
        nama: it.nama,
        qtyBeli: Number(it.qty) || 1,
        qtyRetur: 0,
        harga: Math.round(Number(it.harga) || 0)
      });
    }
  });

  RJ_ITEMS = expanded;
  renderRJItemsTable();
  toast(`Memuat ${RJ_ITEMS.length} item dari Invoice ${inv.NoFaktur}`);
}

function returSemuaItemJual() {
  if (RJ_ITEMS.length === 0) return showAlertModal('Pilih No Invoice penjualan terlebih dahulu!');
  RJ_ITEMS.forEach(it => { it.qtyRetur = it.qtyBeli; });
  renderRJItemsTable();
}

function updateRJQty(idx, val) {
  const it = RJ_ITEMS[idx];
  if (!it) return;
  let q = Math.max(0, Math.min(it.qtyBeli, Number(val) || 0));
  it.qtyRetur = q;
  renderRJItemsTable();
}

function renderRJItemsTable() {
  const tbody = document.getElementById('rjItemsBody');
  if (!tbody) return;
  tbody.innerHTML = RJ_ITEMS.length ? RJ_ITEMS.map((it, idx) => {
    const sub = Math.round(it.qtyRetur * it.harga);
    return `
      <tr style="${it.qtyRetur > 0 ? 'background:#eff6ff;' : ''}">
        <td><b>${it.nama}</b><br><small style="color:var(--muted);">${it.kode}</small></td>
        <td style="text-align:center;"><b>${it.qtyBeli}</b></td>
        <td style="width:90px;"><input type="number" min="0" max="${it.qtyBeli}" value="${it.qtyRetur}" class="trx-cell-input" style="text-align:center; font-weight:700;" onchange="updateRJQty(${idx}, this.value)"></td>
        <td>${rp(it.harga)}</td>
        <td><b>${rp(sub)}</b></td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:22px;">Pilih No Invoice penjualan di atas untuk memuat daftar barang yang dibeli.</td></tr>';

  const activeItems = RJ_ITEMS.filter(x => x.qtyRetur > 0);
  const totNilai = Math.round(activeItems.reduce((s, x) => s + (x.qtyRetur * x.harga), 0));
  const totQty = activeItems.reduce((s, x) => s + x.qtyRetur, 0);

  if (document.getElementById('rjGrandTotal')) document.getElementById('rjGrandTotal').innerText = rp(totNilai);
  if (document.getElementById('rj_TotalItem')) document.getElementById('rj_TotalItem').value = `${activeItems.length} item (${totQty} qty)`;
}

function resetReturJual() {
  RJ_ITEMS = [];
  SUB_TAB = 'form';
  renderReturJual();
}

function saveRJ() {
  const noFaktur = (document.getElementById('rj_NoFaktur')?.value || '').trim();
  const inv = (DB.Penjualan || []).find(x => String(x.NoFaktur).trim().toLowerCase() === noFaktur.toLowerCase());
  if (!inv) return showAlertModal('No Invoice wajib dipilih dari riwayat penjualan yang valid!');

  const activeItems = RJ_ITEMS.filter(x => x.qtyRetur > 0).map(x => ({
    produkId: x.produkId,
    kode: x.kode,
    nama: x.nama,
    qty: x.qtyRetur,
    harga: x.harga,
    subtotal: Math.round(x.qtyRetur * x.harga)
  }));
  if (activeItems.length === 0) return showAlertModal('Isi minimal 1 barang dengan Qty Retur > 0!');

  const alasan = (document.getElementById('rj_Alasan')?.value || '').trim();
  if (!alasan) return showAlertModal('Alasan retur wajib diisi!');

  const totQty = activeItems.reduce((s, x) => s + x.qty, 0);
  const totNilai = Math.round(activeItems.reduce((s, x) => s + x.subtotal, 0));
  const ringkasanNama = activeItems.length === 1
    ? activeItems[0].nama
    : `${activeItems[0].nama} (+${activeItems.length - 1} item lainnya)`;

  submitCRUD('ReturPenjualan', {
    ID: '',
    NoRetur: document.getElementById('rj_NoRetur').value,
    Tanggal: today(),
    NoFaktur: inv.NoFaktur,
    CustomerNama: inv.CustomerNama || 'Umum',
    ProdukID: activeItems[0].produkId,
    ProdukNama: ringkasanNama,
    Qty: totQty,
    Harga: activeItems[0].harga,
    Total: totNilai,
    Alasan: alasan,
    Kasir: USER.Nama,
    ItemsJSON: JSON.stringify(activeItems)
  }, () => {
    RJ_ITEMS = [];
    SUB_TAB = 'list';
    navigate('retur_jual', true);
  });
}

/* ============================================================================
   SETORAN KASIR & LAPORAN TUTUP SHIFT (TUNAI, QRIS, TRANSFER, PENGELUARAN)
   ============================================================================ */
function renderSetoranKasir() {
  const list = DB.SetoranKasir || [];
  const shiftDefault = CURRENT_SHIFT || 'Shift 1';

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Riwayat Setoran Kasir', list.length, 'Setoran & Tutup Shift')}
    <div id="tabPanel_form" class="acc-panel trx-screen" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="trx-layout">
        <!-- KIRI: REKAP PENJUALAN SHIFT & INPUT PENGELUARAN -->
        <div class="card">
          <div class="card-header">
            <div class="card-title"><i class="fa-solid fa-cash-register"></i> Setoran Kasir & Laporan Shift</div>
            <button type="button" class="btn btn-primary btn-sm" onclick="addPengeluaranRow()"><i class="fa-solid fa-plus"></i> Tambah Pengeluaran</button>
          </div>

          <div class="trx-top-meta">
            <div class="form-grid-12">
              <div class="form-group col-3">
                <label>No Setoran</label>
                <input id="st_NoSetoran" class="form-control" value="STR-${Date.now().toString().slice(-5)}" readonly>
              </div>
              <div class="form-group col-3">
                <label>Tanggal</label>
                <input type="date" id="st_Tanggal" class="form-control" value="${today()}" onchange="recalcSetoranKasir()">
              </div>
              <div class="form-group col-3">
                <label>Pilih Shift</label>
                <select id="st_Shift" class="form-control" onchange="recalcSetoranKasir()">
                  <option value="Shift 1" ${shiftDefault === 'Shift 1' ? 'selected' : ''}>Shift 1</option>
                  <option value="Shift 2" ${shiftDefault === 'Shift 2' ? 'selected' : ''}>Shift 2</option>
                  <option value="Shift 3" ${shiftDefault === 'Shift 3' ? 'selected' : ''}>Shift 3</option>
                </select>
              </div>
              <div class="form-group col-3">
                <label>Kasir Bertugas</label>
                <input id="st_Kasir" class="form-control" value="${USER ? USER.Nama : '-'}" readonly>
              </div>
            </div>
          </div>

          <div style="font-weight:700; font-size:12.5px; color:var(--secondary); margin:6px 0 4px;">
            1. Rincian Penjualan Shift per Metode Pembayaran (Otomatis)
          </div>
          <div class="table-wrap" style="margin-bottom:8px;">
            <table>
              <thead><tr><th>Metode Pembayaran</th><th>Tipe</th><th>Jumlah Transaksi</th><th>Total Nominal</th></tr></thead>
              <tbody id="st_RincianMetodeBody"></tbody>
            </table>
          </div>

          <div style="font-weight:700; font-size:12.5px; color:var(--secondary); margin:6px 0 4px;">
            2. Pengeluaran Kasir Selama Shift (Beli Plastik, Galon, Es, dll)
          </div>
          <div class="trx-items-wrap" style="max-height:170px; min-height:110px;">
            <table>
              <thead><tr><th>Keterangan Pengeluaran (Untuk Apa)</th><th style="width:160px;">Nominal (Rp)</th><th style="width:40px;"></th></tr></thead>
              <tbody id="st_PengeluaranBody"></tbody>
            </table>
          </div>
        </div>

        <!-- KANAN: HITUNG UANG CASH FISIK & CETAK LAPORAN SHIFT -->
        <div class="card trx-side">
          <div class="total-box">
            <div style="font-size:11px; opacity:0.85;">KAS TUNAI SEHARUSNYA DI LACI</div>
            <div class="big" id="st_KasSeharusnyaBox">Rp 0</div>
          </div>

          <div class="table-wrap">
            <table class="form-table">
              <tbody>
                <tr>
                  <td class="td-label">Modal Awal Laci</td>
                  <td><input type="number" id="st_ModalAwal" class="form-control" value="0" oninput="recalcSetoranKasir()"></td>
                </tr>
                <tr>
                  <td class="td-label">Penjualan Tunai</td>
                  <td><input id="st_TotalTunai" class="form-control" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Penjualan Non-Tunai</td>
                  <td><input id="st_TotalNonTunai" class="form-control" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Total Pengeluaran</td>
                  <td><input id="st_TotalPengeluaran" class="form-control" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Uang Cash Fisik Ada</td>
                  <td><input type="number" id="st_KasFisik" class="form-control" style="font-weight:700; border-color:var(--primary);" value="0" oninput="recalcSetoranKasir()"></td>
                </tr>
                <tr>
                  <td class="td-label">Selisih Kas</td>
                  <td><input id="st_Selisih" class="form-control" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Catatan Shift</td>
                  <td><input id="st_Catatan" class="form-control" placeholder="Opsional..."></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="form-actions">
            <button type="button" class="btn btn-success" style="flex:1; justify-content:center;" onclick="saveSetoranKasir()">
              <i class="fa-solid fa-print"></i> Simpan & Print Laporan Shift
            </button>
          </div>
        </div>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Riwayat Setoran Kasir (Laporan Shift Tersimpan)</div>
          <button class="btn btn-primary btn-sm" onclick="SETORAN_PENGELUARAN=[]; switchSubTab('form', false); recalcSetoranKasir();"><i class="fa-solid fa-plus"></i> Buat Setoran Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Setoran</th><th>Tanggal</th><th>Shift</th><th>Kasir</th><th>Total Tunai</th><th>Non-Tunai</th><th>Pengeluaran</th><th>Cash Fisik</th><th>Selisih</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoSetoran}</b></td><td>${r.Tanggal}</td><td><span class="badge badge-blue">${r.Shift}</span></td><td>${r.Kasir}</td>
                <td>${rp(r.TotalTunai)}</td><td>${rp(r.TotalNonTunai)}</td><td>${rp(r.TotalPengeluaran)}</td><td><b>${rp(r.KasFisik)}</b></td>
                <td><span class="badge ${Number(r.Selisih) === 0 ? 'badge-green' : (Number(r.Selisih) < 0 ? 'badge-red' : 'badge-amber')}">${rp(r.Selisih)}</span></td>
                <td>
                  <button class="btn btn-primary btn-sm" title="Print Laporan Shift" onclick="openSetoranReceipt('${r.ID}')"><i class="fa-solid fa-print"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('SetoranKasir','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--muted);">Belum ada riwayat setoran kasir.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  renderPengeluaranRows();
  recalcSetoranKasir();
}

function addPengeluaranRow() {
  SETORAN_PENGELUARAN.push({ keterangan: '', nominal: 0 });
  renderPengeluaranRows();
  recalcSetoranKasir();
}

function removePengeluaranRow(idx) {
  SETORAN_PENGELUARAN.splice(idx, 1);
  renderPengeluaranRows();
  recalcSetoranKasir();
}

function renderPengeluaranRows() {
  const tbody = document.getElementById('st_PengeluaranBody');
  if (!tbody) return;
  tbody.innerHTML = SETORAN_PENGELUARAN.length ? SETORAN_PENGELUARAN.map((p, idx) => `
    <tr>
      <td><input type="text" class="trx-cell-input" value="${p.keterangan}" placeholder="cth: Beli kantong kresek / air galon..." oninput="SETORAN_PENGELUARAN[${idx}].keterangan = this.value"></td>
      <td><input type="number" class="trx-cell-input" value="${p.nominal}" min="0" oninput="SETORAN_PENGELUARAN[${idx}].nominal = Number(this.value)||0; recalcSetoranKasir();"></td>
      <td><button type="button" class="btn btn-danger btn-sm" style="padding:2px 6px;" onclick="removePengeluaranRow(${idx})"><i class="fa-solid fa-xmark"></i></button></td>
    </tr>
  `).join('') : '<tr><td colspan="3" style="text-align:center; color:#94a3b8; padding:12px;">Tidak ada pengeluaran kasir. Klik "+ Tambah Pengeluaran" jika ada.</td></tr>';
}

function recalcSetoranKasir() {
  const tgl = document.getElementById('st_Tanggal')?.value || today();
  const shift = document.getElementById('st_Shift')?.value || 'Shift 1';
  const payMethods = getActivePaymentMethods();

  const trxList = (DB.Penjualan || []).filter(r =>
    String(r.TanggalFaktur || r.Tanggal || '').slice(0, 10) === tgl &&
    String(r.Shift || 'Shift 1') === shift
  );

  // Kelompokkan penjualan per metode pembayaran
  const mapMetode = {};
  payMethods.forEach(m => {
    mapMetode[m.Nama] = { nama: m.Nama, tipe: m.Tipe || (m.Nama.toLowerCase() === 'tunai' ? 'Tunai' : 'Non-Tunai'), trx: 0, total: 0 };
  });

  trxList.forEach(r => {
    const mName = r.MetodeBayar || 'Tunai';
    if (!mapMetode[mName]) {
      mapMetode[mName] = { nama: mName, tipe: mName.toLowerCase() === 'tunai' ? 'Tunai' : 'Non-Tunai', trx: 0, total: 0 };
    }
    mapMetode[mName].trx += 1;
    mapMetode[mName].total += Math.round(Number(r.Total) || 0);
  });

  const rincianArr = Object.values(mapMetode);
  const tbodyMetode = document.getElementById('st_RincianMetodeBody');
  if (tbodyMetode) {
    tbodyMetode.innerHTML = rincianArr.map(m => `
      <tr>
        <td><b>${m.nama}</b></td>
        <td><span class="badge ${m.tipe === 'Tunai' ? 'badge-green' : 'badge-blue'}">${m.tipe}</span></td>
        <td>${m.trx} trx</td>
        <td><b>${rp(m.total)}</b></td>
      </tr>
    `).join('');
  }

  const totalTunai = rincianArr.filter(m => m.tipe === 'Tunai').reduce((s, m) => s + m.total, 0);
  const totalNonTunai = rincianArr.filter(m => m.tipe !== 'Tunai').reduce((s, m) => s + m.total, 0);
  const totalPenjualan = totalTunai + totalNonTunai;
  const totalPengeluaran = Math.round(SETORAN_PENGELUARAN.reduce((s, p) => s + (Number(p.nominal) || 0), 0));
  const modalAwal = Math.round(Number(document.getElementById('st_ModalAwal')?.value) || 0);
  const kasSeharusnya = Math.round(modalAwal + totalTunai - totalPengeluaran);
  const kasFisik = Math.round(Number(document.getElementById('st_KasFisik')?.value) || 0);
  const selisih = Math.round(kasFisik - kasSeharusnya);

  if (document.getElementById('st_KasSeharusnyaBox')) document.getElementById('st_KasSeharusnyaBox').innerText = rp(kasSeharusnya);
  if (document.getElementById('st_TotalTunai')) document.getElementById('st_TotalTunai').value = rp(totalTunai);
  if (document.getElementById('st_TotalNonTunai')) document.getElementById('st_TotalNonTunai').value = rp(totalNonTunai);
  if (document.getElementById('st_TotalPengeluaran')) document.getElementById('st_TotalPengeluaran').value = rp(totalPengeluaran);
  if (document.getElementById('st_Selisih')) {
    const selEl = document.getElementById('st_Selisih');
    selEl.value = (selisih === 0 ? 'PAS (Rp 0)' : (selisih > 0 ? `+${rp(selisih)} (Lebih)` : `-${rp(Math.abs(selisih))} (Kurang)`));
    selEl.style.color = selisih === 0 ? '#16a34a' : (selisih < 0 ? '#dc2626' : '#2563eb');
  }

  return { tgl, shift, rincianArr, totalPenjualan, totalTunai, totalNonTunai, totalPengeluaran, modalAwal, kasSeharusnya, kasFisik, selisih };
}

function saveSetoranKasir() {
  const s = recalcSetoranKasir();
  const validPengeluaran = SETORAN_PENGELUARAN.filter(p => (p.keterangan || '').trim() !== '' || Number(p.nominal) > 0);

  submitCRUD('SetoranKasir', {
    ID: '',
    NoSetoran: document.getElementById('st_NoSetoran').value,
    Tanggal: s.tgl,
    Shift: s.shift,
    Kasir: USER.Nama,
    ModalAwal: s.modalAwal,
    TotalPenjualan: s.totalPenjualan,
    TotalTunai: s.totalTunai,
    TotalNonTunai: s.totalNonTunai,
    RincianMetodeJSON: JSON.stringify(s.rincianArr),
    PengeluaranJSON: JSON.stringify(validPengeluaran),
    TotalPengeluaran: s.totalPengeluaran,
    KasSeharusnya: s.kasSeharusnya,
    KasFisik: s.kasFisik,
    Selisih: s.selisih,
    Catatan: document.getElementById('st_Catatan')?.value || ''
  }, res => {
    SETORAN_PENGELUARAN = [];
    SUB_TAB = 'list';
    renderSetoranKasir();
    openSetoranReceipt(res.id);
  });
}

function openSetoranReceipt(id) {
  const r = (DB.SetoranKasir || []).find(x => x.ID === id);
  if (!r) return;
  const prt = (DB.SettingPrinter || [])[0] || { NamaToko: 'JumPos', AlamatToko: '', Telepon: '', UkuranKertas: '58mm', FooterStruk: 'Terima kasih' };
  const width = prt.UkuranKertas === '80mm' ? '300px' : (prt.UkuranKertas === 'A4' ? '500px' : '230px');
  let metodeList = []; try { metodeList = JSON.parse(r.RincianMetodeJSON || '[]'); } catch (e) {}
  let keluarList = []; try { keluarList = JSON.parse(r.PengeluaranJSON || '[]'); } catch (e) {}

  document.getElementById('receiptContent').style.width = width;
  document.getElementById('receiptContent').innerHTML = `
    <div style="text-align:center; border-bottom:1px dashed #000; padding-bottom:6px; margin-bottom:6px;">
      <b>${prt.NamaToko}</b><br>LAPORAN SETORAN SHIFT
    </div>
    <div>No: ${r.NoSetoran}<br>Tgl: ${r.Tanggal}<br>Shift: ${r.Shift}<br>Kasir: ${r.Kasir}</div>
    <div style="border-top:1px dashed #000; margin-top:6px; padding-top:6px;">
      <b>RINCIAN PENJUALAN:</b>
      ${metodeList.map(m => `<div>- ${m.nama} (${m.trx}x): <b>${rp(m.total)}</b></div>`).join('')}
      <div style="margin-top:4px;">Total Omzet: <b>${rp(r.TotalPenjualan)}</b></div>
    </div>
    <div style="border-top:1px dashed #000; margin-top:6px; padding-top:6px;">
      <b>PENGELUARAN KASIR:</b>
      ${keluarList.length ? keluarList.map(k => `<div>- ${k.keterangan || 'Pengeluaran'}: ${rp(k.nominal)}</div>`).join('') : '<div>- Tidak ada pengeluaran</div>'}
      <div>Total Keluar: <b>${rp(r.TotalPengeluaran)}</b></div>
    </div>
    <div style="border-top:1px dashed #000; border-bottom:1px dashed #000; margin:6px 0; padding:6px 0;">
      Modal Awal: ${rp(r.ModalAwal)}<br>
      Penjualan Tunai: ${rp(r.TotalTunai)}<br>
      Kas Seharusnya: <b>${rp(r.KasSeharusnya)}</b><br>
      Uang Cash Fisik: <b>${rp(r.KasFisik)}</b><br>
      Selisih: <b>${rp(r.Selisih)}</b>
      ${r.Catatan ? `<br>Catatan: ${r.Catatan}` : ''}
    </div>
    <div style="text-align:center; margin-top:8px;">Ttd Kasir: (${r.Kasir})</div>
  `;
  document.getElementById('printModal').style.display = 'flex';
}
