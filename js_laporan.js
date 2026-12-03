/* ============================================================================
   JS_LAPORAN.JS - 8 LAPORAN, SETTING PRINTER, USER AKSES & GANTI PASSWORD
   ============================================================================ */
function renderLapKasir() {
  const byKasir = {};
  (DB.Penjualan || []).forEach(r => {
    if (!byKasir[r.Kasir]) byKasir[r.Kasir] = { trx: 0, jual: 0, retur: 0 };
    byKasir[r.Kasir].trx++; byKasir[r.Kasir].jual += Number(r.Total);
  });
  (DB.ReturPenjualan || []).forEach(r => {
    if (!byKasir[r.Kasir]) byKasir[r.Kasir] = { trx: 0, jual: 0, retur: 0 };
    byKasir[r.Kasir].retur += Number(r.Total);
  });
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Rekap Kasir</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapKasir','Laporan_Kasir')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblLapKasir"><thead><tr><th>Kasir</th><th>Transaksi</th><th>Penjualan</th><th>Retur</th><th>Bersih</th></tr></thead><tbody>
        ${Object.keys(byKasir).map(k => { const d = byKasir[k]; return `<tr><td><b>${k}</b></td><td>${d.trx}</td><td>${rp(d.jual)}</td><td>${rp(d.retur)}</td><td><b>${rp(d.jual - d.retur)}</b></td></tr>`; }).join('')}
      </tbody></table></div>
    </div>
  `;
}

function renderLapPenjualan() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Penjualan per Periode</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapJual','Laporan_Penjualan')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap" style="margin-bottom:14px;"><table class="form-table"><thead><tr><th>Dari Tanggal</th><th>Sampai Tanggal</th></tr></thead><tbody><tr><td><input type="date" id="lj_s" class="form-control" value="2026-01-01" onchange="filterLapJual()"></td><td><input type="date" id="lj_e" class="form-control" value="2026-12-31" onchange="filterLapJual()"></td></tr></tbody></table></div>
      <div class="table-wrap" id="wrapLapJual"></div>
    </div>
  `;
  filterLapJual();
}
function filterLapJual() {
  const s = document.getElementById('lj_s').value, e = document.getElementById('lj_e').value;
  const rows = (DB.Penjualan || []).filter(r => r.Tanggal >= s && r.Tanggal <= e);
  const tot = rows.reduce((a, b) => a + Number(b.Total), 0);
  document.getElementById('wrapLapJual').innerHTML = `<table id="tblLapJual"><thead><tr><th>No Faktur</th><th>Tanggal</th><th>Customer</th><th>Kasir</th><th>Subtotal</th><th>Diskon</th><th>Total</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${r.NoFaktur}</td><td>${r.Tanggal}</td><td>${r.CustomerNama}</td><td>${r.Kasir}</td><td>${rp(r.Subtotal)}</td><td>${rp(r.DiskonNominal)}</td><td><b>${rp(r.Total)}</b></td></tr>`).join('')}
    <tr style="background:#eff6ff;"><td colspan="6"><b>TOTAL PENJUALAN PERIODE</b></td><td><b>${rp(tot)}</b></td></tr>
  </tbody></table>`;
}

function renderLapBarang() {
  const kats = [...new Set((DB.Kategori || []).map(k => k.Nama).concat((DB.Produk || []).map(p => p.Kategori)).filter(Boolean))];
  const sups = [...new Set((DB.Supplier || []).map(s => s.Nama).filter(Boolean))];
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Barang Terjual</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapBrg','Laporan_Barang')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap" style="margin-bottom:14px;"><table class="form-table"><thead><tr><th>Dari</th><th>Sampai</th><th>Kategori</th><th>Supplier</th></tr></thead><tbody><tr>
        <td><input type="date" id="lb_s" class="form-control" value="2026-01-01" onchange="filterLapBarang()"></td>
        <td><input type="date" id="lb_e" class="form-control" value="2026-12-31" onchange="filterLapBarang()"></td>
        <td><select id="lb_kat" class="form-control" onchange="filterLapBarang()"><option value="">Semua</option>${kats.map(k=>`<option>${k}</option>`).join('')}</select></td>
        <td><select id="lb_sup" class="form-control" onchange="filterLapBarang()"><option value="">Semua</option>${sups.map(s=>`<option>${s}</option>`).join('')}</select></td>
      </tr></tbody></table></div>
      <div class="table-wrap" id="wrapLapBrg"></div>
    </div>
  `;
  filterLapBarang();
}
function filterLapBarang() {
  const s = document.getElementById('lb_s').value, e = document.getElementById('lb_e').value;
  const kat = document.getElementById('lb_kat').value, sup = document.getElementById('lb_sup').value;
  const agg = {};
  (DB.Penjualan || []).filter(r => r.Tanggal >= s && r.Tanggal <= e).forEach(r => {
    let items = []; try { items = JSON.parse(r.ItemsJSON || '[]'); } catch(err) {}
    items.forEach(it => {
      const itemSup = getLastSupplierForProduct(it.produkId) || it.supplier || '-';
      if (kat && it.kategori !== kat) return;
      if (sup && itemSup !== sup) return;
      if (!agg[it.produkId]) agg[it.produkId] = { nama: it.nama, kat: it.kategori, sup: itemSup, qty: 0, total: 0 };
      agg[it.produkId].qty += Number(it.qty); agg[it.produkId].total += Number(it.subtotal);
    });
  });
  document.getElementById('wrapLapBrg').innerHTML = `<table id="tblLapBrg"><thead><tr><th>Produk</th><th>Kategori</th><th>Supplier</th><th>Qty</th><th>Total</th></tr></thead><tbody>
    ${Object.values(agg).map(x => `<tr><td><b>${x.nama}</b></td><td>${x.kat}</td><td>${x.sup}</td><td>${x.qty}</td><td><b>${rp(x.total)}</b></td></tr>`).join('')}
  </tbody></table>`;
}

function renderLapCustomer() {
  const agg = {};
  (DB.Penjualan || []).forEach(r => {
    if (!agg[r.CustomerNama]) agg[r.CustomerNama] = { trx: 0, total: 0, disc: 0 };
    agg[r.CustomerNama].trx++; agg[r.CustomerNama].total += Number(r.Total); agg[r.CustomerNama].disc += Number(r.DiskonNominal);
  });
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Penjualan per Customer</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLapCust','Laporan_Customer')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblLapCust"><thead><tr><th>Customer</th><th>Transaksi</th><th>Total Diskon</th><th>Total Belanja</th></tr></thead><tbody>
        ${Object.keys(agg).map(k => `<tr><td><b>${k}</b></td><td>${agg[k].trx}</td><td>${rp(agg[k].disc)}</td><td><b>${rp(agg[k].total)}</b></td></tr>`).join('')}
      </tbody></table></div>
    </div>
  `;
}

function renderLapMutasi() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Mutasi / Kartu Stok</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblMutasi','Kartu_Stok')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblMutasi"><thead><tr><th>Tanggal</th><th>Produk</th><th>Jenis</th><th>Masuk</th><th>Keluar</th><th>Saldo</th><th>Ref</th><th>Keterangan</th></tr></thead><tbody>
        ${(DB.MutasiStok || []).slice().reverse().map(m => `<tr>
          <td>${m.Tanggal}</td><td><b>${m.ProdukNama}</b></td><td>${m.Jenis}</td>
          <td style="color:var(--success);font-weight:700;">+${m.Masuk}</td>
          <td style="color:var(--danger);font-weight:700;">-${m.Keluar}</td>
          <td><b>${m.SaldoAkhir}</b></td><td>${m.Referensi}</td><td>${m.Keterangan}</td>
        </tr>`).join('')}
      </tbody></table></div>
    </div>
  `;
}

function renderLapHarga() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Perubahan Harga</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLogHarga','Perubahan_Harga')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblLogHarga"><thead><tr><th>Tanggal</th><th>Produk</th><th>Harga Lama</th><th>Harga Baru</th><th>User</th></tr></thead><tbody>
        ${(DB.LogHarga || []).slice().reverse().map(l => `<tr><td>${l.Tanggal}</td><td><b>${l.ProdukNama}</b></td><td>${rp(l.HargaLama)}</td><td><b>${rp(l.HargaBaru)}</b></td><td>${l.User}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
  `;
}

function renderLapLogProduk() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Produk Baru / Dihapus</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblLogProd','Log_Produk')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblLogProd"><thead><tr><th>Tanggal</th><th>Produk</th><th>Aksi</th><th>User</th><th>Keterangan</th></tr></thead><tbody>
        ${(DB.LogProduk || []).slice().reverse().map(l => `<tr><td>${l.Tanggal}</td><td><b>${l.ProdukNama}</b></td><td><span class="badge ${l.Aksi==='BARU'?'badge-green':'badge-red'}">${l.Aksi}</span></td><td>${l.User}</td><td>${l.Keterangan}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
  `;
}

function renderLapNilaiStok() {
  const brg = (DB.Produk || []).filter(p => p.Tipe === 'Barang');
  const grand = brg.reduce((s, p) => s + (Number(p.Stok) * Number(p.HPP)), 0);
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Laporan Nilai Stok Barang</div><button class="btn btn-success btn-sm" onclick="exportTableCSV('tblNilaiStok','Nilai_Stok')"><i class="fa-solid fa-file-excel"></i> Export CSV</button></div>
      <div class="table-wrap"><table id="tblNilaiStok"><thead><tr><th>Kode</th><th>SKU</th><th>Nama Barang</th><th>Kategori</th><th>Stok</th><th>HPP</th><th>Nilai Stok</th></tr></thead><tbody>
        ${brg.map(p => `<tr><td>${p.Kode}</td><td><code>${p.SKU || '-'}</code></td><td><b>${p.Nama}</b></td><td>${p.Kategori}</td><td>${p.Stok} ${p.Satuan}</td><td>${rp(p.HPP)}</td><td><b>${rp(Number(p.Stok)*Number(p.HPP))}</b></td></tr>`).join('')}
        <tr style="background:#eff6ff;"><td colspan="6"><b>TOTAL NILAI ASET STOK</b></td><td><b>${rp(grand)}</b></td></tr>
      </tbody></table></div>
    </div>
  `;
}

/* --- SETTING PRINTER --- */
function renderPrinter() {
  const list = DB.SettingPrinter || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Profile Printer', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form Setting Printer & Struk</div></div>
        <form id="frmPrt" onsubmit="savePrinter(event)">
          <input type="hidden" id="prt_ID">
          <div class="form-grid">
            <div class="form-group"><label>Nama Profile</label><input id="prt_NamaProfile" class="form-control" required></div>
            <div class="form-group"><label>Nama Toko</label><input id="prt_NamaToko" class="form-control" required></div>
            <div class="form-group"><label>Alamat Toko</label><input id="prt_AlamatToko" class="form-control"></div>
            <div class="form-group"><label>Telepon</label><input id="prt_Telepon" class="form-control"></div>
            <div class="form-group"><label>Ukuran Kertas</label><select id="prt_UkuranKertas" class="form-control"><option value="58mm">Thermal 58mm</option><option value="80mm">Thermal 80mm</option><option value="A4">Kertas A4</option></select></div>
            <div class="form-group"><label>Footer Struk</label><input id="prt_FooterStruk" class="form-control"></div>
            <div class="form-group"><label>Auto Print</label><select id="prt_AutoPrint" class="form-control"><option value="Ya">Ya</option><option value="Tidak">Tidak</option></select></div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Printer</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('frmPrt').reset(); document.getElementById('prt_ID').value=''; switchSubTab('form', false);">Reset</button>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Daftar Profile Printer</div><button class="btn btn-primary btn-sm" onclick="document.getElementById('frmPrt').reset(); document.getElementById('prt_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button></div>
        <div class="table-wrap"><table><thead><tr><th>Profile</th><th>Nama Toko</th><th>Ukuran</th><th>Footer</th><th>Auto Print</th><th>Aksi</th></tr></thead><tbody>
          ${list.map(p => `<tr>
            <td><b>${p.NamaProfile}</b></td><td>${p.NamaToko}</td><td>${p.UkuranKertas}</td><td>${p.FooterStruk}</td><td>${p.AutoPrint}</td>
            <td>
              <button class="btn btn-warning btn-sm" onclick="editSimple('SettingPrinter','prt_','${p.ID}')"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-danger btn-sm" onclick="confirmDelete('SettingPrinter','${p.ID}')"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>`).join('')}
        </tbody></table></div>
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

/* --- USER AKSES (KELOLA LANGSUNG DARI WEB) --- */
function renderUsers() {
  const list = DB.Users || [];
  const permGroupsHtml = MENU_CONFIG.map(g => `
    <div class="perm-group-card">
      <div class="perm-group-title">${g.group}</div>
      ${g.items.map(it => `<label class="perm-item"><input type="checkbox" class="menu-chk" value="${it.id}" onchange="syncAllMenuCheck()" checked><span>${it.label}</span></label>`).join('')}
    </div>
  `).join('');

  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar User Akses', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form User & Hak Akses Karyawan</div></div>
        <div class="hint-box" style="margin-top:0; margin-bottom:14px;">
          <b>Kelola Karyawan / Anak Magang:</b> Tambah akun baru, ubah password, atau atur menu apa saja yang boleh dibuka langsung dari halaman ini tanpa perlu membuka Supabase.
        </div>
        <form id="frmUsr" onsubmit="saveUser(event)">
          <input type="hidden" id="u_ID">
          <div class="form-grid">
            <div class="form-group"><label>Username Login *</label><input id="u_Username" class="form-control" placeholder="cth: kasir1 / magang1" required></div>
            <div class="form-group"><label>Password Login *</label><input type="text" id="u_Password" class="form-control" placeholder="Wajib diisi untuk akun baru"></div>
            <div class="form-group"><label>Nama Lengkap *</label><input id="u_Nama" class="form-control" placeholder="cth: Budi Santoso" required></div>
            <div class="form-group"><label>Role / Jabatan</label><select id="u_Role" class="form-control"><option value="Admin">Admin</option><option value="Manajer">Manajer</option><option value="Kasir">Kasir</option><option value="Gudang">Gudang</option><option value="Magang">Magang</option></select></div>
            <div class="form-group"><label>Email (Opsional)</label><input type="text" id="u_Email" class="form-control" placeholder="Boleh dikosongkan"></div>
          </div>
          <div class="form-group" style="margin-top:6px;">
            <label>Hak Akses Menu (Centang menu yang boleh dibuka)</label>
            <div class="perm-wrapper">
              <label class="perm-all-bar" style="cursor:pointer;"><input type="checkbox" id="u_all_menus" onchange="toggleAllMenuChecks(this.checked)" checked><span>Pilih Semua Menu (ALL)</span></label>
              <div class="perm-groups">${permGroupsHtml}</div>
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan User</button>
            <button type="button" class="btn btn-outline" onclick="resetUserForm()">Reset</button>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Daftar User Akses</div><button class="btn btn-primary btn-sm" onclick="resetUserForm()"><i class="fa-solid fa-plus"></i> Tambah User</button></div>
        <div class="table-wrap"><table><thead><tr><th>Username</th><th>Nama Lengkap</th><th>Role</th><th>Email</th><th>Akses Menu</th><th>Aksi</th></tr></thead><tbody>
          ${list.map(u => `<tr>
            <td><b>${u.Username}</b></td>
            <td>${u.Nama}</td>
            <td><span class="badge badge-blue">${u.Role}</span></td>
            <td>${u.Email || '-'}</td>
            <td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;" title="${u.AksesMenu}">${u.AksesMenu === 'ALL' ? '<span class="badge badge-green">ALL</span>' : u.AksesMenu}</td>
            <td>
              <button class="btn btn-warning btn-sm" onclick="editUser('${u.ID}')"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-danger btn-sm" onclick="deleteUserAccount('${u.ID}')"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>
    </div>
  `;
}

function toggleAllMenuChecks(checked) { document.querySelectorAll('.menu-chk').forEach(cb => cb.checked = checked); }
function syncAllMenuCheck() {
  const all = Array.from(document.querySelectorAll('.menu-chk'));
  const master = document.getElementById('u_all_menus');
  if (master) master.checked = all.length > 0 && all.every(cb => cb.checked);
}
function resetUserForm() {
  document.getElementById('frmUsr').reset();
  document.getElementById('u_ID').value = '';
  document.getElementById('u_Password').placeholder = 'Wajib diisi untuk akun baru';
  document.getElementById('u_all_menus').checked = true;
  toggleAllMenuChecks(true);
  switchSubTab('form', false);
}
function editUser(id) {
  const u = (DB.Users || []).find(x => x.ID === id);
  if (!u) return;
  switchSubTab('form', true);
  document.getElementById('u_ID').value = u.ID;
  document.getElementById('u_Username').value = u.Username || '';
  document.getElementById('u_Password').value = '';
  document.getElementById('u_Password').placeholder = 'Kosongkan jika tidak ingin ubah password';
  document.getElementById('u_Email').value = u.Email || '';
  document.getElementById('u_Nama').value = u.Nama || '';
  document.getElementById('u_Role').value = u.Role || 'Kasir';
  const isAll = String(u.AksesMenu).trim() === 'ALL';
  const allowedList = String(u.AksesMenu).split(',').map(s => s.trim());
  document.querySelectorAll('.menu-chk').forEach(cb => { cb.checked = isAll || allowedList.includes(cb.value); });
  syncAllMenuCheck();
}
function deleteUserAccount(id) {
  if (USER && USER.ID === id) {
    return showAlertModal('Tidak bisa menghapus akun yang sedang dipakai login!');
  }
  confirmDelete('Users', id);
}
function saveUser(e) {
  e.preventDefault();
  const id = document.getElementById('u_ID').value;
  const pass = document.getElementById('u_Password').value.trim();
  if (!id && !pass) {
    return showAlertModal('Password wajib diisi untuk akun user baru!');
  }
  const allBoxes = Array.from(document.querySelectorAll('.menu-chk'));
  const checkedBoxes = allBoxes.filter(cb => cb.checked);
  if (checkedBoxes.length === 0) return showAlertModal('Pilih minimal 1 menu akses!');
  const aksesVal = checkedBoxes.length === allBoxes.length ? 'ALL' : checkedBoxes.map(cb => cb.value).join(',');
  const payload = {
    ID: id,
    Username: document.getElementById('u_Username').value.trim(),
    Email: document.getElementById('u_Email').value.trim().toLowerCase(),
    Nama: document.getElementById('u_Nama').value.trim(),
    Role: document.getElementById('u_Role').value,
    AksesMenu: aksesVal
  };
  if (pass) payload.Password = pass;
  submitCRUD('Users', payload);
}

/* --- SETTING PASSWORD --- */
function renderGantiPassword() {
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Ubah Password Akun (${USER.Username})</div></div>
      <form onsubmit="submitPassword(event)">
        <div class="form-grid">
          <div class="form-group"><label>Password Lama</label><input type="password" id="gp_old" class="form-control" required></div>
          <div class="form-group"><label>Password Baru (min. 4 karakter)</label><input type="password" id="gp_new" class="form-control" minlength="4" required></div>
          <div class="form-group"><label>Konfirmasi Password Baru</label><input type="password" id="gp_confirm" class="form-control" minlength="4" required></div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-primary"><i class="fa-solid fa-key"></i> Update Password</button></div>
      </form>
    </div>
  `;
}
async function submitPassword(e) {
  e.preventDefault();
  const o = document.getElementById('gp_old').value, n = document.getElementById('gp_new').value, c = document.getElementById('gp_confirm').value;
  if (n !== c) return showAlertModal('Konfirmasi password baru tidak cocok!');
  showLoader(true, 'Memperbarui password...');
  const res = await API.changePassword(USER.ID || USER.Username, o, n);
  showLoader(false);
  showAlertModal(res.message, res.success ? 'Berhasil' : 'Gagal');
  if (res.success) renderGantiPassword();
}