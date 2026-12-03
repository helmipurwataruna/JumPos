/* ============================================================================
   JS_INVENTORY.JS - RESET STOCK, STOCK OPNAME, REVISI STOCK, PO & PARETO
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
            <thead><tr><th>No Opname</th><th>Tanggal</th><th>Produk</th><th>Sistem</th><th>Fisik</th><th>Selisih</th><th>Keterangan</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.slice().reverse().map(r => `<tr>
                <td>${r.NoOpname}</td><td>${r.Tanggal}</td><td>${r.ProdukNama}</td><td>${r.StokSistem}</td><td><b>${r.StokFisik}</b></td>
                <td><span class="badge ${r.Selisih<0?'badge-red':'badge-green'}">${r.Selisih}</span></td><td>${r.Keterangan}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('StockOpname','op_','${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('StockOpname','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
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
            <thead><tr><th>No Revisi</th><th>Tanggal</th><th>Produk</th><th>Jenis</th><th>Qty</th><th>Alasan</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(r => `<tr>
                <td>${r.NoRevisi}</td><td>${r.Tanggal}</td><td>${r.ProdukNama}</td>
                <td><span class="badge ${r.Jenis==='Penambahan'?'badge-green':'badge-red'}">${r.Jenis}</span></td>
                <td><b>${r.Qty}</b></td><td>${r.Alasan}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('RevisiStock','rv_','${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('RevisiStock','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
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

/* --- 4. PO & ANALISIS PARETO --- */
function onSelectProdPO(p) {
  const hrg = document.getElementById('po_HargaEstimasi');
  const sup = document.getElementById('po_Supplier');
  if (hrg && p) hrg.value = p.HPP || 0;
  const lastSup = p ? getLastSupplierForProduct(p.ID) : '';
  if (sup && lastSup) sup.value = lastSup;
}

function renderPOPareto() {
  const list = DB.PurchaseOrder || [];
  const supOpts = (DB.Supplier || []).map(s => `<option value="${s.Nama}">${s.Nama}</option>`).join('');
  const prodOpts = (DB.Produk || []).map(p => `<option value="${p.ID}">[${p.Kode}${p.SKU ? ' | ' + p.SKU : ''}] ${p.Nama}</option>`).join('');
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Purchase Order', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Analisis Pareto (ABC) Penjualan</div></div>
        <div class="table-wrap" style="margin-bottom:12px;">
          <table class="form-table">
            <thead><tr><th>Dari Tanggal</th><th>Sampai Tanggal</th><th>Filter Supplier</th><th>Aksi</th></tr></thead>
            <tbody>
              <tr>
                <td><input type="date" id="par_start" class="form-control" value="2026-01-01"></td>
                <td><input type="date" id="par_end" class="form-control" value="2026-12-31"></td>
                <td class="td-wide"><select id="par_sup" class="form-control"><option value="">Semua Supplier</option>${supOpts}</select></td>
                <td><button class="btn btn-primary btn-sm" onclick="hitungPareto()"><i class="fa-solid fa-calculator"></i> Hitung Pareto</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="table-wrap" id="paretoResult"></div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Input Purchase Order (PO)</div></div>
        <form id="frmPO" onsubmit="savePO(event)">
          <input type="hidden" id="po_ID">
          <div class="table-wrap">
            <table class="form-table">
              <thead><tr><th>No PO</th><th>Tanggal</th><th>Supplier</th><th>Scan Barcode</th><th>Produk</th><th>Qty Order</th><th>Estimasi Harga</th><th>Pareto</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                <tr>
                  <td><input id="po_NoPO" class="form-control" value="PO-${Date.now().toString().slice(-4)}" required></td>
                  <td><input type="date" id="po_Tanggal" class="form-control" value="${today()}" required></td>
                  <td class="td-wide"><select id="po_Supplier" class="form-control">${supOpts}</select></td>
                  ${renderFormProductCells('po', prodOpts, 'po_QtyOrder', 'onSelectProdPO')}
                  <td class="td-narrow"><input type="number" id="po_QtyOrder" class="form-control" value="10" required></td>
                  <td><input type="number" id="po_HargaEstimasi" class="form-control" value="0" required></td>
                  <td><select id="po_KelasPareto" class="form-control"><option value="A">Kelas A</option><option value="B">Kelas B</option><option value="C">Kelas C</option></select></td>
                  <td><select id="po_Status" class="form-control"><option value="Diajukan">Diajukan</option><option value="Disetujui">Disetujui</option><option value="Diterima">Diterima</option></select></td>
                  <td>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save"></i> Simpan</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('frmPO').reset(); document.getElementById('po_ID').value=''; switchSubTab('form', false);">Reset</button>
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
          <div class="card-title">Daftar Purchase Order</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmPO').reset(); document.getElementById('po_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No PO</th><th>Tanggal</th><th>Supplier</th><th>Produk</th><th>Qty</th><th>Total Estimasi</th><th>Pareto</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(r => `<tr>
                <td><b>${r.NoPO}</b></td><td>${r.Tanggal}</td><td>${r.Supplier}</td><td>${r.ProdukNama}</td><td>${r.QtyOrder}</td><td>${rp(r.TotalEstimasi)}</td>
                <td><span class="badge badge-blue">Kelas ${r.KelasPareto}</span></td><td><span class="badge badge-green">${r.Status}</span></td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('PurchaseOrder','po_','${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('PurchaseOrder','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  hitungPareto();
}

function hitungPareto() {
  const s = document.getElementById('par_start').value, e = document.getElementById('par_end').value, sup = document.getElementById('par_sup').value;
  const map = {};
  (DB.Penjualan || []).filter(t => t.Tanggal >= s && t.Tanggal <= e).forEach(t => {
    let items = []; try { items = JSON.parse(t.ItemsJSON || '[]'); } catch(err) {}
    items.forEach(it => {
      if (it.isBundling) return;
      const itemSup = getLastSupplierForProduct(it.produkId) || it.supplier || '-';
      if (sup && itemSup !== sup) return;
      if (!map[it.produkId]) map[it.produkId] = { produkId: it.produkId, nama: it.nama, supplier: itemSup, qty: 0, omzet: 0 };
      map[it.produkId].qty += Number(it.qty);
      map[it.produkId].omzet += Number(it.subtotal);
    });
  });
  const arr = Object.values(map).sort((a, b) => b.omzet - a.omzet);
  const grand = arr.reduce((sum, x) => sum + x.omzet, 0) || 1;
  let cum = 0;
  const rows = arr.map(x => {
    const pct = (x.omzet / grand) * 100; cum += pct;
    const kelas = cum <= 80 ? 'A' : (cum <= 95 ? 'B' : 'C');
    const prod = (DB.Produk || []).find(p => p.ID === x.produkId);
    const hpp = prod ? prod.HPP : 0;
    return `<tr>
      <td><b>${x.nama}</b></td><td>${x.supplier}</td><td>${x.qty}</td><td>${rp(x.omzet)}</td>
      <td>${pct.toFixed(1)}%</td><td>${cum.toFixed(1)}%</td>
      <td><span class="badge ${kelas==='A'?'badge-green':(kelas==='B'?'badge-amber':'badge-red')}">Kelas ${kelas}</span></td>
      <td><button class="btn btn-primary btn-sm" onclick="isiPOFromPareto('${x.produkId}','${x.supplier}',${x.qty},${hpp},'${kelas}')">Buat PO</button></td>
    </tr>`;
  }).join('');
  document.getElementById('paretoResult').innerHTML = `<table><thead><tr><th>Produk</th><th>Supplier</th><th>Qty</th><th>Omzet</th><th>Kontribusi</th><th>Kumulatif</th><th>Pareto</th><th>Aksi</th></tr></thead><tbody>${rows || '<tr><td colspan="8" style="text-align:center;">Tidak ada data penjualan.</td></tr>'}</tbody></table>`;
}

function isiPOFromPareto(pid, sup, qty, hpp, kelas) {
  if (sup && sup !== '-') document.getElementById('po_Supplier').value = sup;
  document.getElementById('po_ProdukID').value = pid;
  syncScanFromSelect('po', '');
  document.getElementById('po_QtyOrder').value = Math.max(qty, 5);
  document.getElementById('po_HargaEstimasi').value = hpp;
  document.getElementById('po_KelasPareto').value = kelas;
  document.getElementById('frmPO').scrollIntoView({ behavior: 'smooth' });
  toast('Data Pareto disalin ke PO');
}

function savePO(e) {
  e.preventDefault();
  const pid = document.getElementById('po_ProdukID').value;
  const p = DB.Produk.find(x => x.ID === pid);
  const qty = Number(document.getElementById('po_QtyOrder').value), hrg = Number(document.getElementById('po_HargaEstimasi').value);
  submitCRUD('PurchaseOrder', {
    ID: document.getElementById('po_ID').value, NoPO: document.getElementById('po_NoPO').value,
    Tanggal: document.getElementById('po_Tanggal').value, Supplier: document.getElementById('po_Supplier').value,
    ProdukID: pid, ProdukNama: p ? p.Nama : '', QtyOrder: qty, HargaEstimasi: hrg, TotalEstimasi: qty * hrg,
    KelasPareto: document.getElementById('po_KelasPareto').value, Status: document.getElementById('po_Status').value
  });
}

