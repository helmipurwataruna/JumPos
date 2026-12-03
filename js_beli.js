/* ============================================================================
   JS_BELI.JS - INPUT PEMBELIAN & RETUR PEMBELIAN
   ============================================================================ */
function onSelectProdPB(p) {
  const hrg = document.getElementById('pb_HargaBeli');
  const sup = document.getElementById('pb_Supplier');
  if (hrg && p) hrg.value = p.HPP || 0;
  const lastSup = p ? getLastSupplierForProduct(p.ID) : '';
  if (sup && lastSup) sup.value = lastSup;
}

function renderPembelian() {
  const list = DB.Pembelian || [];
  const supOpts = (DB.Supplier || []).map(s => `<option value="${s.Nama}">${s.Nama}</option>`).join('');
  const prodOpts = (DB.Produk || []).map(p => `<option value="${p.ID}">[${p.Kode}${p.SKU ? ' | ' + p.SKU : ''}] ${p.Nama}</option>`).join('');
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Pembelian', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Input Pembelian Barang</div></div>
        <form id="frmPB" onsubmit="savePB(event)">
          <input type="hidden" id="pb_ID">
          <div class="table-wrap">
            <table class="form-table">
              <thead><tr><th>No Pembelian</th><th>Tanggal</th><th>Supplier</th><th>Scan Barcode</th><th>Produk</th><th>Qty Beli</th><th>Harga Beli</th><th>Keterangan</th><th>Aksi</th></tr></thead>
              <tbody>
                <tr>
                  <td><input id="pb_NoPembelian" class="form-control" value="PB-${Date.now().toString().slice(-4)}" required></td>
                  <td><input type="date" id="pb_Tanggal" class="form-control" value="${today()}" required></td>
                  <td class="td-wide"><select id="pb_Supplier" class="form-control">${supOpts}</select></td>
                  ${renderFormProductCells('pb', prodOpts, 'pb_Qty', 'onSelectProdPB')}
                  <td class="td-narrow"><input type="number" id="pb_Qty" class="form-control" value="1" required></td>
                  <td><input type="number" id="pb_HargaBeli" class="form-control" value="0" required></td>
                  <td class="td-wide"><input id="pb_Keterangan" class="form-control" placeholder="Catatan"></td>
                  <td>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save"></i> Simpan</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('frmPB').reset(); document.getElementById('pb_ID').value=''; switchSubTab('form', false);">Reset</button>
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
          <div class="card-title">Data Pembelian</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmPB').reset(); document.getElementById('pb_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No</th><th>Tanggal</th><th>Supplier</th><th>Produk</th><th>Qty</th><th>Harga Beli</th><th>Total</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(r => `<tr>
                <td>${r.NoPembelian}</td><td>${r.Tanggal}</td><td>${r.Supplier}</td><td>${r.ProdukNama}</td><td>${r.Qty}</td><td>${rp(r.HargaBeli)}</td><td><b>${rp(r.Total)}</b></td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('Pembelian','pb_','${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('Pembelian','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function savePB(e) {
  e.preventDefault();
  const pid = document.getElementById('pb_ProdukID').value;
  const p = DB.Produk.find(x => x.ID === pid);
  const qty = Number(document.getElementById('pb_Qty').value), hrg = Number(document.getElementById('pb_HargaBeli').value);
  submitCRUD('Pembelian', {
    ID: document.getElementById('pb_ID').value, NoPembelian: document.getElementById('pb_NoPembelian').value,
    Tanggal: document.getElementById('pb_Tanggal').value, Supplier: document.getElementById('pb_Supplier').value,
    ProdukID: pid, ProdukNama: p ? p.Nama : '', Qty: qty, HargaBeli: hrg, Total: qty * hrg,
    Keterangan: document.getElementById('pb_Keterangan').value
  });
}

function onSelectProdRB(p) {
  const hrg = document.getElementById('rb_HargaBeli');
  const sup = document.getElementById('rb_Supplier');
  if (hrg && p) hrg.value = p.HPP || 0;
  const lastSup = p ? getLastSupplierForProduct(p.ID) : '';
  if (sup && lastSup) sup.value = lastSup;
}

function renderReturBeli() {
  const list = DB.ReturPembelian || [];
  const supOpts = (DB.Supplier || []).map(s => `<option value="${s.Nama}">${s.Nama}</option>`).join('');
  const prodOpts = (DB.Produk || []).map(p => `<option value="${p.ID}">[${p.Kode}${p.SKU ? ' | ' + p.SKU : ''}] ${p.Nama}</option>`).join('');
  document.getElementById('mainContent').innerHTML = `
    ${renderSubTabBar('Daftar Retur Pembelian', list.length)}
    <div id="tabPanel_form" class="acc-panel" style="display:${SUB_TAB === 'form' ? 'block' : 'none'};">
      <div class="card">
        <div class="card-header"><div class="card-title">Input Retur Pembelian</div></div>
        <form id="frmRB" onsubmit="saveRB(event)">
          <input type="hidden" id="rb_ID">
          <div class="table-wrap">
            <table class="form-table">
              <thead><tr><th>No Retur Beli</th><th>Tanggal</th><th>No Pembelian</th><th>Supplier</th><th>Scan Barcode</th><th>Produk</th><th>Qty</th><th>Harga Beli</th><th>Alasan</th><th>Aksi</th></tr></thead>
              <tbody>
                <tr>
                  <td><input id="rb_NoReturBeli" class="form-control" value="RB-${Date.now().toString().slice(-4)}" required></td>
                  <td><input type="date" id="rb_Tanggal" class="form-control" value="${today()}" required></td>
                  <td><input id="rb_NoPembelian" class="form-control" placeholder="PB-..." required></td>
                  <td class="td-wide"><select id="rb_Supplier" class="form-control">${supOpts}</select></td>
                  ${renderFormProductCells('rb', prodOpts, 'rb_Qty', 'onSelectProdRB')}
                  <td class="td-narrow"><input type="number" id="rb_Qty" class="form-control" value="1" required></td>
                  <td><input type="number" id="rb_HargaBeli" class="form-control" value="0" required></td>
                  <td class="td-wide"><input id="rb_Alasan" class="form-control" placeholder="Alasan retur"></td>
                  <td>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save"></i> Simpan</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('frmRB').reset(); document.getElementById('rb_ID').value=''; switchSubTab('form', false);">Reset</button>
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
          <div class="card-title">Data Retur Pembelian</div>
          <button class="btn btn-primary btn-sm" onclick="document.getElementById('frmRB').reset(); document.getElementById('rb_ID').value=''; switchSubTab('form', false);"><i class="fa-solid fa-plus"></i> Data Baru</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No Retur</th><th>Tanggal</th><th>Supplier</th><th>Produk</th><th>Qty</th><th>Total</th><th>Alasan</th><th>Aksi</th></tr></thead>
            <tbody>
              ${list.map(r => `<tr>
                <td>${r.NoReturBeli}</td><td>${r.Tanggal}</td><td>${r.Supplier}</td><td>${r.ProdukNama}</td><td>${r.Qty}</td><td>${rp(r.Total)}</td><td>${r.Alasan}</td>
                <td>
                  <button class="btn btn-warning btn-sm" onclick="editSimple('ReturPembelian','rb_','${r.ID}')"><i class="fa-solid fa-pen"></i></button>
                  <button class="btn btn-danger btn-sm" onclick="confirmDelete('ReturPembelian','${r.ID}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function saveRB(e) {
  e.preventDefault();
  const pid = document.getElementById('rb_ProdukID').value;
  const p = DB.Produk.find(x => x.ID === pid);
  const qty = Number(document.getElementById('rb_Qty').value), hrg = Number(document.getElementById('rb_HargaBeli').value);
  submitCRUD('ReturPembelian', {
    ID: document.getElementById('rb_ID').value, NoReturBeli: document.getElementById('rb_NoReturBeli').value,
    Tanggal: document.getElementById('rb_Tanggal').value, NoPembelian: document.getElementById('rb_NoPembelian').value,
    Supplier: document.getElementById('rb_Supplier').value, ProdukID: pid, ProdukNama: p ? p.Nama : '',
    Qty: qty, HargaBeli: hrg, Total: qty * hrg, Alasan: document.getElementById('rb_Alasan').value
  });
}

