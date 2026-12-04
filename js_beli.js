/* ============================================================================
   JS_BELI.JS - INPUT PEMBELIAN MULTI-ITEM (>20 BARANG, PPN, DISKON FAKTUR),
   TERIMA BARANG DARI PO OTOMATIS & RETUR PEMBELIAN DARI RIWAYAT PEMBELIAN
   ============================================================================ */
let PB_ITEMS = [];
let EDIT_PB_ID = null;
let PENDING_RECEIVE_PO_NO = null;
let RB_ITEMS = [];

/* ============================================================================
   1. INPUT PEMBELIAN (MULTI-ITEM >20 BARANG, TERMASUK / TIDAK TERMASUK PPN)
   ============================================================================ */
function renderPembelian() {
  const list = DB.Pembelian || [];
  const supOpts = (DB.Supplier || []).map(s => `<option value="${s.Nama}">${s.Nama}</option>`).join('');

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Pembelian', list.length, 'Input Pembelian')}
    <div id="tabPanel_form" class="acc-panel trx-screen" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="trx-layout">
        <!-- KIRI: IDENTITAS FAKTUR & TABEL BARANG (>20 ITEM) -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Input Faktur Pembelian</div>
            <span class="badge badge-blue"><i class="fa-solid fa-layer-group"></i> Support &gt;20 Item Barang</span>
          </div>

          ${PENDING_RECEIVE_PO_NO ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; background:#ecfdf5; border:1px solid #6ee7b7; color:#065f46; padding:7px 10px; border-radius:8px; margin-bottom:8px; font-size:12px;">
              <span><i class="fa-solid fa-truck-ramp-box"></i> Penerimaan otomatis dari <b>${PENDING_RECEIVE_PO_NO}</b> — Status PO akan otomatis berubah menjadi <b>Diterima</b> saat faktur disimpan.</span>
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11px;" onclick="PENDING_RECEIVE_PO_NO=null; renderPembelian();">Lepas Ref PO</button>
            </div>
          ` : ''}

          <div class="trx-top-meta">
            <div class="form-grid-12">
              <div class="form-group col-3">
                <label>No Pembelian *</label>
                <input id="pb_NoPembelian" class="form-control" value="PB-${Date.now().toString().slice(-5)}" required>
              </div>
              <div class="form-group col-3">
                <label>Tanggal Input</label>
                <input type="date" id="pb_Tanggal" class="form-control" value="${today()}">
              </div>
              <div class="form-group col-3">
                <label>Tanggal Faktur *</label>
                <input type="date" id="pb_TanggalFaktur" class="form-control" value="${today()}">
              </div>
              <div class="form-group col-3">
                <label>Petugas</label>
                <input id="pb_Petugas" class="form-control" value="${USER ? USER.Nama : '-'}" readonly>
              </div>
              <div class="form-group col-6">
                <label>Supplier *</label>
                <select id="pb_Supplier" class="form-control">
                  <option value="">-- Pilih Supplier --</option>
                  ${supOpts}
                </select>
              </div>
              <div class="form-group col-6">
                <label>Status Harga Beli & PPN *</label>
                <select id="pb_TermasukPPN" class="form-control" onchange="recalcPembelianSummary()">
                  <option value="Ya">Harga Sudah Termasuk PPN (Inklusif)</option>
                  <option value="Tidak">Harga Belum Termasuk PPN (+PPN 11%)</option>
                </select>
              </div>
            </div>
          </div>

          <!-- STRIP SCAN / TAMBAH BARANG KE TABEL PEMBELIAN -->
          <div style="display:grid; grid-template-columns: 1.8fr 80px 130px auto; gap:6px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:6px 8px; margin-bottom:6px; align-items:center;">
            <input id="pb_scan" list="globalProdDatalist" class="form-control scan-input" style="height:30px; font-size:12.5px;"
              placeholder="Scan Barcode / Ketik Kode / Nama Barang (Enter)..."
              autocomplete="off"
              onkeydown="handlePBScanKey(event)"
              onchange="handlePBScanChange()">
            <input type="number" id="pb_qty" class="form-control" value="1" min="1" style="height:30px; text-align:center; font-weight:700;"
              placeholder="Qty"
              onkeydown="if(event.key==='Enter'){ event.preventDefault(); document.getElementById('pb_harga').focus(); document.getElementById('pb_harga').select(); }">
            <input type="number" id="pb_harga" class="form-control" value="0" min="0" style="height:30px; font-weight:700;"
              placeholder="Harga Beli"
              onkeydown="if(event.key==='Enter'){ event.preventDefault(); addPBItemFromStrip(); }">
            <button type="button" class="btn btn-primary btn-sm" onclick="addPBItemFromStrip()"><i class="fa-solid fa-plus"></i> Tambah</button>
          </div>

          <!-- TABEL DAFTAR ITEM PEMBELIAN (SCROLLABLE UNTUK >20 BARANG) -->
          <div class="trx-items-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:36px;">No</th>
                  <th>Kode / Nama Produk</th>
                  <th style="width:80px; text-align:center;">Qty (Pcs)</th>
                  <th style="width:125px;">Harga Beli</th>
                  <th style="width:125px;">Subtotal</th>
                  <th style="width:36px;"></th>
                </tr>
              </thead>
              <tbody id="pbItemsBody"></tbody>
            </table>
          </div>
        </div>

        <!-- KANAN: RINGKASAN FAKTUR, DISKON, PPN & SIMPAN -->
        <div class="card trx-side">
          <div class="total-box">
            <div style="display:flex; justify-content:space-between; font-size:11px; opacity:0.85;">
              <span>TOTAL FAKTUR PEMBELIAN</span>
              <span id="pb_ItemCountBadge">0 Item</span>
            </div>
            <div class="big" id="pbGrandTotal">Rp 0</div>
          </div>

          <div class="table-wrap">
            <table class="form-table">
              <tbody>
                <tr>
                  <td class="td-label">Jumlah Faktur</td>
                  <td><input id="pb_JumlahFaktur" class="form-control" value="Rp 0" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Diskon Faktur (Rp)</td>
                  <td><input type="number" id="pb_DiskonFaktur" class="form-control" value="0" min="0" oninput="recalcPembelianSummary()"></td>
                </tr>
                <tr>
                  <td class="td-label" id="pb_PPNLabel">PPN (11%)</td>
                  <td><input id="pb_PPNNominal" class="form-control" value="Rp 0" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Total Akhir</td>
                  <td><input id="pb_TotalAkhir" class="form-control" value="Rp 0" style="font-weight:700; color:var(--primary-dark);" readonly></td>
                </tr>
                <tr>
                  <td class="td-label">Keterangan</td>
                  <td><input id="pb_Keterangan" class="form-control" placeholder="No SJ / Jatuh tempo / catatan..."></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="form-actions">
            <button type="button" class="btn btn-success" style="flex:1; justify-content:center;" onclick="savePembelian()">
              <i class="fa-solid fa-save"></i> Simpan Pembelian
            </button>
            <button type="button" class="btn btn-outline" onclick="resetPembelian()">Batal</button>
          </div>
        </div>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Data Riwayat Pembelian</div>
          <button class="btn btn-primary btn-sm" onclick="resetPembelian()"><i class="fa-solid fa-plus"></i> Input Pembelian Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No Pembelian</th>
                <th>Tgl Input</th>
                <th>Tgl Faktur</th>
                <th>Supplier</th>
                <th>Daftar Barang</th>
                <th>Total Qty</th>
                <th>PPN</th>
                <th>Total Faktur</th>
                <th>Petugas</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoPembelian}</b></td>
                <td>${r.Tanggal || '-'}</td>
                <td>${r.TanggalFaktur || r.Tanggal || '-'}</td>
                <td>${r.Supplier || '-'}</td>
                <td>${r.ProdukNama || '-'}</td>
                <td>${r.Qty || 0}</td>
                <td><span class="badge ${r.TermasukPPN === 'Tidak' ? 'badge-amber' : 'badge-blue'}">${r.TermasukPPN === 'Tidak' ? '+PPN ' + rp(r.PPNNominal) : 'Inklusif'}</span></td>
                <td><b>${rp(r.Total)}</b></td>
                <td>${r.Petugas || '-'}</td>
                <td>${r.Keterangan || '-'}</td>
              </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--muted);">Belum ada data pembelian.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  renderPBItemsTable();
  if (SUB_TAB === 'form') setTimeout(() => document.getElementById('pb_scan')?.focus(), 60);
}

/* --- TERIMA BARANG DARI PO AKTIF -> OTOMATIS ISI INPUT PEMBELIAN --- */
function openPembelianFromPO(noPO) {
  const poRows = (DB.PurchaseOrder || []).filter(r => String(r.NoPO) === String(noPO));
  if (poRows.length === 0) return showAlertModal(`Data PO "${noPO}" tidak ditemukan!`);

  const first = poRows[0];
  PENDING_RECEIVE_PO_NO = noPO;
  EDIT_PB_ID = null;

  PB_ITEMS = poRows.map(r => {
    const p = (DB.Produk || []).find(x => x.ID === r.ProdukID);
    const qtyBase = Math.max(1, Number(r.QtyOrder) || 1);
    const hrgBase = Math.max(0, Math.round(Number(r.HargaEstimasi) || (p ? Number(p.HargaBeliSesudahPPN || p.HPP) : 0)));
    const cleanNama = p ? p.Nama : String(r.ProdukNama || '').replace(/\s*\(Order:.*?\)/i, '');
    return {
      produkId: r.ProdukID,
      kode: p ? p.Kode : '',
      sku: p ? (p.SKU || '') : '',
      nama: cleanNama,
      qty: qtyBase,
      harga: hrgBase,
      subtotal: Math.round(qtyBase * hrgBase)
    };
  });

  SUB_TAB = 'form';
  CURRENT_PAGE = 'pembelian';
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === 'pembelian');
  });
  renderPembelian();

  const supSel = document.getElementById('pb_Supplier');
  if (supSel && first.Supplier) {
    const hasOpt = Array.from(supSel.options).some(o => o.value === first.Supplier);
    if (!hasOpt) {
      const opt = document.createElement('option');
      opt.value = first.Supplier;
      opt.textContent = first.Supplier;
      supSel.appendChild(opt);
    }
    supSel.value = first.Supplier;
  }
  const ketEl = document.getElementById('pb_Keterangan');
  if (ketEl) ketEl.value = `Penerimaan dari ${noPO}`;
  recalcPembelianSummary();
  toast(`Memuat ${PB_ITEMS.length} item dari ${noPO} ke Input Pembelian`);
}

let SELECTED_PB_PROD = null;

function handlePBScanKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const raw = (document.getElementById('pb_scan')?.value || '').trim();
  if (!raw) return;
  const p = findProductByCodeOrBarcode(raw);
  if (!p) {
    SELECTED_PB_PROD = null;
    toast(`Produk "${raw}" tidak ditemukan!`);
    document.getElementById('pb_scan')?.select();
    return;
  }
  SELECTED_PB_PROD = p;
  document.getElementById('pb_scan').value = `${p.Kode} - ${p.Nama}`;
  const defHarga = Math.round(Number(p.HargaBeliSesudahPPN || p.HargaBeliSebelumPPN || p.HPP) || 0);
  const hrgEl = document.getElementById('pb_harga');
  if (hrgEl) hrgEl.value = defHarga;
  const qtyEl = document.getElementById('pb_qty');
  if (qtyEl) { qtyEl.value = 1; qtyEl.focus(); qtyEl.select(); }
}

function handlePBScanChange() {
  const raw = (document.getElementById('pb_scan')?.value || '').trim();
  if (!raw) return;
  const codeOnly = raw.includes(' - ') ? raw.split(' - ')[0].trim() : raw;
  const p = findProductByCodeOrBarcode(codeOnly) || findProductByCodeOrBarcode(raw);
  if (p) {
    SELECTED_PB_PROD = p;
    const defHarga = Math.round(Number(p.HargaBeliSesudahPPN || p.HargaBeliSebelumPPN || p.HPP) || 0);
    const hrgEl = document.getElementById('pb_harga');
    if (hrgEl && Number(hrgEl.value) === 0) hrgEl.value = defHarga;
  }
}

function addPBItemFromStrip() {
  const scanEl = document.getElementById('pb_scan');
  let p = SELECTED_PB_PROD;
  if (!p && scanEl && scanEl.value.trim()) {
    const raw = scanEl.value.trim();
    const codeOnly = raw.includes(' - ') ? raw.split(' - ')[0].trim() : raw;
    p = findProductByCodeOrBarcode(codeOnly) || findProductByCodeOrBarcode(raw);
  }
  if (!p) {
    toast('Pilih atau scan produk terlebih dahulu!');
    scanEl?.focus();
    return;
  }

  const qty = Math.max(1, Number(document.getElementById('pb_qty')?.value) || 1);
  const harga = Math.max(0, Math.round(Number(document.getElementById('pb_harga')?.value) || 0));

  const exist = PB_ITEMS.find(x => x.produkId === p.ID && x.harga === harga);
  if (exist) {
    exist.qty += qty;
    exist.subtotal = Math.round(exist.qty * exist.harga);
  } else {
    PB_ITEMS.push({
      produkId: p.ID,
      kode: p.Kode,
      sku: p.SKU || '',
      nama: p.Nama,
      qty: qty,
      harga: harga,
      subtotal: Math.round(qty * harga)
    });
  }

  SELECTED_PB_PROD = null;
  if (scanEl) { scanEl.value = ''; scanEl.focus(); }
  if (document.getElementById('pb_qty')) document.getElementById('pb_qty').value = 1;
  if (document.getElementById('pb_harga')) document.getElementById('pb_harga').value = 0;
  renderPBItemsTable();
}

function updatePBItemRow(idx, field, val) {
  const it = PB_ITEMS[idx];
  if (!it) return;
  if (field === 'qty') {
    it.qty = Math.max(1, Number(val) || 1);
  } else if (field === 'harga') {
    it.harga = Math.max(0, Math.round(Number(val) || 0));
  }
  it.subtotal = Math.round(it.qty * it.harga);
  renderPBItemsTable();
}

function removePBItemRow(idx) {
  PB_ITEMS.splice(idx, 1);
  renderPBItemsTable();
}

function renderPBItemsTable() {
  const tbody = document.getElementById('pbItemsBody');
  if (!tbody) return;
  tbody.innerHTML = PB_ITEMS.length ? PB_ITEMS.map((it, idx) => `
    <tr>
      <td style="text-align:center; color:var(--muted);">${idx + 1}</td>
      <td><b>${it.nama}</b><br><small style="color:var(--muted);">${it.kode}${it.sku ? ' | ' + it.sku : ''}</small></td>
      <td><input type="number" min="1" value="${it.qty}" class="trx-cell-input" style="text-align:center;" onchange="updatePBItemRow(${idx}, 'qty', this.value)"></td>
      <td><input type="number" min="0" value="${it.harga}" class="trx-cell-input" onchange="updatePBItemRow(${idx}, 'harga', this.value)"></td>
      <td><b>${rp(it.subtotal)}</b></td>
      <td><button type="button" class="btn btn-danger btn-sm" style="padding:2px 6px;" onclick="removePBItemRow(${idx})"><i class="fa-solid fa-xmark"></i></button></td>
    </tr>
  `).join('') : '<tr><td colspan="6" style="text-align:center; color:#94a3b8; padding:22px;">Belum ada barang di faktur pembelian. Scan atau ketik barang di atas (mendukung &gt;20 item).</td></tr>';

  recalcPembelianSummary();
}

function recalcPembelianSummary() {
  const jumlahFaktur = Math.round(PB_ITEMS.reduce((s, it) => s + Number(it.subtotal), 0));
  const diskonFaktur = Math.max(0, Math.round(Number(document.getElementById('pb_DiskonFaktur')?.value) || 0));
  const dppSetelahDiskon = Math.max(0, jumlahFaktur - diskonFaktur);
  const termasukPPN = document.getElementById('pb_TermasukPPN')?.value || 'Ya';

  let ppnNominal = 0;
  let totalAkhir = dppSetelahDiskon;

  if (termasukPPN === 'Tidak') {
    ppnNominal = Math.round(dppSetelahDiskon * 0.11);
    totalAkhir = Math.round(dppSetelahDiskon + ppnNominal);
    if (document.getElementById('pb_PPNLabel')) document.getElementById('pb_PPNLabel').innerText = 'PPN (+11%)';
  } else {
    const dppMurni = Math.round(dppSetelahDiskon / 1.11);
    ppnNominal = Math.max(0, dppSetelahDiskon - dppMurni);
    totalAkhir = dppSetelahDiskon;
    if (document.getElementById('pb_PPNLabel')) document.getElementById('pb_PPNLabel').innerText = 'PPN (Inklusif)';
  }

  const totQty = PB_ITEMS.reduce((s, it) => s + Number(it.qty), 0);
  if (document.getElementById('pb_ItemCountBadge')) document.getElementById('pb_ItemCountBadge').innerText = `${PB_ITEMS.length} Item (${totQty} Qty)`;
  if (document.getElementById('pbGrandTotal')) document.getElementById('pbGrandTotal').innerText = rp(totalAkhir);
  if (document.getElementById('pb_JumlahFaktur')) document.getElementById('pb_JumlahFaktur').value = rp(jumlahFaktur);
  if (document.getElementById('pb_PPNNominal')) document.getElementById('pb_PPNNominal').value = rp(ppnNominal);
  if (document.getElementById('pb_TotalAkhir')) document.getElementById('pb_TotalAkhir').value = rp(totalAkhir);

  return { jumlahFaktur, diskonFaktur, termasukPPN, ppnNominal, totalAkhir, totQty };
}

function resetPembelian() {
  PB_ITEMS = [];
  EDIT_PB_ID = null;
  PENDING_RECEIVE_PO_NO = null;
  SELECTED_PB_PROD = null;
  SUB_TAB = 'form';
  renderPembelian();
}

function savePembelian() {
  const noPb = (document.getElementById('pb_NoPembelian')?.value || '').trim();
  const supplier = (document.getElementById('pb_Supplier')?.value || '').trim();
  if (!noPb) return showAlertModal('No Pembelian wajib diisi!');
  if (!supplier) return showAlertModal('Supplier wajib dipilih!');
  if (PB_ITEMS.length === 0) return showAlertModal('Daftar barang pembelian masih kosong!');

  const s = recalcPembelianSummary();
  const ringkasanNama = PB_ITEMS.length === 1
    ? PB_ITEMS[0].nama
    : `${PB_ITEMS[0].nama} (+${PB_ITEMS.length - 1} item lainnya)`;
  const poToComplete = PENDING_RECEIVE_PO_NO;

  submitCRUD('Pembelian', {
    ID: EDIT_PB_ID || '',
    NoPembelian: noPb,
    Tanggal: document.getElementById('pb_Tanggal')?.value || today(),
    TanggalFaktur: document.getElementById('pb_TanggalFaktur')?.value || today(),
    Supplier: supplier,
    Petugas: USER ? USER.Nama : '-',
    TermasukPPN: s.termasukPPN,
    ProdukID: PB_ITEMS[0].produkId,
    ProdukNama: ringkasanNama,
    Qty: s.totQty,
    HargaBeli: PB_ITEMS[0].harga,
    JumlahFaktur: s.jumlahFaktur,
    DiskonFaktur: s.diskonFaktur,
    PPNNominal: s.ppnNominal,
    Total: s.totalAkhir,
    Keterangan: document.getElementById('pb_Keterangan')?.value || '',
    ItemsJSON: JSON.stringify(PB_ITEMS)
  }, async () => {
    PB_ITEMS = [];
    EDIT_PB_ID = null;
    PENDING_RECEIVE_PO_NO = null;
    if (poToComplete) {
      const upd = await API.updatePurchaseOrderStatus(poToComplete, 'Diterima');
      if (upd.success && upd.data) DB = upd.data;
      toast(`Pembelian tersimpan & ${poToComplete} otomatis berstatus Diterima!`);
    }
    SUB_TAB = 'list';
    navigate('pembelian', true);
  });
}

/* ============================================================================
   2. RETUR PEMBELIAN (WAJIB AMBIL DARI RIWAYAT PEMBELIAN & MULTI-ITEM >20)
   ============================================================================ */
function renderReturBeli() {
  const list = DB.ReturPembelian || [];
  const pbList = (DB.Pembelian || []).slice().reverse();

  let pbDl = document.getElementById('rbPembelianDatalist');
  if (!pbDl) {
    pbDl = document.createElement('datalist');
    pbDl.id = 'rbPembelianDatalist';
    document.body.appendChild(pbDl);
  }
  pbDl.innerHTML = pbList.map(pb => `<option value="${pb.NoPembelian}">${pb.NoPembelian} | ${pb.TanggalFaktur || pb.Tanggal} | ${pb.Supplier} (${rp(pb.Total)})</option>`).join('');

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Retur Pembelian', list.length, 'Input Retur Beli')}
    <div id="tabPanel_form" class="acc-panel trx-screen" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="trx-layout">
        <!-- KIRI: PILIH NO PEMBELIAN RIWAYAT & DAFTAR BARANG DIRETUR -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Input Retur Pembelian (Dari Riwayat Pembelian)</div>
            <button type="button" class="btn btn-outline btn-sm" onclick="returSemuaItemBeli()">Isi Retur Semua Qty</button>
          </div>

          <div class="trx-top-meta">
            <div class="form-grid-12">
              <div class="form-group col-3">
                <label>No Retur Beli</label>
                <input id="rb_NoReturBeli" class="form-control" value="RB-${Date.now().toString().slice(-4)}" readonly>
              </div>
              <div class="form-group col-3">
                <label>Tanggal Retur</label>
                <input type="date" id="rb_Tanggal" class="form-control" value="${today()}" readonly>
              </div>
              <div class="form-group col-6">
                <label>Pilih / Cari No Pembelian *</label>
                <div style="display:flex; gap:5px;">
                  <input id="rb_NoPembelian" list="rbPembelianDatalist" class="form-control scan-input"
                    placeholder="Ketik / Pilih No Pembelian (cth: PB-12345)..."
                    onkeydown="if(event.key==='Enter'){ event.preventDefault(); loadPembelianForRetur(); }"
                    onchange="loadPembelianForRetur()">
                  <button type="button" class="btn btn-primary btn-sm" onclick="loadPembelianForRetur()"><i class="fa-solid fa-magnifying-glass"></i> Ambil</button>
                </div>
              </div>
              <div class="form-group col-4">
                <label>Supplier (Otomatis dr Faktur)</label>
                <input id="rb_Supplier" class="form-control" readonly placeholder="-">
              </div>
              <div class="form-group col-8">
                <label>Alasan Retur ke Supplier *</label>
                <input id="rb_Alasan" class="form-control" placeholder="cth: Barang rusak saat pengiriman / expired / salah kirim">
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
                  <th>Harga Beli</th>
                  <th>Subtotal Retur</th>
                </tr>
              </thead>
              <tbody id="rbItemsBody">
                <tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:22px;">Pilih No Pembelian di atas untuk memuat daftar barang yang dibeli dari supplier.</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- KANAN: RINGKASAN RETUR PEMBELIAN -->
        <div class="card trx-side">
          <div class="total-box">
            <div style="font-size:11px; opacity:0.85;">TOTAL NILAI RETUR PEMBELIAN</div>
            <div class="big" id="rbGrandTotal">Rp 0</div>
          </div>
          <div class="table-wrap">
            <table class="form-table">
              <tbody>
                <tr><td class="td-label">Petugas</td><td><input class="form-control" value="${USER ? USER.Nama : '-'}" readonly></td></tr>
                <tr><td class="td-label">Total Item Diretur</td><td><input id="rb_TotalItem" class="form-control" value="0 item (0 qty)" readonly></td></tr>
                <tr><td class="td-label">Status Stok</td><td><input class="form-control" value="Otomatis Berkurang (-)" readonly></td></tr>
              </tbody>
            </table>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-primary" style="flex:1; justify-content:center;" onclick="saveRB()">
              <i class="fa-solid fa-save"></i> Simpan Retur Pembelian
            </button>
            <button type="button" class="btn btn-outline" onclick="resetReturBeli()">Reset</button>
          </div>
        </div>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Data Retur Pembelian</div>
          <button class="btn btn-primary btn-sm" onclick="resetReturBeli()"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Retur</th><th>Tanggal</th><th>No Pembelian</th><th>Supplier</th><th>Produk Diretur</th><th>Total Qty</th><th>Total Retur</th><th>Alasan</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td><b>${r.NoReturBeli}</b></td><td>${r.Tanggal}</td><td>${r.NoPembelian || '-'}</td><td>${r.Supplier}</td>
                <td>${r.ProdukNama}</td><td>${r.Qty}</td><td><b>${rp(r.Total)}</b></td><td>${r.Alasan || '-'}</td>
              </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">Belum ada data retur pembelian.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  renderRBItemsTable();
}

function loadPembelianForRetur() {
  const noPb = (document.getElementById('rb_NoPembelian')?.value || '').trim();
  if (!noPb) return;
  const pb = (DB.Pembelian || []).find(x => String(x.NoPembelian).trim().toLowerCase() === noPb.toLowerCase());
  if (!pb) {
    RB_ITEMS = [];
    document.getElementById('rb_Supplier').value = '';
    renderRBItemsTable();
    return showAlertModal(`No Pembelian "${noPb}" tidak ditemukan di riwayat pembelian! Retur pembelian wajib diambil dari faktur pembelian yang ada.`, 'Faktur Tidak Ditemukan');
  }

  document.getElementById('rb_NoPembelian').value = pb.NoPembelian;
  document.getElementById('rb_Supplier').value = pb.Supplier || '-';

  let pbItems = [];
  try { pbItems = JSON.parse(pb.ItemsJSON || '[]'); } catch (e) {}
  if (!pbItems.length && pb.ProdukID) {
    pbItems = [{
      produkId: pb.ProdukID,
      kode: '',
      nama: pb.ProdukNama,
      qty: Number(pb.Qty) || 1,
      harga: Math.round(Number(pb.HargaBeli) || 0)
    }];
  }

  RB_ITEMS = pbItems.map(it => ({
    produkId: it.produkId,
    kode: it.kode || '',
    nama: it.nama,
    qtyBeli: Number(it.qty) || 1,
    qtyRetur: 0,
    harga: Math.round(Number(it.harga) || 0)
  }));

  renderRBItemsTable();
  toast(`Memuat ${RB_ITEMS.length} item dari Pembelian ${pb.NoPembelian}`);
}

function returSemuaItemBeli() {
  if (RB_ITEMS.length === 0) return showAlertModal('Pilih No Pembelian terlebih dahulu!');
  RB_ITEMS.forEach(it => { it.qtyRetur = it.qtyBeli; });
  renderRBItemsTable();
}

function updateRBQty(idx, val) {
  const it = RB_ITEMS[idx];
  if (!it) return;
  it.qtyRetur = Math.max(0, Math.min(it.qtyBeli, Number(val) || 0));
  renderRBItemsTable();
}

function renderRBItemsTable() {
  const tbody = document.getElementById('rbItemsBody');
  if (!tbody) return;
  tbody.innerHTML = RB_ITEMS.length ? RB_ITEMS.map((it, idx) => {
    const sub = Math.round(it.qtyRetur * it.harga);
    return `
      <tr style="${it.qtyRetur > 0 ? 'background:#fef2f2;' : ''}">
        <td><b>${it.nama}</b><br><small style="color:var(--muted);">${it.kode}</small></td>
        <td style="text-align:center;"><b>${it.qtyBeli}</b></td>
        <td style="width:90px;"><input type="number" min="0" max="${it.qtyBeli}" value="${it.qtyRetur}" class="trx-cell-input" style="text-align:center; font-weight:700;" onchange="updateRBQty(${idx}, this.value)"></td>
        <td>${rp(it.harga)}</td>
        <td><b>${rp(sub)}</b></td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:22px;">Pilih No Pembelian di atas untuk memuat daftar barang yang dibeli dari supplier.</td></tr>';

  const activeItems = RB_ITEMS.filter(x => x.qtyRetur > 0);
  const totNilai = Math.round(activeItems.reduce((s, x) => s + (x.qtyRetur * x.harga), 0));
  const totQty = activeItems.reduce((s, x) => s + x.qtyRetur, 0);

  if (document.getElementById('rbGrandTotal')) document.getElementById('rbGrandTotal').innerText = rp(totNilai);
  if (document.getElementById('rb_TotalItem')) document.getElementById('rb_TotalItem').value = `${activeItems.length} item (${totQty} qty)`;
}

function resetReturBeli() {
  RB_ITEMS = [];
  SUB_TAB = 'form';
  renderReturBeli();
}

function saveRB() {
  const noPb = (document.getElementById('rb_NoPembelian')?.value || '').trim();
  const pb = (DB.Pembelian || []).find(x => String(x.NoPembelian).trim().toLowerCase() === noPb.toLowerCase());
  if (!pb) return showAlertModal('No Pembelian wajib dipilih dari riwayat pembelian yang valid!');

  const activeItems = RB_ITEMS.filter(x => x.qtyRetur > 0).map(x => ({
    produkId: x.produkId,
    kode: x.kode,
    nama: x.nama,
    qty: x.qtyRetur,
    harga: x.harga,
    subtotal: Math.round(x.qtyRetur * x.harga)
  }));
  if (activeItems.length === 0) return showAlertModal('Isi minimal 1 barang dengan Qty Retur > 0!');

  const alasan = (document.getElementById('rb_Alasan')?.value || '').trim();
  if (!alasan) return showAlertModal('Alasan retur pembelian wajib diisi!');

  const totQty = activeItems.reduce((s, x) => s + x.qty, 0);
  const totNilai = Math.round(activeItems.reduce((s, x) => s + x.subtotal, 0));
  const ringkasanNama = activeItems.length === 1
    ? activeItems[0].nama
    : `${activeItems[0].nama} (+${activeItems.length - 1} item lainnya)`;

  submitCRUD('ReturPembelian', {
    ID: '',
    NoReturBeli: document.getElementById('rb_NoReturBeli').value,
    Tanggal: today(),
    NoPembelian: pb.NoPembelian,
    Supplier: pb.Supplier || '-',
    Petugas: USER ? USER.Nama : '-',
    ProdukID: activeItems[0].produkId,
    ProdukNama: ringkasanNama,
    Qty: totQty,
    HargaBeli: activeItems[0].harga,
    Total: totNilai,
    Alasan: alasan,
    ItemsJSON: JSON.stringify(activeItems)
  }, () => {
    RB_ITEMS = [];
    SUB_TAB = 'list';
    navigate('retur_beli', true);
  });
}
