/* ============================================================================
   JS_LAPORAN.JS - LAPORAN LENGKAP (SHIFT & METODE BAYAR), SETTING PEMBAYARAN,
   PRINTER, USER AKSES & GANTI PASSWORD
   ============================================================================ */

/* --- 1. LAPORAN KASIR (FILTER TANGGAL, KASIR, SHIFT & METODE BAYAR) --- */
function renderLapKasir() {
  const users = [...new Set((DB.Penjualan || []).map(x => x.Kasir).filter(Boolean))];
  const payMethods = (DB.MetodePembayaran || []).map(m => m.Nama);
  const allMetodes = [...new Set(['Tunai', 'QRIS', 'TF Bank BNI', ...payMethods])];

  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Laporan Kasir (Per Shift & Metode Pembayaran)</div>
        <button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapKasir','Laporan_Kasir')"><i class="fa-solid fa-file-excel"></i> Export CSV</button>
      </div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="form-group"><label>Dari Tanggal</label><input type="date" id="lk_d1" class="form-control" value="${today()}"></div>
        <div class="form-group"><label>Sampai Tanggal</label><input type="date" id="lk_d2" class="form-control" value="${today()}"></div>
        <div class="form-group"><label>Shift</label>
          <select id="lk_shift" class="form-control">
            <option value="">-- Semua Shift --</option>
            <option value="Shift 1">Shift 1</option>
            <option value="Shift 2">Shift 2</option>
            <option value="Shift 3">Shift 3</option>
          </select>
        </div>
        <div class="form-group"><label>Metode Bayar</label>
          <select id="lk_metode" class="form-control">
            <option value="">-- Semua Metode --</option>
            ${allMetodes.map(m => `<option value="${m}">${m}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Kasir</label>
          <select id="lk_kasir" class="form-control">
            <option value="">-- Semua Kasir --</option>
            ${users.map(u => `<option value="${u}">${u}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="justify-content:end;"><button class="btn btn-primary" onclick="filterLapKasir()">Tampilkan</button></div>
      </div>
      <div id="lk_summary" style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px;"></div>
      <div class="table-wrap">
        <table id="tblLapKasir">
          <thead><tr><th>No Invoice</th><th>Tanggal</th><th>Shift</th><th>Kasir</th><th>Customer</th><th>Metode</th><th>Total</th></tr></thead>
          <tbody id="lk_body"></tbody>
        </table>
      </div>
    </div>
  `;
  filterLapKasir();
}

function filterLapKasir() {
  const d1 = document.getElementById('lk_d1').value;
  const d2 = document.getElementById('lk_d2').value;
  const shift = document.getElementById('lk_shift').value;
  const metode = document.getElementById('lk_metode').value;
  const k = document.getElementById('lk_kasir').value;

  const rows = (DB.Penjualan || []).filter(r =>
    (!d1 || r.Tanggal >= d1) &&
    (!d2 || r.Tanggal <= d2) &&
    (!shift || (r.Shift || 'Shift 1') === shift) &&
    (!metode || (r.MetodeBayar || 'Tunai') === metode) &&
    (!k || r.Kasir === k)
  );

  const totAll = Math.round(rows.reduce((s, r) => s + Number(r.Total || 0), 0));
  const byMetode = {};
  rows.forEach(r => {
    const m = r.MetodeBayar || 'Tunai';
    byMetode[m] = (byMetode[m] || 0) + Math.round(Number(r.Total) || 0);
  });

  const sumEl = document.getElementById('lk_summary');
  if (sumEl) {
    sumEl.innerHTML = `
      <span class="badge badge-blue" style="font-size:12px; padding:6px 10px;">Total Omzet: <b>${rp(totAll)}</b> (${rows.length} Trx)</span>
      ${Object.entries(byMetode).map(([m, val]) => `<span class="badge badge-green" style="font-size:12px; padding:6px 10px;">${m}: <b>${rp(val)}</b></span>`).join('')}
    `;
  }

  document.getElementById('lk_body').innerHTML = rows.map(r => `
    <tr>
      <td><b>${r.NoFaktur}</b></td>
      <td>${r.Tanggal}</td>
      <td><span class="badge badge-blue">${r.Shift || 'Shift 1'}</span></td>
      <td>${r.Kasir}</td>
      <td>${r.CustomerNama}</td>
      <td><span class="badge badge-green">${r.MetodeBayar || 'Tunai'}</span></td>
      <td><b>${rp(r.Total)}</b></td>
    </tr>
  `).join('') + `<tr style="background:#f1f5f9;font-weight:700;"><td colspan="6">TOTAL OMZET KASIR</td><td>${rp(totAll)}</td></tr>`;
}

/* --- 2. LAPORAN PENJUALAN PER PERIODE --- */
function renderLapPenjualan() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Laporan Penjualan per Periode</div>
        <button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapJual','Laporan_Penjualan')"><i class="fa-solid fa-file-excel"></i> Export CSV</button>
      </div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="form-group"><label>Dari Tanggal</label><input type="date" id="lp_d1" class="form-control" value="${today()}"></div>
        <div class="form-group"><label>Sampai Tanggal</label><input type="date" id="lp_d2" class="form-control" value="${today()}"></div>
        <div class="form-group" style="justify-content:end;"><button class="btn btn-primary" onclick="filterLapPenjualan()">Filter Periode</button></div>
      </div>
      <div class="table-wrap">
        <table id="tblLapJual">
          <thead><tr><th>No Invoice</th><th>Tanggal</th><th>Shift</th><th>Customer</th><th>Subtotal</th><th>Diskon</th><th>Total</th><th>Metode</th></tr></thead>
          <tbody id="lp_body"></tbody>
        </table>
      </div>
    </div>
  `;
  filterLapPenjualan();
}

function filterLapPenjualan() {
  const d1 = document.getElementById('lp_d1').value, d2 = document.getElementById('lp_d2').value;
  const rows = (DB.Penjualan || []).filter(r => (!d1 || r.Tanggal >= d1) && (!d2 || r.Tanggal <= d2));
  const tot = Math.round(rows.reduce((s, r) => s + Number(r.Total || 0), 0));
  document.getElementById('lp_body').innerHTML = rows.map(r => `
    <tr>
      <td><b>${r.NoFaktur}</b></td>
      <td>${r.Tanggal}</td>
      <td><span class="badge badge-blue">${r.Shift || 'Shift 1'}</span></td>
      <td>${r.CustomerNama}</td>
      <td>${rp(r.Subtotal)}</td>
      <td>${rp(r.DiskonNominal)}</td>
      <td><b>${rp(r.Total)}</b></td>
      <td>${r.MetodeBayar || 'Tunai'}</td>
    </tr>
  `).join('') + `<tr style="background:#f1f5f9;font-weight:700;"><td colspan="6">GRAND TOTAL</td><td colspan="2">${rp(tot)}</td></tr>`;
}

/* --- 3. LAPORAN BARANG TERJUAL (KATEGORI / SUPPLIER) --- */
function renderLapBarang() {
  const kats = [...new Set((DB.Produk || []).map(x => x.Kategori).filter(Boolean))];
  const sups = [...new Set((DB.Supplier || []).map(x => x.Nama).filter(Boolean))];
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Laporan Barang Terjual (per Kategori / Supplier)</div>
        <button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapBrg','Barang_Terjual')"><i class="fa-solid fa-file-excel"></i> Export CSV</button>
      </div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="form-group"><label>Dari Tanggal</label><input type="date" id="lb_d1" class="form-control" value="${today()}"></div>
        <div class="form-group"><label>Sampai Tanggal</label><input type="date" id="lb_d2" class="form-control" value="${today()}"></div>
        <div class="form-group"><label>Filter Kategori</label><select id="lb_kat" class="form-control"><option value="">-- Semua Kategori --</option>${kats.map(c => `<option value="${c}">${c}</option>`).join('')}</select></div>
        <div class="form-group"><label>Filter Supplier</label><select id="lb_sup" class="form-control"><option value="">-- Semua Supplier --</option>${sups.map(s => `<option value="${s}">${s}</option>`).join('')}</select></div>
        <div class="form-group" style="justify-content:end;"><button class="btn btn-primary" onclick="filterLapBarang()">Tampilkan</button></div>
      </div>
      <div class="table-wrap"><table id="tblLapBrg"><thead><tr><th>Produk</th><th>Kategori</th><th>Supplier</th><th>Qty Terjual</th><th>Total Penjualan</th></tr></thead><tbody id="lb_body"></tbody></table></div>
    </div>
  `;
  filterLapBarang();
}

function filterLapBarang() {
  const d1 = document.getElementById('lb_d1').value, d2 = document.getElementById('lb_d2').value;
  const kat = document.getElementById('lb_kat').value, sup = document.getElementById('lb_sup').value;
  const map = {};
  (DB.Penjualan || []).filter(r => (!d1 || r.Tanggal >= d1) && (!d2 || r.Tanggal <= d2)).forEach(r => {
    let items = []; try { items = JSON.parse(r.ItemsJSON || '[]'); } catch (e) {}
    items.forEach(it => {
      const itemSup = it.supplier || getLastSupplierForProduct(it.produkId) || 'Umum';
      if (kat && it.kategori !== kat) return;
      if (sup && itemSup !== sup) return;
      if (!map[it.nama]) map[it.nama] = { nama: it.nama, kat: it.kategori || '-', sup: itemSup, qty: 0, tot: 0 };
      map[it.nama].qty += Number(it.qty);
      map[it.nama].tot += Math.round(Number(it.subtotal));
    });
  });
  const arr = Object.values(map);
  document.getElementById('lb_body').innerHTML = arr.map(x => `<tr><td><b>${x.nama}</b></td><td>${x.kat}</td><td>${x.sup}</td><td>${x.qty}</td><td><b>${rp(x.tot)}</b></td></tr>`).join('') || '<tr><td colspan="5">Tidak ada data.</td></tr>';
}

/* --- 4. LAPORAN PENJUALAN PER CUSTOMER --- */
function renderLapCustomer() {
  const custs = (DB.Customer || []).map(c => c.Nama);
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Penjualan per Customer</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapCust','Penjualan_Customer')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="form-group"><label>Customer</label><select id="lc_cust" class="form-control"><option value="">-- Semua Customer --</option><option value="Umum">Umum</option>${custs.map(c => `<option value="${c}">${c}</option>`).join('')}</select></div>
        <div class="form-group" style="justify-content:end;"><button class="btn btn-primary" onclick="filterLapCust()">Tampilkan</button></div>
      </div>
      <div class="table-wrap"><table id="tblLapCust"><thead><tr><th>No Invoice</th><th>Tanggal</th><th>Customer</th><th>Diskon</th><th>Total Belanja</th></tr></thead><tbody id="lc_body"></tbody></table></div>
    </div>
  `;
  filterLapCust();
}

function filterLapCust() {
  const c = document.getElementById('lc_cust').value;
  const rows = (DB.Penjualan || []).filter(r => !c || r.CustomerNama === c);
  const tot = Math.round(rows.reduce((s, r) => s + Number(r.Total || 0), 0));
  document.getElementById('lc_body').innerHTML = rows.map(r => `<tr><td>${r.NoFaktur}</td><td>${r.Tanggal}</td><td><b>${r.CustomerNama}</b></td><td>${rp(r.DiskonNominal)}</td><td><b>${rp(r.Total)}</b></td></tr>`).join('') + `<tr style="background:#f1f5f9;font-weight:700;"><td colspan="4">TOTAL BELANJA CUSTOMER</td><td>${rp(tot)}</td></tr>`;
}

/* --- 5. LAPORAN MUTASI / KARTU STOK --- */
function renderLapMutasi() {
  const prods = (DB.Produk || []).filter(p => p.Tipe === 'Barang');
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Mutasi / Kartu Stok</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblMutasi','Kartu_Stok')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="form-group"><label>Pilih Produk</label><select id="lm_prod" class="form-control" onchange="filterLapMutasi()"><option value="">-- Semua Produk --</option>${prods.map(p => `<option value="${p.ID}">${p.Kode} - ${p.Nama}</option>`).join('')}</select></div>
      </div>
      <div class="table-wrap"><table id="tblMutasi"><thead><tr><th>Tanggal</th><th>Produk</th><th>Jenis Transaksi</th><th>Masuk</th><th>Keluar</th><th>Saldo Akhir</th><th>Referensi</th><th>Keterangan</th></tr></thead><tbody id="lm_body"></tbody></table></div>
    </div>
  `;
  filterLapMutasi();
}

function filterLapMutasi() {
  const pid = document.getElementById('lm_prod').value;
  const rows = (DB.MutasiStok || []).filter(r => !pid || r.ProdukID === pid);
  document.getElementById('lm_body').innerHTML = rows.slice().reverse().map(r => `<tr>
    <td>${r.Tanggal}</td><td><b>${r.ProdukNama}</b></td><td><span class="badge badge-blue">${r.Jenis}</span></td>
    <td style="color:var(--success);font-weight:700;">+${r.Masuk}</td><td style="color:var(--danger);font-weight:700;">-${r.Keluar}</td>
    <td><b>${r.SaldoAkhir}</b></td><td>${r.Referensi}</td><td>${r.Keterangan}</td>
  </tr>`).join('');
}

/* --- 6. LAPORAN PERUBAHAN HARGA --- */
function renderLapHarga() {
  const rows = DB.LogHarga || [];
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Perubahan Harga Produk</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapHrg','Perubahan_Harga')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblLapHrg"><thead><tr><th>Tanggal</th><th>Produk</th><th>Harga Lama</th><th>Harga Baru</th><th>Selisih</th><th>User</th></tr></thead>
      <tbody>${rows.slice().reverse().map(r => {
        const diff = Math.round(Number(r.HargaBaru) - Number(r.HargaLama));
        return `<tr><td>${r.Tanggal}</td><td><b>${r.ProdukNama}</b></td><td>${rp(r.HargaLama)}</td><td><b>${rp(r.HargaBaru)}</b></td><td style="color:${diff >= 0 ? 'var(--success)' : 'var(--danger)'}">${diff >= 0 ? '+' : ''}${rp(diff)}</td><td>${r.User}</td></tr>`;
      }).join('')}</tbody></table></div>
    </div>
  `;
}

/* --- 7. LAPORAN PRODUK BARU / DIHAPUS --- */
function renderLapLogProduk() {
  const rows = DB.LogProduk || [];
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Produk Baru & Produk Dihapus</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLogProd','Log_Produk')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblLogProd"><thead><tr><th>Tanggal</th><th>Nama Produk</th><th>Aksi</th><th>User</th><th>Keterangan</th></tr></thead>
      <tbody>${rows.slice().reverse().map(r => `<tr><td>${r.Tanggal}</td><td><b>${r.ProdukNama}</b></td><td><span class="badge ${r.Aksi === 'BARU' ? 'badge-green' : 'badge-red'}">${r.Aksi}</span></td><td>${r.User}</td><td>${r.Keterangan}</td></tr>`).join('')}</tbody></table></div>
    </div>
  `;
}

/* --- 8. LAPORAN NILAI STOK BARANG --- */
function renderLapNilaiStok() {
  const brg = (DB.Produk || []).filter(p => p.Tipe === 'Barang');
  let totHPP = 0, totJual = 0;
  brg.forEach(p => {
    totHPP += Math.round(Number(p.Stok) * Number(p.HPP));
    totJual += Math.round(Number(p.Stok) * Number(p.HargaNormal));
  });
  document.getElementById('mainContent').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Nilai Aset (HPP)</div><div class="kpi-val">${rp(totHPP)}</div></div>
      <div class="kpi-card" style="border-left-color:var(--success)"><div class="kpi-label">Potensi Omzet Jual</div><div class="kpi-val">${rp(totJual)}</div></div>
      <div class="kpi-card" style="border-left-color:var(--warning)"><div class="kpi-label">Estimasi Laba Kotor</div><div class="kpi-val">${rp(totJual - totHPP)}</div></div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">Rincian Nilai Stok per Barang</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblNilaiStok','Nilai_Stok')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblNilaiStok"><thead><tr><th>Kode</th><th>Nama Produk</th><th>Stok</th><th>HPP</th><th>Harga Jual</th><th>Total Nilai HPP</th><th>Total Nilai Jual</th></tr></thead>
      <tbody>${brg.map(p => `<tr><td>${p.Kode}</td><td><b>${p.Nama}</b></td><td>${p.Stok} ${p.Satuan}</td><td>${rp(p.HPP)}</td><td>${rp(p.HargaNormal)}</td><td><b>${rp(Number(p.Stok) * Number(p.HPP))}</b></td><td>${rp(Number(p.Stok) * Number(p.HargaNormal))}</td></tr>`).join('')}</tbody></table></div>
    </div>
  `;
}

/* ============================================================================
   9. SETTING METODE PEMBAYARAN (TUNAI, QRIS, TF BANK BNI, DLL)
   ============================================================================ */
function renderSettingPembayaran() {
  const list = DB.MetodePembayaran || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Metode Pembayaran', list.length, 'Tambah / Edit Metode')}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card" style="max-width:720px;">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-credit-card"></i> Setting Metode Pembayaran Kasir</div>
        </div>
        <form onsubmit="saveMetodePembayaran(event)">
          <input type="hidden" id="mp_ID">
          <div class="form-grid">
            <div class="form-group">
              <label>Nama Metode Pembayaran *</label>
              <input id="mp_Nama" class="form-control" placeholder="cth: Tunai / QRIS / TF Bank BNI / Debit BCA" required>
            </div>
            <div class="form-group">
              <label>Tipe Aliran Kas *</label>
              <select id="mp_Tipe" class="form-control">
                <option value="Tunai">Tunai (Masuk Laci Cash Kasir)</option>
                <option value="Non-Tunai">Non-Tunai (QRIS / Transfer Bank / EDC)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Status Aktif</label>
              <select id="mp_Aktif" class="form-control">
                <option value="Ya">Ya (Tampil di Kasir)</option>
                <option value="Tidak">Tidak (Nonaktif)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Keterangan / No Rekening</label>
              <input id="mp_Keterangan" class="form-control" placeholder="cth: BNI 1234567890 a.n Toko">
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Metode</button>
            <button type="button" class="btn btn-outline" onclick="closeFormTab()">Batal</button>
          </div>
        </form>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daftar Metode Pembayaran</div>
          <button class="btn btn-primary btn-sm" onclick="switchSubTab('form', false)"><i class="fa-solid fa-plus"></i> Tambah Metode</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Nama Metode</th><th>Tipe</th><th>Keterangan / No Rekening</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(m => `<tr>
                <td><b>${m.Nama}</b></td>
                <td><span class="badge ${m.Tipe === 'Tunai' ? 'badge-green' : 'badge-blue'}">${m.Tipe}</span></td>
                <td>${m.Keterangan || '-'}</td>
                <td><span class="badge ${m.Aktif === 'Ya' ? 'badge-green' : 'badge-red'}">${m.Aktif}</span></td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('MetodePembayaran','mp_','${m.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('MetodePembayaran','${m.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">Belum ada metode pembayaran.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function saveMetodePembayaran(e) {
  e.preventDefault();
  submitCRUD('MetodePembayaran', {
    ID: document.getElementById('mp_ID').value,
    Nama: document.getElementById('mp_Nama').value.trim(),
    Tipe: document.getElementById('mp_Tipe').value,
    Keterangan: document.getElementById('mp_Keterangan').value.trim(),
    Aktif: document.getElementById('mp_Aktif').value
  });
}

/* --- 10. SETTING PRINTER --- */
function renderPrinter() {
  const list = DB.SettingPrinter || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Profile Printer', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Setting Profile Printer & Struk</div></div>
        <form onsubmit="savePrinter(event)">
          <input type="hidden" id="prt_ID">
          <div class="table-wrap"><table class="form-table">
            <thead><tr><th>Nama Profile *</th><th>Nama Toko *</th><th>No Telepon</th><th>Ukuran Kertas</th><th>Auto Print</th></tr></thead>
            <tbody><tr>
              <td><input id="prt_NamaProfile" class="form-control" placeholder="Kasir Utama" required></td>
              <td><input id="prt_NamaToko" class="form-control" required></td>
              <td><input id="prt_Telepon" class="form-control"></td>
              <td><select id="prt_UkuranKertas" class="form-control"><option value="58mm">Thermal 58mm</option><option value="80mm">Thermal 80mm</option><option value="A4">Kertas A4</option></select></td>
              <td><select id="prt_AutoPrint" class="form-control"><option value="Ya">Ya</option><option value="Tidak">Tidak</option></select></td>
            </tr></tbody>
          </table></div>
          <div class="table-wrap" style="margin-top:10px;"><table class="form-table">
            <thead><tr><th>Alamat Toko</th><th>Footer Struk</th></tr></thead>
            <tbody><tr>
              <td><input id="prt_AlamatToko" class="form-control"></td>
              <td><input id="prt_FooterStruk" class="form-control" value="Terima kasih atas kunjungan Anda!"></td>
            </tr></tbody>
          </table></div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Setting</button>
            <button type="button" class="btn btn-outline" onclick="closeFormTab()">Batal</button>
          </div>
        </form>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Daftar Profile Printer</div><button class="btn btn-primary btn-sm" onclick="switchSubTab('form', false)"><i class="fa-solid fa-plus"></i> Data Baru</button></div>
        <div class="table-wrap"><table><thead><tr><th>Profile</th><th>Nama Toko</th><th>Ukuran</th><th>Alamat</th><th>Aksi</th></tr></thead>
        <tbody>${list.map(r => `<tr><td><b>${r.NamaProfile}</b></td><td>${r.NamaToko}</td><td><span class="badge badge-blue">${r.UkuranKertas}</span></td><td>${r.AlamatToko}</td>
        <td><button class="btn btn-warning btn-sm" onclick="editSimple('SettingPrinter','prt_','${r.ID}')"><i class="fa-solid fa-pen"></i></button> <button class="btn btn-danger btn-sm" onclick="confirmDelete('SettingPrinter','${r.ID}')"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('')}</tbody></table></div>
      </div>
    </div>
  `;
}

function savePrinter(e) {
  e.preventDefault();
  submitCRUD('SettingPrinter', {
    ID: document.getElementById('prt_ID').value, NamaProfile: document.getElementById('prt_NamaProfile').value,
    NamaToko: document.getElementById('prt_NamaToko').value, AlamatToko: document.getElementById('prt_AlamatToko').value,
    Telepon: document.getElementById('prt_Telepon').value, UkuranKertas: document.getElementById('prt_UkuranKertas').value,
    FooterStruk: document.getElementById('prt_FooterStruk').value, AutoPrint: document.getElementById('prt_AutoPrint').value
  });
}

/* --- 11. MANAJEMEN USER & HAK AKSES --- */
const PERMISSION_GROUPS = [
  { title: 'Utama & Transaksi', items: [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'kasir', label: 'Kasir Penjualan' },
    { id: 'retur_jual', label: 'Retur Penjualan' },
    { id: 'pembelian', label: 'Input Pembelian' },
    { id: 'retur_beli', label: 'Retur Pembelian' },
    { id: 'setoran_kasir', label: 'Setoran Kasir' }
  ]},
  { title: 'Master Data', items: [
    { id: 'kategori', label: 'Kategori Produk' },
    { id: 'produk', label: 'Data Produk' },
    { id: 'customer', label: 'Data Customer' },
    { id: 'supplier', label: 'Data Supplier' },
    { id: 'cek_harga', label: 'Cek Harga Pelanggan' }
  ]},
  { title: 'Inventori & PO', items: [
    { id: 'reset_stock', label: 'Reset Stock' },
    { id: 'opname', label: 'Stock Opname' },
    { id: 'revisi', label: 'Revisi Stock' },
    { id: 'po_pareto', label: 'PO & Analisis Pareto' }
  ]},
  { title: 'Laporan & Pengaturan', items: [
    { id: 'lap_kasir', label: 'Laporan Kasir' },
    { id: 'lap_penjualan', label: 'Penjualan per Periode' },
    { id: 'lap_barang', label: 'Barang Terjual' },
    { id: 'lap_customer', label: 'Penjualan Customer' },
    { id: 'lap_mutasi', label: 'Mutasi Stok' },
    { id: 'lap_harga', label: 'Perubahan Harga' },
    { id: 'lap_logproduk', label: 'Produk Baru/Dihapus' },
    { id: 'lap_nilaistok', label: 'Nilai Stok Barang' },
    { id: 'setting_pembayaran', label: 'Setting Pembayaran' },
    { id: 'setting_stok', label: 'Setting Stok & Jual' },
    { id: 'printer', label: 'Setting Printer' },
    { id: 'users', label: 'User Akses' },
    { id: 'ganti_password', label: 'Setting Password' }
  ]}
];

function toggleAllPermissions(checked) {
  document.querySelectorAll('.usr-perm-cb').forEach(cb => { cb.checked = checked; });
}

function syncAllPermCheckbox() {
  const allCbs = [...document.querySelectorAll('.usr-perm-cb')];
  const allChecked = allCbs.length > 0 && allCbs.every(cb => cb.checked);
  const masterCb = document.getElementById('usr_perm_all');
  if (masterCb) masterCb.checked = allChecked;
}

function applyRolePresetPermissions() {
  const role = document.getElementById('usr_Role').value;
  if (role === 'Admin') {
    toggleAllPermissions(true);
    syncAllPermCheckbox();
  } else if (role === 'Kasir') {
    const kasirDefaults = ['dashboard', 'kasir', 'retur_jual', 'setoran_kasir', 'cek_harga', 'lap_kasir', 'ganti_password'];
    document.querySelectorAll('.usr-perm-cb').forEach(cb => {
      cb.checked = kasirDefaults.includes(cb.value);
    });
    syncAllPermCheckbox();
  }
}

function renderUsers() {
  const list = DB.Users || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar User & Hak Akses', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form User & Hak Akses</div></div>
        <form onsubmit="saveUser(event)">
          <input type="hidden" id="usr_ID">
          <div class="table-wrap"><table class="form-table">
            <thead><tr><th>Username *</th><th>Password *</th><th>Nama Lengkap *</th><th>Role</th></tr></thead>
            <tbody><tr>
              <td><input type="text" id="usr_Username" class="form-control" placeholder="cth: kasir01" required></td>
              <td><input type="text" id="usr_Password" class="form-control" placeholder="Password login..." required></td>
              <td><input id="usr_Nama" class="form-control" placeholder="Nama user" required></td>
              <td>
                <select id="usr_Role" class="form-control" onchange="applyRolePresetPermissions()">
                  <option value="Kasir">Kasir</option>
                  <option value="Admin">Admin</option>
                  <option value="Gudang">Gudang</option>
                </select>
              </td>
            </tr></tbody>
          </table></div>

          <div class="form-group" style="margin-top:12px;">
            <label>Pilih Hak Akses Menu:</label>
            <div class="perm-wrapper">
              <div class="perm-all-bar">
                <input type="checkbox" id="usr_perm_all" onchange="toggleAllPermissions(this.checked)">
                <label for="usr_perm_all" style="cursor:pointer; margin:0;">Pilih Semua Menu (Full Access / ALL)</label>
              </div>
              <div class="perm-groups">
                ${PERMISSION_GROUPS.map(g => `
                  <div class="perm-group-card">
                    <div class="perm-group-title">${g.title}</div>
                    ${g.items.map(it => `
                      <label class="perm-item">
                        <input type="checkbox" class="usr-perm-cb" value="${it.id}" onchange="syncAllPermCheckbox()">
                        <span>${it.label}</span>
                      </label>
                    `).join('')}
                  </div>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan User</button>
            <button type="button" class="btn btn-outline" onclick="closeFormTab()">Batal</button>
          </div>
        </form>
      </div>
    </div>

    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Daftar User Terdaftar</div><button class="btn btn-primary btn-sm" onclick="newUserForm()"><i class="fa-solid fa-plus"></i> Data Baru</button></div>
        <div class="table-wrap"><table><thead><tr><th>Username</th><th>Nama</th><th>Role</th><th>Akses Menu</th><th>Aksi</th></tr></thead>
        <tbody>${list.map(u => {
          const aksesText = String(u.AksesMenu || '').trim().toUpperCase() === 'ALL'
            ? '<span class="badge badge-green">ALL (Semua Menu)</span>'
            : `<span class="badge badge-blue">${String(u.AksesMenu || '').split(',').filter(Boolean).length} Menu</span>`;
          return `<tr><td><b>${u.Username || u.Email}</b></td><td>${u.Nama}</td><td><span class="badge badge-blue">${u.Role}</span></td><td>${aksesText}</td>
          <td><button class="btn btn-warning btn-sm" onclick="editUser('${u.ID}')"><i class="fa-solid fa-pen"></i></button> <button class="btn btn-danger btn-sm" onclick="confirmDelete('Users','${u.ID}')"><i class="fa-solid fa-trash"></i></button></td></tr>`;
        }).join('')}</tbody></table></div>
      </div>
    </div>
  `;
  applyRolePresetPermissions();
}

function newUserForm() {
  switchSubTab('form', false);
  document.getElementById('usr_ID').value = '';
  document.getElementById('usr_Username').value = '';
  document.getElementById('usr_Password').value = '';
  document.getElementById('usr_Nama').value = '';
  document.getElementById('usr_Role').value = 'Kasir';
  applyRolePresetPermissions();
}

function editUser(id) {
  const row = (DB.Users || []).find(x => x.ID === id);
  if (!row) return;
  switchSubTab('form', true);
  document.getElementById('usr_ID').value = row.ID;
  document.getElementById('usr_Username').value = row.Username || row.Email || '';
  document.getElementById('usr_Password').value = row.Password || '';
  document.getElementById('usr_Nama').value = row.Nama || '';
  document.getElementById('usr_Role').value = row.Role || 'Kasir';

  const rawAkses = String(row.AksesMenu || '').trim();
  if (rawAkses.toUpperCase() === 'ALL') {
    toggleAllPermissions(true);
  } else {
    const allowed = rawAkses.split(',').map(s => s.trim());
    document.querySelectorAll('.usr-perm-cb').forEach(cb => {
      cb.checked = allowed.includes(cb.value);
    });
  }
  syncAllPermCheckbox();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function saveUser(e) {
  e.preventDefault();
  const uname = document.getElementById('usr_Username').value.trim();
  const allCbs = [...document.querySelectorAll('.usr-perm-cb')];
  const checkedVals = allCbs.filter(cb => cb.checked).map(cb => cb.value);

  if (checkedVals.length === 0) {
    return showAlertModal('Pilih minimal 1 hak akses menu untuk user ini!', 'Hak Akses Kosong');
  }

  const aksesStr = (checkedVals.length === allCbs.length) ? 'ALL' : checkedVals.join(',');
  submitCRUD('Users', {
    ID: document.getElementById('usr_ID').value,
    Username: uname,
    Password: document.getElementById('usr_Password').value,
    Nama: document.getElementById('usr_Nama').value.trim(),
    Role: document.getElementById('usr_Role').value,
    AksesMenu: aksesStr
  });
}

/* --- 12. SETTING GANTI PASSWORD --- */
function renderGantiPassword() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card" style="max-width:460px;">
      <div class="card-header"><div class="card-title"><i class="fa-solid fa-key"></i> Ganti Password Akun</div></div>
      <p style="font-size:13px; color:var(--muted); margin-bottom:14px;">Akun aktif: <b>${USER.Nama}</b> (${USER.Username || USER.Email})</p>
      <form onsubmit="submitGantiPassword(event)">
        <div class="form-group" style="margin-bottom:12px;">
          <label>Password Lama *</label>
          <input type="password" id="gp_old" class="form-control" required>
        </div>
        <div class="form-group" style="margin-bottom:12px;">
          <label>Password Baru *</label>
          <input type="password" id="gp_new" class="form-control" minlength="4" required>
        </div>
        <div class="form-group" style="margin-bottom:16px;">
          <label>Konfirmasi Password Baru *</label>
          <input type="password" id="gp_confirm" class="form-control" minlength="4" required>
        </div>
        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Password Baru</button>
      </form>
    </div>
  `;
}

async function submitGantiPassword(e) {
  e.preventDefault();
  const oldP = document.getElementById('gp_old').value;
  const newP = document.getElementById('gp_new').value;
  const confP = document.getElementById('gp_confirm').value;

  if (newP !== confP) {
    return showAlertModal('Konfirmasi password baru tidak cocok!', 'Validasi Password');
  }

  showLoader(true, 'Memperbarui password...');
  const res = await API.changePassword(USER.ID, oldP, newP);
  showLoader(false);
  if (res.success) {
    toast(res.message);
    document.getElementById('gp_old').value = '';
    document.getElementById('gp_new').value = '';
    document.getElementById('gp_confirm').value = '';
  } else {
    showAlertModal(res.message, 'Gagal');
  }
}
