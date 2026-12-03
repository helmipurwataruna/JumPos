/* ============================================================================
   JS_MASTER.JS - KATEGORI, DATA PRODUK (PROTEKSI MARGIN <= 0%, GROSIR, PROMO,
   BUNDLING), CUSTOMER & KELOMPOK DISKON, SUPPLIER & CEK HARGA FULL-WINDOWED
   ============================================================================ */
let PROD_TAB = 'form';
let CUST_TAB = 'form';
let BUNDLING_DRAFT_ITEMS = [];
let CEK_HARGA_TIMER = null;

const CUST_GROUPS_STORAGE_KEY = 'jumpos_customer_groups';

function getCustomerGroupsMap() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(CUST_GROUPS_STORAGE_KEY) || '{}');
  } catch (e) {
    saved = {};
  }
  const base = Object.assign({ Umum: 0, Member: 5, Grosir: 10, VIP: 15 }, saved);
  (DB.Customer || []).forEach(c => {
    const grp = String(c.Kelompok || '').trim();
    if (grp && base[grp] === undefined) {
      base[grp] = Number(c.DiskonPersen) || 0;
    }
  });
  return base;
}

function saveCustomerGroupsMap(mapObj) {
  localStorage.setItem(CUST_GROUPS_STORAGE_KEY, JSON.stringify(mapObj));
}

function getGroupDiscount(kelompok) {
  const map = getCustomerGroupsMap();
  return Number(map[kelompok]) || 0;
}

/* --- KATEGORI --- */
function renderKategori() {
  const list = DB.Kategori || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Kategori Produk', list.length, 'Input Kategori')}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form Input Kategori Produk</div></div>
        <form id="frmKat" onsubmit="saveKategori(event)">
          <input type="hidden" id="k_ID">
          <div class="form-grid-12">
            <div class="form-group col-3"><label>Kode Kategori</label><input id="k_Kode" class="form-control" placeholder="KAT-01" required></div>
            <div class="form-group col-4"><label>Nama Kategori</label><input id="k_Nama" class="form-control" placeholder="Minuman / Sembako" required></div>
            <div class="form-group col-5"><label>Keterangan</label><input id="k_Keterangan" class="form-control" placeholder="Deskripsi singkat kategori"></div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Kategori</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('frmKat').reset(); document.getElementById('k_ID').value=''; switchSubTab('form', false);">Reset</button>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daftar Kategori Produk</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmKat').reset(); document.getElementById('k_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kode</th><th>Nama Kategori</th><th>Keterangan</th><th>Jumlah Produk</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(k => {
                const jml = (DB.Produk || []).filter(p => String(p.Kategori).trim().toLowerCase() === String(k.Nama).trim().toLowerCase()).length;
                return `<tr>
                  <td>${k.Kode}</td><td><b>${k.Nama}</b></td><td>${k.Keterangan || '-'}</td>
                  <td><span class="badge badge-blue">${jml} item</span></td>
                  <td>
                    <button class="btn btn-warning btn-sm" onclick="editKategori('${k.ID}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn btn-danger btn-sm" onclick="confirmDelete('Kategori','${k.ID}')"><i class="fa-solid fa-trash"></i></button>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function saveKategori(e) {
  e.preventDefault();
  submitCRUD('Kategori', {
    ID: document.getElementById('k_ID').value, Kode: document.getElementById('k_Kode').value,
    Nama: document.getElementById('k_Nama').value, Keterangan: document.getElementById('k_Keterangan').value
  });
}

function editKategori(id) {
  const k = (DB.Kategori || []).find(x => x.ID === id);
  if (!k) return;
  switchSubTab('form', true);
  Object.keys(k).forEach(key => { const el = document.getElementById('k_' + key); if (el) el.value = k[key]; });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* --- DATA PRODUK (DAFTAR DI PALING KIRI, DEFAULT INPUT PRODUK, PROTEKSI MARGIN <= 0%) --- */
function switchProdTab(tab) {
  PROD_TAB = tab;
  ['list', 'form', 'promo', 'bundling'].forEach(t => {
    const panel = document.getElementById('prodPanel_' + t);
    const btn = document.getElementById('prodTabBtn_' + t);
    if (panel) panel.style.display = (t === tab) ? 'block' : 'none';
    if (btn) btn.classList.toggle('active', t === tab);
  });
}

function getPromoStatusBadge(p) {
  if (p.Status === 'Nonaktif') return '<span class="badge badge-amber">Nonaktif</span>';
  const tgl = today();
  if (p.TanggalMulai && tgl < p.TanggalMulai) return '<span class="badge badge-blue">Akan Datang</span>';
  if (p.TanggalSelesai && tgl > p.TanggalSelesai) return '<span class="badge" style="background:#e2e8f0;color:#475569;">Berakhir</span>';
  return '<span class="badge badge-green">Aktif</span>';
}

function renderProduk() {
  const list = DB.Produk || [];
  const promoList = DB.Promo || [];
  const bundlingList = DB.Bundling || [];
  const katOpts = (DB.Kategori || []).map(k => `<option value="${k.Nama}">${k.Nama}</option>`).join('');
  const prodOpts = list.map(p => `<option value="${p.ID}">${p.Kode} - ${p.Nama} (${rp(p.HargaJualSesudahPPN || p.HargaNormal)})</option>`).join('');
  const tgl = today();

  document.getElementById('mainContent').innerHTML = `
    <div class="prod-tabs-bar">
      <button type="button" id="prodTabBtn_list" class="prod-tab-btn ${PROD_TAB === 'list' ? 'active' : ''}" onclick="switchProdTab('list')"><i class="fa-solid fa-list"></i> Daftar Produk <span class="badge ${PROD_TAB === 'list' ? 'badge-amber' : 'badge-blue'}">${list.length}</span></button>
      <button type="button" id="prodTabBtn_form" class="prod-tab-btn ${PROD_TAB === 'form' ? 'active' : ''}" onclick="switchProdTab('form')"><i class="fa-solid fa-box-open"></i> Input Data Produk</button>
      <button type="button" id="prodTabBtn_promo" class="prod-tab-btn ${PROD_TAB === 'promo' ? 'active' : ''}" onclick="switchProdTab('promo')"><i class="fa-solid fa-tags"></i> Harga Promo <span class="badge badge-amber">${promoList.length}</span></button>
      <button type="button" id="prodTabBtn_bundling" class="prod-tab-btn ${PROD_TAB === 'bundling' ? 'active' : ''}" onclick="switchProdTab('bundling')"><i class="fa-solid fa-boxes-packing"></i> Paket Bundling <span class="badge badge-blue">${bundlingList.length}</span></button>
    </div>

    <!-- TAB 1 (PALING KIRI): DAFTAR PRODUK -->
    <div id="prodPanel_list" style="display:${PROD_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daftar Data Produk</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <input id="searchProdukInput" class="form-control" style="width:230px;" placeholder="Cari Kode / SKU / Nama..." oninput="filterProdukTable(this.value)">
            <button class="btn btn-primary btn-sm" onclick="resetFormProduk(); switchProdTab('form');"><i class="fa-solid fa-plus"></i> Data Baru</button>
          </div>
        </div>
        <div class="table-wrap">
          <table id="tblMasterProduk">
            <thead><tr><th>Kode</th><th>SKU / Barcode</th><th>Nama</th><th>Kategori</th><th>PPN</th><th>Dasar Modal</th><th>Harga Jual</th><th>Margin Riil</th><th>Harga Grosir</th><th>Stok</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(p => {
                let gList = [];
                try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}
                const gHtml = gList.length ? gList.map(g => `<div style="font-size:11.5px;"><b>${g.kemasan}</b> (${g.isi} ${p.Satuan}): ${rp(g.hargaGrosir)}</div>`).join('') : '-';
                return `<tr>
                  <td>${p.Kode}</td><td><code>${p.SKU || '-'}</code></td>
                  <td><b>${p.Nama}</b> <span class="badge ${p.Tipe==='Barang'?'badge-blue':'badge-amber'}" style="font-size:10px;">${p.Tipe}</span></td>
                  <td>${p.Kategori}</td>
                  <td>${p.PakaiPPN === 'Ya' ? `<span class="badge badge-blue">${p.PPNPersen}%</span>` : 'Tidak'}</td>
                  <td>${rp(p.DasarMarginSesudahPPN || p.HPP)}</td>
                  <td><b>${rp(p.HargaJualSesudahPPN || p.HargaNormal)}</b></td>
                  <td><b>${Number(p.MarginRiil || 0).toFixed(2)}%</b></td>
                  <td>${gHtml}</td>
                  <td><b>${p.Stok}</b> ${p.Satuan}</td>
                  <td>
                    <button class="btn btn-warning btn-sm" onclick="editProduk('${p.ID}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn btn-danger btn-sm" onclick="confirmDelete('Produk','${p.ID}')"><i class="fa-solid fa-trash"></i></button>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- TAB 2 (DEFAULT AKTIF): FORM INPUT PRODUK -->
    <div id="prodPanel_form" style="display:${PROD_TAB === 'form' ? 'block' : 'none'};">
      <div class="card" style="padding:12px 16px;">
        <form id="frmProduk" class="prod-compact-form" onsubmit="saveProduk(event)">
          <input type="hidden" id="p_ID">
          <div class="form-grid-12">
            <div class="form-group col-3"><label>Kode Produk</label><input id="p_Kode" class="form-control" placeholder="BRG-001" required onkeydown="if(event.key==='Enter'){ event.preventDefault(); document.getElementById('p_SKU').focus(); }"></div>
            <div class="form-group col-6"><label><i class="fa-solid fa-barcode"></i> SKU / Barcode</label><input id="p_SKU" class="form-control scan-input" placeholder="Scan barcode atau ketik SKU..." onkeydown="if(event.key==='Enter'){ event.preventDefault(); document.getElementById('p_Nama').focus(); }"></div>
            <div class="form-group col-3"><label>Tipe</label><select id="p_Tipe" class="form-control"><option value="Barang">Barang</option><option value="Jasa">Jasa</option></select></div>
            <div class="form-group col-6"><label>Nama Produk / Jasa</label><input id="p_Nama" class="form-control" placeholder="Masukkan nama lengkap..." required></div>
            <div class="form-group col-4">
              <label>Kategori</label>
              <div class="input-with-btn">
                <select id="p_Kategori" class="form-control" required>${katOpts || '<option value="Umum">Umum</option>'}</select>
                <button type="button" class="btn btn-outline btn-sm" onclick="navigate('kategori')"><i class="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <div class="form-group col-2"><label>Satuan</label><input id="p_Satuan" class="form-control" value="Pcs" required></div>
          </div>

          <div class="prod-ppn-row">
            <div class="form-grid-12">
              <div class="form-group col-6"><label>PPN (Ya / Tidak)</label><select id="p_PakaiPPN" class="form-control" onchange="calcHargaProduk('ppn')"><option value="Ya">Ya</option><option value="Tidak">Tidak</option></select></div>
              <div class="form-group col-6"><label>Besaran PPN (%)</label><input type="number" step="any" id="p_PPNPersen" class="form-control" value="11" oninput="calcHargaProduk('ppn')"></div>
            </div>
          </div>

          <div class="form-grid-12">
            <div class="form-group col-6"><label>Harga Beli Sebelum PPN (Rp)</label><input type="number" step="any" id="p_HargaBeliSebelumPPN" class="form-control" value="0" required oninput="calcHargaProduk('hb_sebelum')"></div>
            <div class="form-group col-6"><label>Harga Beli Sesudah PPN (Rp)</label><input type="number" step="any" id="p_HargaBeliSesudahPPN" class="form-control" value="0" required oninput="calcHargaProduk('hb_sesudah')"></div>
            <div class="form-group col-6"><label>Discount Pembelian (%)</label><input type="number" step="any" id="p_DiskonBeli" class="form-control" value="0" oninput="calcHargaProduk('disc')"></div>
            <div class="form-group col-6"><label>Margin Setelah Disc</label><select id="p_MarginSetelahDisc" class="form-control" onchange="calcHargaProduk('disc')"><option value="Ya">Ya</option><option value="Tidak">Tidak</option></select></div>
            <div class="form-group col-6"><label>Dasar Margin Sebelum PPN (Rp)</label><input type="number" step="any" id="p_DasarMarginSebelumPPN" class="form-control ro-field" value="0" readonly></div>
            <div class="form-group col-6"><label>Dasar Margin Sesudah PPN (Rp)</label><input type="number" step="any" id="p_DasarMarginSesudahPPN" class="form-control ro-field" value="0" readonly></div>
            <div class="form-group col-6"><label>Patokan Margin (%)</label><input type="number" step="any" id="p_PatokanMargin" class="form-control" value="0" oninput="calcHargaProduk('patokan')"></div>
            <div class="form-group col-6"><label>Margin Riil (%) <span id="p_MarginWarn" style="color:#dc2626; font-weight:700;"></span></label><input type="number" step="any" id="p_MarginRiil" class="form-control ro-field" value="0" readonly></div>
            <div class="form-group col-6"><label>Harga Jual Sebelum PPN (Rp)</label><input type="number" step="any" id="p_HargaJualSebelumPPN" class="form-control" value="0" required oninput="calcHargaProduk('hj_sebelum')"></div>
            <div class="form-group col-6"><label>Harga Jual Setelah PPN (Rp)</label><input type="number" step="any" id="p_HargaJualSesudahPPN" class="form-control" value="0" required oninput="calcHargaProduk('hj_sesudah')"></div>
          </div>

          <div class="grosir-section">
            <div class="grosir-header">
              <div style="font-weight:700; font-size:13px;"><i class="fa-solid fa-cubes"></i> Harga Grosir (Konversi Kemasan)</div>
              <button type="button" class="btn btn-outline btn-sm" onclick="addGrosirRow()"><i class="fa-solid fa-plus"></i> Tambah Kemasan Grosir</button>
            </div>
            <div class="table-wrap">
              <table class="grosir-table">
                <thead><tr><th style="width:15%;">Nama Kemasan</th><th style="width:10%;">Isi</th><th style="width:20%;">Barcode Grosir</th><th style="width:12%;">Margin (%)</th><th style="width:18%;">Harga Satuan</th><th style="width:19%;">Harga Grosir</th><th style="width:6%;">Aksi</th></tr></thead>
                <tbody id="grosirBody"><tr class="grosir-empty"><td colspan="7" style="text-align:center; color:var(--muted); padding:8px;">Belum ada harga grosir. Klik "+ Tambah Kemasan Grosir".</td></tr></tbody>
              </table>
            </div>
          </div>

          <div class="form-actions" style="margin-top:10px;">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Data Produk</button>
            <button type="button" class="btn btn-outline" onclick="resetFormProduk()">Reset</button>
          </div>
        </form>
      </div>
    </div>

    <!-- TAB 3: HARGA PROMO -->
    <div id="prodPanel_promo" style="display:${PROD_TAB === 'promo' ? 'block' : 'none'};">
      <div class="card" style="margin-bottom:14px;">
        <div class="card-header"><div class="card-title">Form Input Harga Promo per Periode</div></div>
        <form id="frmPromo" class="prod-compact-form" onsubmit="savePromo(event)">
          <input type="hidden" id="pr_ID">
          <div class="form-grid-12">
            <div class="form-group col-3"><label>Kode Promo</label><input id="pr_KodePromo" class="form-control" placeholder="PRM-001" required></div>
            <div class="form-group col-5"><label>Nama Promo</label><input id="pr_NamaPromo" class="form-control" placeholder="Promo Gajian" required></div>
            <div class="form-group col-4"><label>Status</label><select id="pr_Status" class="form-control"><option value="Aktif">Aktif</option><option value="Nonaktif">Nonaktif</option></select></div>
            <div class="form-group col-6"><label>Pilih Produk</label><select id="pr_ProdukID" class="form-control" required onchange="onPromoProdukChange()"><option value="">-- Pilih Produk --</option>${prodOpts}</select></div>
            <div class="form-group col-3"><label>Harga Normal (Rp)</label><input type="number" step="any" id="pr_HargaNormal" class="form-control ro-field" value="0" readonly></div>
            <div class="form-group col-3"><label>Harga Promo (Rp)</label><input type="number" step="any" id="pr_HargaPromo" class="form-control" value="0" required oninput="calcPromoPreview()"></div>
            <div class="form-group col-3"><label>Tanggal Mulai</label><input type="date" id="pr_TanggalMulai" class="form-control" value="${tgl}" required></div>
            <div class="form-group col-3"><label>Tanggal Selesai</label><input type="date" id="pr_TanggalSelesai" class="form-control" value="${tgl}" required></div>
            <div class="form-group col-6"><label>Keterangan <span id="pr_PreviewHemat" style="color:#16a34a;"></span></label><input id="pr_Keterangan" class="form-control" placeholder="Catatan promo"></div>
          </div>
          <div class="form-actions" style="margin-top:10px;">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Promo</button>
            <button type="button" class="btn btn-outline" onclick="resetFormPromo()">Reset</button>
          </div>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Daftar Promo per Periode</div></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kode</th><th>Nama Promo</th><th>Produk</th><th>Normal</th><th>Promo</th><th>Periode</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              ${promoList.map(pr => `<tr>
                <td>${pr.KodePromo}</td><td><b>${pr.NamaPromo}</b></td><td>${pr.ProdukNama}</td>
                <td><del>${rp(pr.HargaNormal)}</del></td><td><b style="color:#16a34a;">${rp(pr.HargaPromo)}</b></td>
                <td>${pr.TanggalMulai} s/d ${pr.TanggalSelesai}</td><td>${getPromoStatusBadge(pr)}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editPromo('${pr.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('Promo','${pr.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">Belum ada promo.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- TAB 4: PAKET BUNDLING -->
    <div id="prodPanel_bundling" style="display:${PROD_TAB === 'bundling' ? 'block' : 'none'};">
      <div class="card" style="margin-bottom:14px;">
        <div class="card-header"><div class="card-title">Form Input Paket Bundling</div></div>
        <form id="frmBundling" class="prod-compact-form" onsubmit="saveBundling(event)">
          <input type="hidden" id="bd_ID">
          <div class="form-grid-12">
            <div class="form-group col-3"><label>Kode Bundling</label><input id="bd_KodeBundling" class="form-control" placeholder="BND-001" required></div>
            <div class="form-group col-3"><label>Barcode Paket</label><input id="bd_Barcode" class="form-control" placeholder="Barcode khusus"></div>
            <div class="form-group col-4"><label>Nama Paket Bundling</label><input id="bd_NamaBundling" class="form-control" required></div>
            <div class="form-group col-2"><label>Status</label><select id="bd_Status" class="form-control"><option value="Aktif">Aktif</option><option value="Nonaktif">Nonaktif</option></select></div>
          </div>
          <div style="background:#f8fafc; border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin:8px 0;">
            <div class="form-grid-12" style="align-items:end;">
              <div class="form-group col-7"><label>Tambah Produk ke Paket</label><select id="bd_PickProduk" class="form-control"><option value="">-- Pilih Produk --</option>${prodOpts}</select></div>
              <div class="form-group col-2"><label>Qty</label><input type="number" id="bd_PickQty" class="form-control" value="1" min="1"></div>
              <div class="form-group col-3"><button type="button" class="btn btn-primary btn-sm" style="width:100%; height:31px;" onclick="addBundlingItem()"><i class="fa-solid fa-plus"></i> Tambah</button></div>
            </div>
            <div class="table-wrap" style="margin-top:8px;">
              <table class="grosir-table">
                <thead><tr><th>Produk Komponen</th><th>Qty</th><th>Harga Normal</th><th>Subtotal</th><th>Hapus</th></tr></thead>
                <tbody id="bd_ItemsBody"></tbody>
              </table>
            </div>
          </div>
          <div class="form-grid-12">
            <div class="form-group col-3"><label>Total Harga Normal</label><input type="number" step="any" id="bd_TotalNormal" class="form-control ro-field" value="0" readonly></div>
            <div class="form-group col-3"><label>Harga Paket Bundling</label><input type="number" step="any" id="bd_HargaBundling" class="form-control" value="0" required oninput="calcBundlingPreview()"></div>
            <div class="form-group col-3"><label>Berlaku Mulai</label><input type="date" id="bd_TanggalMulai" class="form-control"></div>
            <div class="form-group col-3"><label>Berlaku Selesai</label><input type="date" id="bd_TanggalSelesai" class="form-control"></div>
            <div class="form-group col-12"><label>Keterangan <span id="bd_PreviewHemat" style="color:#16a34a;"></span></label><input id="bd_Keterangan" class="form-control"></div>
          </div>
          <div class="form-actions" style="margin-top:10px;">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Bundling</button>
            <button type="button" class="btn btn-outline" onclick="resetFormBundling()">Reset</button>
          </div>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Daftar Paket Bundling</div></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kode / Barcode</th><th>Nama Paket</th><th>Komponen</th><th>Normal</th><th>Harga Paket</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              ${bundlingList.map(bd => {
                let items = []; try { items = JSON.parse(bd.ItemsJSON || '[]'); } catch (e) {}
                return `<tr>
                  <td><b>${bd.KodeBundling}</b>${bd.Barcode ? `<br><code>${bd.Barcode}</code>` : ''}</td>
                  <td><b>${bd.NamaBundling}</b></td>
                  <td>${items.map(it => `<div style="font-size:11.5px;">• ${it.qty}x ${it.nama}</div>`).join('')}</td>
                  <td><del>${rp(bd.TotalNormal)}</del></td>
                  <td><b style="color:#16a34a;">${rp(bd.HargaBundling)}</b></td>
                  <td>${getPromoStatusBadge(bd)}</td>
                  <td>
                    <button class="btn btn-warning btn-sm" onclick="editBundling('${bd.ID}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn btn-danger btn-sm" onclick="confirmDelete('Bundling','${bd.ID}')"><i class="fa-solid fa-trash"></i></button>
                  </td>
                </tr>`;
              }).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Belum ada bundling.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  renderBundlingItemsTable();
}

function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function getPPNFactor() {
  const pakai = document.getElementById('p_PakaiPPN')?.value || 'Tidak';
  const pct = Number(document.getElementById('p_PPNPersen')?.value) || 0;
  return pakai === 'Ya' ? (1 + pct / 100) : 1;
}

function calcHargaProduk(trigger) {
  const f = getPPNFactor();
  const elHB0 = document.getElementById('p_HargaBeliSebelumPPN');
  const elHB1 = document.getElementById('p_HargaBeliSesudahPPN');
  const elDisc = document.getElementById('p_DiskonBeli');
  const elAfterDisc = document.getElementById('p_MarginSetelahDisc');
  const elDM0 = document.getElementById('p_DasarMarginSebelumPPN');
  const elDM1 = document.getElementById('p_DasarMarginSesudahPPN');
  const elPM = document.getElementById('p_PatokanMargin');
  const elMR = document.getElementById('p_MarginRiil');
  const elHJ0 = document.getElementById('p_HargaJualSebelumPPN');
  const elHJ1 = document.getElementById('p_HargaJualSesudahPPN');
  const elWarn = document.getElementById('p_MarginWarn');

  let hb0 = Number(elHB0.value) || 0, hb1 = Number(elHB1.value) || 0;
  const disc = Number(elDisc.value) || 0, afterDisc = elAfterDisc.value === 'Ya';
  const pm = Number(elPM.value) || 0;
  let hj0 = Number(elHJ0.value) || 0, hj1 = Number(elHJ1.value) || 0;

  if (trigger === 'hb_sesudah') { hb0 = f > 0 ? round2(hb1 / f) : hb1; elHB0.value = hb0; }
  else if (trigger === 'hb_sebelum' || trigger === 'ppn') { hb1 = round2(hb0 * f); elHB1.value = hb1; }

  const discFactor = afterDisc ? (1 - disc / 100) : 1;
  const dm0 = round2(hb0 * discFactor), dm1 = round2(hb1 * discFactor);
  elDM0.value = dm0; elDM1.value = dm1;

  if (trigger === 'hj_sebelum') { hj1 = round2(hj0 * f); elHJ1.value = hj1; }
  else if (trigger === 'hj_sesudah') { hj0 = f > 0 ? round2(hj1 / f) : hj1; elHJ0.value = hj0; }
  else { hj0 = round2(dm0 * (1 + pm / 100)); hj1 = round2(hj0 * f); elHJ0.value = hj0; elHJ1.value = hj1; }

  const mr = dm0 > 0 ? round2(((hj0 - dm0) / dm0) * 100) : 0;
  elMR.value = mr;

  const isInvalidMargin = (dm0 > 0 && (hj0 <= dm0 || hj1 <= dm1 || mr <= 0));
  if (elWarn) {
    elWarn.textContent = isInvalidMargin ? '(Dilarang: Margin <= 0% / di bawah harga beli!)' : '';
  }
  elHJ1.style.borderColor = isInvalidMargin ? '#dc2626' : '';
  elMR.style.color = isInvalidMargin ? '#dc2626' : '#16a34a';

  refreshAllGrosirMargins();
}

function getModalSatuanProduk() {
  const dm1 = Number(document.getElementById('p_DasarMarginSesudahPPN')?.value) || 0;
  return dm1 > 0 ? dm1 : (Number(document.getElementById('p_HargaBeliSesudahPPN')?.value) || 0);
}

function addGrosirRow(data) {
  const tbody = document.getElementById('grosirBody');
  if (!tbody) return;
  const emptyRow = tbody.querySelector('.grosir-empty');
  if (emptyRow) emptyRow.remove();
  const d = data || { kemasan: '', isi: 12, barcode: '', margin: 5, hargaSatuan: 0, hargaGrosir: 0 };
  const tr = document.createElement('tr');
  tr.className = 'grosir-row';
  tr.innerHTML = `
    <td><input type="text" class="g-kemasan" value="${d.kemasan || ''}" placeholder="Pack/Dus"></td>
    <td><input type="number" step="any" class="g-isi" value="${d.isi || 1}" min="1" oninput="calcGrosirRow(this,'isi')"></td>
    <td><input type="text" class="g-barcode" value="${d.barcode || ''}" placeholder="Barcode"></td>
    <td><input type="number" step="any" class="g-margin" value="${d.margin || 0}" oninput="calcGrosirRow(this,'margin')"></td>
    <td><input type="number" step="any" class="g-satuan" value="${d.hargaSatuan || 0}" oninput="calcGrosirRow(this,'satuan')"></td>
    <td><input type="number" step="any" class="g-grosir" value="${d.hargaGrosir || 0}" oninput="calcGrosirRow(this,'grosir')"></td>
    <td style="text-align:center;"><button type="button" class="btn btn-danger btn-sm" style="padding:2px 7px;" onclick="removeGrosirRow(this)"><i class="fa-solid fa-xmark"></i></button></td>
  `;
  tbody.appendChild(tr);
  if (!data) calcGrosirRow(tr.querySelector('.g-margin'), 'margin');
}

function removeGrosirRow(btn) {
  btn.closest('tr')?.remove();
  const tbody = document.getElementById('grosirBody');
  if (tbody && tbody.querySelectorAll('.grosir-row').length === 0) {
    tbody.innerHTML = `<tr class="grosir-empty"><td colspan="7" style="text-align:center; color:var(--muted); padding:8px;">Belum ada harga grosir.</td></tr>`;
  }
}

function calcGrosirRow(el, trigger) {
  const tr = el.closest('tr');
  if (!tr) return;
  const modal = getModalSatuanProduk();
  const isi = Number(tr.querySelector('.g-isi').value) || 0;
  let margin = Number(tr.querySelector('.g-margin').value) || 0;
  let satuan = Number(tr.querySelector('.g-satuan').value) || 0;
  let grosir = Number(tr.querySelector('.g-grosir').value) || 0;

  if (trigger === 'margin') { satuan = round2(modal * (1 + margin / 100)); grosir = round2(satuan * isi); }
  else if (trigger === 'satuan') { grosir = round2(satuan * isi); margin = modal > 0 ? round2(((satuan - modal) / modal) * 100) : 0; }
  else if (trigger === 'grosir') { satuan = isi > 0 ? round2(grosir / isi) : 0; margin = modal > 0 ? round2(((satuan - modal) / modal) * 100) : 0; }
  else if (trigger === 'isi') {
    if (satuan > 0) grosir = round2(satuan * isi);
    else if (grosir > 0 && isi > 0) { satuan = round2(grosir / isi); margin = modal > 0 ? round2(((satuan - modal) / modal) * 100) : 0; }
  }
  tr.querySelector('.g-margin').value = margin;
  tr.querySelector('.g-satuan').value = satuan;
  tr.querySelector('.g-grosir').value = grosir;

  const badGrosir = (modal > 0 && (satuan <= modal || margin <= 0));
  tr.querySelector('.g-margin').style.color = badGrosir ? '#dc2626' : '';
  tr.querySelector('.g-satuan').style.borderColor = badGrosir ? '#dc2626' : '';
}

function refreshAllGrosirMargins() {
  const modal = getModalSatuanProduk();
  document.querySelectorAll('#grosirBody .grosir-row').forEach(tr => {
    const satuan = Number(tr.querySelector('.g-satuan').value) || 0;
    if (satuan > 0) {
      const m = modal > 0 ? round2(((satuan - modal) / modal) * 100) : 0;
      tr.querySelector('.g-margin').value = m;
      const badGrosir = (modal > 0 && (satuan <= modal || m <= 0));
      tr.querySelector('.g-margin').style.color = badGrosir ? '#dc2626' : '';
      tr.querySelector('.g-satuan').style.borderColor = badGrosir ? '#dc2626' : '';
    }
  });
}

function collectGrosirRows() {
  const rows = [];
  document.querySelectorAll('#grosirBody .grosir-row').forEach(tr => {
    const kemasan = tr.querySelector('.g-kemasan').value.trim();
    const isi = Number(tr.querySelector('.g-isi').value) || 0;
    const barcode = tr.querySelector('.g-barcode').value.trim();
    const margin = Number(tr.querySelector('.g-margin').value) || 0;
    const hargaSatuan = Number(tr.querySelector('.g-satuan').value) || 0;
    const hargaGrosir = Number(tr.querySelector('.g-grosir').value) || 0;
    if (kemasan && isi > 0 && hargaGrosir > 0) rows.push({ kemasan, isi, barcode, margin, hargaSatuan, hargaGrosir });
  });
  return rows;
}

function resetFormProduk() {
  document.getElementById('frmProduk')?.reset();
  document.getElementById('p_ID').value = '';
  document.getElementById('p_PakaiPPN').value = 'Ya';
  document.getElementById('p_PPNPersen').value = 11;
  document.getElementById('p_MarginSetelahDisc').value = 'Ya';
  const warnEl = document.getElementById('p_MarginWarn');
  if (warnEl) warnEl.textContent = '';
  const tbody = document.getElementById('grosirBody');
  if (tbody) tbody.innerHTML = `<tr class="grosir-empty"><td colspan="7" style="text-align:center; color:var(--muted); padding:8px;">Belum ada harga grosir.</td></tr>`;
}

function filterProdukTable(kw) {
  const q = String(kw || '').toLowerCase();
  document.querySelectorAll('#tblMasterProduk tbody tr').forEach(tr => {
    tr.style.display = tr.innerText.toLowerCase().includes(q) ? '' : 'none';
  });
}

function saveProduk(e) {
  e.preventDefault();
  const hb0 = Number(document.getElementById('p_HargaBeliSebelumPPN').value) || 0;
  const hb1 = Number(document.getElementById('p_HargaBeliSesudahPPN').value) || 0;
  const dm0 = Number(document.getElementById('p_DasarMarginSebelumPPN').value) || 0;
  const dm1 = Number(document.getElementById('p_DasarMarginSesudahPPN').value) || 0;
  const hj0 = Number(document.getElementById('p_HargaJualSebelumPPN').value) || 0;
  const hj1 = Number(document.getElementById('p_HargaJualSesudahPPN').value) || 0;
  const mr = Number(document.getElementById('p_MarginRiil').value) || 0;

  const modal0 = dm0 > 0 ? dm0 : hb0;
  const modal1 = dm1 > 0 ? dm1 : hb1;

  // PROTEKSI MARGIN <= 0% (HARGA REGULER)
  if ((modal0 > 0 && hj0 <= modal0) || (modal1 > 0 && hj1 <= modal1) || (modal0 > 0 && mr <= 0) || hj1 <= 0) {
    return showAlertModal(
      `Proteksi Margin Aktif!\nHarga Jual (${rp(hj1)}) tidak boleh sama dengan atau di bawah Dasar Harga Beli (${rp(modal1)}).\nMargin harus lebih besar dari 0%!`,
      'Harga Jual Ditolak'
    );
  }

  // PROTEKSI MARGIN <= 0% (HARGA GROSIR)
  const grosirRows = collectGrosirRows();
  for (const g of grosirRows) {
    if (modal1 > 0 && (g.hargaSatuan <= modal1 || g.margin <= 0)) {
      return showAlertModal(
        `Proteksi Margin Grosir Aktif!\nHarga satuan kemasan "${g.kemasan}" (${rp(g.hargaSatuan)}) tidak boleh sama dengan atau di bawah Harga Beli (${rp(modal1)}).\nMargin grosir harus > 0%!`,
        'Harga Grosir Ditolak'
      );
    }
  }

  PROD_TAB = 'list';
  submitCRUD('Produk', {
    ID: document.getElementById('p_ID').value, Kode: document.getElementById('p_Kode').value,
    SKU: document.getElementById('p_SKU').value, Nama: document.getElementById('p_Nama').value,
    Tipe: document.getElementById('p_Tipe').value, Kategori: document.getElementById('p_Kategori').value,
    Satuan: document.getElementById('p_Satuan').value, PakaiPPN: document.getElementById('p_PakaiPPN').value,
    PPNPersen: Number(document.getElementById('p_PPNPersen').value) || 0,
    HargaBeliSebelumPPN: hb0,
    HargaBeliSesudahPPN: hb1,
    DiskonBeli: Number(document.getElementById('p_DiskonBeli').value) || 0,
    MarginSetelahDisc: document.getElementById('p_MarginSetelahDisc').value,
    DasarMarginSebelumPPN: dm0,
    DasarMarginSesudahPPN: dm1,
    PatokanMargin: Number(document.getElementById('p_PatokanMargin').value) || 0,
    MarginRiil: mr,
    HargaJualSebelumPPN: hj0,
    HargaJualSesudahPPN: hj1, HPP: dm1, HargaNormal: hj1,
    GrosirJSON: JSON.stringify(grosirRows)
  });
}

function editProduk(id) {
  const p = (DB.Produk || []).find(x => x.ID === id);
  if (!p) return;
  switchProdTab('form');
  const katSel = document.getElementById('p_Kategori');
  if (katSel && p.Kategori && !Array.from(katSel.options).some(o => o.value === p.Kategori)) {
    const opt = document.createElement('option'); opt.value = p.Kategori; opt.text = p.Kategori; katSel.add(opt);
  }
  ['ID','Kode','SKU','Nama','Tipe','Kategori','Satuan','PakaiPPN','PPNPersen','HargaBeliSebelumPPN','HargaBeliSesudahPPN','DiskonBeli','MarginSetelahDisc','DasarMarginSebelumPPN','DasarMarginSesudahPPN','PatokanMargin','MarginRiil','HargaJualSebelumPPN','HargaJualSesudahPPN'].forEach(k => {
    const el = document.getElementById('p_' + k);
    if (el && p[k] !== undefined && p[k] !== '') el.value = p[k];
  });
  const tbody = document.getElementById('grosirBody');
  tbody.innerHTML = '';
  let gList = []; try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}
  if (gList.length > 0) gList.forEach(g => addGrosirRow(g));
  else tbody.innerHTML = `<tr class="grosir-empty"><td colspan="7" style="text-align:center; color:var(--muted); padding:8px;">Belum ada harga grosir.</td></tr>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* --- PROMO --- */
function onPromoProdukChange() {
  const p = (DB.Produk || []).find(x => x.ID === document.getElementById('pr_ProdukID').value);
  document.getElementById('pr_HargaNormal').value = p ? (Number(p.HargaJualSesudahPPN || p.HargaNormal) || 0) : 0;
  calcPromoPreview();
}

function calcPromoPreview() {
  const p = (DB.Produk || []).find(x => x.ID === document.getElementById('pr_ProdukID')?.value);
  const modal = p ? (Number(p.DasarMarginSesudahPPN || p.HPP || p.HargaBeliSesudahPPN) || 0) : 0;
  const n = Number(document.getElementById('pr_HargaNormal').value) || 0;
  const pr = Number(document.getElementById('pr_HargaPromo').value) || 0;
  const lbl = document.getElementById('pr_PreviewHemat');
  if (!lbl) return;
  if (modal > 0 && pr > 0 && pr <= modal) {
    lbl.style.color = '#dc2626';
    lbl.textContent = `(Dilarang: Harga Promo <= Harga Beli ${rp(modal)}!)`;
  } else if (n > 0 && pr > 0 && pr < n) {
    lbl.style.color = '#16a34a';
    lbl.textContent = `(Hemat ${rp(n - pr)} / ${(((n - pr) / n) * 100).toFixed(1)}%)`;
  } else {
    lbl.textContent = '';
  }
}

function resetFormPromo() {
  document.getElementById('frmPromo').reset();
  document.getElementById('pr_ID').value = '';
  document.getElementById('pr_HargaNormal').value = 0;
  document.getElementById('pr_PreviewHemat').textContent = '';
}

function savePromo(e) {
  e.preventDefault();
  const p = (DB.Produk || []).find(x => x.ID === document.getElementById('pr_ProdukID').value);
  if (!p) return showAlertModal('Pilih produk terlebih dahulu!');
  const hargaPromo = Number(document.getElementById('pr_HargaPromo').value) || 0;
  const modal = Number(p.DasarMarginSesudahPPN || p.HPP || p.HargaBeliSesudahPPN) || 0;

  if (modal > 0 && hargaPromo <= modal) {
    return showAlertModal(
      `Proteksi Margin Aktif!\nHarga Promo (${rp(hargaPromo)}) tidak boleh sama dengan atau di bawah Harga Beli produk (${rp(modal)})!`,
      'Harga Promo Ditolak'
    );
  }

  PROD_TAB = 'promo';
  submitCRUD('Promo', {
    ID: document.getElementById('pr_ID').value, KodePromo: document.getElementById('pr_KodePromo').value,
    NamaPromo: document.getElementById('pr_NamaPromo').value, ProdukID: p.ID, ProdukNama: p.Nama,
    HargaNormal: Number(document.getElementById('pr_HargaNormal').value) || 0,
    HargaPromo: hargaPromo,
    TanggalMulai: document.getElementById('pr_TanggalMulai').value,
    TanggalSelesai: document.getElementById('pr_TanggalSelesai').value,
    Status: document.getElementById('pr_Status').value, Keterangan: document.getElementById('pr_Keterangan').value
  });
}

function editPromo(id) {
  const pr = (DB.Promo || []).find(x => x.ID === id);
  if (!pr) return;
  switchProdTab('promo');
  ['ID','KodePromo','NamaPromo','ProdukID','HargaNormal','HargaPromo','TanggalMulai','TanggalSelesai','Status','Keterangan'].forEach(k => {
    const el = document.getElementById('pr_' + k); if (el) el.value = pr[k] !== undefined ? pr[k] : '';
  });
  calcPromoPreview();
}

/* --- BUNDLING --- */
function getBundlingTotalModal() {
  return BUNDLING_DRAFT_ITEMS.reduce((s, it) => {
    const p = (DB.Produk || []).find(x => x.ID === it.produkId);
    const modal = p ? (Number(p.DasarMarginSesudahPPN || p.HPP || p.HargaBeliSesudahPPN) || 0) : 0;
    return s + (modal * (Number(it.qty) || 1));
  }, 0);
}

function addBundlingItem() {
  const p = (DB.Produk || []).find(x => x.ID === document.getElementById('bd_PickProduk').value);
  const qty = Number(document.getElementById('bd_PickQty').value) || 1;
  if (!p) return showAlertModal('Pilih produk komponen terlebih dahulu!');
  const ex = BUNDLING_DRAFT_ITEMS.find(it => it.produkId === p.ID);
  if (ex) ex.qty += qty;
  else BUNDLING_DRAFT_ITEMS.push({ produkId: p.ID, kode: p.Kode, nama: p.Nama, satuan: p.Satuan, qty, hargaNormal: Number(p.HargaJualSesudahPPN || p.HargaNormal) || 0 });
  document.getElementById('bd_PickProduk').value = '';
  document.getElementById('bd_PickQty').value = 1;
  renderBundlingItemsTable();
}

function removeBundlingItem(idx) { BUNDLING_DRAFT_ITEMS.splice(idx, 1); renderBundlingItemsTable(); }

function renderBundlingItemsTable() {
  const tbody = document.getElementById('bd_ItemsBody');
  if (!tbody) return;
  tbody.innerHTML = BUNDLING_DRAFT_ITEMS.length ? BUNDLING_DRAFT_ITEMS.map((it, idx) => `
    <tr>
      <td><b>${it.nama}</b> (${it.kode})</td><td>${it.qty} ${it.satuan || 'Pcs'}</td>
      <td>${rp(it.hargaNormal)}</td><td><b>${rp(it.qty * it.hargaNormal)}</b></td>
      <td style="text-align:center;"><button type="button" class="btn btn-danger btn-sm" style="padding:2px 7px;" onclick="removeBundlingItem(${idx})"><i class="fa-solid fa-xmark"></i></button></td>
    </tr>
  `).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:8px;">Belum ada produk komponen.</td></tr>';
  const total = BUNDLING_DRAFT_ITEMS.reduce((s, it) => s + (Number(it.qty) * Number(it.hargaNormal)), 0);
  const elTotal = document.getElementById('bd_TotalNormal');
  if (elTotal) elTotal.value = total;
  calcBundlingPreview();
}

function calcBundlingPreview() {
  const n = Number(document.getElementById('bd_TotalNormal')?.value) || 0;
  const h = Number(document.getElementById('bd_HargaBundling')?.value) || 0;
  const totalModal = getBundlingTotalModal();
  const lbl = document.getElementById('bd_PreviewHemat');
  if (!lbl) return;
  if (totalModal > 0 && h > 0 && h <= totalModal) {
    lbl.style.color = '#dc2626';
    lbl.textContent = `(Dilarang: Harga Paket <= Total Modal Komponen ${rp(totalModal)}!)`;
  } else if (n > 0 && h > 0 && h < n) {
    lbl.style.color = '#16a34a';
    lbl.textContent = `(Hemat ${rp(n - h)} / ${(((n - h) / n) * 100).toFixed(1)}%)`;
  } else {
    lbl.textContent = '';
  }
}

function resetFormBundling() {
  document.getElementById('frmBundling').reset();
  document.getElementById('bd_ID').value = '';
  BUNDLING_DRAFT_ITEMS = [];
  renderBundlingItemsTable();
}

function saveBundling(e) {
  e.preventDefault();
  if (BUNDLING_DRAFT_ITEMS.length === 0) return showAlertModal('Tambahkan minimal 1 produk ke paket bundling!');
  const hargaBundling = Number(document.getElementById('bd_HargaBundling').value) || 0;
  const totalModal = getBundlingTotalModal();
  if (totalModal > 0 && hargaBundling <= totalModal) {
    return showAlertModal(
      `Proteksi Margin Aktif!\nHarga Paket Bundling (${rp(hargaBundling)}) tidak boleh sama dengan atau di bawah Total Harga Beli komponen (${rp(totalModal)})!`,
      'Harga Bundling Ditolak'
    );
  }
  PROD_TAB = 'bundling';
  const rec = {
    ID: document.getElementById('bd_ID').value, KodeBundling: document.getElementById('bd_KodeBundling').value,
    Barcode: document.getElementById('bd_Barcode').value, NamaBundling: document.getElementById('bd_NamaBundling').value,
    ItemsJSON: JSON.stringify(BUNDLING_DRAFT_ITEMS), TotalNormal: Number(document.getElementById('bd_TotalNormal').value) || 0,
    HargaBundling: hargaBundling,
    TanggalMulai: document.getElementById('bd_TanggalMulai').value, TanggalSelesai: document.getElementById('bd_TanggalSelesai').value,
    Status: document.getElementById('bd_Status').value, Keterangan: document.getElementById('bd_Keterangan').value
  };
  BUNDLING_DRAFT_ITEMS = [];
  submitCRUD('Bundling', rec);
}

function editBundling(id) {
  const bd = (DB.Bundling || []).find(x => x.ID === id);
  if (!bd) return;
  switchProdTab('bundling');
  ['ID','KodeBundling','Barcode','NamaBundling','TotalNormal','HargaBundling','TanggalMulai','TanggalSelesai','Status','Keterangan'].forEach(k => {
    const el = document.getElementById('bd_' + k); if (el) el.value = bd[k] !== undefined ? bd[k] : '';
  });
  try { BUNDLING_DRAFT_ITEMS = JSON.parse(bd.ItemsJSON || '[]'); } catch (e) { BUNDLING_DRAFT_ITEMS = []; }
  renderBundlingItemsTable();
}

/* --- CUSTOMER & KELOMPOK CUSTOMER (DISKON TERKUNCI PER KELOMPOK) --- */
function switchCustTab(tab) {
  CUST_TAB = tab;
  ['list', 'form', 'groups'].forEach(t => {
    const panel = document.getElementById('custPanel_' + t);
    const btn = document.getElementById('custTabBtn_' + t);
    if (panel) panel.style.display = (t === tab) ? 'block' : 'none';
    if (btn) btn.classList.toggle('active', t === tab);
  });
}

function renderCustomer() {
  const list = DB.Customer || [];
  const groupsMap = getCustomerGroupsMap();
  const groupNames = Object.keys(groupsMap);
  const groupOpts = groupNames.map(g => `<option value="${g}">${g} (Diskon ${groupsMap[g]}%)</option>`).join('');

  document.getElementById('mainContent').innerHTML = `
    <div class="prod-tabs-bar">
      <button type="button" id="custTabBtn_list" class="prod-tab-btn ${CUST_TAB === 'list' ? 'active' : ''}" onclick="switchCustTab('list')">
        <i class="fa-solid fa-list"></i> Daftar Customer <span class="badge ${CUST_TAB === 'list' ? 'badge-amber' : 'badge-blue'}">${list.length}</span>
      </button>
      <button type="button" id="custTabBtn_form" class="prod-tab-btn ${CUST_TAB === 'form' ? 'active' : ''}" onclick="switchCustTab('form')">
        <i class="fa-solid fa-user-plus"></i> Input Data Customer
      </button>
      <button type="button" id="custTabBtn_groups" class="prod-tab-btn ${CUST_TAB === 'groups' ? 'active' : ''}" onclick="switchCustTab('groups')">
        <i class="fa-solid fa-users-gear"></i> Kelompok & Diskon Customer
      </button>
    </div>

    <!-- TAB 1: DAFTAR CUSTOMER -->
    <div id="custPanel_list" style="display:${CUST_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daftar Customer</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="switchCustTab('groups')"><i class="fa-solid fa-users-gear"></i> Ubah Kelompok Customer</button>
            <button class="btn btn-primary btn-sm" onclick="resetFormCustomer(); switchCustTab('form');"><i class="fa-solid fa-plus"></i> Data Baru</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kode</th><th>Nama</th><th>Kelompok</th><th>Diskon Kelompok</th><th>Telepon</th><th>Alamat</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(c => {
                const disc = getGroupDiscount(c.Kelompok);
                return `<tr>
                  <td>${c.Kode}</td><td><b>${c.Nama}</b></td><td><span class="badge badge-blue">${c.Kelompok}</span></td>
                  <td><b>${disc}%</b></td><td>${c.Telepon || '-'}</td><td>${c.Alamat || '-'}</td>
                  <td>
                    <button class="btn btn-warning btn-sm" title="Edit Data Customer" onclick="editCustomer('${c.ID}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn btn-danger btn-sm" title="Hapus" onclick="confirmDelete('Customer','${c.ID}')"><i class="fa-solid fa-trash"></i></button>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- TAB 2 (DEFAULT): FORM INPUT CUSTOMER (DISKON OTOMATIS DARI KELOMPOK) -->
    <div id="custPanel_form" style="display:${CUST_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form Input Data Customer</div></div>
        <form id="frmCust" onsubmit="saveCustomer(event)">
          <input type="hidden" id="c_ID">
          <div class="form-grid">
            <div class="form-group"><label>Kode Customer</label><input id="c_Kode" class="form-control" placeholder="CUST-001" required></div>
            <div class="form-group"><label>Nama Customer</label><input id="c_Nama" class="form-control" placeholder="Nama lengkap customer" required></div>
            <div class="form-group"><label>Kelompok Customer</label><select id="c_Kelompok" class="form-control" onchange="autoDiskonKelompok()">${groupOpts}</select></div>
            <div class="form-group"><label>Diskon Otomatis Kelompok (%)</label><input type="number" id="c_DiskonPersen" class="form-control ro-field" value="${groupsMap[groupNames[0]] || 0}" readonly></div>
            <div class="form-group"><label>Telepon</label><input id="c_Telepon" class="form-control" placeholder="08..."></div>
            <div class="form-group"><label>Alamat</label><input id="c_Alamat" class="form-control" placeholder="Alamat customer"></div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Customer</button>
            <button type="button" class="btn btn-outline" onclick="resetFormCustomer()">Reset</button>
          </div>
        </form>
      </div>
    </div>

    <!-- TAB 3: FORM KHUSUS KELOMPOK CUSTOMER & BESARAN DISKON -->
    <div id="custPanel_groups" style="display:${CUST_TAB === 'groups' ? 'block' : 'none'};">
      <div class="pos-grid">
        <!-- Kiri: Atur Besaran Diskon per Kelompok -->
        <div class="card">
          <div class="card-header"><div class="card-title"><i class="fa-solid fa-percent"></i> Pengaturan Diskon per Kelompok</div></div>
          <p style="font-size:12.5px; color:var(--muted); margin-bottom:12px;">
            Besaran diskon dikunci berdasarkan <b>Kelompok Customer</b>. Mengubah diskon kelompok akan otomatis memperbarui seluruh customer dalam kelompok tersebut.
          </p>
          <div class="table-wrap" style="margin-bottom:14px;">
            <table>
              <thead><tr><th>Nama Kelompok</th><th>Jml Customer</th><th style="width:120px;">Diskon (%)</th><th>Aksi</th></tr></thead>
              <tbody>
                ${groupNames.map((gName, idx) => {
                  const jml = list.filter(c => c.Kelompok === gName).length;
                  return `<tr>
                    <td><b>${gName}</b></td>
                    <td><span class="badge badge-blue">${jml} orang</span></td>
                    <td><input type="number" step="any" min="0" max="100" id="grpDisc_${idx}" class="form-control" style="padding:5px 8px;" value="${groupsMap[gName]}"></td>
                    <td><button type="button" class="btn btn-primary btn-sm" onclick="updateCustomerGroupDiscount('${gName}', 'grpDisc_${idx}')"><i class="fa-solid fa-save"></i> Terapkan</button></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div style="background:#f8fafc; border:1px solid var(--border); border-radius:8px; padding:10px 12px;">
            <div style="font-weight:700; font-size:12.5px; margin-bottom:8px;">Tambah Kelompok Customer Baru</div>
            <div class="form-grid-12">
              <div class="form-group col-6"><label>Nama Kelompok</label><input id="newGrp_Nama" class="form-control" placeholder="cth: Reseller / Karyawan"></div>
              <div class="form-group col-3"><label>Diskon (%)</label><input type="number" step="any" min="0" max="100" id="newGrp_Disc" class="form-control" value="0"></div>
              <div class="form-group col-3"><button type="button" class="btn btn-success btn-sm" style="width:100%; height:35px;" onclick="addNewCustomerGroup()"><i class="fa-solid fa-plus"></i> Tambah</button></div>
            </div>
          </div>
        </div>

        <!-- Kanan: Form Khusus Ubah Kelompok Customer -->
        <div class="card">
          <div class="card-header"><div class="card-title"><i class="fa-solid fa-user-pen"></i> Form Khusus Ubah Kelompok Customer</div></div>
          <div class="form-grid-12" style="margin-bottom:12px;">
            <div class="form-group col-7">
              <label>Pindahkan Customer Terpilih ke Kelompok:</label>
              <select id="bulk_TargetKelompok" class="form-control">${groupOpts}</select>
            </div>
            <div class="form-group col-5">
              <button type="button" class="btn btn-primary" style="width:100%; justify-content:center;" onclick="applyChangeCustomerGroup()">
                <i class="fa-solid fa-check"></i> Ubah Kelompok
              </button>
            </div>
          </div>
          <div class="table-wrap" style="max-height:360px; overflow-y:auto;">
            <table>
              <thead>
                <tr>
                  <th style="width:36px;"><input type="checkbox" onchange="document.querySelectorAll('.cust-grp-chk').forEach(cb => cb.checked = this.checked)"></th>
                  <th>Nama Customer</th>
                  <th>Kelompok Saat Ini</th>
                  <th>Diskon</th>
                </tr>
              </thead>
              <tbody>
                ${list.map(c => `<tr>
                  <td><input type="checkbox" class="cust-grp-chk" value="${c.ID}"></td>
                  <td><b>${c.Nama}</b><br><small style="color:var(--muted);">${c.Kode}</small></td>
                  <td><span class="badge badge-blue">${c.Kelompok}</span></td>
                  <td><b>${getGroupDiscount(c.Kelompok)}%</b></td>
                </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--muted);">Belum ada data customer.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

function resetFormCustomer() {
  document.getElementById('frmCust')?.reset();
  document.getElementById('c_ID').value = '';
  autoDiskonKelompok();
}

function autoDiskonKelompok() {
  const kel = document.getElementById('c_Kelompok')?.value || 'Umum';
  const elDisc = document.getElementById('c_DiskonPersen');
  if (elDisc) elDisc.value = getGroupDiscount(kel);
}

function saveCustomer(e) {
  e.preventDefault();
  const kelompok = document.getElementById('c_Kelompok').value;
  const lockedDisc = getGroupDiscount(kelompok);
  CUST_TAB = 'list';
  submitCRUD('Customer', {
    ID: document.getElementById('c_ID').value, Kode: document.getElementById('c_Kode').value,
    Nama: document.getElementById('c_Nama').value, Kelompok: kelompok,
    DiskonPersen: lockedDisc,
    Telepon: document.getElementById('c_Telepon').value, Alamat: document.getElementById('c_Alamat').value
  });
}

function editCustomer(id) {
  const c = (DB.Customer || []).find(x => x.ID === id);
  if (!c) return;
  switchCustTab('form');
  ['ID', 'Kode', 'Nama', 'Kelompok', 'Telepon', 'Alamat'].forEach(k => {
    const el = document.getElementById('c_' + k);
    if (el) el.value = c[k] || '';
  });
  autoDiskonKelompok();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function addNewCustomerGroup() {
  const nama = (document.getElementById('newGrp_Nama')?.value || '').trim();
  const disc = Math.max(0, Math.min(100, Number(document.getElementById('newGrp_Disc')?.value) || 0));
  if (!nama) return showAlertModal('Nama kelompok customer wajib diisi!');
  const map = getCustomerGroupsMap();
  map[nama] = disc;
  saveCustomerGroupsMap(map);
  toast(`Kelompok "${nama}" (${disc}%) ditambahkan`);
  renderCustomer();
}

async function updateCustomerGroupDiscount(groupName, inputId) {
  const newDisc = Math.max(0, Math.min(100, Number(document.getElementById(inputId)?.value) || 0));
  const map = getCustomerGroupsMap();
  map[groupName] = newDisc;
  saveCustomerGroupsMap(map);

  const affected = (DB.Customer || []).filter(c => c.Kelompok === groupName && Number(c.DiskonPersen) !== newDisc);
  if (affected.length > 0) {
    showLoader(true, `Memperbarui diskon ${affected.length} customer kelompok ${groupName}...`);
    for (const c of affected) {
      await API.saveRecord('Customer', Object.assign({}, c, { DiskonPersen: newDisc }), USER.Nama);
    }
    DB = await API.getAllData();
    showLoader(false);
  }
  toast(`Diskon kelompok "${groupName}" diperbarui menjadi ${newDisc}%`);
  renderCustomer();
}

async function applyChangeCustomerGroup() {
  const targetGroup = document.getElementById('bulk_TargetKelompok')?.value;
  const checkedIds = Array.from(document.querySelectorAll('.cust-grp-chk:checked')).map(cb => cb.value);
  if (checkedIds.length === 0) return showAlertModal('Centang minimal 1 customer yang akan diubah kelompoknya!');
  const newDisc = getGroupDiscount(targetGroup);

  showLoader(true, `Mengubah kelompok ${checkedIds.length} customer ke ${targetGroup}...`);
  for (const id of checkedIds) {
    const c = (DB.Customer || []).find(x => x.ID === id);
    if (c) {
      await API.saveRecord('Customer', Object.assign({}, c, { Kelompok: targetGroup, DiskonPersen: newDisc }), USER.Nama);
    }
  }
  DB = await API.getAllData();
  showLoader(false);
  toast(`${checkedIds.length} customer dipindahkan ke kelompok ${targetGroup} (Diskon ${newDisc}%)`);
  renderCustomer();
}

/* --- SUPPLIER --- */
function renderSupplier() {
  const list = DB.Supplier || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Supplier', list.length, 'Input Supplier')}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form Data Supplier</div></div>
        <form id="frmSup" onsubmit="saveSupplier(event)">
          <input type="hidden" id="s_ID">
          <div class="form-grid">
            <div class="form-group"><label>Kode Supplier</label><input id="s_Kode" class="form-control" required></div>
            <div class="form-group"><label>Nama Supplier</label><input id="s_Nama" class="form-control" required></div>
            <div class="form-group"><label>Nama Kontak (PIC)</label><input id="s_Kontak" class="form-control"></div>
            <div class="form-group"><label>Telepon</label><input id="s_Telepon" class="form-control"></div>
            <div class="form-group"><label>Alamat</label><input id="s_Alamat" class="form-control"></div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Supplier</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('frmSup').reset(); document.getElementById('s_ID').value=''; switchSubTab('form', false);">Reset</button>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daftar Supplier</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmSup').reset(); document.getElementById('s_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kode</th><th>Nama</th><th>Kontak</th><th>Telepon</th><th>Alamat</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(s => `<tr>
                <td>${s.Kode}</td><td><b>${s.Nama}</b></td><td>${s.Kontak}</td><td>${s.Telepon}</td><td>${s.Alamat}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSupplier('${s.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('Supplier','${s.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function saveSupplier(e) {
  e.preventDefault();
  submitCRUD('Supplier', {
    ID: document.getElementById('s_ID').value, Kode: document.getElementById('s_Kode').value,
    Nama: document.getElementById('s_Nama').value, Kontak: document.getElementById('s_Kontak').value,
    Telepon: document.getElementById('s_Telepon').value, Alamat: document.getElementById('s_Alamat').value
  });
}

function editSupplier(id) {
  const s = DB.Supplier.find(x => x.ID === id);
  if (!s) return;
  switchSubTab('form', true);
  Object.keys(s).forEach(k => { const el = document.getElementById('s_' + k); if (el) el.value = s[k]; });
}

/* --- FORM CEK HARGA PELANGGAN (FULL-WINDOWED KIOSK MODE) --- */
function renderCekHarga() {
  let overlay = document.getElementById('priceCheckerOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'priceCheckerOverlay';
    document.body.appendChild(overlay);
  }
  const tokoName = ((DB.SettingPrinter || [])[0]?.NamaToko) || 'JumPos';

  overlay.style.display = 'flex';
  overlay.innerHTML = `
    <div class="pc-topbar">
      <div class="pc-brand">
        <i class="fa-solid fa-barcode"></i>
        <div>
          <div style="font-size:18px; font-weight:800; letter-spacing:0.02em;">CEK HARGA MANDIRI</div>
          <div style="font-size:12px; opacity:0.8;">${tokoName} • Scan barcode produk pada alat pemindai</div>
        </div>
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        <button type="button" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.25);" onclick="toggleCekHargaFullscreen()">
          <i class="fa-solid fa-expand"></i> Layar Penuh
        </button>
        <button type="button" class="btn btn-danger btn-sm" onclick="closeCekHarga(false)">
          <i class="fa-solid fa-xmark"></i> Keluar Mode Cek Harga
        </button>
      </div>
    </div>

    <div class="pc-body" onclick="if(event.target.tagName !== 'BUTTON' && event.target.tagName !== 'INPUT') document.getElementById('ch_scanInput')?.focus();">
      <div class="pc-scan-card">
        <div class="pc-scan-wrap">
          <i class="fa-solid fa-barcode pc-scan-icon"></i>
          <input id="ch_scanInput" class="pc-scan-input" placeholder="Scan Barcode / Ketik Kode atau Nama Barang lalu tekan Enter..." autocomplete="off" onkeydown="handleCekHargaScan(event)">
          <button type="button" class="btn btn-primary" style="height:52px; padding:0 22px; font-size:15px;" onclick="triggerCekHargaSearch()">Cari</button>
        </div>
      </div>

      <div id="ch_resultArea" class="pc-result-area">
        <div class="pc-idle-box">
          <i class="fa-solid fa-qrcode"></i>
          <h2>Silakan Scan Barcode Barang</h2>
          <p>Arahkan barcode kemasan ke scanner untuk melihat Harga Eceran, Harga Promo, Harga Member, Harga Grosir, dan Sisa Stok.</p>
        </div>
      </div>
    </div>
  `;

  setTimeout(() => document.getElementById('ch_scanInput')?.focus(), 80);
}

function toggleCekHargaFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
  setTimeout(() => document.getElementById('ch_scanInput')?.focus(), 100);
}

function closeCekHarga(silent = false) {
  if (CEK_HARGA_TIMER) {
    clearTimeout(CEK_HARGA_TIMER);
    CEK_HARGA_TIMER = null;
  }
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
  const overlay = document.getElementById('priceCheckerOverlay');
  if (overlay) overlay.style.display = 'none';
  if (!silent && CURRENT_PAGE === 'cek_harga') {
    navigate('dashboard');
  }
}

function handleCekHargaScan(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    triggerCekHargaSearch();
  }
}

function triggerCekHargaSearch() {
  const inp = document.getElementById('ch_scanInput');
  const q = (inp?.value || '').trim();
  if (!q) return;

  if (CEK_HARGA_TIMER) clearTimeout(CEK_HARGA_TIMER);
  CEK_HARGA_TIMER = setTimeout(() => resetCekHargaDisplay(), 25000);

  // 1. Cek apakah barcode Paket Bundling
  const bd = findBundlingByCodeOrBarcode(q);
  if (bd) {
    renderCekHargaBundling(bd);
    inp.value = '';
    inp.focus();
    return;
  }

  // 2. Cek kecocokan persis SKU / Kode / Barcode Grosir
  const exactProd = findProductByCodeOrBarcode(q);
  if (exactProd) {
    renderCekHargaProduct(exactProd, q);
    inp.value = '';
    inp.focus();
    return;
  }

  // 3. Cek pencarian nama parsial (jika lebih dari 1 item cocok, tampilkan pilihan)
  const ql = q.toLowerCase();
  const matches = (DB.Produk || []).filter(p =>
    (p.SKU && String(p.SKU).toLowerCase().includes(ql)) ||
    (p.Kode && String(p.Kode).toLowerCase().includes(ql)) ||
    (p.Nama && String(p.Nama).toLowerCase().includes(ql))
  );

  if (matches.length === 1) {
    renderCekHargaProduct(matches[0], q);
  } else if (matches.length > 1) {
    document.getElementById('ch_resultArea').innerHTML = `
      <div class="pc-detail-card">
        <div style="font-weight:700; font-size:16px; margin-bottom:12px;">Ditemukan ${matches.length} produk untuk "${q}" — Pilih produk:</div>
        <div class="pc-match-grid">
          ${matches.slice(0, 12).map(m => `
            <button type="button" class="pc-match-btn" onclick="selectCekHargaProduct('${m.ID}')">
              <div style="font-weight:700; font-size:15px;">${m.Nama}</div>
              <div style="font-size:12px; color:#64748b;">${m.Kode}${m.SKU ? ' | ' + m.SKU : ''} • Stok: ${m.Stok} ${m.Satuan}</div>
              <div style="font-weight:800; color:#2563eb; font-size:16px; margin-top:4px;">${rp(m.HargaJualSesudahPPN || m.HargaNormal)}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  } else {
    document.getElementById('ch_resultArea').innerHTML = `
      <div class="pc-idle-box" style="border-color:#fca5a5; background:#fef2f2; color:#991b1b;">
        <i class="fa-solid fa-circle-exclamation" style="color:#dc2626;"></i>
        <h2>Produk Tidak Ditemukan</h2>
        <p>Kode / Barcode <b>"${q}"</b> tidak terdaftar. Silakan coba scan ulang atau hubungi petugas kasir.</p>
      </div>
    `;
  }
  inp.value = '';
  inp.focus();
}

function selectCekHargaProduct(prodId) {
  const p = (DB.Produk || []).find(x => x.ID === prodId);
  if (p) renderCekHargaProduct(p, '');
  document.getElementById('ch_scanInput')?.focus();
}

function resetCekHargaDisplay() {
  const area = document.getElementById('ch_resultArea');
  if (!area) return;
  area.innerHTML = `
    <div class="pc-idle-box">
      <i class="fa-solid fa-qrcode"></i>
      <h2>Silakan Scan Barcode Barang</h2>
      <p>Arahkan barcode kemasan ke scanner untuk melihat Harga Eceran, Harga Promo, Harga Member, Harga Grosir, dan Sisa Stok.</p>
    </div>
  `;
}

function renderCekHargaProduct(p, scannedCode) {
  const hargaNormal = Number(p.HargaJualSesudahPPN || p.HargaNormal) || 0;
  const activePromo = typeof getActivePromoForProduct === 'function' ? getActivePromoForProduct(p.ID) : null;
  const hasPromo = activePromo && Number(activePromo.HargaPromo) > 0;
  const hargaTampil = hasPromo ? Number(activePromo.HargaPromo) : hargaNormal;

  // Harga khusus member / kelompok customer (dengan diskon > 0%)
  const groupsMap = getCustomerGroupsMap();
  const memberTiers = Object.entries(groupsMap).filter(([_, pct]) => Number(pct) > 0);

  // Harga grosir
  let gList = [];
  try { gList = JSON.parse(p.GrosirJSON || '[]'); } catch (e) {}

  const stokNum = Number(p.Stok) || 0;
  const stokHtml = p.Tipe === 'Jasa'
    ? `<span class="pc-stock-badge ok"><i class="fa-solid fa-circle-check"></i> Layanan Tersedia</span>`
    : (stokNum > 0
      ? `<span class="pc-stock-badge ok"><i class="fa-solid fa-boxes-stacked"></i> Stok Tersedia: ${stokNum} ${p.Satuan}</span>`
      : `<span class="pc-stock-badge empty"><i class="fa-solid fa-circle-xmark"></i> Stok Habis (${stokNum} ${p.Satuan})</span>`);

  document.getElementById('ch_resultArea').innerHTML = `
    <div class="pc-detail-card">
      <div class="pc-prod-header">
        <div>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
            <span class="badge badge-blue" style="font-size:13px;">${p.Kode}</span>
            ${p.SKU ? `<span class="badge" style="background:#e2e8f0; color:#1e293b; font-size:13px;">Barcode: ${p.SKU}</span>` : ''}
            <span class="badge badge-amber" style="font-size:13px;">${p.Kategori}</span>
          </div>
          <h1 class="pc-prod-name">${p.Nama}</h1>
        </div>
        <div>${stokHtml}</div>
      </div>

      <div class="pc-grid-info">
        <!-- Kolom Kiri: Harga Utama / Promo & Harga Member -->
        <div style="display:flex; flex-direction:column; gap:14px;">
          <div class="pc-main-price-box ${hasPromo ? 'promo' : ''}">
            <div class="pc-price-label">
              ${hasPromo ? `<i class="fa-solid fa-fire"></i> HARGA PROMO: ${activePromo.NamaPromo.toUpperCase()}` : `HARGA SATUAN (${p.Satuan.toUpperCase()})`}
            </div>
            ${hasPromo ? `<div class="pc-old-price">Harga Normal: <del>${rp(hargaNormal)}</del></div>` : ''}
            <div class="pc-big-price">${rp(hargaTampil)}</div>
            ${hasPromo && activePromo.TanggalSelesai ? `<div style="font-size:12.5px; opacity:0.9; margin-top:4px;">Berlaku s/d ${activePromo.TanggalSelesai}</div>` : ''}
          </div>

          <div class="pc-sub-box">
            <div class="pc-sub-title"><i class="fa-solid fa-id-card"></i> Harga Khusus Member & Kelompok</div>
            ${memberTiers.length > 0 ? `
              <div class="pc-member-grid">
                ${memberTiers.map(([grpName, pct]) => {
                  const discPrice = Math.round(hargaNormal * (1 - Number(pct) / 100));
                  return `
                    <div class="pc-member-item">
                      <div style="font-size:12px; font-weight:700; color:#1e40af;">${grpName} (Diskon ${pct}%)</div>
                      <div style="font-size:18px; font-weight:800; color:#0f172a; margin-top:2px;">${rp(discPrice)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : '<div style="color:#64748b; font-size:13px;">Belum ada kelompok diskon member yang diatur.</div>'}
          </div>
        </div>

        <!-- Kolom Kanan: Daftar Harga Grosir -->
        <div class="pc-sub-box">
          <div class="pc-sub-title"><i class="fa-solid fa-cubes"></i> Harga Grosir (Beli Banyak Lebih Hemat)</div>
          ${gList.length > 0 ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Kemasan</th><th>Min. Beli</th><th>Harga Satuan</th><th>Total Kemasan</th></tr></thead>
                <tbody>
                  ${gList.map(g => {
                    const isMatchedBarcode = scannedCode && g.barcode && String(g.barcode).toLowerCase() === scannedCode.toLowerCase();
                    return `<tr style="${isMatchedBarcode ? 'background:#fef3c7;' : ''}">
                      <td><b>${g.kemasan}</b>${g.barcode ? `<br><small style="color:#64748b;">${g.barcode}</small>` : ''}</td>
                      <td><b>${g.isi} ${p.Satuan}</b></td>
                      <td style="color:#16a34a; font-weight:700;">${rp(g.hargaSatuan)} / ${p.Satuan}</td>
                      <td><b style="font-size:15px;">${rp(g.hargaGrosir)}</b></td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="padding:24px 12px; text-align:center; color:#64748b; font-size:13.5px;">
              Produk ini menggunakan harga satuan reguler (tidak ada tingkatan kemasan grosir).
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}

function renderCekHargaBundling(bd) {
  let items = [];
  try { items = JSON.parse(bd.ItemsJSON || '[]'); } catch (e) {}
  document.getElementById('ch_resultArea').innerHTML = `
    <div class="pc-detail-card">
      <div class="pc-prod-header">
        <div>
          <span class="badge badge-amber" style="font-size:13px; margin-bottom:6px;">PAKET BUNDLING • ${bd.KodeBundling}</span>
          <h1 class="pc-prod-name">${bd.NamaBundling}</h1>
        </div>
        <span class="pc-stock-badge ok"><i class="fa-solid fa-boxes-packing"></i> Paket Promo Aktif</span>
      </div>
      <div class="pc-main-price-box promo" style="margin-bottom:16px;">
        <div class="pc-price-label">HARGA PAKET BUNDLING</div>
        <div class="pc-old-price">Total Harga Normal: <del>${rp(bd.TotalNormal)}</del></div>
        <div class="pc-big-price">${rp(bd.HargaBundling)}</div>
      </div>
      <div class="pc-sub-box">
        <div class="pc-sub-title">Isi Komponen Paket:</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Nama Produk</th><th>Qty dalam Paket</th></tr></thead>
            <tbody>
              ${items.map(it => `<tr><td><b>${it.nama}</b></td><td><b>${it.qty} ${it.satuan || 'Pcs'}</b></td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
