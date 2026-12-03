/* ============================================================================
   JS_MASTER.JS - KATEGORI, DATA PRODUK (PPN/GROSIR/PROMO/BUNDLING),
   CUSTOMER & SUPPLIER
   ============================================================================ */
let PROD_TAB = 'form';
let BUNDLING_DRAFT_ITEMS = [];

/* --- KATEGORI --- */
function renderKategori() {
  const list = DB.Kategori || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Kategori Produk', list.length)}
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

/* --- DATA PRODUK (PPN, MARGIN, GROSIR, PROMO & BUNDLING) --- */
function switchProdTab(tab) {
  PROD_TAB = tab;
  ['form', 'list', 'promo', 'bundling'].forEach(t => {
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
      <button type="button" id="prodTabBtn_form" class="prod-tab-btn ${PROD_TAB === 'form' ? 'active' : ''}" onclick="switchProdTab('form')"><i class="fa-solid fa-box-open"></i> Input Data Produk</button>
      <button type="button" id="prodTabBtn_list" class="prod-tab-btn ${PROD_TAB === 'list' ? 'active' : ''}" onclick="switchProdTab('list')"><i class="fa-solid fa-list"></i> Daftar Produk <span class="badge badge-blue">${list.length}</span></button>
      <button type="button" id="prodTabBtn_promo" class="prod-tab-btn ${PROD_TAB === 'promo' ? 'active' : ''}" onclick="switchProdTab('promo')"><i class="fa-solid fa-tags"></i> Harga Promo <span class="badge badge-amber">${promoList.length}</span></button>
      <button type="button" id="prodTabBtn_bundling" class="prod-tab-btn ${PROD_TAB === 'bundling' ? 'active' : ''}" onclick="switchProdTab('bundling')"><i class="fa-solid fa-boxes-packing"></i> Paket Bundling <span class="badge badge-blue">${bundlingList.length}</span></button>
    </div>

    <!-- TAB 1: FORM INPUT PRODUK -->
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
            <div class="form-group col-6"><label>Margin Riil (%)</label><input type="number" step="any" id="p_MarginRiil" class="form-control ro-field" value="0" readonly></div>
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

    <!-- TAB 2: DAFTAR PRODUK -->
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

  elMR.value = dm0 > 0 ? round2(((hj0 - dm0) / dm0) * 100) : 0;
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
  const d = data || { kemasan: '', isi: 12, barcode: '', margin: 0, hargaSatuan: 0, hargaGrosir: 0 };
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
}

function refreshAllGrosirMargins() {
  const modal = getModalSatuanProduk();
  document.querySelectorAll('#grosirBody .grosir-row').forEach(tr => {
    const satuan = Number(tr.querySelector('.g-satuan').value) || 0;
    if (satuan > 0) tr.querySelector('.g-margin').value = modal > 0 ? round2(((satuan - modal) / modal) * 100) : 0;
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
  const dm1 = Number(document.getElementById('p_DasarMarginSesudahPPN').value) || 0;
  const hj1 = Number(document.getElementById('p_HargaJualSesudahPPN').value) || 0;
  PROD_TAB = 'list';
  submitCRUD('Produk', {
    ID: document.getElementById('p_ID').value, Kode: document.getElementById('p_Kode').value,
    SKU: document.getElementById('p_SKU').value, Nama: document.getElementById('p_Nama').value,
    Tipe: document.getElementById('p_Tipe').value, Kategori: document.getElementById('p_Kategori').value,
    Satuan: document.getElementById('p_Satuan').value, PakaiPPN: document.getElementById('p_PakaiPPN').value,
    PPNPersen: Number(document.getElementById('p_PPNPersen').value) || 0,
    HargaBeliSebelumPPN: Number(document.getElementById('p_HargaBeliSebelumPPN').value) || 0,
    HargaBeliSesudahPPN: Number(document.getElementById('p_HargaBeliSesudahPPN').value) || 0,
    DiskonBeli: Number(document.getElementById('p_DiskonBeli').value) || 0,
    MarginSetelahDisc: document.getElementById('p_MarginSetelahDisc').value,
    DasarMarginSebelumPPN: Number(document.getElementById('p_DasarMarginSebelumPPN').value) || 0,
    DasarMarginSesudahPPN: dm1,
    PatokanMargin: Number(document.getElementById('p_PatokanMargin').value) || 0,
    MarginRiil: Number(document.getElementById('p_MarginRiil').value) || 0,
    HargaJualSebelumPPN: Number(document.getElementById('p_HargaJualSebelumPPN').value) || 0,
    HargaJualSesudahPPN: hj1, HPP: dm1, HargaNormal: hj1,
    GrosirJSON: JSON.stringify(collectGrosirRows())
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
  const n = Number(document.getElementById('pr_HargaNormal').value) || 0;
  const pr = Number(document.getElementById('pr_HargaPromo').value) || 0;
  const lbl = document.getElementById('pr_PreviewHemat');
  if (lbl) lbl.textContent = (n > 0 && pr > 0 && pr < n) ? `(Hemat ${rp(n - pr)} / ${(((n - pr) / n) * 100).toFixed(1)}%)` : '';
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
  PROD_TAB = 'promo';
  submitCRUD('Promo', {
    ID: document.getElementById('pr_ID').value, KodePromo: document.getElementById('pr_KodePromo').value,
    NamaPromo: document.getElementById('pr_NamaPromo').value, ProdukID: p.ID, ProdukNama: p.Nama,
    HargaNormal: Number(document.getElementById('pr_HargaNormal').value) || 0,
    HargaPromo: Number(document.getElementById('pr_HargaPromo').value) || 0,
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
  const lbl = document.getElementById('bd_PreviewHemat');
  if (lbl) lbl.textContent = (n > 0 && h > 0 && h < n) ? `(Hemat ${rp(n - h)} / ${(((n - h) / n) * 100).toFixed(1)}%)` : '';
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
  PROD_TAB = 'bundling';
  const rec = {
    ID: document.getElementById('bd_ID').value, KodeBundling: document.getElementById('bd_KodeBundling').value,
    Barcode: document.getElementById('bd_Barcode').value, NamaBundling: document.getElementById('bd_NamaBundling').value,
    ItemsJSON: JSON.stringify(BUNDLING_DRAFT_ITEMS), TotalNormal: Number(document.getElementById('bd_TotalNormal').value) || 0,
    HargaBundling: Number(document.getElementById('bd_HargaBundling').value) || 0,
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

/* --- CUSTOMER --- */
function renderCustomer() {
  const list = DB.Customer || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Customer', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Form Data Customer & Diskon Kelompok</div></div>
        <form id="frmCust" onsubmit="saveCustomer(event)">
          <input type="hidden" id="c_ID">
          <div class="form-grid">
            <div class="form-group"><label>Kode Customer</label><input id="c_Kode" class="form-control" required></div>
            <div class="form-group"><label>Nama Customer</label><input id="c_Nama" class="form-control" required></div>
            <div class="form-group"><label>Kelompok</label><select id="c_Kelompok" class="form-control" onchange="autoDiskonKelompok()"><option value="Umum">Umum (0%)</option><option value="Member">Member (5%)</option><option value="Grosir">Grosir (10%)</option><option value="VIP">VIP (15%)</option></select></div>
            <div class="form-group"><label>Diskon (%)</label><input type="number" id="c_DiskonPersen" class="form-control" value="0" required></div>
            <div class="form-group"><label>Telepon</label><input id="c_Telepon" class="form-control"></div>
            <div class="form-group"><label>Alamat</label><input id="c_Alamat" class="form-control"></div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save"></i> Simpan Customer</button>
            <button type="button" class="btn btn-outline" onclick="document.getElementById('frmCust').reset(); document.getElementById('c_ID').value=''; switchSubTab('form', false);">Reset</button>
          </div>
        </form>
      </div>
    </div>
    <div id="tabPanel_list" class="acc-panel" style="display:${SUB_TAB === 'list' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Daftar Customer</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmCust').reset(); document.getElementById('c_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Kode</th><th>Nama</th><th>Kelompok</th><th>Diskon</th><th>Telepon</th><th>Alamat</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(c => `<tr>
                <td>${c.Kode}</td><td><b>${c.Nama}</b></td><td><span class="badge badge-blue">${c.Kelompok}</span></td>
                <td><b>${c.DiskonPersen}%</b></td><td>${c.Telepon}</td><td>${c.Alamat}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editCustomer('${c.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('Customer','${c.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
function autoDiskonKelompok() {
  const map = { Umum: 0, Member: 5, Grosir: 10, VIP: 15 };
  document.getElementById('c_DiskonPersen').value = map[document.getElementById('c_Kelompok').value] || 0;
}
function saveCustomer(e) {
  e.preventDefault();
  submitCRUD('Customer', {
    ID: document.getElementById('c_ID').value, Kode: document.getElementById('c_Kode').value,
    Nama: document.getElementById('c_Nama').value, Kelompok: document.getElementById('c_Kelompok').value,
    DiskonPersen: Number(document.getElementById('c_DiskonPersen').value) || 0,
    Telepon: document.getElementById('c_Telepon').value, Alamat: document.getElementById('c_Alamat').value
  });
}
function editCustomer(id) {
  const c = DB.Customer.find(x => x.ID === id);
  if (!c) return;
  switchSubTab('form', true);
  Object.keys(c).forEach(k => { const el = document.getElementById('c_' + k); if (el) el.value = c[k]; });
}

/* --- SUPPLIER --- */
function renderSupplier() {
  const list = DB.Supplier || [];
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Supplier', list.length)}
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
