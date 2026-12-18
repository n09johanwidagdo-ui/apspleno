/* Frontend — Pengolahan Nilai Siswa (data via Google Apps Script API) */
/* =====================================================================
   FRONTEND — Pengolahan Nilai Siswa
   ===================================================================== */
const S = { boot: null, user: null, token: null, guest: false, admin: false, edit: false, view: 'beranda', arg: null, f: {}, ld: 0, foto: {} };
try { S.token = localStorage.getItem('tok') || null; S.guest = sessionStorage.getItem('guest') === '1'; } catch (e) {}
const TINGKAT = ['X', 'XI', 'XII'];
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const $ = function (s) { return document.querySelector(s); };

/* ---------- util ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n) { if (n === null || n === undefined || n === '') return ''; return (Math.round(Number(n) * 100) / 100).toString().replace('.', ','); }
function pred(n) {
  if (n === '' || n === null || n === undefined) return '';
  n = Number(n);
  return n < 60 ? 'D' : n < 70 ? 'C' : n < 75 ? 'B-' : n < 80 ? 'B' : n < 85 ? 'B+' : n < 90 ? 'A-' : n < 95 ? 'A' : 'A+';
}
function isLow(n) { return n !== null && n !== undefined && n !== '' && Number(n) < S.boot.settings.kkm; }
function tglIndo(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1] : (iso || '');
}
function hariIni() { const d = new Date(); return d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear(); }
function loading(d) { S.ld += d; $('#loader').classList.toggle('show', S.ld > 0); }
function toast(msg, type) {
  const d = document.createElement('div'); d.textContent = msg; if (type) d.className = type;
  $('#toast').appendChild(d); setTimeout(function () { d.remove(); }, type === 'err' ? 6500 : 3000);
}
function modal(title, body, footer, wide) {
  $('#modal-root').innerHTML = '<div class="ov"><div class="md' + (wide ? ' wide' : '') + '"><div class="mh"><b>' + esc(title) +
    '</b><button onclick="closeModal()">×</button></div><div class="mb">' + body + '</div>' +
    (footer ? '<div class="mf">' + footer + '</div>' : '') + '</div></div>';
}
function closeModal() { $('#modal-root').innerHTML = ''; }
function opt(list, val, allLabel) {
  let h = allLabel !== undefined ? '<option value="">' + esc(allLabel) + '</option>' : '';
  list.forEach(function (o) {
    const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o;
    h += '<option value="' + esc(v) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(l) + '</option>';
  });
  return h;
}
function tingkatOf(sem) { return TINGKAT[Math.ceil(sem / 2) - 1]; }
function kelasList(tingkat, sing) {
  return S.boot.kelas.filter(function (k) { return (!tingkat || k.tingkat === tingkat) && (!sing || k.sing === sing); }).map(function (k) { return k.kelas; });
}
function jurList() { return S.boot.jurusan.map(function (j) { return j.sing; }); }
function jurNama(sing) { const j = S.boot.jurusan.filter(function (x) { return x.sing === sing; })[0]; return j ? j.nama : ''; }
function kelasTerakhir(s) { return s.kelasXII || s.kelasXI || s.kelasX || ''; }
function mean(a) { const b = a.filter(function (x) { return x !== null && x !== '' && x !== undefined; }).map(Number); return b.length ? b.reduce(function (s, x) { return s + x; }, 0) / b.length : null; }

async function api(action, payload, quiet) {
  const url = (window.APP_CONFIG || {}).API_URL;
  if (!url) throw new Error('API_URL belum diisi pada file config.js.');
  if (!quiet) loading(1);
  try {
    let txt;
    try {
      // text/plain = "simple request": tidak memicu preflight CORS, yang tidak didukung Apps Script
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, token: S.token, payload: withGuest(payload) }) });
      txt = await r.text();
    } catch (e) { throw new Error('Tidak dapat menghubungi server. Periksa koneksi internet dan API_URL pada config.js.'); }
    let o;
    try { o = JSON.parse(txt); } catch (e) { throw new Error('Server tidak mengembalikan data yang valid. Pastikan Apps Script sudah di-deploy sebagai Web app (akses: Siapa saja) dan API_URL benar.'); }
    if (o.ok) return o.data;
    if (/Sesi login|Silakan login/.test(o.error) && S.user) { sessionExpired(); }
    throw new Error(o.error);
  } finally { if (!quiet) loading(-1); }
}
function withGuest(p) {
  p = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  if (S.guest && !S.token) p = Object.assign({}, p, { guest: true });
  return p;
}
function clearSession() {
  S.token = null; S.guest = false; S.user = null; S.admin = false; S.edit = false;
  try { localStorage.removeItem('tok'); sessionStorage.removeItem('guest'); } catch (e) {}
}
function sessionExpired() {
  clearSession(); closeModal();
  showLogin(null, 'Sesi login berakhir. Silakan masuk kembali.');
}
function fail(e) { toast(e.message || String(e), 'err'); }

/* ---------- menu & routing ---------- */
const MENU = [
  { id: 'beranda', t: 'Beranda', ic: 'speedometer2', sec: 'Utama', d: 'Ringkasan data sekolah' },
  { id: 'siswa', t: 'Data Siswa', ic: 'people', sec: 'Data & Nilai', d: 'Kelola biodata & nilai siswa' },
  { id: 'nilaisiswa', t: 'Nilai Siswa (Cetak)', ic: 'file-earmark-text', sec: 'Data & Nilai', d: 'Lembar penilaian per siswa' },
  { id: 'transkrip', t: 'Transkrip', ic: 'mortarboard', sec: 'Data & Nilai', d: 'Transkrip nilai semester 1–6' },
  { id: 'legger', t: 'Legger Nilai', ic: 'table', sec: 'Data & Nilai', sub: [1, 2, 3, 4, 5, 6], d: 'Legger per kelas & semester' },
  { id: 'peringkat', t: 'Peringkat', ic: 'trophy', sec: 'Data & Nilai', d: 'Rangking per rombel & jurusan' },
  { id: 'pleno', t: 'Pleno Kelulusan', ic: 'award', sec: 'Data & Nilai', d: 'Nilai kelulusan & formulasi' },
  { id: 'rekapan', t: 'Rekapan', ic: 'clipboard-data', sec: 'Data & Nilai', d: 'Nilai kosong atau di bawah KKM' },
  { id: 'kartu', t: 'Kartu Pelajar', ic: 'person-vcard', sec: 'Administrasi', d: 'Cetak kartu & unggah foto' },
  { id: 'kelas', t: 'Data Kelas & Wali Kelas', ic: 'building', sec: 'Administrasi', d: 'Wali kelas per tahun ajaran' },
  { id: 'mapel', t: 'Mata Pelajaran', ic: 'journal-bookmark', sec: 'Administrasi', d: 'Mapel per angkatan & jurusan' },
  { id: 'pengaturan', t: 'Pengaturan', ic: 'gear', sec: 'Administrasi', d: 'Identitas sekolah & KKM' },
  { id: 'akun', t: 'Akun & Hak Akses', ic: 'shield-lock', sec: 'Administrasi', d: 'Kelola guru & hak menu' }
];
function menuOf(id) { return MENU.filter(function (x) { return x.id === id; })[0]; }
function myMenus() {
  const have = (S.user && S.user.menus) || [];
  return MENU.filter(function (m) { return have.indexOf(m.id) >= 0; });
}
const ROLE_LABEL = { admin: 'Admin', guru: 'Guru', pengunjung: 'Pengunjung' };
function renderShell() {
  const st = S.boot.settings, u = S.user;
  $('#brandName').textContent = st.namaSekolah || 'Pengolahan Nilai';
  $('#brandSub').textContent = 'Tahun Ajaran ' + st.tahunAjaran;
  let h = '', sec = '';
  myMenus().forEach(function (m) {
    if (m.sec !== sec) { sec = m.sec; h += '<div class="mlabel">' + esc(sec) + '</div>'; }
    if (m.sub) {
      h += '<div class="mgroup" id="mg-' + m.id + '"><button class="mi" data-m="' + m.id + '" onclick="go(\'legger\',1)"><i class="bi bi-' + m.ic + '"></i><span>' + m.t + '</span><i class="bi bi-chevron-right chev"></i></button><div class="sub"><div>';
      m.sub.forEach(function (n) { h += '<button class="mi" data-m="legger" data-s="' + n + '" onclick="go(\'legger\',' + n + ')"><i class="bi bi-dot"></i><span>Semester ' + n + '</span></button>'; });
      h += '</div></div></div>';
    } else h += '<button class="mi" data-m="' + m.id + '" onclick="go(\'' + m.id + '\')"><i class="bi bi-' + m.ic + '"></i><span>' + m.t + '</span></button>';
  });
  $('#menu').innerHTML = h;
  $('#avatar').textContent = (u.nama || '?').trim().charAt(0).toUpperCase();
  $('#uName').textContent = u.nama;
  $('#uRole').textContent = ROLE_LABEL[u.role] || u.role;
  const rb = $('#roleBadge');
  rb.innerHTML = '<i class="bi bi-' + (u.role === 'admin' ? 'shield-check' : u.role === 'guru' ? 'person-workspace' : 'eye') + '"></i> ' + (ROLE_LABEL[u.role] || u.role) + (u.role === 'guru' && !u.canEdit ? ' · hanya lihat' : '');
  rb.className = 'badge ' + (u.role === 'admin' ? 'adm' : u.role === 'guru' ? 'gru' : 'vis');
  $('#umPass').classList.toggle('hide', !!u.guest);
  $('#umOut').textContent = u.guest ? 'Ke halaman login' : 'Keluar';
  document.body.classList.toggle('ro', !S.edit);
}
function markMenu() {
  document.querySelectorAll('#menu .mi').forEach(function (b) {
    const on = b.dataset.m === S.view && (!b.dataset.s || Number(b.dataset.s) === Number(S.arg));
    b.classList.toggle('on', on && (S.view !== 'legger' || !!b.dataset.s));
  });
  const g = $('#mg-legger'); if (g) g.classList.toggle('open', S.view === 'legger');
}
function toggleMenu(force) {
  const open = typeof force === 'boolean' ? force : !$('#sidebar').classList.contains('open');
  $('#sidebar').classList.toggle('open', open);
  $('#scrim').classList.toggle('show', open);
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (e) {}
  document.querySelectorAll('#themeBtn i, .login-theme i').forEach(function (i) { i.className = 'bi bi-' + (t === 'dark' ? 'sun' : 'moon-stars'); });
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#071225' : '#0b1f3a';
}
function toggleUser(e) {
  if (e) e.stopPropagation();
  $('#userMenu').classList.toggle('hide');
}
document.addEventListener('click', function (e) {
  const m = $('#userMenu');
  if (m && !m.classList.contains('hide') && !e.target.closest('.udrop')) m.classList.add('hide');
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeModal(); toggleMenu(false); const m = $('#userMenu'); if (m) m.classList.add('hide'); } });
const A = {
  toggleMenu: toggleMenu, toggleUser: toggleUser,
  toggleTheme: function () { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); },
  logout: logout, changePass: changePass
};

async function go(id, arg) {
  let m = menuOf(id);
  const mine = myMenus();
  if (!m || mine.indexOf(m) < 0) { m = mine[0]; id = m ? m.id : null; }
  if (!m) { $('#view').innerHTML = '<div class="empty"><i class="bi bi-lock" style="font-size:34px;display:block;margin-bottom:8px"></i>Akun Anda belum diberi akses ke menu apa pun. Hubungi admin.</div>'; return; }
  S.view = id; S.arg = arg === undefined ? null : arg;
  toggleMenu(false);
  markMenu();
  $('#pageTitle').textContent = m.t + (id === 'legger' && S.arg ? ' · Semester ' + S.arg : '');
  $('#crumbSmall').textContent = m.sec;
  $('#view').innerHTML = '<div class="empty">Memuat…</div>';
  try { await VIEWS[id](S.arg); } catch (e) { if (S.user) $('#view').innerHTML = '<div class="note">' + esc(e.message) + '</div>'; }
  const v = $('#view'); v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
  window.scrollTo(0, 0);
}

/* ---------- login / sesi ---------- */
function showLogin(pub, msg) {
  S.boot = null; S.user = null;
  $('#app').classList.add('hide');
  $('#loginPage').classList.remove('hide');
  if (pub) {
    $('#lgSchool').textContent = pub.namaSekolah || 'Sekolah Menengah Kejuruan';
    $('#lgGuestBox').classList.toggle('hide', !pub.tamuAktif);
  }
  lgError(msg || '');
  setTimeout(function () { const u = $('#lgUser'); if (u && !u.value) u.focus(); }, 60);
}
function lgError(msg) {
  const e = $('#lgErr');
  e.classList.toggle('hide', !msg);
  e.innerHTML = msg ? '<i class="bi bi-exclamation-circle"></i><span>' + esc(msg) + '</span>' : '';
}
async function startApp(boot) {
  S.boot = boot; S.user = boot.user; S.admin = boot.admin; S.edit = boot.canEdit;
  $('#loginPage').classList.add('hide');
  $('#app').classList.remove('hide');
  renderShell();
  await go('beranda');
  if (boot.passDefault) setTimeout(function () { toast('Password Anda masih bawaan — segera ganti lewat menu profil (kanan atas).', 'err'); }, 900);
}
async function enterWith() {
  const boot = await api('bootstrap');
  if (!boot.user) { clearSession(); showLogin(boot.pub, S.guest ? 'Akses pengunjung sedang dinonaktifkan.' : ''); return; }
  await startApp(boot);
}
async function doLogin(e) {
  if (e) e.preventDefault();
  const btn = $('#lgBtn'), u = $('#lgUser').value.trim(), p = $('#lgPass').value;
  if (!u || !p) { lgError('Username dan password wajib diisi.'); return; }
  lgError(''); btn.disabled = true;
  try {
    const r = await api('login', { username: u, password: p });
    S.token = r.token; S.guest = false;
    try { localStorage.setItem('tok', r.token); sessionStorage.removeItem('guest'); } catch (x) {}
    $('#lgPass').value = '';
    await enterWith();
  } catch (x) { lgError(x.message); } finally { btn.disabled = false; }
}
async function doGuest() {
  S.guest = true; S.token = null;
  try { localStorage.removeItem('tok'); sessionStorage.setItem('guest', '1'); } catch (x) {}
  try { await enterWith(); } catch (x) { S.guest = false; lgError(x.message); }
}
async function logout() {
  const wasGuest = S.user && S.user.guest;
  if (!wasGuest) api('logout', {}, true).catch(function () {});
  clearSession(); closeModal();
  try { const b = await api('bootstrap'); showLogin(b.pub); } catch (e) { showLogin(null); }
  if (!wasGuest) toast('Anda telah keluar.');
}
function changePass() {
  $('#userMenu').classList.add('hide');
  modal('Ganti password', '<div class="fg"><div class="full"><label>Password lama</label><input type="password" id="cp0" autocomplete="current-password"></div>' +
    '<div><label>Password baru (min. 6 karakter)</label><input type="password" id="cp1" autocomplete="new-password"></div>' +
    '<div><label>Ulangi password baru</label><input type="password" id="cp2" autocomplete="new-password"></div></div>',
    '<button class="btn sec" onclick="closeModal()">Batal</button><button class="btn" id="cpgo">Simpan</button>');
  $('#cpgo').onclick = function () {
    if ($('#cp1').value !== $('#cp2').value) { toast('Konfirmasi password baru tidak sama.', 'err'); return; }
    api('changeMyPassword', { oldPassword: $('#cp0').value, newPassword: $('#cp1').value }).then(function (r) {
      S.token = r.token; try { localStorage.setItem('tok', r.token); } catch (e) {}
      closeModal(); toast('Password berhasil diganti.', 'ok');
    }).catch(fail);
  };
}
async function refreshBoot() {
  const b = await api('bootstrap');
  if (!b.user) { sessionExpired(); throw new Error('Sesi login berakhir.'); }
  S.boot = b; S.user = b.user; S.admin = b.admin; S.edit = b.canEdit;
  renderShell(); markMenu();
}

/* ---------- cetak ---------- */
function printHtml(html, orient) {
  $('#pageStyle').textContent = '@page{size:' + (orient === 'F4' ? '215mm 330mm' : 'A4 ' + (orient || 'portrait')) + ';margin:10mm}';
  $('#printArea').innerHTML = html;
  setTimeout(function () { window.print(); }, 150);
}
function kop() {
  const s = S.boot.settings;
  return '<div class="kop">' + (s.logoUrl ? '<img src="' + esc(s.logoUrl) + '" alt="">' : '') +
    '<div class="tx"><div class="k1">' + esc(s.namaSekolah) + '</div><div class="k2">' + esc(s.alamatSekolah) + '</div></div></div>';
}
function ttdHtml(wali) {
  const s = S.boot.settings;
  return '<div class="ttd"><div class="b"><div>Mengetahui,</div><div>Wali Kelas</div><div class="sp"></div><u>' + esc((wali && wali.nama) || '...............................') +
    '</u><div>NIP. ' + esc((wali && wali.nip) || '-') + '</div></div><div class="b"><div>' + esc(s.kota) + ', ' + hariIni() +
    '</div><div>Kepala Sekolah</div><div class="sp"></div><u>' + esc(s.kepalaSekolah || '...............................') +
    '</u><div>NIP. ' + esc(s.nipKepala || '-') + '</div></div></div>';
}

/* ---------- komponen filter ---------- */
function filterBar(items, extra) {
  return '<div class="card"><div class="bar">' + items + (extra || '') + '</div></div>';
}
function fsel(id, label, html) { return '<div><label>' + label + '</label><select id="' + id + '">' + html + '</select></div>'; }

/* =====================================================================
   VIEWS
   ===================================================================== */
const VIEWS = {};

/* ---------- Beranda ---------- */
VIEWS.beranda = async function () {
  const d = await api('dashboard');
  const st = S.boot.settings, u = S.user;
  const jam = new Date().getHours();
  const salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
  let h = '<div class="hero"><small>' + esc(st.namaSekolah) + '</small><h2>' + salam + ', ' + esc(u.nama) + '!</h2>' +
    '<p>Kelola data siswa, nilai, legger, transkrip, dan pleno kelulusan dalam satu tempat.</p><div class="chips">' +
    '<span class="chip"><i class="bi bi-calendar3"></i> TA ' + esc(st.tahunAjaran) + '</span><span class="chip"><i class="bi bi-bullseye"></i> KKM ' + st.kkm + '</span>' +
    '<span class="chip"><i class="bi bi-person-badge"></i> ' + (ROLE_LABEL[u.role] || u.role) + '</span></div></div>';
  h += '<div class="kpis">' +
    '<div class="kpi"><div class="ic"><i class="bi bi-people"></i></div><div><b>' + d.total + '</b><span>Total siswa</span></div></div>' +
    '<div class="kpi"><div class="ic"><i class="bi bi-building"></i></div><div><b>' + d.jumlahKelas + '</b><span>Jumlah kelas</span></div></div>' +
    '<div class="kpi"><div class="ic"><i class="bi bi-diagram-3"></i></div><div><b>' + d.jurusan.length + '</b><span>Jurusan</span></div></div>' +
    '<div class="kpi"><div class="ic"><i class="bi bi-collection"></i></div><div><b>' + d.perAngkatan.length + '</b><span>Angkatan</span></div></div></div>';
  const q = myMenus().filter(function (m) { return m.id !== 'beranda'; });
  if (q.length) {
    h += '<div class="sech"><i class="bi bi-lightning-charge-fill"></i> Akses cepat</div><div class="quick">' + q.map(function (m) {
      return '<button class="qk" onclick="go(\'' + m.id + '\'' + (m.sub ? ',1' : '') + ')"><div class="ic"><i class="bi bi-' + m.ic + '"></i></div><div><b>' + esc(m.t) + '</b><span>' + esc(m.d) + '</span></div></button>';
    }).join('') + '</div>';
  }
  h += '<div class="card"><div class="sech" style="margin-top:0"><i class="bi bi-bar-chart-fill"></i> Jumlah siswa per angkatan &amp; jurusan</div><div class="wrap"><table class="t"><thead><tr><th>Angkatan</th>' +
    d.jurusan.map(function (j) { return '<th class="c">' + esc(j) + '</th>'; }).join('') + '<th class="c">Total</th></tr></thead><tbody>';
  if (!d.perAngkatan.length) h += '<tr><td colspan="' + (d.jurusan.length + 2) + '" class="empty">Belum ada data siswa.</td></tr>';
  d.perAngkatan.forEach(function (a) {
    h += '<tr><td><b>' + esc(a.angkatan) + '</b></td>' + d.jurusan.map(function (j) { return '<td class="c">' + (a.jur[j] || 0) + '</td>'; }).join('') + '<td class="c"><b>' + a.total + '</b></td></tr>';
  });
  h += '</tbody></table></div></div>';
  h += '<div class="note info">' + (u.role === 'admin'
    ? 'Nilai mata pelajaran diisi langsung pada sheet &quot;Nilai &lt;jurusan&gt;&quot; di spreadsheet' + (st.ssUrl ? ' (<a href="' + esc(st.ssUrl) + '" target="_blank" rel="noopener">buka spreadsheet</a>)' : '') + '. Atur akun guru dan hak menu di <b>Akun &amp; Hak Akses</b>.'
    : u.role === 'guru' ? (u.canEdit ? 'Akun guru: Anda dapat melihat dan mengubah data pada menu yang diizinkan admin.' : 'Akun guru: Anda dapat melihat data pada menu yang diizinkan admin.')
    : 'Mode pengunjung: Anda dapat melihat data dan mencetak nilai per siswa dengan memasukkan NIS di menu <b>Nilai Siswa (Cetak)</b>.') + '</div>';
  $('#view').innerHTML = h;
};

/* ---------- Data Siswa ---------- */
VIEWS.siswa = async function () {
  const b = S.boot, f = S.f.siswa = S.f.siswa || { q: '', angkatan: '', jurusan: '', kelas: '', page: 1 };
  let h = '<h2>Data Siswa</h2>' + filterBar(
    '<div class="grow"><label>Cari NIS / NISN / Nama</label><input type="text" id="fq" value="' + esc(f.q) + '" placeholder="ketik lalu Enter"></div>' +
    fsel('fa', 'Angkatan', opt(b.angkatan, f.angkatan, 'Semua')) + fsel('fj', 'Jurusan', opt(jurList(), f.jurusan, 'Semua')) +
    fsel('fk', 'Kelas', opt(kelasList('', f.jurusan), f.kelas, 'Semua')) +
    '<button class="btn" id="fgo">Tampilkan</button>',
    S.edit ? '<button class="btn grn" id="fadd">+ Tambah</button><button class="btn sec" id="fimp">Impor</button><button class="btn sec" id="fsync" title="Buat baris nilai yang belum ada di sheet Nilai jurusan">Sinkron sheet nilai</button>' : '') +
    '<div id="sbox"></div>';
  $('#view').innerHTML = h;
  const load = async function () {
    f.q = $('#fq').value; f.angkatan = $('#fa').value; f.jurusan = $('#fj').value; f.kelas = $('#fk').value;
    const list = await api('listSiswa', { q: f.q, angkatan: f.angkatan, jurusan: f.jurusan, kelas: f.kelas });
    S.f.siswaList = list; renderSiswa();
  };
  $('#fj').onchange = function () { $('#fk').innerHTML = opt(kelasList('', $('#fj').value), '', 'Semua'); };
  $('#fgo').onclick = function () { f.page = 1; load().catch(fail); };
  $('#fq').addEventListener('keydown', function (e) { if (e.key === 'Enter') { f.page = 1; load().catch(fail); } });
  if (S.edit) {
    $('#fadd').onclick = function () { siswaForm(null); };
    $('#fimp').onclick = importForm;
    $('#fsync').onclick = function () { api('sync').then(function (r) { toast('Sinkron selesai: ' + r.ditambahkan + ' baris ditambahkan.', 'ok'); }).catch(fail); };
  }
  await load();
};
function renderSiswa() {
  const f = S.f.siswa, list = S.f.siswaList || [], per = 50, pages = Math.max(1, Math.ceil(list.length / per));
  if (f.page > pages) f.page = pages;
  const rows = list.slice((f.page - 1) * per, f.page * per);
  let h = '<div class="muted" style="margin-bottom:6px">' + list.length + ' siswa ditemukan</div><div class="wrap"><table class="t"><thead><tr><th>No</th><th>NIS</th><th>NISN</th><th>Nama</th><th class="c">JK</th><th>Angkatan</th><th>Jurusan</th><th>Kls X</th><th>Kls XI</th><th>Kls XII</th><th>Status</th><th class="c">Aksi</th></tr></thead><tbody>';
  if (!rows.length) h += '<tr><td colspan="12" class="empty">Tidak ada data.</td></tr>';
  rows.forEach(function (s, i) {
    h += '<tr><td>' + ((f.page - 1) * per + i + 1) + '</td><td>' + esc(s.nis) + '</td><td>' + esc(s.nisn) + '</td><td>' + esc(s.nama) + '</td><td class="c">' + esc(s.jk) + '</td><td>' + esc(s.angkatan) +
      '</td><td>' + esc(s.jurusan) + '</td><td>' + esc(s.kelasX) + '</td><td>' + esc(s.kelasXI) + '</td><td>' + esc(s.kelasXII) + '</td><td>' + esc(s.status) +
      '</td><td class="c" style="white-space:nowrap"><button class="btn sm" data-a="nilai" data-n="' + esc(s.nis) + '">Nilai</button>' +
      (S.edit ? ' <button class="btn sm sec" data-a="edit" data-n="' + esc(s.nis) + '">Edit</button> <button class="btn sm red" data-a="del" data-n="' + esc(s.nis) + '">Hapus</button>' : '') + '</td></tr>';
  });
  h += '</tbody></table></div><div class="pager"><button class="btn sm sec" id="pp"' + (f.page <= 1 ? ' disabled' : '') + '>‹</button><span>Hal ' + f.page + ' / ' + pages + '</span><button class="btn sm sec" id="pn"' + (f.page >= pages ? ' disabled' : '') + '>›</button></div>';
  $('#sbox').innerHTML = h;
  $('#pp').onclick = function () { f.page--; renderSiswa(); };
  $('#pn').onclick = function () { f.page++; renderSiswa(); };
  $('#sbox').onclick = function (e) {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const nis = b.dataset.n, s = list.filter(function (x) { return x.nis === nis; })[0];
    if (b.dataset.a === 'nilai') nilaiModal(nis);
    else if (b.dataset.a === 'edit') siswaForm(s);
    else if (b.dataset.a === 'del') {
      if (!confirm('Hapus siswa ' + s.nama + ' (NIS ' + nis + ') beserta seluruh nilainya? Tindakan ini tidak dapat dibatalkan.')) return;
      api('deleteSiswa', { nis: nis }).then(function () { toast('Siswa dihapus.', 'ok'); return refreshBoot(); }).then(function () { return VIEWS.siswa(); }).catch(fail);
    }
  };
}

async function nilaiModal(nis, semPilih) {
  try {
    const d = await api('getNilaiSiswa', { nis: nis });
    const sel = semPilih || 1;
    const draw = function (sem) {
      const x = d.semesters[sem - 1];
      let t = '<div class="bar"><div><label>Nilai semester ke-</label><select id="nsSem">' + [1, 2, 3, 4, 5, 6].map(function (k) { return '<option value="' + k + '"' + (k === sem ? ' selected' : '') + '>Semester ' + k + '</option>'; }).join('') + '</select></div>' +
        '<div class="grow muted">Kelas ' + esc(x.tingkat) + (x.kelas ? ' (' + esc(x.kelas) + ')' : '') + ' · TA ' + esc(x.tahunAjaran) + ' · ' + x.periode + '</div></div>';
      if (!x.items.length) t += '<div class="empty">Mata pelajaran belum diatur.</div>';
      else {
        t += '<div class="wrap"><table class="t"><thead><tr><th class="c">No</th><th>Mata Pelajaran</th><th class="c">Nilai</th><th class="c">Predikat</th></tr></thead><tbody>';
        x.items.forEach(function (m, i) { t += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(m.nama) + '</td><td class="c' + (isLow(m.nilai) ? ' low' : '') + '">' + fmt(m.nilai) + '</td><td class="c">' + m.predikat + '</td></tr>'; });
        t += '</tbody><tfoot><tr><td></td><td><b>Rata-rata</b></td><td class="c"><b>' + fmt(x.rata) + '</b></td><td class="c"><b>' + x.predikatRata + '</b></td></tr></tfoot></table></div>';
      }
      modal(d.siswa.nama + ' — NIS ' + d.siswa.nis, t, '<button class="btn sec" onclick="closeModal()">Tutup</button><button class="btn" id="nsPrint">Cetak lembar penilaian</button>', true);
      $('#nsSem').onchange = function () { draw(Number(this.value)); };
      $('#nsPrint').onclick = function () { closeModal(); S.f.nilaisiswa = { nis: nis, sem: String(sem) }; go('nilaisiswa'); };
    };
    draw(sel);
  } catch (e) { fail(e); }
}

function siswaForm(s) {
  const b = S.boot, e = s || { jk: 'L', status: 'Aktif', angkatan: b.angkatan[0] || '', jurusan: jurList()[0] };
  const F = function (k, label, type, full) {
    return '<div' + (full ? ' class="full"' : '') + '><label>' + label + '</label><input type="' + (type || 'text') + '" id="sf_' + k + '" value="' + esc(e[k] || '') + '"></div>';
  };
  const S_ = function (k, label, list) { return '<div><label>' + label + '</label><select id="sf_' + k + '">' + opt(list, e[k]) + '</select></div>'; };
  const body = '<div class="fg">' + F('nis', 'NIS *') + F('nisn', 'NISN') + F('nama', 'Nama lengkap *', 'text', true) +
    S_('jk', 'Jenis kelamin', [['L', 'Laki-laki'], ['P', 'Perempuan']]) + S_('agama', 'Agama', ['', 'Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']) +
    F('tempatLahir', 'Tempat lahir') + F('tglLahir', 'Tanggal lahir', 'date') + F('alamat', 'Alamat', 'text', true) + F('ortu', 'Nama orang tua / wali') + F('hp', 'No. HP') +
    F('email', 'Email', 'email') + S_('golDarah', 'Golongan darah', ['', 'A', 'B', 'AB', 'O']) + F('noIjazah', 'Nomor ijazah') +
    '<div><label>Angkatan (tahun masuk) *</label><input type="text" id="sf_angkatan" list="dlAng" placeholder="2026/2027" value="' + esc(e.angkatan || '') + '"><datalist id="dlAng">' + b.angkatan.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></div>' +
    S_('jurusan', 'Jurusan *', jurList()) + S_('status', 'Status', ['Aktif', 'Lulus', 'Pindah', 'Keluar']) +
    '<div><label>Kelas X</label><select id="sf_kelasX"></select></div><div><label>Kelas XI</label><select id="sf_kelasXI"></select></div><div><label>Kelas XII</label><select id="sf_kelasXII"></select></div></div>';
  modal(s ? 'Edit Siswa' : 'Tambah Siswa', body, '<button class="btn sec" onclick="closeModal()">Batal</button><button class="btn" id="sfSave">Simpan</button>', true);
  const fillKelas = function () {
    const j = $('#sf_jurusan').value;
    [['X', 'kelasX'], ['XI', 'kelasXI'], ['XII', 'kelasXII']].forEach(function (p) {
      const cur = $('#sf_' + p[1]).value || e[p[1]] || '';
      $('#sf_' + p[1]).innerHTML = opt(kelasList(p[0], j), cur, '— kosong —');
    });
  };
  fillKelas();
  $('#sf_jurusan').onchange = function () { ['kelasX', 'kelasXI', 'kelasXII'].forEach(function (k) { e[k] = ''; $('#sf_' + k).value = ''; }); fillKelas(); };
  $('#sfSave').onclick = function () {
    const o = {};
    ['nis', 'nisn', 'nama', 'jk', 'tempatLahir', 'tglLahir', 'agama', 'alamat', 'ortu', 'hp', 'email', 'golDarah', 'angkatan', 'jurusan', 'kelasX', 'kelasXI', 'kelasXII', 'status', 'noIjazah']
      .forEach(function (k) { o[k] = $('#sf_' + k).value; });
    api('saveSiswa', { siswa: o, origNis: s ? s.nis : '' })
      .then(function () { closeModal(); toast('Data siswa tersimpan.', 'ok'); return refreshBoot(); })
      .then(function () { return VIEWS.siswa(); }).catch(fail);
  };
}

const IMP_HEAD = ['NIS', 'NISN', 'Nama', 'JK', 'Tempat Lahir', 'Tanggal Lahir', 'Agama', 'Alamat', 'Nama Orang Tua/Wali', 'No HP', 'Email', 'Gol. Darah', 'Angkatan', 'Jurusan', 'Kelas X', 'Kelas XI', 'Kelas XII', 'Status', 'No. Ijazah'];
function parseTable(txt) {
  txt = txt.replace(/^﻿/, '');
  const first = txt.split(/\r?\n/)[0] || '';
  const delim = first.indexOf('\t') >= 0 ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
}
function importForm() {
  modal('Impor Data Siswa',
    '<div class="note info">Urutan kolom: <b>' + IMP_HEAD.join(' | ') + '</b>. Baris pertama (judul) boleh disertakan. Jurusan diisi singkatan (DPIB/TAV/TOI/TP/TKRO/DKV), angkatan seperti <b>2026/2027</b>, kelas seperti <b>X B1</b>, tanggal <b>yyyy-mm-dd</b>. NIS yang sudah ada akan diperbarui.</div>' +
    '<div class="bar"><div><label>Pilih file CSV</label><input type="file" id="impFile" accept=".csv,.txt,.tsv"></div><button class="btn sec" id="impTpl">Unduh template CSV</button></div>' +
    '<label class="muted">…atau tempel data dari Excel/Spreadsheet di sini</label><textarea id="impTxt" rows="9" style="font-family:monospace"></textarea>',
    '<button class="btn sec" onclick="closeModal()">Batal</button><button class="btn" id="impGo">Impor</button>', true);
  $('#impTpl').onclick = function () {
    const csv = '﻿' + IMP_HEAD.join(',') + '\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'template-siswa.csv'; a.click();
  };
  $('#impFile').onchange = function () {
    const r = new FileReader(); r.onload = function () { $('#impTxt').value = r.result; }; r.readAsText(this.files[0]);
  };
  $('#impGo').onclick = function () {
    let rows = parseTable($('#impTxt').value);
    if (rows.length && /^nis$/i.test(String(rows[0][0]).trim())) rows.shift();
    if (!rows.length) { toast('Tidak ada data.', 'err'); return; }
    rows = rows.map(function (r) { const o = []; for (let i = 0; i < 19; i++) o.push(r[i] === undefined ? '' : String(r[i]).trim()); return o; });
    api('importSiswa', { rows: rows }).then(function (r) {
      closeModal();
      modal('Hasil impor', '<p><b>' + r.baru + '</b> siswa baru, <b>' + r.diperbarui + '</b> diperbarui, <b>' + r.gagal + '</b> gagal.</p>' +
        (r.errors.length ? '<div class="note">' + r.errors.map(esc).join('<br>') + '</div>' : ''), '<button class="btn" onclick="closeModal()">Tutup</button>');
      return refreshBoot().then(function () { return VIEWS.siswa(); });
    }).catch(fail);
  };
}

/* ---------- Nilai Siswa (lembar penilaian) ---------- */
function bioHtml(sw, fields, jn) {
  const L = { nama: 'Nama', nis: 'NIS', nisn: 'NISN', jk: 'Jenis Kelamin', ttl: 'Tempat, Tanggal Lahir', agama: 'Agama', alamat: 'Alamat', ortu: 'Orang Tua/Wali', hp: 'No. HP', email: 'Email', golDarah: 'Gol. Darah', angkatan: 'Angkatan', jurusan: 'Kompetensi Keahlian', kelas: 'Kelas', status: 'Status' };
  const V = {
    ttl: [sw.tempatLahir, tglIndo(sw.tglLahir)].filter(Boolean).join(', '), jk: sw.jk === 'L' ? 'Laki-laki' : sw.jk === 'P' ? 'Perempuan' : '',
    jurusan: sw.jurusan + (jn ? ' — ' + jn : ''), kelas: kelasTerakhir(sw)
  };
  let h = '<table class="bio"><tbody>';
  fields.forEach(function (k) {
    if (!L[k]) return;
    const v = V[k] !== undefined ? V[k] : sw[k];
    h += '<tr><td class="l">' + L[k] + '</td><td class="s">:</td><td>' + esc(v || '-') + '</td></tr>';
  });
  return h + '</tbody></table>';
}
function lembarHtml(d, sel) {
  const nf = S.boot.settings.nilaiFields;
  let sems = d.semesters.filter(function (x) { return x.items.length && (sel === 'all' ? x.items.some(function (m) { return m.nilai !== null; }) : x.sem === Number(sel)); });
  let h = '<div class="doc">' + kop() + '<div class="dtitle">LEMBAR PENILAIAN SISWA</div>' + bioHtml(d.siswa, nf, d.jurusanNama);
  if (!sems.length) h += '<p class="muted">Belum ada nilai untuk semester yang dipilih.</p>';
  sems.forEach(function (x) {
    h += '<div class="sm"><div class="smh">Semester ' + x.sem + ' (' + x.periode + ') — Kelas ' + x.tingkat + (x.kelas ? ' (' + esc(x.kelas) + ')' : '') + ' — TA ' + esc(x.tahunAjaran) + '</div>' +
      '<table class="nt"><thead><tr><th class="c" style="width:9mm">No</th><th>Mata Pelajaran</th><th class="c" style="width:18mm">Nilai</th><th class="c" style="width:18mm">Predikat</th></tr></thead><tbody>';
    x.items.forEach(function (m, i) { h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(m.nama) + '</td><td class="c' + (isLow(m.nilai) ? ' low' : '') + '">' + fmt(m.nilai) + '</td><td class="c">' + m.predikat + '</td></tr>'; });
    h += '</tbody><tfoot><tr><td></td><td>Jumlah</td><td class="c">' + fmt(x.jumlah) + '</td><td></td></tr><tr><td></td><td>Rata-rata</td><td class="c">' + fmt(x.rata) + '</td><td class="c">' + x.predikatRata + '</td></tr></tfoot></table></div>';
  });
  const last = sems.length ? sems[sems.length - 1].wali : null;
  return h + ttdHtml(last) + '<div class="muted" style="font-size:8pt;margin-top:6px">Nilai di bawah KKM (' + S.boot.settings.kkm + ') diberi blok merah.</div></div>';
}
VIEWS.nilaisiswa = async function () {
  const f = S.f.nilaisiswa = S.f.nilaisiswa || { nis: '', sem: 'all' };
  $('#view').innerHTML = '<h2>Nilai Siswa — Lembar Penilaian</h2>' + filterBar(
    '<div class="grow"><label>' + (S.user.role !== 'pengunjung' ? 'NIS / NISN / Nama' : 'Masukkan NIS siswa') + '</label><input type="text" id="nq" value="' + esc(f.nis) + '" placeholder="' + (S.admin ? 'NIS atau nama' : 'contoh: 2026101001') + '"></div>' +
    '<button class="btn" id="ngo">Cari</button>') + '<div id="nbox"></div>';
  const show = async function (nis) {
    const d = await api('getNilaiSiswa', { nis: nis });
    f.nis = nis;
    const draw = function () {
      $('#nbox').innerHTML = '<div class="card"><div class="bar"><div><label>Tampilkan nilai semester</label><select id="nsel">' +
        opt([['all', 'Semua semester'], [1, 'Semester 1'], [2, 'Semester 2'], [3, 'Semester 3'], [4, 'Semester 4'], [5, 'Semester 5'], [6, 'Semester 6']], f.sem) +
        '</select></div><button class="btn" id="nprint">🖨 Cetak A4</button></div><div class="paper" style="max-width:210mm">' + lembarHtml(d, f.sem) + '</div></div>';
      $('#nsel').onchange = function () { f.sem = this.value; draw(); };
      $('#nprint').onclick = function () { printHtml('<div class="paper">' + lembarHtml(d, f.sem) + '</div>', 'portrait'); };
    };
    draw();
  };
  const cari = async function () {
    const q = $('#nq').value.trim();
    if (!q) { toast('Masukkan NIS terlebih dahulu.', 'err'); return; }
    const r = await api('findSiswa', { q: q });
    if (!r.length) { $('#nbox').innerHTML = '<div class="note">Siswa dengan ' + (S.user.role !== 'pengunjung' ? 'kata kunci' : 'NIS') + ' "' + esc(q) + '" tidak ditemukan.</div>'; return; }
    if (r.length === 1) { await show(r[0].nis); return; }
    $('#nbox').innerHTML = '<div class="card"><div class="muted">Pilih siswa:</div>' + r.map(function (s) { return '<div style="padding:6px 0"><button class="btn sm sec" data-n="' + esc(s.nis) + '">' + esc(s.nis) + ' — ' + esc(s.nama) + ' (' + esc(s.jurusan) + ', ' + esc(s.angkatan) + ')</button></div>'; }).join('') + '</div>';
    $('#nbox').onclick = function (e) { const b = e.target.closest('button[data-n]'); if (b) show(b.dataset.n).catch(fail); };
  };
  $('#ngo').onclick = function () { cari().catch(fail); };
  $('#nq').addEventListener('keydown', function (e) { if (e.key === 'Enter') cari().catch(fail); });
  if (f.nis) await show(f.nis).catch(function () {});
};

/* ---------- Legger Nilai ---------- */
const KEL = ['Normatif', 'Kejuruan', 'Mata Pelajaran Pilihan', 'Muatan Lokal'];
function kelCls(k) { return k === 'Kejuruan' ? 'gK' : k === 'Muatan Lokal' ? 'gM' : k === 'Mata Pelajaran Pilihan' ? 'gP' : 'gN'; }
function leggerHtml(d) {
  const n = d.mapel.length;
  let h = '<div class="leg"><div class="lh"><b>LEGGER NILAI SEMESTER ' + d.semester + ' (' + d.periode.toUpperCase() + ')</b>' + esc(d.sekolah) + '</div>' +
    '<div class="meta"><span>Kelas : <b>' + esc(d.kelas) + '</b> — ' + esc(d.jurusan.nama) + '</span><span>Angkatan : <b>' + esc(d.angkatan) + '</b></span><span>Tahun Ajaran : <b>' + esc(d.tahunAjaran) + '</b></span></div>' +
    '<table class="lt"><thead><tr><th style="width:7mm">No</th><th style="width:22mm">NIS</th><th>Nama Siswa</th>' +
    d.mapel.map(function (m) { return '<th class="vh"><span class="' + kelCls(m.kel) + '">' + esc(m.nama) + '</span></th>'; }).join('') + '<th style="width:13mm">Jumlah</th><th style="width:13mm">Rata-rata</th><th style="width:11mm">Rank</th></tr></thead><tbody>';
  if (!d.rows.length) h += '<tr><td colspan="' + (n + 6) + '" class="c">Tidak ada siswa pada kelas ini.</td></tr>';
  d.rows.forEach(function (r) {
    h += '<tr><td class="c">' + r.no + '</td><td>' + esc(r.nis) + '</td><td style="white-space:nowrap">' + esc(r.nama) + '</td>' +
      r.nilai.map(function (v, i) { return '<td class="c ' + kelCls(d.mapel[i].kel) + (isLow(v) ? ' low' : '') + '">' + fmt(v) + '</td>'; }).join('') +
      '<td class="c">' + fmt(r.jumlah) + '</td><td class="c"><b>' + fmt(r.rata) + '</b></td><td class="c"><b>' + (r.rank || '') + '</b></td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="3" class="c">Rata-rata mata pelajaran</td>' + d.avgMapel.map(function (v, i) { return '<td class="c ' + kelCls(d.mapel[i].kel) + '">' + fmt(v) + '</td>'; }).join('') + '<td></td><td class="c">' + fmt(mean(d.rows.map(function (r) { return r.rata; }))) + '</td><td></td></tr></tfoot></table>';
  h += '<div style="font-size:8pt;margin-top:4px">Kelompok mapel: <b class="gN">■ Normatif</b> &nbsp; <b class="gK">■ Kejuruan</b> &nbsp; <b class="gP">■ Mapel Pilihan</b> &nbsp; <b class="gM">■ Muatan Lokal</b> &nbsp;·&nbsp; Nilai di bawah KKM (' + d.kkm + ') diberi blok merah.</div>';
  h += '<div class="ttd"><div class="b"><div>Mengetahui,</div><div>Kepala Sekolah</div><div class="sp"></div><u>' + esc(d.kepala.nama || '...............................') + '</u><div>NIP. ' + esc(d.kepala.nip || '-') + '</div></div>' +
    '<div class="b"><div>' + esc(d.kota) + ', ' + hariIni() + '</div><div>Wali Kelas</div><div class="sp"></div><u>' + esc(d.wali.nama || '...............................') + '</u><div>NIP. ' + esc(d.wali.nip || '-') + '</div></div></div></div>';
  return h;
}
VIEWS.legger = async function (sem) {
  sem = Number(sem) || 1;
  const b = S.boot, f = S.f.legger = S.f.legger || { angkatan: b.angkatan[0] || '', kelas: '' };
  if (b.angkatan.indexOf(f.angkatan) < 0) f.angkatan = b.angkatan[0] || '';
  const opts = kelasList(tingkatOf(sem));
  if (opts.indexOf(f.kelas) < 0) f.kelas = opts[0];
  $('#pageTitle').textContent = 'Legger Nilai — Semester ' + sem;
  let h = '<h2>Legger Nilai</h2><div class="tabs">' + [1, 2, 3, 4, 5, 6].map(function (k) { return '<button class="tab' + (k === sem ? ' on' : '') + '" onclick="go(\'legger\',' + k + ')">Semester ' + k + '</button>'; }).join('') + '</div>' +
    filterBar(fsel('la', 'Angkatan', opt(b.angkatan, f.angkatan)) + fsel('lk', 'Kelas (Kelas ' + tingkatOf(sem) + ')', opt(opts, f.kelas)) +
      '<button class="btn" id="lgo">Tampilkan</button><button class="btn grn" id="lprint">🖨 Cetak A4 (landscape)</button>') + '<div id="lbox"></div>';
  $('#view').innerHTML = h;
  let cur = null;
  const load = async function () {
    f.angkatan = $('#la').value; f.kelas = $('#lk').value;
    if (!f.angkatan) { $('#lbox').innerHTML = '<div class="empty">Belum ada angkatan.</div>'; return; }
    cur = await api('legger', { angkatan: f.angkatan, kelas: f.kelas, semester: sem });
    $('#lbox').innerHTML = '<div class="wrap" style="padding:10px"><div class="paper" style="max-width:297mm;overflow:auto">' + leggerHtml(cur) + '</div></div>';
  };
  $('#lgo').onclick = function () { load().catch(fail); };
  $('#la').onchange = $('#lk').onchange = function () { load().catch(fail); };
  $('#lprint').onclick = function () { if (!cur) return; printHtml('<div class="paper">' + leggerHtml(cur) + '</div>', 'landscape'); };
  await load();
};

/* ---------- Peringkat ---------- */
function pctText(f) {
  const p = f.pct || {};
  return jurList().filter(function (j) { return p[j] > 0 && p[j] < 100; }).map(function (j) { return j + ' ' + p[j] + '%'; }).join(', ');
}
// Tampilan ringkas: tampilkan X% teratas pada tiap jurusan (Eligible pada tab rekap; Rank Jurusan pada tab semester)
function applyPct(d, f) {
  const pct = f.pct || {};
  if (!pctText(f)) return { rows: d.rows, active: false };
  const key = d.tab === 'rekap' ? 'eligible' : 'rJ';
  const by = {};
  d.rows.forEach(function (r) { (by[r.jurusan] = by[r.jurusan] || []).push(r); });
  const out = [];
  jurList().forEach(function (j) {
    let g = (by[j] || []).slice().sort(function (a, b) { return (a[key] == null ? 1e9 : a[key]) - (b[key] == null ? 1e9 : b[key]) || a.nama.localeCompare(b.nama); });
    const p = pct[j];
    if (p > 0 && p < 100) {
      const ranked = g.filter(function (r) { return r[key] != null; });
      if (ranked.length) {
        const lim = Math.max(1, Math.ceil(ranked.length * p / 100));
        const cut = ranked[Math.min(lim, ranked.length) - 1][key];   // peringkat sama di batas ikut ditampilkan
        g = ranked.filter(function (r) { return r[key] <= cut; });
      } else g = [];
    }
    g.forEach(function (r) { out.push(r); });
  });
  return { rows: out, active: true };
}
function peringkatHtml(d, f, judul) {
  const pt = pctText(f);
  let h = '<div class="rk"><div class="lh"><b>' + esc(judul) + '</b>' + esc(S.boot.settings.namaSekolah) + '</div><div style="margin-bottom:6px">Angkatan <b>' + esc(f.angkatan) + '</b>' +
    (f.jurusan ? ' · Jurusan <b>' + esc(f.jurusan) + '</b>' : ' · Semua jurusan') + (f.kelas ? ' · Kelas <b>' + esc(f.kelas) + '</b>' : '') +
    (pt ? ' · Tampilan ringkas (teratas): <b>' + esc(pt) + '</b>' : '') + '</div><table class="lt"><thead><tr>';
  if (d.tab === 'rekap') {
    h += '<th>No</th><th>NIS</th><th>Nama</th><th>Jurusan</th><th>Kelas</th>' + [1, 2, 3, 4, 5, 6].map(function (k) { return '<th>Smt ' + k + '</th>'; }).join('') + '<th>Rata-rata<br>S1–S6</th><th>Eligible<br>(Rank Jurusan)</th></tr></thead><tbody>';
    if (!d.rows.length) h += '<tr><td colspan="13" class="c">Tidak ada data.</td></tr>';
    d.rows.forEach(function (r, i) {
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(r.nis) + '</td><td style="white-space:nowrap">' + esc(r.nama) + '</td><td class="c">' + esc(r.jurusan) + '</td><td class="c">' + esc(r.kelas) + '</td>' +
        r.avg.map(function (v) { return '<td class="c' + (isLow(v) ? ' low' : '') + '">' + fmt(v) + '</td>'; }).join('') + '<td class="c"><b>' + fmt(r.rata) + '</b></td><td class="c"><b>' + (r.eligible || '') + '</b></td></tr>';
    });
  } else {
    h += '<th>No</th><th>NIS</th><th>Nama</th><th>Jurusan</th><th>Kelas</th><th>Jumlah</th><th>Rata-rata</th><th>Rank<br>Rombel</th><th>Rank<br>Jurusan</th><th>Rank<br>Angkatan</th></tr></thead><tbody>';
    if (!d.rows.length) h += '<tr><td colspan="10" class="c">Tidak ada data.</td></tr>';
    d.rows.forEach(function (r, i) {
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(r.nis) + '</td><td style="white-space:nowrap">' + esc(r.nama) + '</td><td class="c">' + esc(r.jurusan) + '</td><td class="c">' + esc(r.kelas) + '</td><td class="c">' + fmt(r.jumlah) +
        '</td><td class="c' + (isLow(r.rata) ? ' low' : '') + '"><b>' + fmt(r.rata) + '</b></td><td class="c">' + (r.rR || '') + '</td><td class="c">' + (r.rJ || '') + '</td><td class="c">' + (r.rA || '') + '</td></tr>';
    });
  }
  return h + '</tbody></table></div>';
}
VIEWS.peringkat = async function () {
  const b = S.boot, f = S.f.peringkat = S.f.peringkat || { angkatan: b.angkatan[0] || '', jurusan: '', kelas: '', tab: 'rekap', pct: {} };
  if (!f.pct) f.pct = {};
  if (b.angkatan.indexOf(f.angkatan) < 0) f.angkatan = b.angkatan[0] || '';
  const kls = function () { return opt(kelasList(f.tab === 'rekap' ? '' : tingkatOf(Number(f.tab)), f.jurusan), f.kelas, 'Semua kelas'); };
  const tabs = function () { return [['rekap', 'Rekap S1–S6 & Eligible']].concat([1, 2, 3, 4, 5, 6].map(function (k) { return [String(k), 'Semester ' + k]; })).map(function (t) { return '<button class="tab' + (String(f.tab) === t[0] ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join(''); };
  const judul = function () { return f.tab === 'rekap' ? 'REKAP PERINGKAT SEMESTER 1–6' : 'PERINGKAT SEMESTER ' + f.tab; };
  const panel = '<details class="card"' + (pctText(f) ? ' open' : '') + '><summary><b>Tampilan ringkas — persen teratas tiap jurusan</b> <span class="muted">(kosong / 100 = tampilkan semua)</span></summary>' +
    '<div class="bar" style="margin-top:12px"><div><label>Semua jurusan (%)</label><input type="number" id="pall" min="1" max="100" placeholder="mis. 20" style="width:110px"></div>' +
    '<button class="btn sm sec" id="pset">Terapkan ke semua jurusan</button><button class="btn sm sec" id="pclr">Tampilkan semua</button></div><div class="bar">' +
    jurList().map(function (j) { return '<div><label>' + esc(j) + ' (%)</label><input type="number" class="ppj" data-j="' + esc(j) + '" min="1" max="100" style="width:90px" value="' + (f.pct[j] > 0 && f.pct[j] < 100 ? f.pct[j] : '') + '"></div>'; }).join('') +
    '</div><div class="muted" style="font-size:12.5px">Contoh: DPIB 20% menampilkan 20% siswa berperingkat teratas di jurusan DPIB. Pada tab Rekap memakai kolom Eligible; pada tab semester memakai Rank Jurusan. Siswa dengan peringkat sama di batas ikut ditampilkan.</div></details>';
  $('#view').innerHTML = '<h2>Peringkat</h2><div class="tabs" id="rtabs">' + tabs() + '</div>' +
    filterBar(fsel('pa', 'Angkatan', opt(b.angkatan, f.angkatan)) + fsel('pj', 'Jurusan', opt(jurList(), f.jurusan, 'Semua jurusan (satu angkatan)')) +
      fsel('pk', 'Rombel / Kelas', kls()) + '<button class="btn" id="pgo">Tampilkan</button><button class="btn grn" id="pprint">🖨 Cetak A4</button>') + panel +
    '<div class="note info" id="pinfo"></div><div id="pbox"></div>';
  let cur = null;
  const info = function () {
    $('#pinfo').innerHTML = f.tab === 'rekap'
      ? 'Rata-rata = rata-rata dari rata-rata semester 1–6 yang sudah terisi. <b>Eligible</b> = peringkat siswa di jurusannya (satu angkatan) berdasarkan Rata-rata tersebut.'
      : 'Urutan mengikuti pilihan: <b>' + (f.kelas ? 'per rombel (kelas)' : f.jurusan ? 'per jurusan' : 'satu angkatan') + '</b>. Ketiga kolom rank selalu ditampilkan (rombel / jurusan / angkatan).';
  };
  const renderP = function () {
    if (!cur) return;
    const a = applyPct(cur, f), dd = { tab: cur.tab, rows: a.rows };
    $('#pbox').innerHTML = (a.active ? '<div class="muted" style="margin-bottom:6px">Tampilan ringkas: menampilkan <b>' + a.rows.length + '</b> dari ' + cur.rows.length + ' siswa (' + esc(pctText(f)) + ')</div>' : '') +
      '<div class="wrap" style="padding:10px"><div class="paper" style="max-width:297mm;overflow:auto">' + peringkatHtml(dd, f, judul()) + '</div></div>';
  };
  const load = async function () {
    f.angkatan = $('#pa').value; f.jurusan = $('#pj').value; f.kelas = $('#pk').value;
    info();
    if (!f.angkatan) { $('#pbox').innerHTML = '<div class="empty">Belum ada angkatan.</div>'; return; }
    cur = await api('peringkat', { angkatan: f.angkatan, jurusan: f.jurusan, kelas: f.kelas, tab: f.tab });
    renderP();
  };
  $('#rtabs').onclick = function (e) {
    const t = e.target.closest('button[data-t]'); if (!t) return;
    f.tab = t.dataset.t; f.kelas = ''; $('#rtabs').innerHTML = tabs(); $('#pk').innerHTML = kls(); load().catch(fail);
  };
  $('#pj').onchange = function () { f.jurusan = this.value; f.kelas = ''; $('#pk').innerHTML = kls(); };
  $('#pgo').onclick = function () { load().catch(fail); };
  const readPct = function () {
    document.querySelectorAll('.ppj').forEach(function (i) { const v = Math.min(100, Math.floor(Number(i.value) || 0)); f.pct[i.dataset.j] = v > 0 ? v : 0; });
  };
  document.querySelectorAll('.ppj').forEach(function (i) { i.oninput = function () { readPct(); renderP(); }; });
  $('#pset').onclick = function () {
    const v = Math.min(100, Math.floor(Number($('#pall').value) || 0));
    document.querySelectorAll('.ppj').forEach(function (i) { i.value = v > 0 && v < 100 ? v : ''; });
    readPct(); renderP();
  };
  $('#pclr').onclick = function () { $('#pall').value = ''; document.querySelectorAll('.ppj').forEach(function (i) { i.value = ''; }); readPct(); renderP(); };
  $('#pprint').onclick = function () {
    if (!cur) return;
    const a = applyPct(cur, f);
    printHtml('<div class="paper">' + peringkatHtml({ tab: cur.tab, rows: a.rows }, f, judul()) + '</div>', 'landscape');
  };
  await load();
};

/* ---------- Pleno Kelulusan ---------- */
const PRESET_NK = [['50:50', 'Rata-rata biasa — Rapor (A) 50% : Nilai Sekolah (B) 50%'], ['40:60', 'Rapor 40% : Sekolah 60%'], ['60:40', 'Rapor 60% : Sekolah 40%'],
  ['30:70', 'Rapor 30% : Sekolah 70%'], ['70:30', 'Rapor 70% : Sekolah 30%'], ['custom', 'Kustom']];
const PRESET_B = [['1:1:1', 'Sama rata — Mapel A : Mapel B : PKL = 1 : 1 : 1'], ['3:4:3', 'Kejuruan lebih besar — 3 : 4 : 3'], ['4:4:2', 'PKL lebih kecil — 4 : 4 : 2'], ['custom', 'Kustom']];
function r2(x) { return x === null || x === undefined ? null : Math.round(x * 100) / 100; }
function plenoCalc(rows, cfg) {
  const wa = cfg.a, wb = 100 - cfg.a, w = [cfg.ba, cfg.bk, cfg.bp];
  rows.forEach(function (r) {
    const comps = [[r.avgA, w[0]], [r.avgK, w[1]], [r.pkl, w[2]]].filter(function (c) { return c[0] !== null && c[1] > 0; });
    const sw = comps.reduce(function (s, c) { return s + c[1]; }, 0);
    r.B = sw ? r2(comps.reduce(function (s, c) { return s + c[0] * c[1]; }, 0) / sw) : null;
    r.lengkap = r.A !== null && [r.avgA, r.avgK, r.pkl].every(function (v, i) { return w[i] <= 0 || v !== null; });
    r.NK = (r.A !== null && r.B !== null) ? r2((r.A * wa + r.B * wb) / 100) : null;
    r.ket = r.NK === null ? '' : (r.NK >= cfg.batas ? 'Lulus' : 'Belum Lulus');
    r.pred = pred(r.NK); r.rank = null;
  });
  const ranked = rows.filter(function (r) { return r.NK !== null; }).sort(function (a, b) { return b.NK - a.NK; });
  let rank = 0, prev = null;
  ranked.forEach(function (r, i) { if (prev === null || r.NK !== prev) { rank = i + 1; prev = r.NK; } r.rank = rank; });
}
function plenoHtml(d, rows, cfg, kelas) {
  const nA = d.cols.filter(function (c) { return c.grp === 'A'; }).length, nB = d.cols.length - nA;
  const kls = kelas ? [kelas] : d.kelasXII;
  const lulus = rows.filter(function (r) { return r.ket === 'Lulus'; }).length, belum = rows.filter(function (r) { return r.ket === 'Belum Lulus'; }).length;
  let h = '<div class="leg pleno"><div class="lh" style="text-align:left"><b>DATA NILAI PLENO KELULUSAN KELAS XII</b>TAHUN PELAJARAN ' + esc(d.ta) + ' — ' + esc(d.sekolah) + '</div>' +
    '<div style="margin:6px 0;font-size:9pt"><div>Kompetensi Keahlian : <b>' + esc(d.jurusan.sing) + ' — ' + esc(d.jurusan.nama) + '</b></div><div>Kelas : <b>' + esc(kls.join('; ')) + '</b> · Angkatan : <b>' + esc(d.angkatan) + '</b></div>' +
    '<div>Formulasi : <b>NK = ' + cfg.a + '% × Rapor Smt 1–6 (A) + ' + (100 - cfg.a) + '% × Nilai Sekolah (B)</b>; B = rata-rata berbobot (Mapel A : Mapel B : PKL = ' + cfg.ba + ' : ' + cfg.bk + ' : ' + cfg.bp + '). Lulus bila NK ≥ ' + cfg.batas + '.</div></div>' +
    '<table class="lt"><thead><tr><th rowspan="2">No</th><th rowspan="2">NIS</th><th rowspan="2">Nama Siswa</th><th rowspan="2">Wali Kelas</th><th rowspan="2">NIP</th>' +
    '<th colspan="6" class="gy">RATA-RATA RAPOR PER SEMESTER</th><th rowspan="2" class="vh gy"><span>Rata-rata rapor smt 1 s/d 6 (A)</span></th>' +
    '<th colspan="' + (d.cols.length + 1) + '" class="gb">RATA-RATA NILAI SEMESTER 1–6' + (d.cols.length ? ' (Mapel A: ' + nA + ' · Mapel B: ' + nB + ')' : '') + '</th>' +
    '<th rowspan="2" class="vh"><span>Rata-rata Mapel A</span></th><th rowspan="2" class="vh"><span>Rata-rata Mapel B (Kejuruan)</span></th><th rowspan="2" class="vh gb"><span>Rata-rata Nilai Sekolah (B)</span></th>' +
    '<th rowspan="2" class="vh"><span>Keterangan</span></th><th rowspan="2" class="vh gy"><span>Nilai Kelulusan (NK)</span></th><th rowspan="2" class="vh"><span>Predikat Kelulusan</span></th><th rowspan="2" class="vh"><span>Rangking</span></th></tr><tr>' +
    [1, 2, 3, 4, 5, 6].map(function (k) { return '<th class="vh gy"><span>Rata-rata Smt ' + k + '</span></th>'; }).join('') +
    d.cols.map(function (c) { return '<th class="vh gb"><span>' + c.grp + '. ' + esc(c.nama) + '</span></th>'; }).join('') + '<th class="vh gb"><span>Nilai PKL</span></th></tr></thead><tbody>';
  const cell = function (v, bold) { return '<td class="c' + (isLow(v) ? ' low' : '') + '">' + (bold ? '<b>' + fmt(v) + '</b>' : fmt(v)) + '</td>'; };
  if (!rows.length) h += '<tr><td colspan="' + (d.cols.length + 20) + '" class="c">Tidak ada siswa.</td></tr>';
  rows.forEach(function (r, i) {
    h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(r.nis) + '</td><td style="white-space:nowrap">' + esc(r.nama) + '</td><td style="white-space:nowrap">' + esc(r.wali) + '</td><td>' + esc(r.nip) + '</td>' +
      r.sem.map(function (v) { return cell(v); }).join('') + cell(r.A, true) + r.mapel.map(function (v) { return cell(v); }).join('') + cell(r.pkl) +
      cell(r.avgA) + cell(r.avgK) + cell(r.B, true) + '<td class="c">' + esc(r.ket) + '</td><td class="c' + (isLow(r.NK) ? ' low' : '') + '"><b>' + fmt(r.NK) + (r.NK !== null && !r.lengkap ? '*' : '') + '</b></td><td class="c">' + r.pred + '</td><td class="c"><b>' + (r.rank || '') + '</b></td></tr>';
  });
  h += '</tbody></table><div style="font-size:8pt;margin-top:4px">Lulus : ' + lulus + ' · Belum lulus : ' + belum + ' · Nilai di bawah KKM (' + d.kkm + ') diberi blok merah. Tanda * = komponen nilai belum lengkap. Rangking dihitung dalam satu jurusan (' + esc(d.jurusan.sing) + ').</div>' +
    '<div class="ttd"><div class="b"></div><div class="b"><div>' + esc(d.kota) + ', ' + hariIni() + '</div><div>Kepala Sekolah</div><div class="sp"></div><u>' + esc(d.kepala.nama || '...............................') + '</u><div>NIP. ' + esc(d.kepala.nip || '-') + '</div></div></div></div>';
  return h;
}
VIEWS.pleno = async function () {
  const b = S.boot, f = S.f.pleno = S.f.pleno || { angkatan: b.angkatan[0] || '', jurusan: jurList()[0], kelas: '' };
  if (b.angkatan.indexOf(f.angkatan) < 0) f.angkatan = b.angkatan[0] || '';
  $('#view').innerHTML = '<h2>Pleno Kelulusan</h2><div class="note info">Nilai Kelulusan (NK) = bobot × <b>Rata-rata Rapor Semester 1–6 (A)</b> + bobot × <b>Rata-rata Nilai Sekolah (B)</b>. B = rata-rata berbobot dari <b>Mapel A</b> (Normatif &amp; Muatan Lokal, rata-rata tiap mapel semester 1–5), <b>Mapel B</b> (Kejuruan) dan <b>Nilai PKL</b> (semester 6). Pengelompokan mapel mengikuti kolom <i>Kelompok Mapel</i> di sheet Data Mapel.</div>' +
    filterBar(fsel('ga', 'Angkatan', opt(b.angkatan, f.angkatan)) + fsel('gj', 'Jurusan', opt(jurList(), f.jurusan)) + fsel('gk', 'Kelas XII', opt(kelasList('XII', f.jurusan), f.kelas, 'Semua kelas')) +
      '<button class="btn" id="ggo">Tampilkan</button><button class="btn grn" id="gprint">🖨 Cetak A4 (landscape)</button>') +
    '<details class="card" open><summary><b>Formulasi nilai kelulusan</b></summary><div class="bar" style="margin-top:12px">' +
    '<div class="grow"><label>Perbandingan A : B untuk NK</label><select id="pnk">' + opt(PRESET_NK, '50:50') + '</select></div>' +
    '<div><label>Rapor smt 1–6 (A) %</label><input type="number" id="pa" min="0" max="100" style="width:110px"></div><div><label>Nilai Sekolah (B) %</label><input type="number" id="pb" readonly style="width:110px"></div>' +
    '<div><label>Batas lulus (NK ≥)</label><input type="number" id="pbt" min="0" max="100" style="width:110px"></div></div>' +
    '<div class="bar"><div class="grow"><label>Komposisi Nilai Sekolah (B)</label><select id="pbp">' + opt(PRESET_B, '1:1:1') + '</select></div>' +
    '<div><label>Bobot Mapel A</label><input type="number" id="pba" min="0" style="width:100px"></div><div><label>Bobot Mapel B (Kejuruan)</label><input type="number" id="pbk" min="0" style="width:100px"></div>' +
    '<div><label>Bobot PKL</label><input type="number" id="pbpk" min="0" style="width:100px"></div><button class="btn sm" id="psave">Simpan sebagai bawaan</button></div>' +
    '<div class="muted" style="font-size:12.5px">Perubahan langsung terlihat pada tabel. Tombol simpan menjadikan formulasi ini bawaan (disimpan di sheet Pengaturan).</div></details><div id="gbox"></div>';
  let d = null, cfg = null;
  const refreshInputs = function () {
    $('#pa').value = cfg.a; $('#pb').value = 100 - cfg.a; $('#pbt').value = cfg.batas; $('#pba').value = cfg.ba; $('#pbk').value = cfg.bk; $('#pbpk').value = cfg.bp;
    const k1 = cfg.a + ':' + (100 - cfg.a), k2 = cfg.ba + ':' + cfg.bk + ':' + cfg.bp;
    $('#pnk').value = PRESET_NK.some(function (x) { return x[0] === k1; }) ? k1 : 'custom';
    $('#pbp').value = PRESET_B.some(function (x) { return x[0] === k2; }) ? k2 : 'custom';
  };
  const draw = function () {
    if (!d) return;
    const rows = d.rows.map(function (r) { return Object.assign({}, r); });
    plenoCalc(rows, cfg);
    const show = f.kelas ? rows.filter(function (r) { return r.kelas === f.kelas; }) : rows;
    const inc = show.filter(function (r) { return !r.lengkap; }).length;
    $('#gbox').innerHTML = (inc ? '<div class="note">' + inc + ' siswa memiliki komponen nilai yang belum lengkap (ditandai *): NK tetap dihitung dari komponen yang sudah ada.</div>' : '') +
      '<div class="wrap" style="padding:10px"><div class="paper" style="max-width:none;overflow:auto">' + plenoHtml(d, show, cfg, f.kelas) + '</div></div>';
    d._show = show;
  };
  const load = async function () {
    f.angkatan = $('#ga').value; f.jurusan = $('#gj').value; f.kelas = $('#gk').value;
    if (!f.angkatan) { $('#gbox').innerHTML = '<div class="empty">Belum ada angkatan.</div>'; return; }
    d = await api('pleno', { angkatan: f.angkatan, jurusan: f.jurusan });
    if (!S.f.plenoCfg) S.f.plenoCfg = d.cfg;
    cfg = S.f.plenoCfg; refreshInputs(); draw();
  };
  const num = function (id, def) { const v = Number($('#' + id).value); return isNaN(v) ? def : v; };
  const readCfg = function () {
    cfg = { a: Math.min(100, Math.max(0, num('pa', 50))), batas: num('pbt', 70), ba: Math.max(0, num('pba', 1)), bk: Math.max(0, num('pbk', 1)), bp: Math.max(0, num('pbpk', 1)) };
    if (cfg.ba + cfg.bk + cfg.bp <= 0) { cfg.ba = cfg.bk = cfg.bp = 1; }
    S.f.plenoCfg = cfg; $('#pb').value = 100 - cfg.a;
    const k1 = cfg.a + ':' + (100 - cfg.a), k2 = cfg.ba + ':' + cfg.bk + ':' + cfg.bp;
    $('#pnk').value = PRESET_NK.some(function (x) { return x[0] === k1; }) ? k1 : 'custom';
    $('#pbp').value = PRESET_B.some(function (x) { return x[0] === k2; }) ? k2 : 'custom';
    draw();
  };
  ['pa', 'pbt', 'pba', 'pbk', 'pbpk'].forEach(function (id) { $('#' + id).oninput = readCfg; });
  $('#pnk').onchange = function () { if (this.value !== 'custom') { cfg.a = Number(this.value.split(':')[0]); S.f.plenoCfg = cfg; refreshInputs(); draw(); } };
  $('#pbp').onchange = function () { if (this.value !== 'custom') { const x = this.value.split(':').map(Number); cfg.ba = x[0]; cfg.bk = x[1]; cfg.bp = x[2]; S.f.plenoCfg = cfg; refreshInputs(); draw(); } };
  $('#gj').onchange = function () { f.jurusan = this.value; $('#gk').innerHTML = opt(kelasList('XII', this.value), '', 'Semua kelas'); };
  $('#gk').onchange = function () { f.kelas = this.value; draw(); };
  $('#ggo').onclick = function () { load().catch(fail); };
  $('#gprint').onclick = function () { if (d && d._show) printHtml('<div class="paper">' + plenoHtml(d, d._show, cfg, f.kelas) + '</div>', 'landscape'); };
  $('#psave').onclick = function () {
    api('savePleno', cfg).then(function (c) { S.f.plenoCfg = c; cfg = c; toast('Formulasi disimpan sebagai bawaan.', 'ok'); }).catch(fail);
  };
  await load();
};

/* ---------- Transkrip Nilai (F4, 1 halaman) ---------- */
function fmt2(n) { return n === null || n === undefined || n === '' ? '' : (Math.round(Number(n) * 100) / 100).toFixed(2).replace('.', ','); }
function todayIso() { const d = new Date(), z = function (x) { return (x < 10 ? '0' : '') + x; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
function trkHtml(d, tgl) {
  const sw = d.siswa, ttl = [sw.tempatLahir, tglIndo(sw.tglLahir)].filter(Boolean).join(', ');
  const bio = [['Nama', sw.nama], ['Tempat dan Tanggal Lahir', ttl], ['Nama Orang Tua / wali', sw.ortu], ['Nomor Induk Siswa', sw.nis], ['Nomor Induk Siswa Nasional', sw.nisn], ['Nama Sekolah', d.sekolah], ['Kompetensi Keahlian', d.jurusanNama]];
  let h = '<div class="trk">' + (d.kopUrl ? '<div class="tkop"><img src="' + esc(d.kopUrl) + '" alt=""></div>' : '<div class="tkop txt"><b>' + esc(d.sekolah) + '</b><br>' + esc(d.alamat) + '</div>') +
    '<div class="ttl">TRANSKRIP NILAI</div><div class="tno">Nomor Ijazah : ' + esc(sw.noIjazah || '-') + '</div><table class="tbio"><tbody>' +
    bio.map(function (b) { return '<tr><td class="l">' + b[0] + '</td><td class="s">:</td><td>' + esc(b[1] || '-') + '</td></tr>'; }).join('') + '</tbody></table>' +
    '<table class="tnl"><thead><tr><th style="width:9mm">No.</th><th>Mata Pelajaran</th>' + [1, 2, 3, 4, 5, 6].map(function (k) { return '<th style="width:12mm">Sem ' + k + '</th>'; }).join('') + '<th style="width:18mm">Rata-rata</th><th style="width:14mm">PSAJ</th></tr></thead><tbody>';
  d.groups.forEach(function (g) {
    h += '<tr class="sec"><td colspan="10">' + esc(g.title) + '</td></tr>';
    g.rows.forEach(function (r, i) {
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(r.nama) + '</td>' + r.sem.map(function (x) { return '<td class="c">' + (x.has ? fmt(x.v) : '-') + '</td>'; }).join('') +
        '<td class="c">' + fmt2(r.rata) + '</td><td class="c">' + fmt2(r.psaj) + '</td></tr>';
    });
  });
  h += '</tbody></table><div class="tttd"><div>' + esc(d.kota) + ', ' + esc(tglIndo(tgl)) + '</div><div>Kepala Sekolah,</div><div class="sp"></div><u>' + esc(d.kepala.nama || '...............................') + '</u><div>NIP. ' + esc(d.kepala.nip || '-') + '</div></div></div>';
  return h;
}
// perkecil huruf sampai seluruh isi muat 1 halaman F4 (tinggi isi 330 − 2×10 mm margin)
function fitTrk(el) {
  if (!el) return;
  const max = 304 * 3.7795;
  let fs = 11;
  el.style.fontSize = fs + 'pt';
  while (el.offsetHeight > max && fs > 5) { fs -= 0.25; el.style.fontSize = fs + 'pt'; }
}
/* unduh PDF F4 (dibuat di browser dari tampilan transkrip) */
function loadScript(src) {
  return new Promise(function (ok, no) {
    const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = function () { no(new Error('Gagal memuat ' + src)); };
    document.head.appendChild(e);
  });
}
async function ensurePdfLibs() {
  if (!window.html2canvas) await loadScript('vendor/pdf/html2canvas.min.js');
  if (!(window.jspdf && window.jspdf.jsPDF)) await loadScript('vendor/pdf/jspdf.umd.min.js');
}
async function trkPdf(d, tgl) {
  await ensurePdfLibs();
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;left:0;top:0;z-index:-1;opacity:0;pointer-events:none';
  holder.innerHTML = '<div class="paper trkp" style="width:215mm;height:330mm;padding:10mm;margin:0;border:0;box-shadow:none;border-radius:0;background:#fff;overflow:hidden">' + trkHtml(d, tgl) + '</div>';
  document.body.appendChild(holder);
  try {
    const page = holder.firstChild;
    fitTrk(page.querySelector('.trk'));
    await Promise.all(Array.prototype.map.call(page.querySelectorAll('img'), function (im) {
      return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; });
    }));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    holder.style.opacity = '1';
    const canvas = await window.html2canvas(page, { scale: 3, backgroundColor: '#ffffff', useCORS: true, logging: false });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [215, 330], orientation: 'portrait', compress: true });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 215, 330);
    const nm = 'Transkrip_' + String(d.siswa.nama).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + d.siswa.nis + '.pdf';
    pdf.save(nm);
  } finally { document.body.removeChild(holder); }
}

VIEWS.transkrip = async function () {
  const f = S.f.transkrip = S.f.transkrip || { angkatan: '', jurusan: '', kelas: '', q: '', tgl: todayIso() };
  if (f.angkatan === '' && !f.init) {   // bawaan: angkatan yang sekarang duduk di kelas XII (tahun ajaran − 2)
    const y = parseInt(S.boot.settings.tahunAjaran, 10), want = (y - 2) + '/' + (y - 1);
    f.angkatan = S.boot.angkatan.indexOf(want) >= 0 ? want : (S.boot.angkatan[0] || '');
  }
  f.init = true;
  if (!f.jurusan) f.jurusan = jurList()[0] || '';
  const kls = function () { return kelasList('XII', f.jurusan); };
  $('#view').innerHTML = '<h2>Transkrip Nilai</h2>' + filterBar(
    fsel('tang', 'Angkatan', opt(S.boot.angkatan, f.angkatan, 'Semua angkatan')) +
    fsel('tjur', 'Jurusan', opt(jurList(), f.jurusan)) +
    fsel('tkel', 'Rombel / Kelas XII', '') +
    '<div class="grow"><label>Cari nama / NIS dalam daftar</label><input type="text" id="tq" value="' + esc(f.q) + '" placeholder="ketik untuk menyaring"></div>' +
    '<div><label>Tanggal pada transkrip</label><input type="date" id="ttg" value="' + esc(f.tgl) + '"></div>') +
    '<div id="tlist"></div>';
  const fillKelas = function () {
    if (kls().indexOf(f.kelas) < 0 && f.kelas !== '') f.kelas = '';
    $('#tkel').innerHTML = opt(kls(), f.kelas, 'Semua rombel') ;
  };
  let data = [];
  const render = function () {
    const q = f.q.toLowerCase();
    const rows = data.filter(function (x) {
      return x.kelasXII && (!f.kelas || x.kelasXII === f.kelas) && (!q || x.nama.toLowerCase().indexOf(q) >= 0 || x.nis.indexOf(q) >= 0 || String(x.nisn).indexOf(q) >= 0);
    });
    let h = '<div class="muted" style="margin-bottom:8px">' + rows.length + ' siswa kelas XII' + (f.kelas ? ' — ' + esc(f.kelas) : '') + '</div>';
    if (!rows.length) {
      $('#tlist').innerHTML = h + '<div class="note info">Tidak ada siswa kelas XII untuk pilihan ini. Pastikan kolom <b>Kelas XII</b> pada Data Siswa sudah terisi.</div>';
      return;
    }
    h += '<div class="wrap"><table class="t"><thead><tr><th class="c">No</th><th>NIS</th><th>NISN</th><th>Nama</th><th>Kelas</th><th class="c">Transkrip</th></tr></thead><tbody>';
    rows.forEach(function (x, i) {
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(x.nis) + '</td><td>' + esc(x.nisn) + '</td><td><b>' + esc(x.nama) + '</b></td><td>' + esc(x.kelasXII) + '</td>' +
        '<td class="c" style="white-space:nowrap"><button class="btn sm sec" data-p="' + esc(x.nis) + '"><i class="bi bi-eye"></i> Preview</button> ' +
        '<button class="btn sm" data-dl="' + esc(x.nis) + '"><i class="bi bi-download"></i> Download</button></td></tr>';
    });
    $('#tlist').innerHTML = h + '</tbody></table></div>';
  };
  const load = async function () {
    $('#tlist').innerHTML = '<div class="empty">Memuat daftar siswa…</div>';
    data = await api('listSiswa', { angkatan: f.angkatan, jurusan: f.jurusan });
    render();
  };
  const preview = async function (nis) {
    const d = await api('transkrip', { nis: nis });
    modal('Preview Transkrip — ' + d.siswa.nama,
      '<div style="overflow:auto"><div class="paper trkp" style="margin:0 auto">' + trkHtml(d, f.tgl) + '</div></div>',
      '<button class="btn sec" onclick="closeModal()">Tutup</button><button class="btn sec" id="mpr"><i class="bi bi-printer"></i> Cetak</button><button class="btn" id="mdl"><i class="bi bi-download"></i> Download PDF</button>', true);
    fitTrk($('#modal-root .trk'));
    $('#mpr').onclick = function () { printHtml('<div class="paper trkp">' + $('#modal-root .trk').outerHTML + '</div>', 'F4'); };
    $('#mdl').onclick = function () { download(d, this); };
  };
  const download = async function (d, btn) {
    const old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Membuat PDF…'; }
    try { await trkPdf(d, f.tgl); toast('PDF F4 berhasil dibuat.', 'ok'); } catch (e) { fail(e); }
    finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
  };
  fillKelas();
  $('#tang').onchange = function () { f.angkatan = this.value; load().catch(fail); };
  $('#tjur').onchange = function () { f.jurusan = this.value; fillKelas(); load().catch(fail); };
  $('#tkel').onchange = function () { f.kelas = this.value; render(); };
  $('#tq').oninput = function () { f.q = this.value; render(); };
  $('#ttg').onchange = function () { f.tgl = this.value || todayIso(); };
  $('#tlist').onclick = function (e) {
    const p = e.target.closest('button[data-p]'), dl = e.target.closest('button[data-dl]');
    if (p) preview(p.dataset.p).catch(fail);
    if (dl) { const b = dl; b.disabled = true; api('transkrip', { nis: dl.dataset.dl }).then(function (d) { b.disabled = false; return download(d, b); }).catch(function (er) { b.disabled = false; fail(er); }); }
  };
  await load();
};

/* ---------- Rekapan ---------- */
function rekapRows(d, f) { return d.entries.filter(function (e) { return f.jenis === 'semua' || e.status === f.jenis; }); }
function rekapLabel(e) { return e.status === 'kosong' ? '<span class="tg k">kosong</span>' : '<span class="tg l">' + fmt(e.nilai) + '</span>'; }
function rekapTable(d, f, tab, rows, limit) {
  let h = '', n = limit && rows.length > limit ? limit : rows.length;
  if (tab === 'rincian') {
    h = '<table class="t lt"><thead><tr><th>No</th><th>NIS</th><th>Nama</th><th>Kelas</th><th class="c">Smt</th><th>Mata Pelajaran</th><th class="c">Nilai</th><th>Status</th></tr></thead><tbody>';
    if (!rows.length) h += '<tr><td colspan="8" class="c">Tidak ada data yang kosong / di bawah KKM. 🎉</td></tr>';
    rows.slice(0, n).forEach(function (e, i) {
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(e.nis) + '</td><td>' + esc(e.nama) + '</td><td>' + esc(e.kelas) + '</td><td class="c">' + e.sem + '</td><td>' + esc(e.mapel) + '</td><td class="c">' + (e.status === 'kosong' ? '' : fmt(e.nilai)) + '</td><td>' + (e.status === 'kosong' ? '<span class="tg k">Kosong</span>' : '<span class="tg l">Di bawah KKM</span>') + '</td></tr>';
    });
  } else if (tab === 'siswa') {
    const by = {}, order = [];
    rows.forEach(function (e) {
      if (!by[e.nis]) { by[e.nis] = { nis: e.nis, nama: e.nama, kelas: e.kelas, kosong: 0, kkm: 0, sems: {} }; order.push(e.nis); }
      const g = by[e.nis]; g[e.status]++; (g.sems[e.sem] = g.sems[e.sem] || []).push(e);
    });
    h = '<table class="t lt"><thead><tr><th>No</th><th>NIS</th><th>Nama</th><th>Kelas</th><th class="c">Kosong</th><th class="c">&lt; KKM</th><th>Rincian per semester</th></tr></thead><tbody>';
    if (!order.length) h += '<tr><td colspan="7" class="c">Tidak ada data yang kosong / di bawah KKM. 🎉</td></tr>';
    order.slice(0, limit ? limit : order.length).forEach(function (k, i) {
      const g = by[k];
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(g.nis) + '</td><td>' + esc(g.nama) + '</td><td>' + esc(g.kelas) + '</td><td class="c">' + g.kosong + '</td><td class="c">' + g.kkm + '</td><td>' +
        Object.keys(g.sems).sort().map(function (s) {
          const it = g.sems[s];
          if (it.length === d.mapelCount[s] && it.every(function (e) { return e.status === 'kosong'; })) return '<div><b>S' + s + '</b>: <span class="tg k">semua mapel kosong (' + it.length + ')</span></div>';
          return '<div><b>S' + s + '</b>: ' + g.sems[s].map(function (e) { return esc(e.mapel) + ' ' + rekapLabel(e); }).join('; ') + '</div>'; }).join('') + '</td></tr>';
    });
  } else {
    const by = {}, order = [];
    rows.forEach(function (e) {
      const k = e.sem + '|' + e.slot;
      if (!by[k]) { by[k] = { sem: e.sem, slot: e.slot, mapel: e.mapel, kosong: 0, kkm: 0 }; order.push(k); }
      by[k][e.status]++;
    });
    order.sort(function (a, b) { return by[a].sem - by[b].sem || by[a].slot - by[b].slot; });
    h = '<table class="t lt"><thead><tr><th>No</th><th class="c">Smt</th><th>Mata Pelajaran</th><th class="c">Siswa dicek</th><th class="c">Nilai kosong</th><th class="c">Di bawah KKM</th></tr></thead><tbody>';
    if (!order.length) h += '<tr><td colspan="6" class="c">Tidak ada data yang kosong / di bawah KKM. 🎉</td></tr>';
    order.forEach(function (k, i) {
      const g = by[k];
      h += '<tr><td class="c">' + (i + 1) + '</td><td class="c">' + g.sem + '</td><td>' + esc(g.mapel) + '</td><td class="c">' + (d.perSem[g.sem] || 0) + '</td><td class="c">' + (g.kosong ? '<span class="tg k">' + g.kosong + '</span>' : '0') + '</td><td class="c">' + (g.kkm ? '<span class="tg l">' + g.kkm + '</span>' : '0') + '</td></tr>';
    });
  }
  return h + '</tbody></table>';
}
VIEWS.rekapan = async function () {
  const b = S.boot, f = S.f.rekapan = S.f.rekapan || { angkatan: b.angkatan[0] || '', jurusan: jurList()[0], semester: 'auto', kelas: '', jenis: 'semua', tab: 'rincian' };
  if (b.angkatan.indexOf(f.angkatan) < 0) f.angkatan = b.angkatan[0] || '';
  const TABS = [['rincian', 'Rincian'], ['siswa', 'Per siswa'], ['mapel', 'Per mata pelajaran']];
  const tabsHtml = function () { return TABS.map(function (t) { return '<button class="tab' + (f.tab === t[0] ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join(''); };
  $('#view').innerHTML = '<h2>Rekapan Nilai Kosong &amp; di Bawah KKM</h2>' + filterBar(
    fsel('ra', 'Angkatan', opt(b.angkatan, f.angkatan)) + fsel('rj', 'Jurusan', opt(jurList(), f.jurusan)) +
    fsel('rs', 'Semester', opt([['auto', 'Semua semester yang sudah berjalan'], ['all', 'Semua semester (1–6)'], [1, 'Semester 1'], [2, 'Semester 2'], [3, 'Semester 3'], [4, 'Semester 4'], [5, 'Semester 5'], [6, 'Semester 6']], f.semester)) +
    fsel('rk', 'Kelas', opt(kelasList('', f.jurusan), f.kelas, 'Semua kelas')) +
    fsel('rt', 'Tampilkan', opt([['semua', 'Kosong & di bawah KKM'], ['kosong', 'Hanya yang kosong'], ['kkm', 'Hanya di bawah KKM']], f.jenis)) +
    '<button class="btn" id="rgo">Tampilkan</button><button class="btn sec" id="rcsv">⬇ CSV</button><button class="btn grn" id="rprint">🖨 Cetak</button>') +
    '<div id="rsum"></div><div class="tabs" id="rtabs">' + tabsHtml() + '</div><div id="rnote"></div><div id="rbox"></div>';
  let d = null, all = false;
  const draw = function () {
    if (!d) return;
    const rows = rekapRows(d, f);
    const nk = rows.filter(function (e) { return e.status === 'kosong'; }).length, nb = rows.length - nk;
    const sis = {}; rows.forEach(function (e) { sis[e.nis] = 1; });
    $('#rsum').innerHTML = '<div class="stat"><div class="s"><span class="muted">Siswa diperiksa</span><b>' + d.siswaCount + '</b></div><div class="s"><span class="muted">Siswa bermasalah</span><b>' + Object.keys(sis).length + '</b></div>' +
      '<div class="s"><span class="muted">Nilai kosong</span><b style="color:#8a5a00">' + nk + '</b></div><div class="s"><span class="muted">Di bawah KKM (&lt; ' + d.kkm + ')</span><b style="color:#b00020">' + nb + '</b></div></div>';
    $('#rnote').innerHTML = d.noMapel.length ? '<div class="note">Semester ' + d.noMapel.join(', ') + ' dilewati karena mata pelajaran belum diatur untuk angkatan ini (menu Mata Pelajaran).</div>' : '';
    const LIM = 300, limited = f.tab === 'rincian' && !all && rows.length > LIM;
    $('#rbox').innerHTML = '<div class="wrap">' + rekapTable(d, f, f.tab, rows, limited ? LIM : 0) + '</div>' +
      (limited ? '<div class="pager"><span class="muted">Menampilkan ' + LIM + ' dari ' + rows.length + ' baris</span><button class="btn sm sec" id="rall">Tampilkan semua</button></div>' : '');
    if ($('#rall')) $('#rall').onclick = function () { all = true; draw(); };
  };
  const load = async function () {
    f.angkatan = $('#ra').value; f.jurusan = $('#rj').value; f.semester = $('#rs').value; f.kelas = $('#rk').value; f.jenis = $('#rt').value;
    if (!f.angkatan) { $('#rbox').innerHTML = '<div class="empty">Belum ada angkatan.</div>'; return; }
    all = false;
    d = await api('rekapan', { angkatan: f.angkatan, jurusan: f.jurusan, semester: /^[1-6]$/.test(f.semester) ? Number(f.semester) : '', semua: f.semester === 'all', kelas: f.kelas });
    draw();
  };
  $('#rtabs').onclick = function (e) { const t = e.target.closest('button[data-t]'); if (!t) return; f.tab = t.dataset.t; $('#rtabs').innerHTML = tabsHtml(); draw(); };
  $('#rj').onchange = function () { $('#rk').innerHTML = opt(kelasList('', this.value), '', 'Semua kelas'); };
  $('#rt').onchange = function () { f.jenis = this.value; draw(); };
  $('#rgo').onclick = function () { load().catch(fail); };
  $('#rcsv').onclick = function () {
    if (!d) return;
    const q = function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
    const lines = [['NIS', 'Nama', 'Kelas', 'Semester', 'Mata Pelajaran', 'Nilai', 'Status'].map(q).join(',')].concat(rekapRows(d, f).map(function (e) {
      return [e.nis, e.nama, e.kelas, e.sem, e.mapel, e.nilai, e.status === 'kosong' ? 'Kosong' : 'Di bawah KKM'].map(q).join(',');
    }));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'rekapan-' + f.jurusan + '-' + f.angkatan.replace('/', '-') + '.csv'; a.click();
  };
  $('#rprint').onclick = function () {
    if (!d) return;
    const rows = rekapRows(d, f), jn = { rincian: 'Rincian', siswa: 'Per Siswa', mapel: 'Per Mata Pelajaran' }[f.tab];
    printHtml('<div class="paper"><div class="rk"><div class="lh"><b>REKAPAN NILAI KOSONG &amp; DI BAWAH KKM (' + jn.toUpperCase() + ')</b>' + esc(S.boot.settings.namaSekolah) + '</div><div style="margin-bottom:6px">Angkatan <b>' + esc(f.angkatan) + '</b> · Jurusan <b>' + esc(f.jurusan) + '</b>' +
      (f.kelas ? ' · Kelas <b>' + esc(f.kelas) + '</b>' : '') + ' · KKM <b>' + d.kkm + '</b> · Dicetak ' + hariIni() + '</div>' + rekapTable(d, f, f.tab, rows, 0) + '</div></div>', 'portrait');
  };
  await load();
};

/* ---------- Kartu Pelajar ---------- */
function kartuHtml(s, fields) {
  const st = S.boot.settings;
  const V = {
    nama: s.nama, nis: s.nis, nisn: s.nisn, jk: s.jk === 'L' ? 'Laki-laki' : s.jk === 'P' ? 'Perempuan' : '',
    ttl: [s.tempatLahir, tglIndo(s.tglLahir)].filter(Boolean).join(', '), agama: s.agama, alamat: s.alamat, ortu: s.ortu, hp: s.hp, email: s.email,
    golDarah: s.golDarah, angkatan: s.angkatan, jurusan: s.jurusan, kelas: kelasTerakhir(s), status: s.status
  };
  const L = {}; S.boot.fields.forEach(function (x) { L[x.key] = x.label; });
  const short = { ttl: 'TTL', jk: 'JK', golDarah: 'Gol. Darah', ortu: 'Orang Tua', jurusan: 'Jurusan', alamat: 'Alamat' };
  const rows = fields.filter(function (k) { return k !== 'nama' && L[k]; }).map(function (k) {
    return '<div class="r"><i>' + esc(short[k] || L[k]) + '</i><span>: ' + esc(V[k] || '-') + '</span></div>';
  }).join('');
  return '<div class="idc"><div class="hd">' + (st.logoUrl ? '<img src="' + esc(st.logoUrl) + '" alt="">' : '') + '<div class="t"><b>' + esc(st.namaSekolah) + '</b><span>KARTU PELAJAR</span></div></div>' +
    '<div class="bd"><div class="ph"><img data-nisn="' + esc(s.nisn) + '" alt="" style="display:none"><span class="nophoto">Foto<br>' + esc(s.nisn || 'NISN?') + '</span></div><div class="fl">' +
    (fields.indexOf('nama') >= 0 ? '<div class="nm">' + esc(s.nama) + '</div>' : '') + rows + '</div></div>' +
    '<div class="ft">' + (st.masaBerlaku ? 'Berlaku s.d. ' + esc(st.masaBerlaku) : 'TA ' + esc(st.tahunAjaran)) + '</div></div>';
}
function resizeImg(file) {
  return new Promise(function (res, rej) {
    const r = new FileReader();
    r.onload = function () {
      const im = new Image();
      im.onload = function () {
        const w = 300, h = 400, c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
        const sc = Math.max(w / im.width, h / im.height), dw = im.width * sc, dh = im.height * sc;
        x.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh); res(c.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = function () { rej(new Error('Gambar tidak dapat dibaca: ' + file.name)); };
      im.src = r.result;
    };
    r.onerror = function () { rej(new Error('Gagal membaca file.')); };
    r.readAsDataURL(file);
  });
}
async function loadFotos(root) {
  const imgs = Array.prototype.slice.call(root.querySelectorAll('img[data-nisn]')).filter(function (i) { return i.dataset.nisn; });
  const need = [];
  imgs.forEach(function (i) {
    const n = i.dataset.nisn;
    if (S.foto[n]) apply(i, S.foto[n]); else if (need.indexOf(n) < 0) need.push(n);
  });
  function apply(img, data) { if (!data) return; img.src = data; img.style.display = 'block'; const sp = img.parentNode.querySelector('.nophoto'); if (sp) sp.style.display = 'none'; }
  for (let i = 0; i < need.length; i += 8) {
    const chunk = need.slice(i, i + 8);
    let r; try { r = await api('fotoBatch', { nisns: chunk }, true); } catch (e) { return; }
    chunk.forEach(function (n) { S.foto[n] = r[n] || ''; });
    imgs.forEach(function (im) { if (chunk.indexOf(im.dataset.nisn) >= 0) apply(im, S.foto[im.dataset.nisn]); });
  }
}
VIEWS.kartu = async function () {
  const b = S.boot, f = S.f.kartu = S.f.kartu || { angkatan: b.angkatan[0] || '', jurusan: '', kelas: '', q: '' };
  const fields = b.settings.kartuFields;
  $('#view').innerHTML = '<h2>Kartu Pelajar</h2>' + filterBar(
    fsel('ka', 'Angkatan', opt(b.angkatan, f.angkatan, 'Semua')) + fsel('kj', 'Jurusan', opt(jurList(), f.jurusan, 'Semua')) +
    fsel('kk', 'Kelas', opt(kelasList('', f.jurusan), f.kelas, 'Semua')) + '<div><label>NIS / NISN / Nama</label><input type="text" id="kq" value="' + esc(f.q) + '"></div>' +
    '<button class="btn" id="kgo">Tampilkan</button><button class="btn grn" id="kprint">🖨 Cetak</button>') +
    '<div class="card"><b>Biodata yang ditampilkan pada kartu</b> <span class="muted">(centang lalu simpan)</span><div class="chk" id="kfields" style="margin:10px 0">' +
    b.fields.map(function (x) { return '<label><input type="checkbox" value="' + x.key + '"' + (fields.indexOf(x.key) >= 0 ? ' checked' : '') + '>' + esc(x.label) + '</label>'; }).join('') +
    '</div><div class="bar"><div><label>Masa berlaku (teks, mis. Juni 2029)</label><input type="text" id="kmb" value="' + esc(b.settings.masaBerlaku) + '"></div><button class="btn sm" id="ksave">Simpan pengaturan kartu</button>' +
    '<div><label>Unggah massal foto (nama file = NISN, mis. 0051234567.jpg)</label><input type="file" id="kbulk" accept="image/jpeg,image/png" multiple></div></div></div><div id="kbox"></div>';
  let list = [];
  const draw = function () {
    const cf = b.settings.kartuFields;
    $('#kbox').innerHTML = '<div class="muted" style="margin-bottom:6px">' + list.length + ' kartu</div><div class="cgrid">' + list.map(function (s) {
      return '<div class="cardwrap">' + kartuHtml(s, cf) + '<label class="btn sm sec up" title="Unggah foto (nama file di Drive: ' + esc(s.nisn) + '.jpg)">📷<input type="file" accept="image/jpeg,image/png" class="hide" data-nisn="' + esc(s.nisn) + '"></label></div>';
    }).join('') + '</div>';
    loadFotos($('#kbox')).catch(function () {});
  };
  const load = async function () {
    f.angkatan = $('#ka').value; f.jurusan = $('#kj').value; f.kelas = $('#kk').value; f.q = $('#kq').value;
    list = await api('listSiswa', { angkatan: f.angkatan, jurusan: f.jurusan, kelas: f.kelas, q: f.q });
    if (list.length > 120) { toast('Menampilkan 120 kartu pertama — persempit filter untuk melihat sisanya.'); list = list.slice(0, 120); }
    draw();
  };
  $('#kj').onchange = function () { $('#kk').innerHTML = opt(kelasList('', this.value), '', 'Semua'); };
  $('#kgo').onclick = function () { load().catch(fail); };
  $('#kq').addEventListener('keydown', function (e) { if (e.key === 'Enter') load().catch(fail); });
  $('#kprint').onclick = function () {
    if (!list.length) return;
    const cf = b.settings.kartuFields;
    printHtml('<div class="cgrid">' + list.map(function (s) { return kartuHtml(s, cf); }).join('') + '</div>', 'portrait');
    loadFotos($('#printArea')).catch(function () {});
  };
  $('#ksave').onclick = function () {
    const sel = Array.prototype.map.call(document.querySelectorAll('#kfields input:checked'), function (x) { return x.value; });
    api('saveSettings', { kartuFields: sel, masaBerlaku: $('#kmb').value }).then(function (s) { b.settings = s; toast('Pengaturan kartu tersimpan.', 'ok'); draw(); }).catch(fail);
  };
  $('#kbox').addEventListener('change', async function (e) {
    const inp = e.target; if (!inp.dataset.nisn || !inp.files[0]) return;
    if (!inp.dataset.nisn.trim()) { toast('NISN siswa belum diisi.', 'err'); return; }
    try {
      const data = await resizeImg(inp.files[0]);
      await api('uploadFoto', { nisn: inp.dataset.nisn, dataUrl: data });
      S.foto[inp.dataset.nisn] = data; toast('Foto tersimpan.', 'ok'); draw();
    } catch (er) { fail(er); }
  });
  $('#kbulk').onchange = async function () {
    const files = Array.prototype.slice.call(this.files); let ok = 0;
    for (let i = 0; i < files.length; i++) {
      const nisn = files[i].name.replace(/\.[^.]+$/, '').trim();
      try { const data = await resizeImg(files[i]); await api('uploadFoto', { nisn: nisn, dataUrl: data }, true); S.foto[nisn] = data; ok++; toast('Mengunggah ' + ok + '/' + files.length + '…'); }
      catch (er) { toast(files[i].name + ': ' + er.message, 'err'); }
    }
    toast(ok + ' foto terunggah.', 'ok'); draw();
  };
  await load();
};

/* ---------- Data Kelas & Wali ---------- */
VIEWS.kelas = async function () {
  const r = await api('listWali');
  const f = S.f.kelas = S.f.kelas || { ta: r.taNow, extra: '' };
  if (!f.ta) f.ta = r.taNow;
  const tas = r.tas.slice();
  if (f.extra && tas.indexOf(f.extra) < 0) tas.unshift(f.extra);
  if (tas.indexOf(f.ta) < 0) f.ta = r.taNow;
  const wm = {}; r.rows.filter(function (w) { return w.ta === f.ta; }).forEach(function (w) { wm[w.kelas] = w; });
  let h = '<h2>Data Kelas &amp; Wali Kelas</h2><div class="card"><h3 style="margin-top:0">Kode jurusan</h3><div class="wrap"><table class="t"><thead><tr><th>Kode</th><th>Singkatan</th><th>Kepanjangan</th></tr></thead><tbody>' +
    S.boot.jurusan.map(function (j) { return '<tr><td>' + esc(j.kode) + '</td><td>' + esc(j.sing) + '</td><td>' + esc(j.nama) + '</td></tr>'; }).join('') + '</tbody></table></div></div>' +
    '<div class="card"><h3 style="margin-top:0">Wali kelas per tahun ajaran</h3><div class="note info">Wali kelas berganti setiap tahun ajaran. Legger dan lembar penilaian memakai wali kelas pada <b>tahun ajaran semester yang dicetak</b>. Data tersimpan di sheet "Data Wali Kelas" (kolom Tahun Ajaran).</div>' +
    '<div class="bar"><div><label>Tahun ajaran</label><select id="wta">' + opt(tas, f.ta) + '</select></div>' +
    (S.edit ? '<div><label>Tambah tahun ajaran baru</label><input type="text" id="wnew" placeholder="2027/2028" style="width:130px"></div><button class="btn sm sec" id="wadd">Tambah</button>' : '') + '</div>' +
    '<div class="wrap" style="max-height:62vh"><table class="t"><thead><tr><th>Kelas</th><th>Jurusan</th><th>Tahun Ajaran</th><th>Nama Wali Kelas</th><th>NIP</th></tr></thead><tbody>';
  S.boot.kelas.forEach(function (k) {
    const w = wm[k.kelas] || { nama: '', nip: '' };
    h += '<tr><td><b>' + esc(k.kelas) + '</b></td><td>' + esc(k.sing) + '</td><td>' + esc(f.ta) + '</td><td>' + (S.edit ? '<input type="text" data-k="' + esc(k.kelas) + '" data-f="nama" value="' + esc(w.nama) + '">' : esc(w.nama)) +
      '</td><td>' + (S.edit ? '<input type="text" data-k="' + esc(k.kelas) + '" data-f="nip" value="' + esc(w.nip) + '">' : esc(w.nip)) + '</td></tr>';
  });
  h += '</tbody></table></div>' + (S.edit ? '<div class="pager"><button class="btn grn" id="wsave">Simpan wali kelas TA ' + esc(f.ta) + '</button></div>' : '') + '</div>';
  $('#view').innerHTML = h;
  $('#wta').onchange = function () { f.ta = this.value; VIEWS.kelas().catch(fail); };
  if (S.edit) {
    $('#wadd').onclick = function () {
      const t = $('#wnew').value.trim(), m = /^(\d{4})\/(\d{4})$/.exec(t);
      if (!m || Number(m[2]) !== Number(m[1]) + 1) { toast('Format tahun ajaran harus seperti 2027/2028.', 'err'); return; }
      f.extra = t; f.ta = t; VIEWS.kelas().catch(fail);
    };
    $('#wsave').onclick = function () {
      const m = {};
      document.querySelectorAll('#view input[data-k]').forEach(function (i) { (m[i.dataset.k] = m[i.dataset.k] || { kelas: i.dataset.k })[i.dataset.f] = i.value; });
      api('saveWali', { ta: f.ta, items: Object.keys(m).map(function (k) { return m[k]; }) }).then(function () { toast('Wali kelas TA ' + f.ta + ' tersimpan.', 'ok'); return VIEWS.kelas(); }).catch(fail);
    };
  }
};

/* ---------- Mata Pelajaran ---------- */
VIEWS.mapel = async function () {
  const b = S.boot, f = S.f.mapel = S.f.mapel || { angkatan: b.angkatan[0] || '', jurusan: jurList()[0], semester: 1 };
  if (b.angkatan.indexOf(f.angkatan) < 0) f.angkatan = b.angkatan[0] || '';
  $('#view').innerHTML = '<h2>Pengaturan Mata Pelajaran</h2><div class="note info">Mata pelajaran diatur berbeda untuk setiap <b>angkatan</b>, <b>jurusan</b>, dan <b>semester</b>. Slot M1, M2, … sesuai urutan kolom pada sheet "Nilai jurusan". <b>Kelompok mapel</b> menentukan warna di legger: Normatif hitam, Kejuruan biru, Mata Pelajaran Pilihan hijau, Muatan Lokal merah. Mengosongkan sebuah slot akan <b>menghapus nilai</b> pada slot itu untuk angkatan &amp; jurusan ini.</div>' +
    filterBar(fsel('ma', 'Angkatan', opt(b.angkatan, f.angkatan)) + fsel('mj', 'Jurusan', opt(jurList(), f.jurusan)) +
      fsel('ms', 'Semester', [1, 2, 3, 4, 5, 6].map(function (k) { return '<option value="' + k + '"' + (k === Number(f.semester) ? ' selected' : '') + '>Semester ' + k + '</option>'; }).join('')) +
      '<button class="btn" id="mgo">Tampilkan</button>', '<button class="btn sec" id="madd">+ Angkatan baru</button>') + '<div id="mbox"></div>';
  const load = async function () {
    f.angkatan = $('#ma').value; f.jurusan = $('#mj').value; f.semester = Number($('#ms').value);
    if (!f.angkatan) { $('#mbox').innerHTML = '<div class="empty">Tambahkan angkatan terlebih dahulu.</div>'; return; }
    const r = await api('listMapel', f);
    $('#mbox').innerHTML = '<div class="card"><div class="fg">' + r.slots.map(function (n, i) {
      return '<div class="full" style="display:grid;grid-template-columns:1fr 150px;gap:8px"><div><label>M' + (i + 1) + '</label><input type="text" class="mpi" value="' + esc(n.nama) + '" placeholder="(kosong / tidak dipakai)"></div>' +
        '<div><label>Kelompok mapel</label><select class="mpk">' + opt(KEL, n.kel || 'Kejuruan') + '</select></div></div>';
    }).join('') + '</div><div class="pager"><button class="btn grn" id="msave">Simpan mata pelajaran</button></div></div>';
    $('#msave').onclick = function () {
      const ks = document.querySelectorAll('.mpk');
      const items = Array.prototype.map.call(document.querySelectorAll('.mpi'), function (x, i) { return { nama: x.value, kel: ks[i].value }; });
      const hapus = r.slots.filter(function (n, i) { return n.nama && !items[i].nama.trim(); }).length;
      if (hapus && !confirm(hapus + ' slot dikosongkan — nilai pada slot tersebut akan dihapus. Lanjutkan?')) return;
      api('saveMapel', { angkatan: f.angkatan, jurusan: f.jurusan, semester: f.semester, items: items }).then(function (x) { toast('Tersimpan: ' + x.slotTerisi + ' mapel.', 'ok'); return load(); }).catch(fail);
    };
  };
  $('#mgo').onclick = function () { load().catch(fail); };
  $('#madd').onclick = function () {
    modal('Tambah angkatan baru', '<div class="fg"><div><label>Angkatan (tahun masuk)</label><input type="text" id="aa" placeholder="2027/2028"></div><div><label>Salin mata pelajaran dari</label><select id="af">' + opt(b.angkatan, '', 'Gunakan daftar bawaan') + '</select></div></div>',
      '<button class="btn sec" onclick="closeModal()">Batal</button><button class="btn" id="ago">Tambah</button>');
    $('#ago').onclick = function () {
      api('addAngkatan', { angkatan: $('#aa').value, from: $('#af').value }).then(function (r) { closeModal(); toast('Angkatan ' + r.angkatan + ' ditambahkan.', 'ok'); f.angkatan = r.angkatan; return refreshBoot().then(function () { return VIEWS.mapel(); }); }).catch(fail);
    };
  };
  await load();
};

/* ---------- Pengaturan ---------- */
VIEWS.pengaturan = async function () {
  const b = S.boot, s = b.settings;
  const F = function (id, label, v, type) { return '<div><label>' + label + '</label><input type="' + (type || 'text') + '" id="' + id + '" value="' + esc(v) + '"></div>'; };
  $('#view').innerHTML = '<h2>Pengaturan</h2><div class="card"><h3 style="margin-top:0">Identitas sekolah &amp; penilaian</h3><div class="fg">' +
    F('s_nama', 'Nama sekolah', s.namaSekolah) + F('s_kota', 'Kota (untuk tanda tangan)', s.kota) + '<div class="full"><label>Alamat sekolah</label><input type="text" id="s_alamat" value="' + esc(s.alamatSekolah) + '"></div>' +
    F('s_kepala', 'Nama kepala sekolah', s.kepalaSekolah) + F('s_nip', 'NIP kepala sekolah', s.nipKepala) +
    F('s_ta', 'Tahun ajaran berjalan (mis. 2026/2027)', s.tahunAjaran) + F('s_kkm', 'KKM (nilai di bawahnya diblok merah)', s.kkm, 'number') +
    '<div class="full"><label>URL logo (alamat gambar langsung, opsional)</label><input type="text" id="s_logo" value="' + esc(s.logoUrl) + '"></div>' +
    '<div class="full"><label>Gambar KOP untuk Transkrip (nama file di situs, mis. kop.png, atau URL gambar; kosongkan untuk KOP teks)</label><input type="text" id="s_kop" value="' + esc(s.kopUrl) + '"></div>' +
    '<div class="full"><label>ID folder Google Drive untuk foto siswa (dibuat otomatis saat unggah foto pertama; file diberi nama NISN)</label><input type="text" id="s_foto" value="' + esc(s.fotoFolderId) + '"></div></div></div>' +
    '<div class="card"><h3 style="margin-top:0">Biodata pada Lembar Penilaian (Nilai Siswa)</h3><div class="chk" id="nfields">' +
    b.fields.map(function (x) { return '<label><input type="checkbox" value="' + x.key + '"' + (s.nilaiFields.indexOf(x.key) >= 0 ? ' checked' : '') + '>' + esc(x.label) + '</label>'; }).join('') +
    '</div><p class="muted">Pengaturan biodata Kartu Pelajar ada di menu Kartu Pelajar. Catatan: biodata yang dicentang di sini ikut tampil pada pencarian NIS oleh pengunjung.</p></div>' +
    '<div class="pager" style="justify-content:flex-start"><button class="btn grn" id="s_save">Simpan pengaturan</button>' + (s.ssUrl ? '<a class="btn sec" href="' + esc(s.ssUrl) + '" target="_blank" style="text-decoration:none">Buka spreadsheet</a>' : '') + '</div>' +
    '';
  $('#s_save').onclick = function () {
    api('saveSettings', {
      namaSekolah: $('#s_nama').value, kota: $('#s_kota').value, alamatSekolah: $('#s_alamat').value, kepalaSekolah: $('#s_kepala').value, nipKepala: $('#s_nip').value,
      tahunAjaran: $('#s_ta').value, kkm: $('#s_kkm').value, logoUrl: $('#s_logo').value, kopUrl: $('#s_kop').value, fotoFolderId: $('#s_foto').value,
      nilaiFields: Array.prototype.map.call(document.querySelectorAll('#nfields input:checked'), function (x) { return x.value; })
    }).then(function (r) { S.boot.settings = r; renderShell(); markMenu(); toast('Pengaturan tersimpan.', 'ok'); }).catch(fail);
  };
};

/* ---------- Akun & Hak Akses (admin) ---------- */
VIEWS.akun = async function () {
  const r = await api('listAkun');
  S.f.akun = r;
  const ic = {}; MENU.forEach(function (m) { ic[m.id] = m.ic; });
  const perm = function (sel, dis, name) {
    return '<div class="perm">' + r.menus.map(function (m) {
      return '<label><input type="checkbox" name="' + name + '" value="' + m.id + '"' + (sel.indexOf(m.id) >= 0 ? ' checked' : '') + (dis ? ' disabled' : '') + '><i class="bi bi-' + (ic[m.id] || 'circle') + '"></i>' + esc(m.t) + '</label>';
    }).join('') + '</div>';
  };
  let h = '<h2>Akun &amp; Hak Akses</h2><div class="note info"><i class="bi bi-info-circle"></i> Akun juga dapat diubah langsung di sheet <b>Akun</b> pada spreadsheet' +
    (S.boot.settings.ssUrl ? ' (<a href="' + esc(S.boot.settings.ssUrl) + '" target="_blank" rel="noopener">buka</a>)' : '') + '. Admin otomatis memiliki semua menu.</div>' +
    '<div class="card"><div class="bar"><div class="sech grow" style="margin:0"><i class="bi bi-people-fill"></i> Daftar akun (' + r.akun.length + ')</div><button class="btn gold" id="akadd"><i class="bi bi-person-plus"></i> Tambah akun</button></div>' +
    '<div class="wrap"><table class="t"><thead><tr><th>Username</th><th>Nama</th><th>Peran</th><th>Menu</th><th class="c">Ubah data</th><th>Status</th><th class="c">Aksi</th></tr></thead><tbody>';
  r.akun.forEach(function (a) {
    h += '<tr><td><b>' + esc(a.username) + '</b></td><td>' + esc(a.nama) + '</td><td><span class="role ' + a.role + '">' + a.role + '</span></td><td>' +
      (a.role === 'admin' ? 'Semua menu' : a.menus.length + ' dari ' + r.menus.length + ' menu') + '</td><td class="c">' + (a.role === 'guru' ? (a.canEdit ? '<i class="bi bi-check-circle-fill" style="color:var(--ok)"></i>' : '<i class="bi bi-dash-circle muted"></i>') : '<span class="muted">-</span>') +
      '</td><td><span class="dot' + (a.aktif ? '' : ' off') + '"></span>' + (a.aktif ? 'Aktif' : 'Nonaktif') + '</td><td class="c" style="white-space:nowrap"><button class="btn sm sec" data-e="' + esc(a.username) + '"><i class="bi bi-pencil"></i> Edit</button> ' +
      '<button class="btn sm red" data-d="' + esc(a.username) + '"><i class="bi bi-trash"></i></button></td></tr>';
  });
  h += '</tbody></table></div></div>' +
    '<div class="card"><div class="sech" style="margin-top:0"><i class="bi bi-eye-fill"></i> Akses pengunjung (tanpa login)</div><p class="muted" style="margin-top:0">Pengunjung hanya dapat melihat data dan tidak dapat mengubah apa pun.</p>' +
    '<label class="sw" style="margin-bottom:14px"><input type="checkbox" id="tmAktif"' + (r.tamu.aktif ? ' checked' : '') + '> Izinkan tombol &quot;Masuk sebagai Pengunjung&quot;</label>' +
    perm(r.tamu.menus, false, 'tm').replace(/<label><input type="checkbox" name="tm" value="(pengaturan|akun)"[^>]*>.*?<\/label>/g, '') +
    '<div class="pager" style="justify-content:flex-start"><button class="btn grn" id="tmSave"><i class="bi bi-check2"></i> Simpan akses pengunjung</button></div></div>';
  $('#view').innerHTML = h;

  const form = function (a) {
    const isNew = !a;
    a = a || { username: '', nama: '', role: 'guru', menus: ['beranda'], canEdit: false, aktif: true };
    modal(isNew ? 'Tambah akun' : 'Edit akun: ' + a.username,
      '<div class="fg"><div><label>Username</label><input type="text" id="au" value="' + esc(a.username) + '"' + (isNew ? '' : ' disabled') + ' autocapitalize="off" placeholder="mis. bu.sari"></div>' +
      '<div><label>Nama lengkap</label><input type="text" id="an" value="' + esc(a.nama) + '"></div>' +
      '<div><label>Password' + (isNew ? '' : ' (kosongkan bila tidak diubah)') + '</label><input type="text" id="ap" autocomplete="off" placeholder="min. 6 karakter"></div>' +
      '<div><label>Peran</label><select id="ar">' + opt([['admin', 'Admin'], ['guru', 'Guru'], ['pengunjung', 'Pengunjung (login, hanya lihat)']], a.role) + '</select></div>' +
      '<div class="full" style="display:flex;gap:22px;flex-wrap:wrap"><label class="sw" id="awrap"><input type="checkbox" id="ae"' + (a.canEdit ? ' checked' : '') + '> Boleh mengubah data</label>' +
      '<label class="sw"><input type="checkbox" id="aa"' + (a.aktif ? ' checked' : '') + '> Akun aktif</label></div>' +
      '<div class="full"><div class="bar" style="margin-bottom:8px"><label style="margin:0">Menu yang boleh diakses</label><span class="grow"></span><button class="btn sm sec" type="button" id="aall">Pilih semua</button><button class="btn sm sec" type="button" id="anone">Kosongkan</button></div>' +
      '<div id="apm">' + perm(a.menus, false, 'pm') + '</div></div></div>',
      '<button class="btn sec" onclick="closeModal()">Batal</button><button class="btn" id="asave"><i class="bi bi-check2"></i> Simpan</button>', true);
    const sync = function () {
      const role = $('#ar').value;
      document.querySelectorAll('#apm input').forEach(function (i) { i.disabled = role === 'admin'; if (role === 'admin') i.checked = true; });
      $('#awrap').style.display = role === 'guru' ? '' : 'none';
      $('#aall').disabled = $('#anone').disabled = role === 'admin';
    };
    $('#ar').onchange = sync; sync();
    $('#aall').onclick = function () { document.querySelectorAll('#apm input').forEach(function (i) { i.checked = true; }); };
    $('#anone').onclick = function () { document.querySelectorAll('#apm input').forEach(function (i) { i.checked = false; }); };
    $('#asave').onclick = function () {
      const menus = Array.prototype.map.call(document.querySelectorAll('#apm input:checked'), function (i) { return i.value; });
      api('saveAkun', { isNew: isNew, username: $('#au').value, nama: $('#an').value, password: $('#ap').value, role: $('#ar').value, menus: menus, canEdit: $('#ae').checked, aktif: $('#aa').checked })
        .then(function () { closeModal(); toast('Akun tersimpan.', 'ok'); return VIEWS.akun(); }).catch(fail);
    };
  };
  $('#akadd').onclick = function () { form(null); };
  $('#view').querySelector('tbody').onclick = function (e) {
    const be = e.target.closest('button[data-e]'), bd = e.target.closest('button[data-d]');
    if (be) form(r.akun.filter(function (x) { return x.username === be.dataset.e; })[0]);
    if (bd && confirm('Hapus akun "' + bd.dataset.d + '"? Tindakan ini tidak dapat dibatalkan.')) {
      api('deleteAkun', { username: bd.dataset.d }).then(function () { toast('Akun dihapus.', 'ok'); return VIEWS.akun(); }).catch(fail);
    }
  };
  $('#tmSave').onclick = function () {
    const menus = Array.prototype.map.call(document.querySelectorAll('input[name=tm]:checked'), function (i) { return i.value; });
    api('saveGuest', { aktif: $('#tmAktif').checked, menus: menus }).then(function () { toast('Akses pengunjung tersimpan.', 'ok'); }).catch(fail);
  };
};

/* ---------- start ---------- */
(async function init() {
  setTheme(document.documentElement.dataset.theme || 'light');
  $('#lgForm').addEventListener('submit', doLogin);
  $('#lgGuest').onclick = doGuest;
  $('#lgEye').onclick = function () {
    const p = $('#lgPass'), show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    this.querySelector('i').className = 'bi bi-eye' + (show ? '-slash' : '');
  };
  $('#loginPage').classList.remove('hide');
  if (!(window.APP_CONFIG || {}).API_URL) {
    lgError('Konfigurasi belum lengkap: isi API_URL pada file config.js (lihat README).');
    $('#lgBtn').disabled = true; $('#lgGuest').disabled = true;
    return;
  }
  try {
    await enterWith();
  } catch (e) {
    clearSession(); lgError(e.message);
  }
})();
