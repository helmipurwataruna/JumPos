/* ============================================================================
   JS_JUAL.JS - KASIR PENJUALAN (PROMO, BUNDLING, GROSIR, KONTROL STOK, STRUK)
   & RETUR JUAL
   ============================================================================ */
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
  const hargaNormal = Number(p.HargaJualSesudahPPN || p.HargaNormal) || 0;
  const activePromo = getActivePromoForProduct(p.ID);
  if (activePromo && Number(activePromo.HargaPromo) > 0) {
    const hp = Number(activePromo.HargaPromo);
    return { hargaSatuan: hp, subtotal: hp * qty, info: `Promo (${activePromo.NamaPromo})` };
  }
  let gList = [];
  try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}
  if (gList.length > 0) {
    const matched = gList
      .filter(g => Number(g.isi) > 0 && qty >= Number(g.isi) && Number(g.hargaSatuan) > 0)
      .sort((a, b) => Number(b.isi) - Number(a.isi))[0];
    if (matched) {
      const hs = Number(matched.hargaSatuan);
      return { hargaSatuan: hs, subtotal: hs * qty, info: `Grosir ${matched.kemasan} (≥${matched.isi})` };
    }
  }
  return { hargaSatuan: hargaNormal, subtotal: hargaNormal * qty, info: 'Normal' };
}

function renderKasir() {
  const list = DB.Penjualan || [];
  const custOpts = (DB.Customer || []).map(c => {
    const disc = typeof getGroupDiscount === 'function' ? getGroupDiscount(c.Kelompok) : (Number(c.DiskonPersen) || 0);
    return `<option value="${c.ID}">${c.Nama} (${c.Kelompok} - Diskon ${disc}%)</option>`;
  }).join('');
  const activeBundles = (DB.Bundling || []).filter(b => b.Status === 'Aktif');
  const policy = typeof getStockSellPolicy === 'function' ? getStockSellPolicy() : 'block';

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Riwayat Penjualan', list.length, 'Kasir Penjualan')}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="pos-grid">
        <div class="card">
          <div class="card-header">
            <div class="card-title">${EDIT_POS_ID ? 'Edit Transaksi Kasir' : 'Input Item Penjualan'}</div>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <span class="badge ${policy === 'block' ? 'badge-red' : 'badge-amber'}" style="cursor:pointer;" onclick="navigate('setting_stok')" title="Klik untuk ubah aturan stok">
                ${policy === 'block' ? 'Stok <= 0: Diblokir' : 'Stok <= 0: Peringatan'}
              </span>
              <span class="kbd-hint">F2: Scan</span><span class="kbd-hint">F4: Bayar</span>
            </div>
          </div>
          <div class="table-wrap" style="margin-bottom:10px;">
            <table class="form-table">
              <thead><tr><th><i class="fa-solid fa-barcode"></i> Scan Barcode / Kode / SKU / Paket Bundling (Enter)</th><th style="width:120px;">Qty (Enter)</th></tr></thead>
              <tbody>
                <tr>
                  <td class="td-wide"><input id="pos_scan" list="globalProdDatalist" class="form-control scan-input" placeholder="Scan barcode atau ketik Kode / SKU / Nama..." autocomplete="off" onkeydown="handlePosScanKey(event)" onchange="handlePosScanChange()"></td>
                  <td class="td-narrow"><input type="number" id="pos_qty" class="form-control" value="1" min="1" style="font-weight:700; text-align:center;" onkeydown="handlePosQtyKey(event)"></td>
                </tr>
              </tbody>
            </table>
          </div>
          ${activeBundles.length > 0 ? `
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
              <span style="font-size:12px; font-weight:600; color:var(--muted);"><i class="fa-solid fa-boxes-packing"></i> Bundling:</span>
              ${activeBundles.map(b => `<button type="button" class="btn btn-outline btn-sm" style="border-color:#93c5fd; background:#eff6ff; color:#1e40af;" onclick="quickAddBundlingToCart('${b.ID}')">+ ${b.NamaBundling} (${rp(b.HargaBundling)})</button>`).join('')}
            </div>
          ` : ''}
          <div id="pos_scan_preview" class="pos-preview-bar"><span><i class="fa-solid fa-circle-info"></i> Scan barcode atau ketik kode/SKU lalu tekan <b>Enter</b>, isi Qty lalu <b>Enter</b>.</span></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Produk / Paket</th><th>Qty</th><th>Harga</th><th>Info Promo</th><th>Subtotal</th><th></th></tr></thead>
              <tbody id="posCartBody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Pembayaran</div></div>
          <div class="total-box"><div style="font-size:12px; opacity:0.8;">TOTAL TAGIHAN</div><div class="big" id="posGrandTotal">Rp 0</div></div>
          <div class="table-wrap">
            <table class="form-table">
              <tbody>
                <tr><td class="td-label">No Faktur</td><td><input id="pos_faktur" class="form-control" value="INV-${Date.now().toString().slice(-6)}"></td></tr>
                <tr><td class="td-label">Tanggal</td><td><input type="date" id="pos_tgl" class="form-control" value="${today()}"></td></tr>
                <tr><td class="td-label">Customer</td><td><select id="pos_cust" class="form-control" onchange="updatePosSummary()"><option value="">Umum (0%)</option>${custOpts}</select></td></tr>
                <tr><td class="td-label">Subtotal</td><td><input id="pos_sub" class="form-control" readonly></td></tr>
                <tr><td class="td-label">Diskon Customer</td><td><input id="pos_disc" class="form-control" readonly></td></tr>
                <tr><td class="td-label">Bayar (Rp)</td><td><input type="number" id="pos_bayar" class="form-control" oninput="updatePosSummary()" onkeydown="if(event.key==='Enter'){ event.preventDefault(); savePenjualan(); }" value="0"></td></tr>
                <tr><td class="td-label">Kembalian</td><td><input id="pos_kembali" class="form-control" readonly></td></tr>
              </tbody>
            </table>
          </div>
          <div class="form-actions">
            <button class="btn btn-success" style="flex:1; justify-content:center;" onclick="savePenjualan()"><i class="fa-solid fa-check"></i> Simpan & Cetak Struk</button>
            <button class="btn btn-outline" onclick="resetKasir()">Batal</button>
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
            <thead><tr><th>No Faktur</th><th>Tanggal</th><th>Customer</th><th>Kasir</th><th>Subtotal</th><th>Diskon</th><th>Total</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoFaktur}</b></td><td>${r.Tanggal}</td><td>${r.CustomerNama}</td><td>${r.Kasir}</td>
                <td>${rp(r.Subtotal)}</td><td>${rp(r.DiskonNominal)} (${r.DiskonPersen}%)</td><td><b>${rp(r.Total)}</b></td>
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

document.addEventListener('keydown', function(e) {
  if (CURRENT_PAGE !== 'kasir' || SUB_TAB !== 'form') return;
  if (e.key === 'F2') { e.preventDefault(); const el = document.getElementById('pos_scan'); if (el) { el.focus(); el.select(); } }
  else if (e.key === 'F4') { e.preventDefault(); const el = document.getElementById('pos_bayar'); if (el) { el.focus(); el.select(); } }
});

function setPosPreviewItem(item) {
  SELECTED_POS_ITEM = item;
  const box = document.getElementById('pos_scan_preview');
  const qtyEl = document.getElementById('pos_qty');
  if (!box) return;
  if (!item) {
    box.className = 'pos-preview-bar';
    box.innerHTML = `<span><i class="fa-solid fa-circle-info"></i> Scan barcode atau ketik kode/SKU lalu tekan <b>Enter</b>, isi Qty lalu <b>Enter</b>.</span>`;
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

    // Validasi stok komponen bundling
    for (const comp of bItems) {
      const check = validateStockBeforeCartChange(comp.produkId, (Number(comp.qty) || 1) * newQty);
      if (!check.ok) return;
    }

    if (exist) { exist.qty = newQty; exist.subtotal = Number(bd.HargaBundling) * newQty; }
    else POS_CART.push({ isBundling: true, bundlingId: bd.ID, produkId: bd.ID, kode: bd.KodeBundling, sku: bd.Barcode || '', nama: bd.NamaBundling, kategori: 'Bundling', supplier: 'Bundling', tipe: 'Bundling', qty: newQty, harga: Number(bd.HargaBundling), subtotal: Number(bd.HargaBundling) * newQty, info: 'Paket Bundling', bundleItems: bItems });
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
    item.qty = newQty; item.subtotal = item.harga * newQty;
  } else {
    const check = validateStockBeforeCartChange(item.produkId, newQty);
    if (!check.ok) { renderPosCart(); return; }
    const p = (DB.Produk || []).find(x => x.ID === item.produkId);
    if (p) { const calc = hitungHargaProduk(p, newQty); item.qty = newQty; item.harga = calc.hargaSatuan; item.subtotal = calc.subtotal; item.info = calc.info; }
    else { item.qty = newQty; item.subtotal = item.harga * newQty; }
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
        <td style="width:85px;"><input type="number" min="1" value="${it.qty}" class="form-control" style="padding:4px 6px; width:72px; text-align:center;" onchange="updatePosCartQty(${idx}, this.value)"></td>
        <td>${rp(it.harga)}</td>
        <td><span class="badge ${it.isBundling ? 'badge-amber' : 'badge-green'}">${it.info}</span></td>
        <td><b>${rp(it.subtotal)}</b></td>
        <td><button class="btn btn-danger btn-sm" onclick="removePosCart(${idx})"><i class="fa-solid fa-xmark"></i></button></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;">Keranjang masih kosong</td></tr>';
  updatePosSummary();
}

function updatePosSummary() {
  const sub = POS_CART.reduce((s, it) => s + Number(it.subtotal), 0);
  const cid = document.getElementById('pos_cust')?.value;
  const cust = (DB.Customer || []).find(c => c.ID === cid);
  const discPct = cust ? (typeof getGroupDiscount === 'function' ? getGroupDiscount(cust.Kelompok) : Number(cust.DiskonPersen)) : 0;
  const discNom = Math.round(sub * discPct / 100);
  const total = sub - discNom;
  const bayar = Number(document.getElementById('pos_bayar')?.value) || 0;
  const kembali = bayar - total;
  if (document.getElementById('pos_sub')) {
    document.getElementById('pos_sub').value = rp(sub);
    document.getElementById('pos_disc').value = `${rp(discNom)} (${discPct}%)`;
    document.getElementById('posGrandTotal').innerText = rp(total);
    document.getElementById('pos_kembali').value = rp(kembali > 0 ? kembali : 0);
  }
  return { sub, cust, discPct, discNom, total, bayar, kembali };
}

function executeSavePenjualan() {
  const s = updatePosSummary();
  submitCRUD('Penjualan', {
    ID: EDIT_POS_ID || '', NoFaktur: document.getElementById('pos_faktur').value,
    Tanggal: document.getElementById('pos_tgl').value, Kasir: USER.Nama,
    CustomerID: s.cust ? s.cust.ID : '', CustomerNama: s.cust ? s.cust.Nama : 'Umum',
    DiskonPersen: s.discPct, Subtotal: s.sub, DiskonNominal: s.discNom, Total: s.total,
    Bayar: s.bayar, Kembali: s.kembali > 0 ? s.kembali : 0, ItemsJSON: JSON.stringify(POS_CART)
  }, res => {
    POS_CART = []; EDIT_POS_ID = null; SELECTED_POS_ITEM = null; SUB_TAB = 'form';
    renderKasir();
    openReceipt(res.id);
  });
}

function savePenjualan() {
  if (POS_CART.length === 0) return showAlertModal('Keranjang masih kosong!');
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
  try { POS_CART = JSON.parse(r.ItemsJSON || '[]'); } catch(e) { POS_CART = []; }
  renderKasir();
  document.getElementById('pos_faktur').value = r.NoFaktur;
  document.getElementById('pos_tgl').value = r.Tanggal;
  document.getElementById('pos_cust').value = r.CustomerID;
  document.getElementById('pos_bayar').value = r.Bayar;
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
    <div>No: ${r.NoFaktur}<br>Tgl: ${r.Tanggal}<br>Kasir: ${r.Kasir}<br>Cust: ${r.CustomerNama}</div>
    <div style="border-top:1px dashed #000; border-bottom:1px dashed #000; margin:8px 0; padding:6px 0;">
      ${items.map(it => `<div>${it.nama}<br>${it.qty} x ${rp(it.harga)} = <b>${rp(it.subtotal)}</b></div>`).join('')}
    </div>
    <div>Subtotal: ${rp(r.Subtotal)}<br>Diskon: ${rp(r.DiskonNominal)}<br><b>TOTAL: ${rp(r.Total)}</b><br>Bayar: ${rp(r.Bayar)}<br>Kembali: ${rp(r.Kembali)}</div>
    <div style="text-align:center; border-top:1px dashed #000; margin-top:8px; padding-top:8px;">${prt.FooterStruk}</div>
  `;
  document.getElementById('printModal').style.display = 'flex';
}

/* --- RETUR PENJUALAN --- */
function onSelectProdRJ(p) {
  const hrg = document.getElementById('rj_Harga');
  if (hrg && p) hrg.value = p.HargaJualSesudahPPN || p.HargaNormal || 0;
}

function renderReturJual() {
  const list = DB.ReturPenjualan || [];
  const prodOpts = (DB.Produk || []).map(p => `<option value="${p.ID}">[${p.Kode}${p.SKU ? ' | ' + p.SKU : ''}] ${p.Nama}</option>`).join('');
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Retur Penjualan', list.length, 'Input Retur Jual')}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Input Kasir Retur Penjualan</div></div>
        <form id="frmRJ" onsubmit="saveRJ(event)">
          <input type="hidden" id="rj_ID">
          <div class="table-wrap">
            <table class="form-table">
              <thead><tr><th>No Retur</th><th>Tanggal</th><th>No Faktur</th><th>Scan Barcode</th><th>Produk</th><th>Qty</th><th>Harga</th><th>Alasan</th><th>Aksi</th></tr></thead>
              <tbody>
                <tr>
                  <td><input id="rj_NoRetur" class="form-control" value="RJ-${Date.now().toString().slice(-4)}" required></td>
                  <td><input type="date" id="rj_Tanggal" class="form-control" value="${today()}" required></td>
                  <td><input id="rj_NoFaktur" class="form-control" placeholder="INV-..." required></td>
                  ${renderFormProductCells('rj', prodOpts, 'rj_Qty', 'onSelectProdRJ')}
                  <td class="td-narrow"><input type="number" id="rj_Qty" class="form-control" value="1" required></td>
                  <td><input type="number" id="rj_Harga" class="form-control" value="0" required></td>
                  <td class="td-wide"><input id="rj_Alasan" class="form-control" placeholder="Alasan retur"></td>
                  <td>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save"></i> Simpan</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('frmRJ').reset(); document.getElementById('rj_ID').value=''; switchSubTab('form', false);">Reset</button>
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
          <div class="card-title">Data Retur Penjualan</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmRJ').reset(); document.getElementById('rj_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Retur</th><th>Tanggal</th><th>No Faktur</th><th>Produk</th><th>Qty</th><th>Total</th><th>Alasan</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(r => `<tr>
                <td>${r.NoRetur}</td><td>${r.Tanggal}</td><td>${r.NoFaktur}</td><td>${r.ProdukNama}</td><td>${r.Qty}</td><td>${rp(r.Total)}</td><td>${r.Alasan}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('ReturPenjualan','rj_','${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('ReturPenjualan','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function saveRJ(e) {
  e.preventDefault();
  const pid = document.getElementById('rj_ProdukID').value;
  const p = DB.Produk.find(x => x.ID === pid);
  const qty = Number(document.getElementById('rj_Qty').value), hrg = Number(document.getElementById('rj_Harga').value);
  submitCRUD('ReturPenjualan', {
    ID: document.getElementById('rj_ID').value, NoRetur: document.getElementById('rj_NoRetur').value,
    Tanggal: document.getElementById('rj_Tanggal').value, NoFaktur: document.getElementById('rj_NoFaktur').value,
    ProdukID: pid, ProdukNama: p ? p.Nama : '', Qty: qty, Harga: hrg, Total: qty * hrg,
    Alasan: document.getElementById('rj_Alasan').value, Kasir: USER.Nama
  });
}
