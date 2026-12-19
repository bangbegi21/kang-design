/* Kang Design — tampilan, galeri, render teks & video di perangkat. */
{
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = AI.S;

  /* ---------- Toast ---------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ---------- Profil brand ---------- */
  const BRAND_FIELDS = ['name', 'product', 'target', 'style', 'colors', 'tone'];
  function brand() {
    try { return JSON.parse(localStorage.getItem('kd_brand') || '{}'); } catch (e) { return {}; }
  }
  function bindBrand() {
    const b = brand();
    BRAND_FIELDS.forEach((k) => {
      const el = $('#b_' + k);
      if (b[k]) el.value = b[k];
      el.addEventListener('input', () => {
        const cur = brand(); cur[k] = el.value.trim();
        try { localStorage.setItem('kd_brand', JSON.stringify(cur)); } catch (e) {}
      });
    });
  }

  /* ---------- Navigasi ---------- */
  const VIEWS = ['home', 'run', 'products', 'chat', 'results', 'settings', 'reports'];
  function go(name) {
    if (!VIEWS.includes(name)) name = 'home';
    VIEWS.forEach((v) => { $('#v-' + v).hidden = v !== name; });
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === name || ((name === 'run' || name === 'reports') && b.dataset.go === 'home')));
    if (name === 'results') renderGallery();
    if (name === 'products') renderProducts();
    if (name === 'chat') renderChat();
    if (name === 'home') { updateSetupNote(); loadReports(); }
    if (name === 'reports') { renderReports(); loadReports(true); }
    window.scrollTo(0, 0);
    if (name !== 'run' && location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  }
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go); }
  });
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));

  /* ---------- Laporan rutin ---------- */
  // Claude menulis laporan ke file laporan.json di cabang "laporan" repo ini. App membacanya dari GitHub,
  // menyimpan salinan terakhir untuk dibuka offline, dan menandai laporan yang belum dibaca.
  const REP_URL = 'https://raw.githubusercontent.com/bangbegi21/kang-design/laporan/laporan.json';
  let repLoadedAt = 0;
  function repCache() { try { return JSON.parse(localStorage.getItem('kd_reports') || '{}'); } catch (e) { return {}; } }
  function repList() { return (repCache().reports || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))); }
  function repInline(t) {
    return esc(t)
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (m, a, u) => `<a href="${u}" target="_blank" rel="noopener">${a}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
  function repMd(md) {
    const out = []; let list = false;
    String(md || '').split('\n').forEach((ln) => {
      const t = ln.trim();
      const li = t.match(/^(?:[•\-*]|\d+\.)\s+(.*)$/);
      if (li) { if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + repInline(li[1]) + '</li>'); return; }
      if (list) { out.push('</ul>'); list = false; }
      if (t) out.push('<p>' + repInline(t.replace(/^#+\s*/, '')) + '</p>');
    });
    if (list) out.push('</ul>');
    return out.join('');
  }
  const repFmtDate = (d) => { try { return new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } };
  function renderRepCard() {
    const list = repList(); const top = list[0];
    $('#repCard').hidden = !top;
    if (!top) return;
    $('#repCardT').textContent = top.title || 'Laporan';
    $('#repCardS').textContent = repFmtDate(top.date) + ' · ' + String(top.body || '').replace(/[*#\[\]]|\(https?:[^)]*\)/g, '').replace(/\s+/g, ' ').slice(0, 160);
    $('#repNew').hidden = (localStorage.getItem('kd_rep_seen') || '') >= (top.id || top.date);
  }
  function renderReports() {
    const list = repList();
    $('#repList').innerHTML = list.length ? list.map((r, i) =>
      `<details class="rep"${i === 0 ? ' open' : ''}><summary><b>${esc(r.title || 'Laporan')}</b><small>${esc(repFmtDate(r.date))}</small></summary><div class="rep-body">${repMd(r.body)}</div></details>`).join('')
      : '<p class="muted">Belum ada laporan. Laporan pertama muncul setelah laporan pagi berikutnya.</p>';
    if (list[0]) { try { localStorage.setItem('kd_rep_seen', list[0].id || list[0].date); } catch (e) {} renderRepCard(); }
  }
  async function loadReports(force) {
    renderRepCard();
    if (!force && Date.now() - repLoadedAt < 5 * 60 * 1000) return;
    repLoadedAt = Date.now();
    const msg = $('#repMsg');
    try {
      const r = await fetch(REP_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j.reports)) throw new Error('format');
      try { localStorage.setItem('kd_reports', JSON.stringify({ reports: j.reports.slice(-60), fetched: Date.now() })); } catch (e) {}
      msg.textContent = '';
    } catch (e) {
      const f = repCache().fetched;
      msg.textContent = 'Belum bisa mengambil laporan terbaru' + (f ? ', menampilkan salinan terakhir.' : '.');
    }
    renderRepCard();
    if (!$('#v-reports').hidden) renderReports();
  }
  document.addEventListener('click', (e) => { if (e.target.closest('#repRefresh')) loadReports(true); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadReports(); });

  /* ---------- Ilustrasi kartu workflow ---------- */
  const sandal = (x, y, r, sole, strap) =>
    `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-22" y="-56" width="44" height="112" rx="22" fill="#181614"/><rect x="-17" y="-51" width="34" height="102" rx="17" fill="${sole}"/>` +
    `<path d="M0 -30 L-15 6 M0 -30 L15 6" stroke="${strap}" stroke-width="8" stroke-linecap="round"/><circle cx="0" cy="-30" r="5" fill="#181614"/></g>`;
  const ART = {
    studio: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><path d="M0 92 Q150 70 300 92 V130 H0z" fill="#fff8e1"/><ellipse cx="150" cy="104" rx="60" ry="8" fill="#0002"/>${sandal(132, 62, -14, '#fff', '#e84828')}${sandal(170, 64, 10, '#fff', '#e84828')}<rect x="236" y="18" width="40" height="28" rx="6" fill="#181614"/><circle cx="256" cy="32" r="8" fill="#ffc72c" stroke="#fff" stroke-width="3"/></svg>`,
    ref: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="22" y="20" width="92" height="92" rx="10" fill="#7fd1d8" stroke="#181614" stroke-width="3"/><path d="M22 84 Q68 66 114 84 V102 a10 10 0 0 1-10 10 H32 a10 10 0 0 1-10-10z" fill="#f2d49b"/><circle cx="92" cy="40" r="10" fill="#fff4"/><path d="M128 66 h34 m-10 -10 l10 10 l-10 10" stroke="#181614" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="176" y="20" width="102" height="92" rx="10" fill="#7fd1d8" stroke="#181614" stroke-width="3"/><path d="M176 84 Q227 66 278 84 V102 a10 10 0 0 1-10 10 H186 a10 10 0 0 1-10-10z" fill="#f2d49b"/>${sandal(227, 66, 18, '#fff', '#e84828')}</svg>`,
    carousel: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="14" y="22" width="78" height="96" rx="10" fill="#fff8e1" stroke="#181614" stroke-width="3"/><rect x="111" y="14" width="78" height="104" rx="10" fill="#181614"/><rect x="208" y="22" width="78" height="96" rx="10" fill="#fff8e1" stroke="#181614" stroke-width="3"/><rect x="122" y="26" width="56" height="8" rx="4" fill="#ffc72c"/><rect x="122" y="40" width="40" height="6" rx="3" fill="#fff8"/>${sandal(150, 84, 20, '#fff', '#e84828')}<rect x="24" y="34" width="44" height="7" rx="3" fill="#181614"/><rect x="218" y="34" width="50" height="7" rx="3" fill="#181614"/>${sandal(52, 86, -12, '#fff', '#181614')}${sandal(248, 86, 14, '#e84828', '#181614')}</svg>`,
    master: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#181614"/>${[0, 180, 90, -90, 30, 0].map((r, i) => `<rect x="${12 + i * 47}" y="18" width="40" height="64" rx="8" fill="#fff"/><g transform="translate(${32 + i * 47} 50) scale(.42)">${sandal(0, 0, r, i === 5 ? '#e84828' : '#fff', '#e84828')}</g>`).join('')}<rect x="96" y="94" width="108" height="26" rx="13" fill="#ffc72c"/><text x="150" y="112" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-weight="800" font-size="14" fill="#181614">✓ FIX</text></svg>`,
    paste: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="150" y="16" width="128" height="100" rx="10" fill="#7fd1d8" stroke="#181614" stroke-width="3"/><path d="M150 86 Q214 70 278 86 V106 a10 10 0 0 1-10 10 H160 a10 10 0 0 1-10-10z" fill="#c99a5b"/><ellipse cx="214" cy="96" rx="34" ry="6" fill="#0003"/><rect x="40" y="18" width="70" height="96" rx="10" fill="none" stroke="#181614" stroke-width="3" stroke-dasharray="7 6"/>${sandal(75, 66, -10, '#fff', '#e84828')}<path d="M118 66 h22 m-8 -8 l8 8 l-8 8" stroke="#181614" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${sandal(214, 62, 12, '#fff', '#e84828')}</svg>`,
    video: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="98" y="8" width="104" height="114" rx="14" fill="#181614"/><rect x="106" y="16" width="88" height="98" rx="8" fill="#e84828"/>${sandal(150, 62, -22, '#fff', '#181614')}<circle cx="150" cy="98" r="0" /><path d="M40 50 l18 14 -18 14z" fill="#181614"/><rect x="226" y="40" width="50" height="8" rx="4" fill="#181614"/><rect x="226" y="56" width="36" height="8" rx="4" fill="#181614"/><rect x="226" y="72" width="44" height="8" rx="4" fill="#181614"/></svg>`
  };

  function renderHome() {
    $('#wfGrid').innerHTML = `<button class="wf master" data-go="products">${ART.master}<b>Foto produk master</b><span>Mulai di sini. Foto produkmu dari semua sisi, dirapikan AI jadi background putih, lalu tandai Fix. Semua menu di bawah memakai foto ini.</span></button>` + WORKFLOWS.map((w) =>
      `<button class="wf" data-wf="${w.id}">${ART[w.art] || ''}<b>${esc(w.title)}</b><span>${esc(w.desc)}</span></button>`).join('');
    $('#wfGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-wf]');
      if (b) openWorkflow(b.dataset.wf);
    });
  }
  function updateSetupNote() {
    $('#setupNote').hidden = Object.values(S.keys).some(Boolean);
    const n = ['gemini', 'geminiFree', 'claude', 'openai', 'groq', 'poll', 'hf'].filter((k) => S.keys[k]).length;
    $('#statusChip').textContent = n ? n + ' AI aktif' : 'Isi API key';
  }

  /* ---------- Foto: perkecil sebelum dikirim ---------- */
  // Foto kamera iPhone besar (12 MP+). Kalau createImageBitmap gagal (mis. format HEIC di iOS lama), dibaca lewat <img>.
  async function decodeImg(file) {
    try { return await createImageBitmap(file); } catch (e) {
      const u = URL.createObjectURL(file);
      try {
        const im = new Image(); im.src = u; await im.decode();
        return { width: im.naturalWidth, height: im.naturalHeight, img: im, close: () => {} };
      } finally { setTimeout(() => URL.revokeObjectURL(u), 0); }
    }
  }
  async function prepPhoto(file, maxSide) {
    const bmp = await decodeImg(file);
    const k = Math.min(1, (maxSide || 1024) / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp.img || bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close(); // lepaskan memori foto besar segera
    const dataUrl = c.toDataURL('image/jpeg', 0.86);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    return { blob, dataUrl };
  }

  /* ---------- Potong background foto produk (di HP, gratis, tanpa AI) ----------
     Cara kerja: warna latar diambil dari tepi foto, lalu diisi dari tepi ke dalam (flood fill)
     selama warnanya mirip latar. Paling bagus untuk foto dengan background polos & kontras.
     Foto PNG yang sudah transparan (mis. dari "Salin Subjek" iPhone) langsung dipakai. */
  async function cutout(blob, opt) {
    opt = Object.assign({ tol: 42, holes: true }, opt || {});
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
    const W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, W, H);
    const img = g.getImageData(0, 0, W, H), d = img.data, N = W * H;
    let transparent = 0;
    for (let i = 3; i < d.length; i += 40) if (d[i] < 250) transparent++;
    const alpha = new Uint8ClampedArray(N);
    if (transparent > N / 400) { for (let i = 0; i < N; i++) alpha[i] = d[i * 4 + 3]; }
    else {
      // warna latar = median piksel tepi
      const edge = [];
      for (let x = 0; x < W; x += 2) edge.push(x, x + (H - 1) * W);
      for (let y = 0; y < H; y += 2) edge.push(y * W, y * W + W - 1);
      const med = (o) => { const a = edge.map((p) => d[p * 4 + o]).sort((m, n) => m - n); return a[a.length >> 1]; };
      const bg = [med(0), med(1), med(2)];
      const dist = (p) => { const r = d[p * 4] - bg[0], gg = d[p * 4 + 1] - bg[1], b = d[p * 4 + 2] - bg[2]; return Math.sqrt(r * r * 0.3 + gg * gg * 0.59 + b * b * 0.11) * 1.7; };
      const step = (p, q) => Math.abs(d[p * 4] - d[q * 4]) + Math.abs(d[p * 4 + 1] - d[q * 4 + 1]) + Math.abs(d[p * 4 + 2] - d[q * 4 + 2]);
      const isBg = new Uint8Array(N), stack = [];
      // Latar boleh bergradasi pelan (bayangan lembut): lanjut selama dekat warna latar, atau naik sedikit demi sedikit.
      const ok = (p, from) => dist(p) < opt.tol || (from >= 0 && dist(p) < opt.tol * 1.8 && step(p, from) < opt.tol * 0.35);
      edge.concat(Array.from({ length: W }, (_, x) => x)).forEach((p) => { if (!isBg[p] && ok(p, -1)) { isBg[p] = 1; stack.push(p); } });
      while (stack.length) {
        const p = stack.pop(), x = p % W;
        const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W];
        for (const q of nb) if (q >= 0 && q < N && !isBg[q] && ok(q, p)) { isBg[q] = 1; stack.push(q); }
      }
      // Celah tertutup (mis. di antara tali) yang warnanya sama persis dengan latar ikut dihapus.
      if (opt.holes) for (let p = 0; p < N; p++) if (!isBg[p] && dist(p) < opt.tol * 0.55) isBg[p] = 1;
      // Bersihkan bintik & serpihan latar (opening 2 px), lalu kikis 1 px supaya tidak ada pinggiran warna latar.
      let m = new Uint8Array(N); for (let p = 0; p < N; p++) m[p] = isBg[p] ? 0 : 1;
      const morph = (src, r, grow) => {
        const t = new Uint8Array(N), o = new Uint8Array(N);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = grow ? 0 : 1; for (let k2 = -r; k2 <= r; k2++) { const xx = x + k2; const q = xx < 0 || xx >= W ? 0 : src[y * W + xx]; if (grow ? q : !q) { v = grow ? 1 : 0; break; } } t[y * W + x] = v; }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = grow ? 0 : 1; for (let k2 = -r; k2 <= r; k2++) { const yy = y + k2; const q = yy < 0 || yy >= H ? 0 : t[yy * W + x]; if (grow ? q : !q) { v = grow ? 1 : 0; break; } } o[y * W + x] = v; }
        return o;
      };
      m = morph(morph(m, 2, false), 2, true);
      m = morph(m, 1, false);
      for (let p = 0; p < N; p++) alpha[p] = m[p] ? 255 : 0;
      // Haluskan tepi 1 piksel supaya tidak bergerigi.
      const a2 = alpha.slice();
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        a2[p] = (alpha[p] * 4 + alpha[p - 1] + alpha[p + 1] + alpha[p - W] + alpha[p + W]) / 8;
      }
      alpha.set(a2);
    }
    // Potong ke kotak produk saja.
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0 || (x1 - x0) * (y1 - y0) < N * 0.01) throw new Error('produk tidak terdeteksi. Pakai foto dengan background polos yang warnanya beda dari produk, atau turunkan kepekaan');
    for (let p = 0; p < N; p++) d[p * 4 + 3] = alpha[p];
    g.putImageData(img, 0, 0);
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return new Promise((r) => o.toBlob(r, 'image/png'));
  }

  /* ---------- Formulir workflow ---------- */
  let current = null, running = false;
  const photoStore = {};
  function fieldHTML(f) {
    const lab = esc(f.label) + (f.required ? ' *' : '');
    const pick = f.id === 'photo' ? `<div class="pick"><label>Foto produk master<select id="f_catalog"><option value="">Memuat…</option></select></label><small class="muted" id="catHint"></small></div>` : '';
    if (f.type === 'photos') return pick + `<div class="drop"><b>${lab}</b><input type="file" accept="image/*" ${f.max > 1 ? 'multiple' : ''} id="f_${f.id}"><div class="thumbs" id="t_${f.id}"></div></div>`;
    if (f.type === 'seg' || f.type === 'checks') {
      const t = f.type === 'seg' ? 'radio' : 'checkbox';
      const vals = [].concat(f.value || []);
      return `<div><b style="font-size:14px">${lab}</b><div class="seg" style="margin-top:6px">${f.options.map(([v, l]) =>
        `<label><input type="${t}" name="f_${f.id}" value="${esc(v)}" ${vals.includes(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>`;
    }
    if (f.type === 'video') return `<div class="drop"><b>${lab}</b><input type="file" accept="video/*" id="f_${f.id}"><div class="thumbs" id="t_${f.id}"></div></div>`;
    if (f.type === 'textarea') return `<label>${lab}<textarea id="f_${f.id}" placeholder="${esc(f.placeholder || '')}"></textarea></label>`;
    return `<label>${lab}<input id="f_${f.id}" placeholder="${esc(f.placeholder || '')}"></label>`;
  }
  function openWorkflow(id) {
    current = WORKFLOWS.find((w) => w.id === id);
    if (!current) return;
    $('#runTitle').textContent = current.title;
    $('#runDesc').textContent = current.desc;
    const form = $('#runForm');
    form.innerHTML = current.fields.map(fieldHTML).join('') + '<button class="btn sun" type="submit" id="goBtn">Jalankan workflow</button><div id="estLine" class="est"></div>';
    form.oninput = form.onchange = () => updateEstimate();
    $('#runLog').hidden = true; $('#runLog').innerHTML = ''; $('#runOut').innerHTML = '';
    let showProductPhoto = () => {};
    const dropCatalog = () => { if (catalogSel && $('#f_catalog')) { $('#f_catalog').value = ''; catalogSel = null; $('#catHint').textContent = ''; $('#f_photo').closest('.drop').classList.remove('from-cat'); } };
    current.fields.filter((f) => f.type === 'photos').forEach((f) => {
      photoStore[f.id] = [];
      const show = () => {
        const list = photoStore[f.id];
        $('#t_' + f.id).innerHTML = list.map((p) => `<img src="${p.dataUrl}" alt="">`).join('') +
          (list.length ? `<button type="button" class="btn ghost" style="min-height:40px;padding:4px 12px;font-size:14px" data-clear="${f.id}">Hapus ${list.length > 1 ? 'semua (' + list.length + ')' : ''}</button>` : '');
      };
      if (f.id === 'photo') showProductPhoto = show;
      $('#f_' + f.id).addEventListener('change', async (e) => {
        // Foto bisa dipilih sekaligus atau ditambah satu per satu, sampai batas maksimal.
        if (f.id === 'photo' && catalogSel) { dropCatalog(); photoStore.photo = []; }
        const room = f.max - (f.max > 1 ? photoStore[f.id].length : 0);
        const files = [...e.target.files].slice(0, Math.max(0, room));
        if (e.target.files.length > room) toast('Maksimal ' + f.max + ' foto');
        try {
          const fresh = await Promise.all(files.map((x) => prepPhoto(x, f.max > 1 ? 896 : 1024)));
          photoStore[f.id] = f.max > 1 ? photoStore[f.id].concat(fresh) : fresh;
        } catch (err) { toast('Foto tidak bisa dibaca, coba foto lain'); }
        e.target.value = '';
        show(); updateEstimate();
      });
      $('#t_' + f.id).addEventListener('click', (e) => {
        if (e.target.closest('[data-clear]')) { if (f.id === 'photo') dropCatalog(); photoStore[f.id] = []; show(); updateEstimate(); }
      });
    });
    bindCatalogPicker(() => showProductPhoto());
    current.fields.filter((f) => f.type === 'video').forEach((f) => {
      photoStore[f.id] = [];
      const box = $('#t_' + f.id);
      const show = (msg) => {
        const it = photoStore[f.id][0];
        box.innerHTML = msg ? '<span class="muted"></span>' : it ? it.frames.slice(0, 4).map((x) => `<img src="${x.dataUrl}" alt="">`).join('') +
          `<span class="muted" style="font-size:13px"></span><button type="button" class="btn ghost" style="min-height:40px;padding:4px 12px;font-size:14px" data-clear="1">Hapus</button>` : '';
        const sp = box.querySelector('span.muted');
        if (sp) sp.textContent = msg || (Math.round(it.dur) + ' detik' + (it.read < it.dur ? ' (dibaca 60 detik pertama)' : '') + (it.video ? ' · siap dibaca utuh oleh Gemini' : ' · dibaca lewat cuplikan gambar'));
      };
      $('#f_' + f.id).addEventListener('change', async (e) => {
        const file = e.target.files[0]; e.target.value = ''; if (!file) return;
        const goBtn = $('#goBtn'); if (goBtn) goBtn.disabled = true;
        try { photoStore[f.id] = [await prepVideo(file, show)]; show(); }
        catch (err) { photoStore[f.id] = []; show(''); toast('Video tidak bisa dibaca: ' + err.message); }
        if (goBtn) goBtn.disabled = false;
        updateEstimate();
      });
      box.addEventListener('click', (e) => { if (e.target.closest('[data-clear]')) { photoStore[f.id] = []; show(); updateEstimate(); } });
    });
    go('run');
    updateEstimate();
  }

  /* ---------- Video referensi: ambil cuplikan gambar + siapkan versi kecil untuk Gemini ----------
     Video dari iPhone biasanya besar (puluhan MB). Gemini menerima maks ±20 MB per permintaan,
     jadi video yang besar diputar ulang sekali di HP dalam ukuran kecil (480px, tanpa suara). */
  const VIDEO_MIME = { 'video/quicktime': 'video/mov', 'video/mp4': 'video/mp4', 'video/webm': 'video/webm', 'video/x-m4v': 'video/mp4', 'video/3gpp': 'video/3gpp', 'video/mpeg': 'video/mpeg' };
  const b64Of = async (blob) => String(await blobToDataURL(blob)).split(',')[1];
  async function prepVideo(file, say) {
    say = say || (() => {});
    say('Membaca video…');
    const url = URL.createObjectURL(file);
    const vid = document.createElement('video'); vid.muted = true; vid.playsInline = true; vid.preload = 'auto'; vid.src = url;
    await new Promise((res, rej) => { vid.onloadedmetadata = res; vid.onerror = () => rej(new Error('format tidak didukung')); });
    const dur = vid.duration;
    if (!isFinite(dur) || !dur) throw new Error('durasi video tidak terbaca');
    const read = Math.min(dur, 60);
    const k = Math.min(1, 512 / Math.max(vid.videoWidth || 512, vid.videoHeight || 512));
    const c = document.createElement('canvas'); c.width = Math.round((vid.videoWidth || 512) * k); c.height = Math.round((vid.videoHeight || 512) * k);
    const g = c.getContext('2d');
    const seek = (t) => new Promise((res) => { vid.onseeked = res; vid.currentTime = t; });
    const n = Math.min(16, Math.max(4, Math.round(read)));
    const frames = [];
    for (let i = 0; i < n; i++) {
      const t = read * (i + 0.5) / n;
      await seek(t); g.drawImage(vid, 0, 0, c.width, c.height);
      frames.push({ t, dataUrl: c.toDataURL('image/jpeg', 0.75) });
    }
    let video = null;
    const mime = VIDEO_MIME[file.type] || (/\.mov$/i.test(file.name) ? 'video/mov' : /\.mp4$/i.test(file.name) ? 'video/mp4' : '');
    if (AI.S.keys.gemini) {
      if (mime && file.size <= 14 * 1048576 && dur <= 60) video = { mime, b64: await b64Of(file) };
      else {
        try {
          const small = await shrinkVideo(vid, read, say);
          if (small && small.size <= 14 * 1048576) video = { mime: VIDEO_MIME[small.type.split(';')[0]] || 'video/mp4', b64: await b64Of(small) };
        } catch (e) { /* tetap bisa lewat cuplikan gambar */ }
      }
    }
    URL.revokeObjectURL(url);
    return { dur, read, frames, video, name: file.name };
  }
  async function shrinkVideo(vid, seconds, say) {
    if (!window.MediaRecorder) return null;
    const k = Math.min(1, 480 / Math.max(vid.videoWidth, vid.videoHeight));
    const c = document.createElement('canvas'); c.width = Math.round(vid.videoWidth * k / 2) * 2; c.height = Math.round(vid.videoHeight * k / 2) * 2;
    const g = c.getContext('2d');
    const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type || !c.captureStream) return null;
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: type, videoBitsPerSecond: 600000 });
    const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    vid.currentTime = 0; await new Promise((res) => { vid.onseeked = res; });
    rec.start(1000);
    await vid.play();
    await new Promise((res) => {
      const tick = () => {
        g.drawImage(vid, 0, 0, c.width, c.height);
        say('Mengecilkan video supaya bisa dibaca Gemini… ' + Math.min(100, Math.round(vid.currentTime / seconds * 100)) + '%');
        if (vid.ended || vid.currentTime >= seconds) return res();
        requestAnimationFrame(tick);
      };
      tick();
    });
    vid.pause(); rec.stop(); await done;
    return new Blob(chunks, { type: type.split(';')[0] });
  }
  function readLoose() {
    const v = {};
    for (const f of current.fields) {
      if (f.type === 'photos' || f.type === 'video') v[f.id] = photoStore[f.id] || [];
      else if (f.type === 'seg') v[f.id] = ($(`input[name="f_${f.id}"]:checked`) || {}).value || f.value;
      else if (f.type === 'checks') v[f.id] = [...document.querySelectorAll(`input[name="f_${f.id}"]:checked`)].map((x) => x.value);
      else v[f.id] = ($('#f_' + f.id) || {}).value || '';
    }
    v.catalog = catalogSel;
    return v;
  }
  // Perkiraan biaya satu kali jalan, tampil di tombol dan berubah saat pilihan diganti.
  function costOf(wf, v) {
    const est = wf.estimate ? wf.estimate(v) : { items: [] };
    let total = 0, gem = 0, plan = 0, pollen = false, unknown = false; const parts = [];
    for (const it of est.items || []) {
      if (!it.n) continue;
      const u = AI.unitCost(it.cap, it.q); const c = u.idr * it.n;
      total += c; if (it.plan) plan += c; if (u.gemini) gem += c; if (u.pollen) pollen = true; if (u.status === 'unknown') unknown = true;
      parts.push(it.n + '× ' + (it.unit || ({ text: 'teks', vision: 'baca foto', image: 'gambar', edit: 'gambar' })[it.cap]) + ' (' + (u.name || '-') + (c ? ', ' + rp(c) + (it.n > 1 && it.cap !== 'text' && it.cap !== 'vision' ? ', ±' + rp(u.idr) + '/' + (it.unit || 'gambar') : '') : u.status === 'unknown' ? ', berbayar, tarif belum diketahui' : ', gratis') + ')');
    }
    for (const x of est.extra || []) { total += x.idr; if (x.gemini) gem += x.idr; if (x.plan) plan += x.idr; parts.push(x.label + ' (' + rp(x.idr) + ')'); }
    return { total, gem, plan, make: total - plan, pollen: pollen || unknown, parts };
  }
  function updateEstimate() {
    if (!current || !current.estimate || running) return;
    const { total, gem, plan, make, pollen, parts } = costOf(current, readLoose());
    const btn = $('#goBtn'); if (!btn) return;
    const fmt = (x) => (x ? '±' + rp(x) : 'gratis');
    btn.textContent = current.plan ? 'Buat rencana · ' + fmt(plan) : 'Jalankan workflow · ' + fmt(total) + (pollen ? ' + pollen' : '');
    if (current.plan) parts.unshift('Rencana ' + fmt(plan) + ', lalu ' + (current.makeLabel || 'hasil') + ' ' + fmt(make) + (pollen ? ' + pollen' : '') + '. Rincian:');
    const b = AI.budget(); let warn = '';
    if (gem && b) {
      const left = b.start - (b.spent || 0);
      warn = left < gem ? `<b class="bad">Saldo Gemini ±${rp(left)} kemungkinan tidak cukup. Top-up dulu atau ganti AI utama ke yang gratis.</b>` : `Sisa saldo Gemini setelah ini ±${rp(left - gem)}.`;
    } else if (gem && !b) warn = 'Atur saldo Gemini di Pengaturan agar app bisa mengingatkan kalau saldo kurang.';
    $('#estLine').innerHTML = 'Perkiraan: ' + esc(parts[0] && current.plan ? parts[0] + ' ' + parts.slice(1).join(' + ') : parts.join(' + ')) + (warn ? '<br>' + warn : '');
    btn.classList.toggle('warn', !!(gem && b && b.start - (b.spent || 0) < gem));
  }
  function readForm() {
    const v = {};
    for (const f of current.fields) {
      if (f.type === 'photos' || f.type === 'video') v[f.id] = photoStore[f.id] || [];
      else if (f.type === 'seg') v[f.id] = ($(`input[name="f_${f.id}"]:checked`) || {}).value || f.value;
      else if (f.type === 'checks') v[f.id] = [...document.querySelectorAll(`input[name="f_${f.id}"]:checked`)].map((x) => x.value);
      else v[f.id] = $('#f_' + f.id).value.trim();
      if (f.required && (!v[f.id] || !v[f.id].length)) throw new Error('Isi dulu: ' + f.label);
    }
    v.catalog = catalogSel;
    return v;
  }
  $('#runForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (running) return;
    let v;
    try { v = readForm(); } catch (err) { toast(err.message); return; }
    running = true;
    // Buka izin audio selagi masih dalam ketukan tombol (wajib di iPhone) supaya suara klip video ikut terekam.
    try { if (!window.APP.audioCtx) window.APP.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); window.APP.audioCtx.resume(); } catch (e) {}
    const btn = $('#goBtn'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Sedang bekerja…';
    const logEl = $('#runLog'); logEl.hidden = false; logEl.innerHTML = '';
    const out = $('#runOut'); out.innerHTML = '';
    const ctx = makeCtx(logEl, out, current);
    try {
      if (current.plan) {
        // Langkah 1: hanya menyusun rencana (murah). Gambar/video baru dibuat setelah kamu tekan Lanjutkan.
        const plan = await current.plan(v, ctx);
        renderPlan(current, v, plan, out, logEl);
        ctx.log('Rencana siap. Periksa & edit di bawah, lalu tekan Lanjutkan.', 'ok step');
        setTimeout(() => out.querySelector('.plan').scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
      } else {
        await current.run(v, ctx);
        ctx.log(current.doneMsg || 'Selesai! Hasil juga tersimpan di tab Hasil.', 'ok step');
        toast('Selesai');
      }
    } catch (err) {
      console.error(err);
      ctx.log('Berhenti: ' + err.message, 'err step');
    } finally {
      running = false; btn.disabled = false; updateEstimate();
    }
  });

  /* ---------- Kartu rencana yang bisa diedit (langkah 2 dari 2) ---------- */
  function renderPlan(wf, v, plan, out, logEl) {
    const card = document.createElement('div'); card.className = 'plan';
    card.innerHTML = '<h3>Rencana — periksa & edit dulu</h3>' + (plan.intro ? '<p class="muted"></p>' : '') +
      '<p class="muted">Ubah teks apa pun yang kurang tepat. Hasil akan dibuat persis mengikuti rencana ini.</p>' +
      plan.fields.map((f) => `<label class="${f.group ? 'grp' : ''}">${esc(f.label)}<textarea data-k="${esc(f.id)}" rows="${f.rows || 2}"></textarea></label>`).join('') +
      '<div class="plan-acts"><button type="button" class="btn sun" data-a="make"></button><button type="button" class="btn ghost" data-a="again">Buat ulang rencana</button></div>';
    if (plan.intro) card.querySelector('p.muted').textContent = plan.intro;
    plan.fields.forEach((f) => { card.querySelector(`[data-k="${CSS.escape(f.id)}"]`).value = f.value || ''; });
    out.appendChild(card);
    const results = document.createElement('div'); results.className = 'out'; out.appendChild(results);
    const mk = card.querySelector('[data-a=make]');
    const label = () => { const c = costOf(wf, v); mk.textContent = 'Lanjutkan buat ' + (wf.makeLabel || 'hasil') + ' · ' + (c.make ? '±' + rp(c.make) : 'gratis'); };
    label();
    card.querySelector('[data-a=again]').onclick = () => $('#runForm').requestSubmit();
    mk.onclick = async () => {
      if (running) return;
      const vals = {};
      card.querySelectorAll('textarea[data-k]').forEach((t) => { vals[t.dataset.k] = t.value.trim(); });
      running = true; mk.disabled = true; mk.innerHTML = '<span class="spin"></span> Sedang membuat…';
      try { if (!window.APP.audioCtx) window.APP.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); window.APP.audioCtx.resume(); } catch (e) {}
      results.innerHTML = '';
      const ctx = makeCtx(logEl, results, wf);
      ctx.quality = v.quality; ctx.allowRecreate = allowRecreate; allowRecreate = false;
      // Bahan QC: foto produk (master) dan deskripsinya.
      ctx.qcRefs = (v.photo || []).slice(0, 3).map((p) => p.dataUrl); ctx.qcDesc = (plan.info && (plan.info.description_en || plan.info.description_id)) || '';
      try {
        await wf.make(v, plan, vals, ctx);
        ctx.log('Selesai! Hasil juga tersimpan di tab Hasil. Mau versi lain? Edit rencana lalu tekan lagi.', 'ok step');
        toast('Selesai');
      } catch (err) {
        console.error(err); ctx.log('Berhenti: ' + err.message, 'err step');
        if (err.needRecreate) {
          // Edit foto asli gagal: tanya dulu sebelum membuat ulang produk dari teks.
          const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost';
          b.textContent = 'Tetap buat dari deskripsi (produk bisa sedikit berbeda)';
          b.onclick = () => { allowRecreate = true; mk.onclick(); };
          results.appendChild(b);
        }
      }
      finally { running = false; mk.disabled = false; label(); updateEstimate(); }
    };
    let allowRecreate = false;
  }

  function makeCtx(logEl, out, wf) {
    const line = (msg, cls) => {
      const d = document.createElement('div'); d.className = cls || ''; d.textContent = msg;
      logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight;
    };
    const resCard = (url, kind, title, meta, blob, id) => {
      const el = document.createElement('div'); el.className = 'res';
      const media = kind === 'video' ? `<video src="${url}" controls playsinline loop></video>` : `<img src="${url}" alt="${esc(title)}">`;
      const note = meta && meta.faithful === false ? ' · ⚠ dibuat ulang dari deskripsi, cek kemiripan produk' : '';
      const q = meta && meta.qc;
      const qcTag = q ? `<div class="qc ${q.pass ? 'ok' : 'bad'}"><b>${q.pass ? '✓ QC lolos' : '⚠ QC: produk mungkin berbeda'} · kemiripan ${q.score}/100${meta.qcRetried ? ' · sudah diulang 1x' : ''}</b>${!q.pass && q.issues.length ? '<br>' + q.issues.map(esc).join('<br>') : ''}</div>` : '';
      const who = ((meta && meta.provider) || '') + (meta && meta.model ? ' · ' + meta.model : '');
      el.innerHTML = media + qcTag + `<div class="meta"><span>${esc(who)}${esc(note)}</span><div class="acts"><button class="btn sun" data-a="share">Simpan</button></div></div>`;
      el.querySelector('[data-a=share]').onclick = () => shareBlob(blob, title);
      return el;
    };
    return {
      log: line,
      step: (msg) => line(msg, 'step'),
      progress: (p) => line('Render ' + Math.round(p * 100) + '%'),
      async addImage(blob, title, meta) {
        const id = await dbPut({ kind: 'image', blob, title, wf: wf.id });
        out.appendChild(resCard(URL.createObjectURL(blob), 'image', title, meta, blob, id));
      },
      async addVideo(blob, title, meta) {
        const id = await dbPut({ kind: 'video', blob, title, wf: wf.id });
        out.appendChild(resCard(URL.createObjectURL(blob), 'video', title, meta, blob, id));
      },
      async addCarousel(items) {
        const wrap = document.createElement('div'); wrap.className = 'carousel';
        for (const it of items) {
          const id = await dbPut({ kind: 'image', blob: it.blob, title: it.title, wf: wf.id });
          wrap.appendChild(resCard(URL.createObjectURL(it.blob), 'image', it.title, it.meta, it.blob, id));
        }
        out.appendChild(wrap);
        if (items.length > 1) {
          const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Simpan semua slide sekaligus';
          b.onclick = () => shareMany(items);
          out.appendChild(b);
        }
      },
      text(title, body) {
        const el = document.createElement('div'); el.className = 'copybox';
        el.innerHTML = `<h4>${esc(title)}</h4><pre></pre><button class="btn ghost">Salin</button>`;
        el.querySelector('pre').textContent = body;
        el.querySelector('button').onclick = async () => {
          try { await navigator.clipboard.writeText(body); toast('Tersalin'); } catch (e) { toast('Tidak bisa menyalin, tekan lama teksnya'); }
        };
        out.appendChild(el);
      },
      // Tempel produk asli: latar dari AI + potongan foto produk asli, diatur di HP lalu disimpan.
      async addComposer(bgBlob, cuts, title, meta, size) { out.appendChild(await composer(bgBlob, cuts, title, meta, size, wf)); },
      board(plan, scenes) {
        const el = document.createElement('div'); el.className = 'copybox';
        el.innerHTML = `<h4>Storyboard: ${esc(plan.title || '')}</h4><div class="board">` + scenes.map((s, i) =>
          `<div class="scene"><b>Scene ${i + 1} · ${esc(s.seconds)} dtk · “${esc(s.on_screen_text)}”</b>${esc(s.voiceover)}</div>`).join('') + '</div>';
        out.appendChild(el);
      }
    };
  }

  /* ---------- Penyusun foto: tempel potongan produk asli di atas latar AI ---------- */
  async function composer(bgBlob, cuts, title, meta, size, wf) {
    const [W, H] = size;
    const bg = await createImageBitmap(bgBlob);
    const prods = await Promise.all(cuts.map((b) => createImageBitmap(b)));
    // Ukuran awal: produk selebar ±55% tapi tingginya tidak lebih dari ±55% gambar.
    const fit = (p) => Math.round(Math.min(55, 55 * (H / W) * (p.width / p.height)));
    const st = { i: 0, scale: fit(prods[0]), x: 50, y: 82, shadow: 55, light: 100, flip: false };
    const el = document.createElement('div'); el.className = 'res comp';
    el.innerHTML = `<canvas></canvas><div class="comp-ctl">
      <label>Ukuran produk<input type="range" data-s="scale" min="15" max="100"></label>
      <label>Geser kiri–kanan<input type="range" data-s="x" min="0" max="100"></label>
      <label>Geser atas–bawah<input type="range" data-s="y" min="20" max="100"></label>
      <label>Bayangan<input type="range" data-s="shadow" min="0" max="100"></label>
      <label>Kecerahan produk<input type="range" data-s="light" min="70" max="130"></label>
      <div class="comp-acts">${prods.length > 1 ? '<button type="button" class="btn ghost" data-a="side">Ganti sisi produk (1/' + prods.length + ')</button>' : ''}<button type="button" class="btn ghost" data-a="flip">Balik arah</button></div>
      <div class="comp-acts"><button type="button" class="btn sun" data-a="save">Simpan foto ini</button></div></div>
      <div class="meta"><span></span></div>`;
    el.querySelector('.meta span').textContent = 'Latar: ' + ((meta && meta.provider) || '') + ' · produk: foto asli';
    const cv = el.querySelector('canvas'); cv.width = W; cv.height = H;
    const draw = (c) => {
      const g = c.getContext('2d'); const k = c.width / W;
      g.clearRect(0, 0, c.width, c.height);
      drawCover(g, bg, c.width, c.height);
      const p = prods[st.i]; const pw = c.width * st.scale / 100, ph = pw * p.height / p.width;
      const cx = c.width * st.x / 100, by = c.height * st.y / 100, x = cx - pw / 2, y = by - ph;
      if (st.shadow) {
        // bayangan kontak (elips lembut di bawah produk) + bayangan jatuh tipis
        g.save(); g.filter = 'blur(' + Math.max(2, pw * 0.04) + 'px)'; g.fillStyle = 'rgba(0,0,0,' + (st.shadow / 100 * 0.55) + ')';
        g.beginPath(); g.ellipse(cx, by - ph * 0.02, pw * 0.46, Math.max(3, ph * 0.06), 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
      g.save();
      if (st.shadow) { g.shadowColor = 'rgba(0,0,0,' + (st.shadow / 100 * 0.35) + ')'; g.shadowBlur = 24 * k; g.shadowOffsetX = 6 * k; g.shadowOffsetY = 10 * k; }
      if (st.light !== 100) g.filter = 'brightness(' + st.light / 100 + ')';
      if (st.flip) { g.translate(cx * 2, 0); g.scale(-1, 1); }
      g.drawImage(p, x, y, pw, ph);
      g.restore();
    };
    let last = null;
    const changed = () => { const sb = el.querySelector('[data-a=share]'); if (sb) { sb.dataset.a = 'save'; sb.textContent = 'Simpan foto ini'; } draw(cv); };
    el.querySelectorAll('[data-s]').forEach((r) => { r.value = st[r.dataset.s]; r.oninput = () => { st[r.dataset.s] = +r.value; changed(); }; });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'side') { st.i = (st.i + 1) % prods.length; b.textContent = 'Ganti sisi produk (' + (st.i + 1) + '/' + prods.length + ')'; changed(); }
      else if (b.dataset.a === 'flip') { st.flip = !st.flip; changed(); }
      else if (b.dataset.a === 'save') {
        const c = document.createElement('canvas'); c.width = W; c.height = H; draw(c);
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93));
        await dbPut({ kind: 'image', blob, title, wf: wf.id });
        // iPhone hanya mau membuka lembar Bagikan langsung dari ketukan, jadi bagikan di ketukan berikutnya.
        last = blob; b.dataset.a = 'share'; b.textContent = 'Tersimpan ✓ · Simpan ke Foto / Bagikan'; toast('Tersimpan di tab Hasil');
      }
      else if (b.dataset.a === 'share') shareBlob(last, title);
    });
    draw(cv);
    return el;
  }

  /* ---------- Simpan / bagikan ---------- */
  function fileFor(blob, title, i) {
    const ext = (blob.type.split('/')[1] || 'bin').split(';')[0].replace('jpeg', 'jpg');
    const base = (title || 'kang-design').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'kang-design';
    return new File([blob], base + (i != null ? '-' + (i + 1) : '') + '.' + ext, { type: blob.type });
  }
  async function shareBlob(blob, title) {
    const f = fileFor(blob, title);
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  async function shareMany(items, title) {
    const files = items.map((it, i) => (it.name ? fileFor(it.blob, it.name) : fileFor(it.blob, title || 'slide', i)));
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    for (const it of items) await shareBlob(it.blob, it.title);
  }

  /* ---------- Galeri (IndexedDB) ---------- */
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      // v2: tambah tabel 'products' (katalog produk + varian warna dengan foto master).
      const r = indexedDB.open('kangdesign', 2);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
        if (!d.objectStoreNames.contains('products')) d.createObjectStore('products', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function dbPut(item) {
    try {
      const d = await db();
      return await new Promise((res, rej) => {
        const tx = d.transaction('items', 'readwrite');
        const q = tx.objectStore('items').add(Object.assign({ created: Date.now() }, item));
        q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
      });
    } catch (e) { return null; }
  }
  async function dbAll() {
    try {
      const d = await db();
      return await new Promise((res) => {
        const q = d.transaction('items').objectStore('items').getAll();
        q.onsuccess = () => res(q.result.reverse()); q.onerror = () => res([]);
      });
    } catch (e) { return []; }
  }
  async function dbDel(id) {
    const d = await db();
    await new Promise((res) => { const tx = d.transaction('items', 'readwrite'); tx.objectStore('items').delete(id); tx.oncomplete = res; });
  }
  /* ---------- Katalog produk (foto master + deskripsi terkunci + varian warna) ----------
     Tiap produk disimpan sekali. Bentuk produk dijelaskan sekali (sama untuk semua warna),
     tiap varian warna punya foto master & keterangan warnanya sendiri. Saat membuat konten,
     produk dipilih dari sini: fotonya dipakai sebagai acuan dan deskripsinya selalu ikut terkirim. */
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  /* Foto produk disimpan sebagai data mentah (ArrayBuffer), bukan Blob. Di iPhone (WebKit), Blob yang dibaca dari
     IndexedDB menunjuk ke file di disk yang DIHAPUS begitu data produk disimpan ulang, sehingga pratinjau foto lain
     tiba-tiba hilang saat satu sisi baru difoto. Data mentah disalin ke memori dan tidak pernah rusak. */
  async function packBlobs(x) {
    if (x instanceof Blob) return { __blob: await x.arrayBuffer(), type: x.type };
    if (Array.isArray(x)) return Promise.all(x.map(packBlobs));
    if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) {
      const o = {}; for (const [k, v] of Object.entries(x)) o[k] = await packBlobs(v); return o;
    }
    return x;
  }
  async function unpackBlobs(x) {
    if (x instanceof Blob) { try { return new Blob([await x.arrayBuffer()], { type: x.type }); } catch (e) { return null; } } // data lama (Blob)
    if (x && x.__blob instanceof ArrayBuffer) return new Blob([x.__blob], { type: x.type || 'image/jpeg' });
    if (Array.isArray(x)) return Promise.all(x.map(unpackBlobs));
    if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) {
      const o = {}; for (const [k, v] of Object.entries(x)) o[k] = await unpackBlobs(v); return o;
    }
    return x;
  }
  async function prodAll() {
    try {
      const d = await db();
      const raw = await new Promise((res) => {
        const q = d.transaction('products').objectStore('products').getAll();
        q.onsuccess = () => res(q.result); q.onerror = () => res([]);
      });
      const list = await Promise.all(raw.map(unpackBlobs));
      return list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
    } catch (e) { return []; }
  }
  async function prodPut(p) {
    const data = await packBlobs(p);
    const d = await db();
    await new Promise((res, rej) => { const tx = d.transaction('products', 'readwrite'); tx.objectStore('products').put(data); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('penyimpanan dibatalkan')); });
  }
  async function prodDel(id) {
    const d = await db();
    await new Promise((res) => { const tx = d.transaction('products', 'readwrite'); tx.objectStore('products').delete(id); tx.oncomplete = res; });
  }
  // Deskripsi Inggris dari AI hanya dipakai kalau teks Indonesianya belum kamu ubah (kalau diubah, teksmu yang jadi patokan).
  const enOk = (id, en, src) => !!(en && id && id === src);
  function catalogInfo(p, v) {
    if (!p || !v || !(p.shape_id || '').trim()) return null;
    const label = (p.name || 'Produk') + (v.name ? ' ' + v.name : '');
    const did = p.shape_id.trim() + (p.type ? ' (' + p.type + ')' : '') + ' Varian warna "' + (v.name || '-') + '"' + (v.color_id ? ': ' + v.color_id.trim() : '') + '.' +
      (p.notes ? ' Wajib: ' + p.notes.trim() : '');
    const colorEnOk = !v.color_id || enOk(v.color_id, v.color_en, v.color_src);
    const den = enOk(p.shape_id, p.shape_en, p.shape_src) && colorEnOk ? p.shape_en + (v.color_en ? ' Colourway "' + (v.name || '') + '": ' + v.color_en : '') : '';
    return { name_id: label, type: p.type || 'sandal', description_id: did, description_en: den, fromCatalog: true };
  }

  /* ---------- Foto produk master ----------
     Produk → varian warna → foto tiap sisi. Tiap foto yang diambil dirapikan AI jadi foto studio
     background putih (produk tidak diubah). Kalau hasilnya kurang pas: Ulangi. Setelah semua beres,
     varian ditandai Fix, dan hanya varian Fix yang dipakai menu lain. */
  const SIDES = [
    ['depan', 'Depan', 'front view'], ['belakang', 'Belakang', 'back view (heel side)'], ['kanan', 'Kanan', 'right side view'],
    ['kiri', 'Kiri', 'left side view'], ['atas', 'Atas', 'top view, looking straight down'], ['bawah', 'Bawah (sol)', 'bottom view showing the outsole'],
    ['serong', 'Serong (opsional)', 'three-quarter front view']
  ];
  const MAIN_SIDES = SIDES.slice(0, 6).map((s) => s[0]);
  const USE_ORDER = ['depan', 'serong', 'kanan', 'atas', 'kiri', 'belakang', 'bawah']; // urutan foto yang dikirim ke AI (maks 4)
  const tidyLive = new Set(); // sisi yang sedang/akan dirapikan AI di sesi ini (id varian + ':' + sisi)
  const slotImg = (sl) => sl && (sl.use === 'raw' ? sl.raw : sl.clean || sl.raw);
  // Varian lama (v17) masih menyimpan daftar foto tanpa sisi: dipindah ke slot berurutan, memakai foto asli.
  function migrate(v) {
    v.slots = v.slots || {};
    if (v.photos && v.photos.length) {
      v.photos.forEach((b, i) => { const k = USE_ORDER[i]; if (k && !v.slots[k]) v.slots[k] = { raw: b, use: 'raw', cut: (v.cuts || [])[i] || null }; });
      if (v.fixed === undefined) v.fixed = true; // sudah dipakai di versi sebelumnya, jadi tetap bisa dipilih
    }
    delete v.photos; delete v.cuts; delete v.cutTol;
    Object.keys(v.slots).forEach((k) => { const sl = v.slots[k]; if (!sl || !sl.raw) delete v.slots[k]; else { if (!sl.clean && sl.use !== 'raw') sl.use = 'raw'; } }); // foto rusak dibuang
    // Tanda "AI merapikan…" yang tersimpan saat app tertutup/dimuat ulang di tengah proses: proses itu sudah hilang,
    // jadi dilepas supaya foto bisa dibuka dan dirapikan ulang (dulu macet selamanya).
    Object.entries(v.slots).forEach(([k, sl]) => {
      if (sl && sl.busy && !tidyLive.has(v.id + ':' + k)) { sl.busy = false; sl.queued = false; sl.err = sl.err || 'Proses AI terputus (app sempat tertutup). Ketuk Rapikan dengan AI untuk mengulang.'; }
    });
    return v;
  }
  // Ubah semua gambar di slot (asli, hasil AI, potongan) dengan fungsi f: Blob → teks untuk backup, atau sebaliknya.
  async function slotsConv(v, f) {
    const slots = {};
    for (const [k, sl] of Object.entries(v.slots || {})) {
      slots[k] = Object.assign({}, sl, { busy: false });
      for (const key of ['raw', 'clean', 'cut']) if (sl[key]) slots[k][key] = await f(sl[key]);
    }
    return Object.assign({}, v, { slots });
  }
  const finals = (v) => USE_ORDER.filter((k) => slotImg((v.slots || {})[k])).map((k) => ({ side: k, blob: slotImg(v.slots[k]), cut: v.slots[k].cut || null }));
  const sideName = (k) => (SIDES.find((s) => s[0] === k) || [k, k])[1];

  /* Daftar produk */
  let prodUrls = [];
  const freeUrls = () => { prodUrls.forEach(URL.revokeObjectURL); prodUrls = []; };
  const objUrl = (b) => { const u = URL.createObjectURL(b); prodUrls.push(u); return u; };
  async function renderProducts() {
    if (busy > 0 && ed) return; // proses AI masih jalan di editor
    freeUrls();
    $('#prodEdit').hidden = true; $('#prodListWrap').hidden = false;
    const list = await prodAll();
    list.forEach((p) => (p.variants || []).forEach(migrate));
    const el = $('#prodList');
    if (!list.length) { el.innerHTML = '<div class="empty">Belum ada produk. Tambahkan produkmu sekali, nanti semua menu tinggal memakai foto masternya.</div>'; return; }
    el.innerHTML = list.map((p) => {
      const first = (p.variants || []).map(finals).find((f) => f.length);
      return `<button class="pcard" type="button" data-pid="${esc(p.id)}">${first ? `<img src="${objUrl(first[0].blob)}" alt="">` : '<span class="noimg">Belum ada foto</span>'}` +
        `<span class="pc-b"><b>${esc(p.name || 'Tanpa nama')}</b><span class="vchips">${(p.variants || []).map((v) => `<i class="${v.fixed ? 'fix' : ''}">${esc(v.name || '-')}${v.fixed ? ' ✓ Fix' : ''}</i>`).join('')}</span>` +
        `<small>${(p.shape_id || '').trim() ? 'deskripsi terkunci ✓' : '<b class="bad">deskripsi belum diisi</b>'}</small></span></button>`;
    }).join('');
  }
  $('#prodList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pid]'); if (!b) return;
    const p = (await prodAll()).find((x) => x.id === b.dataset.pid);
    if (p) openProduct(p);
  });
  $('#prodNew').onclick = () => openProduct(null);

  /* Editor produk (tersimpan otomatis) */
  let ed = null, busy = 0, saveT = null;
  const newVar = () => ({ id: uid('v'), name: '', color_id: '', slots: {}, fixed: false });
  function autosave() {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      await saveNow();
    }, 400);
  }
  async function saveNow() {
    clearTimeout(saveT);
    if (!ed) return false;
    ed.updated = Date.now();
    const out = $('#peSaved');
    try { await prodPut(ed); if (out) out.textContent = 'Tersimpan otomatis'; return true; }
    catch (err) {
      const m = (err && (err.message || err.name)) || 'penyimpanan HP penuh / ditolak';
      if (out) out.textContent = 'Gagal menyimpan: ' + m; toast('Foto gagal disimpan: ' + m); return false;
    }
  }
  function openProduct(p) {
    const isNew = !p;
    const keep = p ? p.variants : null;
    ed = p ? Object.assign({}, p) : { id: uid('p'), name: '', type: '', shape_id: '', shape_en: '', shape_src: '', notes: '', created: Date.now() };
    ed.variants = keep ? keep.map((v) => migrate(Object.assign({}, v, { slots: Object.assign({}, v.slots) }))) : [newVar()];
    $('#prodListWrap').hidden = true;
    const box = $('#prodEdit'); box.hidden = false;
    box.innerHTML = `<button class="back" type="button" data-pe="back">‹ Foto produk master</button><h2>${isNew ? 'Produk baru' : 'Edit produk'}</h2>
      <div class="form"><label>Nama produk *<input data-k="name" placeholder="contoh: Model 1"></label>
      <label>Jenis produk<input data-k="type" placeholder="contoh: sandal slide anak"></label></div>
      <h3>Varian warna</h3>
      <p class="muted">Ambil foto tiap sisi. Setiap foto dirapikan AI jadi foto studio background putih tanpa mengubah produknya. Kalau hasilnya kurang pas, ketuk fotonya lalu <b>Ulangi</b>. Kalau semua sisi sudah bagus, tekan <b>Tandai Fix</b>: hanya foto yang sudah Fix yang dipakai menu lain.</p>
      <label class="row tidy"><input type="checkbox" id="peAuto"> Rapikan otomatis dengan AI saat foto diambil (${AI.unitCost('edit', 'std').idr ? '±' + rp(AI.unitCost('edit', 'std').idr) + '/foto' : 'gratis'})</label>
      <div id="peVars" class="vars"></div>
      <button class="btn ghost" type="button" data-pe="addvar">+ Tambah varian warna</button>
      <h3>Deskripsi terkunci</h3>
      <p class="muted">Selalu ikut dikirim ke AI setiap membuat konten produk ini, supaya bentuknya tidak berubah-ubah.</p>
      <button class="btn sun" type="button" data-pe="ai">Isi otomatis dari foto master (AI)</button>
      <div class="form"><label>Bentuk & detail (sama untuk semua warna)<textarea data-k="shape_id" rows="5" placeholder="contoh: sandal slide anak, satu tali lebar di depan dengan logo bintang timbul di tengah, sol tebal dengan pola gerigi di bawah"></textarea></label>
      <label>Yang wajib terlihat / tidak boleh berubah (opsional)<textarea data-k="notes" rows="2" placeholder="contoh: logo di tali harus selalu terlihat dan tidak boleh dipindah"></textarea></label></div>
      <small id="peMsg" class="muted"></small>
      <div class="plan-acts"><button class="btn sun" type="button" data-pe="back">Selesai</button>${isNew ? '' : '<button class="btn ghost" type="button" data-pe="del">Hapus produk</button>'}</div>
      <small id="peSaved" class="muted"></small>`;
    box.querySelectorAll('[data-k]').forEach((el) => { el.value = ed[el.dataset.k] || ''; el.oninput = () => { ed[el.dataset.k] = el.value; autosave(); }; });
    const auto = $('#peAuto'); auto.checked = localStorage.getItem('kd_tidy') !== '0';
    auto.onchange = () => { try { localStorage.setItem('kd_tidy', auto.checked ? '1' : '0'); } catch (e) {} };
    renderVars();
    window.scrollTo(0, 0);
  }
  function renderVars() {
    freeUrls();
    const wrap = $('#peVars');
    wrap.innerHTML = ed.variants.map((v, i) => {
      const have = MAIN_SIDES.filter((k) => slotImg(v.slots[k])).length;
      const tiles = SIDES.map(([k, lab]) => {
        const sl = v.slots[k], img = slotImg(sl);
        const badge = !sl ? '' : sl.busy ? `<span class="sb">${sl.queued ? 'Antre…' : 'AI merapikan…'}</span>` : sl.err ? '<span class="sb bad">Gagal</span>' : sl.use === 'raw' || !sl.clean ? '<span class="sb">Foto asli</span>' : '<span class="sb ok">Background putih</span>';
        return `<button type="button" class="slot${img ? ' has' : ''}" data-side="${k}" ${v.fixed && !img ? 'disabled' : ''}>${img ? `<img src="${objUrl(img)}" alt="">` : '<span class="plus">+</span>'}${sl && sl.busy ? '<span class="spin"></span>' : ''}<b>${lab}</b>${badge}</button>`;
      }).join('');
      const nPh = SIDES.filter(([k]) => v.slots[k]).length;
      return `<div class="var${v.fixed ? ' fixed' : ''}" data-vi="${i}"><div class="var-h"><input data-vk="name" placeholder="Nama warna, contoh: Hitam" ${v.fixed ? 'disabled' : ''}>` +
        (ed.variants.length > 1 && !v.fixed ? `<button class="btn ghost" type="button" data-pe="delvar">Hapus</button>` : '') + `</div>` +
        `<div class="slots">${tiles}</div>` +
        `<label>Warna & detail varian ini<textarea data-vk="color_id" rows="2" placeholder="contoh: tali hitam doff, sol atas hitam, sol bawah abu tua, logo putih"></textarea></label>` +
        `<div class="fixbar">${v.fixed ? '<span class="fixchip">✓ Fix · dipakai semua menu</span><button class="btn ghost" type="button" data-pe="unfix">Buka lagi untuk diulang</button>'
          : `<span class="muted">${have}/6 sisi terisi</span><button class="btn sun" type="button" data-pe="fix">Tandai Fix</button>`}</div>` +
        (nPh ? `<button class="btn ghost savall" type="button" data-pe="saveall">⬇ Simpan semua foto varian ini ke HP</button>` : '') + `</div>`;
    }).join('');
    wrap.querySelectorAll('[data-vi]').forEach((card) => {
      const v = ed.variants[+card.dataset.vi];
      card.querySelectorAll('[data-vk]').forEach((el) => { el.value = v[el.dataset.vk] || ''; el.oninput = () => { v[el.dataset.vk] = el.value; autosave(); }; });
    });
  }
  // Pilih foto untuk satu sisi (input file dibuat saat diketuk supaya iPhone langsung membuka kamera/galeri).
  // Input harus menempel di halaman: di iPhone, input yang tidak ada di halaman bisa dibuang browser saat kamera terbuka,
  // sehingga foto yang baru diambil tidak pernah sampai ke app.
  let pickInp = null, pickCb = null;
  function pickFile(cb) {
    if (!pickInp) {
      pickInp = document.createElement('input'); pickInp.type = 'file'; pickInp.accept = 'image/*';
      pickInp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      pickInp.setAttribute('aria-hidden', 'true'); pickInp.tabIndex = -1;
      document.body.appendChild(pickInp);
      pickInp.addEventListener('change', () => {
        const f = pickInp.files && pickInp.files[0], fn = pickCb;
        pickCb = null; if (f && fn) fn(f);
        pickInp.value = ''; // supaya foto yang sama bisa dipilih lagi
      });
    }
    pickCb = cb; pickInp.value = ''; pickInp.click();
  }
  async function setRaw(v, k, file) {
    let raw;
    try { raw = (await prepPhoto(file, 1280)).blob; } catch (err) { toast('Foto tidak bisa dibaca, coba foto lain'); return; }
    v.slots[k] = { raw, clean: null, use: 'raw', cut: null };
    renderVars();
    await saveNow(); // foto asli langsung disimpan sebelum AI mulai
    if ($('#peAuto') && $('#peAuto').checked) tidy(v, k);
  }
  // AI merapikan satu foto jadi foto studio background putih. Produk tidak boleh berubah sedikit pun.
  // Dikerjakan satu per satu (antrean): dulu semua sisi dikirim bersamaan, sehingga sisi ke-4/5 (Atas, Bawah)
  // kena batas kuota per menit dan gagal / AI-nya dijeda.
  const tidyQ = []; let tidyRunning = false;
  function tidy(v, k) {
    const sl = v.slots[k]; if (!sl || sl.busy) return;
    sl.busy = true; sl.queued = true; sl.err = ''; busy++; tidyLive.add(v.id + ':' + k);
    const notes = ((ed && ed.notes) || '').trim();
    renderVars();
    tidyQ.push([v, k, sl, notes]); pumpTidy();
  }
  async function pumpTidy() {
    if (tidyRunning) return;
    const job = tidyQ.shift(); if (!job) return;
    tidyRunning = true;
    try { await tidyOne(...job); } catch (e) {} finally { tidyRunning = false; pumpTidy(); }
  }
  async function tidyOne(v, k, sl, notes) {
    const view = (SIDES.find((s) => s[0] === k) || [])[2] || 'product view';
    const onEd = () => ed && ed.variants.find((y) => y.id === v.id);
    sl.queued = false; if (onEd()) renderVars();
    try {
      const r = await AI.run('edit', {
        images: [sl.raw], w: 1024, h: 1024, quality: 'std',
        prompt: 'This is a seller\'s photo of a footwear product, ' + view + '. Turn it into a clean professional e-commerce MASTER photo of EXACTLY this product: pure seamless white background (#FFFFFF), soft even studio lighting, a subtle natural contact shadow, product centred and fully visible with some margin, same viewing angle (' + view + '). ' +
          'Keep the product 100% identical: shape, proportions, colours, logo and its placement, straps, sole thickness and outsole pattern, materials, texture and stitching. ' +
          'Only remove the background, clutter, hands and reflections, and correct lighting, white balance and sharpness. Do not redesign, add or remove any part. No text, no watermark, no extra objects.' +
          (k === 'bawah' ? ' This is the underside: show the outsole facing the camera exactly as photographed, keep every tread line and any printed text/logo on the sole.' : '') +
          (k === 'atas' ? ' This is a top-down view: keep the footbed/insole and straps exactly as photographed.' : '') +
          (notes ? ' Must stay visible/unchanged: ' + notes : '')
      }, () => {});
      sl.clean = r.blob; sl.use = 'clean'; sl.cut = null; sl.by = r.provider;
    } catch (err) { sl.err = err.message; toast('Merapikan foto ' + sideName(k) + ' gagal: ' + err.message.split('. Solusi')[0]); }
    sl.busy = false; sl.queued = false; busy--; tidyLive.delete(v.id + ':' + k);
    const tv = onEd();
    if (tv) { if (tv !== v) tv.slots[k] = sl; renderVars(); await saveNow(); }
    else {
      // Editor sudah ditutup: hanya sisi ini yang diperbarui di penyimpanan, data lain tidak ditimpa.
      const p = (await prodAll()).find((x) => (x.variants || []).some((y) => y.id === v.id));
      if (p) { p.variants.forEach((y) => { if (y.id === v.id) { y.slots = y.slots || {}; y.slots[k] = sl; } }); try { await prodPut(p); } catch (e) { toast('Hasil AI gagal disimpan'); } }
    }
  }
  // Lembar satu sisi: lihat hasil, bandingkan dengan asli, ulangi, ganti, potong background.
  function openSlot(v, k) {
    const sl = v.slots[k]; if (!sl) return;
    const m = document.createElement('div'); m.className = 'viewer cutter';
    const urls2 = [];
    const u = (b) => { const x = URL.createObjectURL(b); urls2.push(x); return x; };
    const close = () => { urls2.forEach(URL.revokeObjectURL); m.remove(); };
    const draw = () => {
      const ci = AI.unitCost('edit', 'std').idr, cost = ci ? '±' + rp(ci) : 'gratis';
      m.innerHTML = `<div class="viewer-in"><b>${esc(sideName(k))} · ${esc(v.name || '')}</b>
        <div class="pair">${sl.clean ? `<figure class="${sl.use !== 'raw' ? 'on' : ''}"><img src="${u(sl.clean)}" alt=""><figcaption>Hasil AI${sl.by ? ' · ' + esc(sl.by) : ''}</figcaption></figure>` : ''}<figure class="${sl.use === 'raw' || !sl.clean ? 'on' : ''}"><img src="${u(sl.raw)}" alt=""><figcaption>Foto asli</figcaption></figure></div>
        ${sl.err ? `<small class="bad">Terakhir gagal: ${esc(sl.err)}</small>` : ''}
        <div class="viewer-actions">${sl.clean ? '<button class="btn sun" type="button" data-s="saveclean">Simpan hasil AI ke HP</button>' : ''}<button class="btn ${sl.clean ? 'ghost' : 'sun'}" type="button" data-s="saveraw">Simpan foto asli ke HP</button></div>
        ${v.fixed ? '<small class="cmsg">Varian ini sudah Fix. Buka lagi dulu kalau mau mengulang.</small><div class="viewer-actions"><button class="btn ghost" type="button" data-s="close">Tutup</button></div>' : `<div class="viewer-actions">
        <button class="btn" type="button" data-s="redo">${sl.clean ? 'Ulangi dengan AI' : 'Rapikan dengan AI'} (${cost})</button>
        ${sl.clean ? `<button class="btn ghost" type="button" data-s="toggle">${sl.use === 'raw' ? 'Pakai hasil AI' : 'Pakai foto asli saja'}</button>` : ''}
        <button class="btn ghost" type="button" data-s="retake">Ganti foto</button>
        <button class="btn ghost" type="button" data-s="cut">✂ Potong background${sl.cut ? ' ✓' : ''}</button>
        <button class="btn ghost" type="button" data-s="del">Hapus sisi ini</button>
        <button class="btn ghost" type="button" data-s="close">Tutup</button></div>
        <small class="cmsg">Bandingkan dengan foto asli: kalau ada bagian produk yang berubah, tekan Ulangi atau pakai foto asli.</small>`}</div>`;
    };
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      const a = b.dataset.s;
      const fname = (ed && ed.name ? ed.name + ' ' : '') + (v.name || '') + ' ' + k;
      if (a === 'saveclean') { shareBlob(sl.clean, fname + ' ai'); return; }
      if (a === 'saveraw') { shareBlob(sl.raw, fname + ' asli'); return; }
      if (a === 'redo') { close(); tidy(v, k); }
      else if (a === 'toggle') { sl.use = sl.use === 'raw' ? 'clean' : 'raw'; sl.cut = null; renderVars(); autosave(); urls2.forEach(URL.revokeObjectURL); draw(); }
      else if (a === 'retake') { close(); pickFile((f) => setRaw(v, k, f)); }
      else if (a === 'cut') { close(); openCutter(sl); }
      else if (a === 'del') { delete v.slots[k]; close(); renderVars(); autosave(); }
      else close();
    });
    draw(); document.body.appendChild(m);
  }
  $('#prodEdit').addEventListener('click', async (e) => {
    const slot = e.target.closest('button.slot');
    if (slot) {
      const v = ed.variants[+slot.closest('[data-vi]').dataset.vi], k = slot.dataset.side;
      if (v.slots[k] && v.slots[k].busy) { toast('AI masih merapikan foto ini'); return; }
      if (v.slots[k]) openSlot(v, k); else if (!v.fixed) pickFile((f) => setRaw(v, k, f));
      return;
    }
    const b = e.target.closest('button[data-pe]'); if (!b) return;
    const a = b.dataset.pe, card = b.closest('[data-vi]'), v = card && ed.variants[+card.dataset.vi];
    if (a === 'back') {
      if (busy > 0) { toast('Tunggu sebentar, AI masih merapikan foto'); return; }
      if (!(ed.name || '').trim()) { ed.name = 'Produk tanpa nama'; }
      clearTimeout(saveT); ed.updated = Date.now(); await prodPut(ed); ed = null; renderProducts(); window.scrollTo(0, 0);
    }
    else if (a === 'addvar') { ed.variants.push(newVar()); renderVars(); autosave(); setTimeout(() => { const l = $('#peVars').lastElementChild; l && l.querySelector('input').focus(); }, 30); }
    else if (a === 'delvar') {
      if (Object.values(v.slots).some((x) => x && x.busy)) { toast('Tunggu AI selesai merapikan foto varian ini'); return; }
      ed.variants.splice(+card.dataset.vi, 1); renderVars(); autosave();
    }
    else if (a === 'fix') {
      if (!slotImg(v.slots.depan)) { toast('Isi minimal foto Depan dulu'); return; }
      if (MAIN_SIDES.some((k) => v.slots[k] && v.slots[k].busy)) { toast('Tunggu AI selesai merapikan foto'); return; }
      const miss = MAIN_SIDES.filter((k) => !slotImg(v.slots[k]));
      if (miss.length && !b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Ketuk lagi: ' + miss.map(sideName).join(', ') + ' belum ada'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'Tandai Fix'; }, 4000); return; }
      v.name = (v.name || '').trim() || 'Warna ' + (+card.dataset.vi + 1);
      v.fixed = true; v.fixedAt = Date.now(); renderVars(); autosave(); toast('Varian ' + v.name + ' Fix, siap dipakai semua menu');
    }
    else if (a === 'saveall') {
      // Backup offline: semua foto yang dipakai (hasil AI kalau dipilih, kalau tidak foto asli) + foto aslinya.
      const items = [];
      const base = (ed.name || 'produk') + ' ' + (v.name || 'varian');
      SIDES.forEach(([k]) => { const sl = v.slots[k]; if (!sl) return; const img = slotImg(sl); items.push({ blob: img, name: base + ' ' + k + (img !== sl.raw ? ' ai' : ' asli') }); if (img !== sl.raw) items.push({ blob: sl.raw, name: base + ' ' + k + ' asli' }); });
      if (!items.length) { toast('Belum ada foto'); return; }
      await shareMany(items, base);
    }
    else if (a === 'unfix') { v.fixed = false; renderVars(); autosave(); }
    else if (a === 'ai') {
      if ((ed.shape_id || '').trim() && ed.shape_id !== ed.shape_src && !b.dataset.arm) {
        b.dataset.arm = 1; b.textContent = 'Ketuk lagi: deskripsi tulisanmu akan diganti'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'Isi otomatis dari foto master (AI)'; }, 4000); return;
      }
      delete b.dataset.arm; await describeProduct(b);
    }
    else if (a === 'del') {
      if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Ketuk lagi untuk hapus'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'Hapus produk'; }, 3000); return; }
      clearTimeout(saveT); await prodDel(ed.id); ed = null; toast('Produk dihapus'); renderProducts();
    }
  });
  /* Editor potongan (untuk menu Tempel produk asli): atur kepekaan sampai background hilang tapi produk utuh. */
  function openCutter(sl) {
    const m = document.createElement('div'); m.className = 'viewer cutter';
    m.innerHTML = `<div class="viewer-in"><div class="checker"><img alt="Hasil potongan"></div><small class="cmsg">Memotong…</small>
      <label>Kepekaan (naikkan kalau background masih tersisa, turunkan kalau produk ikut terpotong)<input type="range" min="8" max="120" value="${sl.cutTol || 42}"></label>
      <label class="row"><input type="checkbox" checked> Hapus juga background di celah tali</label>
      <div class="viewer-actions"><button class="btn" type="button" data-c="save">Simpan potongan</button>${sl.cut ? '<button class="btn ghost" type="button" data-c="del">Hapus potongan</button>' : ''}<button class="btn ghost" type="button" data-c="close">Batal</button></div></div>`;
    document.body.appendChild(m);
    const img = m.querySelector('img'), rng = m.querySelector('input[type=range]'), holes = m.querySelector('input[type=checkbox]'), msg = m.querySelector('.cmsg');
    let res = null, url = null, tm = null, seq = 0;
    const run = async () => {
      const my = ++seq; msg.textContent = 'Memotong…';
      try {
        const r = await cutout(slotImg(sl), { tol: +rng.value, holes: holes.checked });
        if (my !== seq) return;
        res = r; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(r); img.src = url;
        msg.textContent = 'Kotak-kotak = transparan. Pastikan seluruh produk utuh dan background hilang.';
      } catch (e) { if (my === seq) { res = null; img.removeAttribute('src'); msg.textContent = 'Belum berhasil: ' + e.message; } }
    };
    rng.oninput = holes.onchange = () => { clearTimeout(tm); tm = setTimeout(run, 180); };
    const close = () => { if (url) URL.revokeObjectURL(url); m.remove(); };
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'save') {
        if (!res) { toast('Potongan belum jadi'); return; }
        sl.cut = res; sl.cutTol = +rng.value; toast('Potongan tersimpan'); renderVars(); autosave();
      } else if (b.dataset.c === 'del') { sl.cut = null; renderVars(); autosave(); }
      close();
    });
    run();
  }
  // Satu kali baca foto: foto varian pertama (berbagai sisi) + 1 foto tiap varian lain untuk warnanya.
  async function describeProduct(btn) {
    const withPh = ed.variants.filter((v) => finals(v).length);
    if (!withPh.length) { toast('Ambil foto master dulu'); return; }
    const main = withPh[0], others = withPh.slice(1, 5);
    const mainF = finals(main).slice(0, 4);
    const imgs = mainF.map((f) => f.blob).concat(others.map((v) => finals(v)[0].blob));
    const msg = $('#peMsg'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> AI sedang membaca foto…';
    const nm = (v, i) => (v.name || '').trim() || 'Warna ' + (i + 1);
    try {
      const images = await Promise.all(imgs.map(blobToDataURL));
      const r = await AI.run('vision', {
        json: true, temperature: 0.2, images,
        prompt: 'You are a footwear product photographer writing a master product description that an image model will use to redraw this exact product faithfully. ' +
          'Images 1-' + mainF.length + ' show the SAME product in colourway "' + nm(main, 0) + '" from these sides: ' + mainF.map((f) => f.side).join(', ') + '. ' +
          others.map((v, i) => 'Image ' + (mainF.length + i + 1) + ' shows the same product model in colourway "' + nm(v, i + 1) + '". ').join('') +
          'The shape is identical across colourways; only colours may differ. ' + (ed.type ? 'Seller says the product type is: ' + ed.type + '. ' : '') + (ed.notes ? 'Seller notes: ' + ed.notes + '. ' : '') +
          'Answer JSON: {"type":"jenis produk singkat dalam Bahasa Indonesia","shape_id":"3-4 kalimat Bahasa Indonesia: bentuk keseluruhan, jumlah & posisi tali, logo (bentuk & letak persis), bentuk & ketebalan sol, pola sol bawah, bahan & tekstur, jahitan. JANGAN sebut warna","shape_en":"the same in precise English, no colours","variants":[{"colorway":"name as given","color_id":"warna tiap bagian (tali, sol atas, sol samping, sol bawah, logo) dalam Bahasa Indonesia","color_en":"same in English"}]}'
      }, (m2, cls) => { if (cls !== 'ok') msg.textContent = m2; });
      const d = r.data || {};
      if (!d.shape_id) throw new Error('AI tidak mengirim deskripsi');
      ed.shape_id = ed.shape_src = String(d.shape_id).trim(); ed.shape_en = String(d.shape_en || '').trim();
      if (!ed.type && d.type) ed.type = String(d.type);
      [main].concat(others).forEach((v, i) => {
        const x = (d.variants || [])[i]; if (!x || !x.color_id) return;
        if ((v.color_id || '').trim() && v.color_id !== v.color_src) return; // keterangan warna buatanmu tidak ditimpa
        v.color_id = v.color_src = String(x.color_id).trim(); v.color_en = String(x.color_en || '').trim();
      });
      $('#prodEdit').querySelectorAll('[data-k]').forEach((el) => { el.value = ed[el.dataset.k] || ''; });
      renderVars(); autosave();
      msg.textContent = 'Deskripsi terisi oleh ' + r.provider + '. Periksa & perbaiki kalau ada yang kurang tepat.';
    } catch (err) { msg.textContent = 'Gagal membaca foto: ' + err.message; }
    btn.disabled = false; btn.textContent = 'Isi otomatis dari foto master (AI)';
  }

  /* Pilih foto master (varian yang sudah Fix) di formulir workflow */
  let catalogSel = null;
  const LAST_PROD = 'kd_lastprod';
  async function bindCatalogPicker(showPhoto) {
    catalogSel = null;
    const sel = $('#f_catalog'); if (!sel) return;
    const list = await prodAll();
    list.forEach((p) => (p.variants || []).forEach(migrate));
    const usable = list.filter((p) => (p.variants || []).some((v) => v.fixed && finals(v).length));
    const box = sel.closest('.pick');
    if (!usable.length) {
      box.innerHTML = '<small class="muted">' + (list.length ? 'Belum ada varian yang ditandai Fix di <a href="#products" data-go="products">Foto produk master</a>. Tandai Fix dulu supaya bisa dipilih di sini.' : 'Tip: buat <a href="#products" data-go="products">Foto produk master</a> dulu supaya tidak perlu unggah & foto ulang setiap kali.') + '</small>';
      return;
    }
    sel.innerHTML = '<option value="">Unggah foto produk baru</option>' + usable.map((p) => `<optgroup label="${esc(p.name)}">` +
      p.variants.filter((v) => v.fixed && finals(v).length).map((v) => `<option value="${esc(p.id + '|' + v.id)}">${esc(p.name + ' · ' + v.name)}</option>`).join('') + '</optgroup>').join('');
    const drop = $('#f_photo') && $('#f_photo').closest('.drop');
    const apply = async () => {
      const [pid, vid] = sel.value.split('|');
      const p = usable.find((x) => x.id === pid), v = p && p.variants.find((x) => x.id === vid);
      const hint = $('#catHint');
      if (!v) {
        catalogSel = null; photoStore.photo = []; if (drop) drop.classList.remove('from-cat');
        hint.textContent = ''; showPhoto(); updateEstimate(); return;
      }
      const all = finals(v), use = all.slice(0, 4);
      photoStore.photo = await Promise.all(use.map(async (f) => ({ blob: f.blob, dataUrl: await blobToDataURL(f.blob), side: f.side })));
      catalogSel = { pid, vid, name: p.name, variant: v.name, info: catalogInfo(p, v), all, cuts: use.map((f) => f.cut) };
      if (drop) drop.classList.add('from-cat');
      hint.textContent = 'Foto master Fix dipakai: ' + use.map((f) => sideName(f.side)).join(', ') + '. ' + (catalogSel.info ? 'Deskripsi terkunci ikut dikirim, foto tidak dianalisis ulang.' : 'Deskripsi produk belum diisi, jadi foto akan dianalisis dulu.');
      try { localStorage.setItem(LAST_PROD, sel.value); } catch (e) {}
      showPhoto(); updateEstimate();
    };
    sel.onchange = apply;
    const last = localStorage.getItem(LAST_PROD);
    if (last && [...sel.options].some((o) => o.value === last)) { sel.value = last; await apply(); }
  }

  let urls = [];
  async function renderGallery() {
    urls.forEach(URL.revokeObjectURL); urls = [];
    const items = await dbAll();
    const g = $('#gallery');
    if (!items.length) { g.innerHTML = '<div class="empty">Belum ada hasil. Jalankan workflow di Beranda.</div>'; return; }
    g.innerHTML = items.map((it) => {
      const u = URL.createObjectURL(it.blob); urls.push(u);
      return `<button data-id="${it.id}">${it.kind === 'video' ? `<video src="${u}" muted playsinline></video><span class="tag">Video</span>` : `<img src="${u}" alt="${esc(it.title)}" loading="lazy">`}</button>`;
    }).join('');
    g.onclick = (e) => {
      const b = e.target.closest('[data-id]');
      if (b) openViewer(items.find((x) => x.id === +b.dataset.id));
    };
  }
  let viewing = null;
  function openViewer(it) {
    viewing = it;
    const u = URL.createObjectURL(it.blob);
    $('#viewerMedia').innerHTML = it.kind === 'video' ? `<video src="${u}" controls playsinline autoplay loop></video>` : `<img src="${u}" alt="">`;
    const a = $('#vDownload'); a.href = u; a.download = fileFor(it.blob, it.title).name;
    $('#viewer').hidden = false;
  }
  $('#vClose').onclick = () => { $('#viewer').hidden = true; $('#viewerMedia').innerHTML = ''; };
  $('#vShare').onclick = () => viewing && shareBlob(viewing.blob, viewing.title);
  let delArm = false;
  $('#vDelete').onclick = async () => {
    if (!viewing) return;
    if (!delArm) { delArm = true; $('#vDelete').textContent = 'Ketuk lagi untuk hapus'; setTimeout(() => { delArm = false; $('#vDelete').textContent = 'Hapus'; }, 3000); return; }
    delArm = false; $('#vDelete').textContent = 'Hapus';
    await dbDel(viewing.id); $('#vClose').onclick(); renderGallery(); toast('Dihapus');
  };

  /* ---------- Pengaturan API key ---------- */
  const KEYS = [
    { k: 'gemini', name: 'Google Gemini', what: 'Teks & membaca foto: Gratis. Membuat/mengedit gambar (Nano Banana): Berbayar, perlu billing aktif di AI Studio (±Rp550 per gambar).', url: 'https://aistudio.google.com/apikey', how: 'Masuk dengan akun Google → Create API key.' },
    { k: 'geminiFree', name: 'Gemini gratis (khusus Tanya AI)', what: 'Gratis, khusus untuk obrolan Tanya AI supaya tidak memotong saldo Gemini-mu. WAJIB dibuat di project Google baru yang TIDAK disambungkan ke billing. Termasuk pencarian Google untuk tren (kuota gratis harian terbatas).', url: 'https://aistudio.google.com/apikey', how: 'AI Studio → Create API key → pilih "Create project" (project baru, jangan pilih project yang sudah ada billing-nya). Jangan aktifkan billing di project ini.' },
    { k: 'claude', name: 'Claude (Anthropic)', what: 'Menulis skrip, caption & membaca foto. Berbayar per pemakaian (isi saldo minimal di Console).', url: 'https://platform.claude.com/settings/keys', how: 'Daftar di Claude Console → isi saldo → Create Key. Ini terpisah dari langganan claude.ai.' },
    { k: 'openai', name: 'ChatGPT (OpenAI)', what: 'Menulis skrip, caption & membaca foto. Berbayar per pemakaian.', url: 'https://platform.openai.com/api-keys', how: 'Daftar di OpenAI Platform → isi saldo → Create new secret key. Terpisah dari langganan ChatGPT Plus.' },
    { k: 'poll', name: 'Pollinations', what: 'Gratis: gambar Flux/Z-Image, edit, video eksperimen. Berbayar (saldo pollen): Gemini Nano Banana tanpa perlu billing Google.', url: 'https://enter.pollinations.ai', how: 'Masuk dengan GitHub/Google → buat key (pk_ atau sk_).' },
    { k: 'groq', name: 'Groq', what: 'Gratis. Cadangan untuk menulis & membaca foto, sangat cepat. Di Tanya AI dipakai sebagai "ChatGPT gratis": model gpt-oss buatan OpenAI, bisa cari di web.', url: 'https://console.groq.com/keys', how: 'Daftar → Create API Key.' },
    { k: 'hf', name: 'Hugging Face', what: 'Cadangan membuat gambar. Kuota gratis kecil per bulan.', url: 'https://huggingface.co/settings/tokens', how: 'Daftar → New token (Read) → centang "Make calls to Inference Providers".' }
  ];
  function renderKeys() {
    $('#keys').innerHTML = KEYS.map((x) => `<div class="key"><div class="key-h"><b>${x.name}</b><span class="dot" id="d_${x.k}">${S.keys[x.k] ? 'tersimpan' : 'kosong'}</span></div>
      <small>${x.what}</small><small>${x.how} <a href="${x.url}" target="_blank" rel="noopener">Ambil key di sini ↗</a></small>
      <div class="row2"><input type="password" id="k_${x.k}" placeholder="tempel API key" autocomplete="off" spellcheck="false" value="${esc(S.keys[x.k] || '')}"><button class="btn ghost" type="button" data-test="${x.k}">Tes</button></div></div>`).join('');
    KEYS.forEach((x) => {
      $('#k_' + x.k).addEventListener('change', (e) => {
        S.keys[x.k] = e.target.value.trim(); AI.save();
        const d = $('#d_' + x.k); d.className = 'dot'; d.textContent = S.keys[x.k] ? 'tersimpan' : 'kosong';
        updateSetupNote();
      });
    });
    $('#keys').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-test]'); if (!b) return;
      const k = b.dataset.test; const d = $('#d_' + k);
      S.keys[k] = $('#k_' + k).value.trim(); AI.save(); updateSetupNote();
      if (!S.keys[k]) { toast('Tempel key-nya dulu'); return; }
      d.className = 'dot'; d.textContent = 'mengetes…';
      try { await AI.TESTS[k](); d.className = 'dot ok'; d.textContent = 'berfungsi'; if (k === 'gemini') { $('#o_gemimg').value = S.gemImg; $('#o_gemimgpro').value = S.gemImgPro; } }
      catch (err) { d.className = 'dot bad'; d.textContent = err.message; }
    });
  }
  const PREF_LABEL = { text: 'Menulis skrip & caption', vision: 'Membaca foto produk', image: 'Membuat gambar', edit: 'Mengedit foto produk (pakai foto asli)' };
  function renderPrefs() {
    $('#prefForm').innerHTML = Object.keys(PREF_LABEL).map((cap) => `<label>${PREF_LABEL[cap]}<select id="p_${cap}">` +
      `<option value="auto">Otomatis (urutan bawaan)</option>` +
      AI.CHAINS[cap].filter((p) => p.id !== 'pollfree').map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('') + '</select></label>').join('');
    Object.keys(PREF_LABEL).forEach((cap) => {
      const el = $('#p_' + cap); el.value = S.pref[cap] || 'auto';
      el.onchange = () => { S.pref[cap] = el.value; AI.save(); toast('Tersimpan'); };
    });
  }
  function bindOptions() {
    $('#o_paid').checked = S.allowPaid;
    $('#o_qc').value = localStorage.getItem('kd_qc') || 'retry';
    $('#o_qc').onchange = (e) => { try { localStorage.setItem('kd_qc', e.target.value); } catch (err) {} toast('Tersimpan'); };
    $('#o_paid').onchange = (e) => { S.allowPaid = e.target.checked; AI.save(); };
    $('#o_gem').value = S.gem; $('#o_groq').value = S.groq;
    $('#o_veo').value = S.veo;
    $('#o_veo').onchange = (e) => { S.veo = e.target.value || AI.DEFAULT_VEO; AI.save(); };
    $('#o_gemimgpro').value = S.gemImgPro;
    $('#o_gemimgpro').onchange = (e) => { S.gemImgPro = e.target.value || AI.DEFAULT_GEMIMG_PRO; AI.save(); };
    $('#o_gemimg').value = S.gemImg; $('#o_oai').value = S.oai; $('#o_claude').value = S.claude;
    $('#o_gemimg').onchange = (e) => { S.gemImg = e.target.value || AI.DEFAULT_GEMIMG; AI.save(); };
    $('#o_oai').onchange = (e) => { S.oai = e.target.value || AI.DEFAULT_OAI; AI.save(); };
    $('#o_claude').onchange = (e) => { S.claude = e.target.value || AI.DEFAULT_CLAUDE; AI.save(); };
    $('#o_gem').onchange = (e) => { S.gem = e.target.value || AI.DEFAULT_GEM; AI.save(); };
    $('#o_groq').onchange = (e) => { S.groq = e.target.value || AI.DEFAULT_GROQ; AI.save(); };
    $('#resetModels').onclick = () => { S.gem = AI.DEFAULT_GEM; S.groq = AI.DEFAULT_GROQ; S.gemImg = AI.DEFAULT_GEMIMG; S.gemImgPro = AI.DEFAULT_GEMIMG_PRO; S.veo = AI.DEFAULT_VEO; S.oai = AI.DEFAULT_OAI; S.claude = AI.DEFAULT_CLAUDE; AI.save(); bindOptions(); toast('Model dikembalikan'); };
  }

  /* ---------- Perkiraan saldo Gemini ---------- */
  const rp = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
  const num = (v) => parseInt(String(v).replace(/[^0-9]/g, ''), 10);
  function renderSaldo() {
    const b = AI.budget();
    const chip = $('#saldoChip');
    $('#saldoRate').value = (b && b.rate) || 16700;
    if (!b) { chip.hidden = !S.keys.gemini; chip.textContent = 'Atur saldo Gemini'; chip.classList.remove('low'); $('#saldoNow').textContent = 'Belum diatur'; $('#saldoLog').textContent = ''; return; }
    const left = b.start - (b.spent || 0);
    chip.hidden = false; chip.textContent = left > 0 ? 'Gemini ±' + rp(left) : 'Saldo Gemini habis?';
    chip.classList.toggle('low', left < b.start * 0.1);
    $('#saldoNow').textContent = 'Sisa ±' + rp(left) + ' dari ' + rp(b.start);
    const log = (b.log || []).slice(0, 8);
    $('#saldoLog').innerHTML = log.length ? '<b>Pemakaian terakhir</b><br>' + log.map((x) =>
      esc(new Date(x.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + ' · ' + esc(x.m) + ' · ' + rp(x.idr)).join('<br>') : 'Belum ada pemakaian sejak saldo diatur.';
  }
  function bindSaldo() {
    // Ketuk saldo di header: buka Pengaturan, gulir ke kotak saldo, dan langsung siap diisi.
    $('#saldoChip').addEventListener('click', () => {
      go('settings');
      setTimeout(() => {
        const box = $('#saldoBox');
        box.scrollIntoView({ block: 'start' });
        box.classList.add('flash'); setTimeout(() => box.classList.remove('flash'), 1600);
        if (!AI.budget()) $('#saldoSet').focus();
      }, 60);
    });
    $('#saldoSave').onclick = () => {
      const v = num($('#saldoSet').value); if (!(v >= 0)) { toast('Isi angka saldo dulu'); return; }
      const b = AI.budget() || {};
      AI.saveBudget({ start: v, spent: 0, rate: num($('#saldoRate').value) || b.rate || 16700, log: b.log || [] });
      $('#saldoSet').value = ''; toast('Saldo disimpan');
    };
    $('#saldoAdd').onclick = () => {
      const v = num($('#saldoTop').value); const b = AI.budget();
      if (!b) { toast('Isi sisa saldo saat ini dulu'); return; }
      if (!(v > 0)) { toast('Isi jumlah top-up'); return; }
      b.start += v; AI.saveBudget(b); $('#saldoTop').value = ''; toast('Top-up ditambahkan');
    };
    $('#saldoRate').onchange = () => { const b = AI.budget(); const v = num($('#saldoRate').value); if (b && v > 1000) { b.rate = v; AI.saveBudget(b); } };
    window.addEventListener('kd-budget', renderSaldo);
    window.addEventListener('storage', renderSaldo);
    renderSaldo();
  }

  /* ---------- Tempel teks di gambar (karosel) ---------- */
  function wrapLines(g, text, maxW) {
    const words = String(text || '').split(/\s+/); const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function drawCover(g, bmp, W, H, zoom, dx, dy) {
    const iw = bmp.videoWidth || bmp.width, ih = bmp.videoHeight || bmp.height;
    if (!iw || !ih) return;
    const k = Math.max(W / iw, H / ih) * (zoom || 1);
    const w = iw * k, h = ih * k;
    g.drawImage(bmp, (W - w) / 2 + (dx || 0), (H - h) / 2 + (dy || 0), w, h);
  }
  async function fontsReady() { try { await document.fonts.load('800 40px "Plus Jakarta Sans"'); await document.fonts.load('600 20px "Plus Jakarta Sans"'); } catch (e) {} }
  async function overlayText(blob, size, headline, body, i, n) {
    await fontsReady();
    const [W, H] = size;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bmp = await createImageBitmap(blob);
    drawCover(g, bmp, W, H);
    const grad = g.createLinearGradient(0, 0, 0, H * 0.5);
    grad.addColorStop(0, 'rgba(10,8,6,.72)'); grad.addColorStop(1, 'rgba(10,8,6,0)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H * 0.5);
    const pad = W * 0.07;
    g.fillStyle = '#fff'; g.textBaseline = 'top';
    let fs = W * 0.078; g.font = `800 ${fs}px "Plus Jakarta Sans", sans-serif`;
    let lines = wrapLines(g, headline, W - pad * 2);
    if (lines.length > 3) { fs *= 0.8; g.font = `800 ${fs}px "Plus Jakarta Sans", sans-serif`; lines = wrapLines(g, headline, W - pad * 2); }
    let y = pad;
    lines.forEach((l) => { g.fillText(l, pad, y); y += fs * 1.12; });
    const bs = W * 0.04; g.font = `600 ${bs}px "Plus Jakarta Sans", sans-serif`;
    y += bs * 0.5;
    wrapLines(g, body, W - pad * 2).slice(0, 4).forEach((l) => { g.fillText(l, pad, y); y += bs * 1.35; });
    const b = brand();
    g.font = `700 ${W * 0.03}px "Plus Jakarta Sans", sans-serif`; g.textBaseline = 'bottom';
    const tag = (b.name ? b.name + '  ·  ' : '') + (i + 1) + '/' + n;
    const tw = g.measureText(tag).width + W * 0.05;
    g.fillStyle = '#ffc72c'; roundRect(g, pad, H - pad - W * 0.06, tw, W * 0.06, W * 0.03); g.fill();
    g.fillStyle = '#181614'; g.fillText(tag, pad + W * 0.025, H - pad - W * 0.014);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* ---------- Render video slideshow di perangkat (gratis) ---------- */
  function pickMime() {
    const opts = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return opts.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
  }
  async function renderSlideshow(frames, size, brandName, progress) {
    if (!window.MediaRecorder) throw new Error('browser ini belum bisa merekam video (perbarui iOS / pakai Safari)');
    await fontsReady();
    const k = Math.min(1, 720 / Math.min(size[0], size[1]));
    const W = Math.round(size[0] * k / 2) * 2, H = Math.round(size[1] * k / 2) * 2;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    // Tiap scene: klip video AI (bila ada) atau gambar yang digerakkan pelan.
    const ac = window.APP.audioCtx || null;
    const dest = ac && frames.some((f) => f.video) ? ac.createMediaStreamDestination() : null;
    const media = await Promise.all(frames.map(async (f) => {
      if (f.video) {
        const el = document.createElement('video');
        el.playsInline = true; el.setAttribute('playsinline', ''); el.loop = true; el.preload = 'auto'; el.muted = !dest;
        el.src = URL.createObjectURL(f.video);
        const ok = await new Promise((res) => { el.onloadeddata = () => res(true); el.onerror = () => res(false); setTimeout(() => res(el.readyState >= 2), 15000); el.load(); });
        if (ok) {
          if (dest) { try { ac.createMediaElementSource(el).connect(dest); } catch (e) { el.muted = true; } }
          return { el };
        }
      }
      return { bmp: await createImageBitmap(f.blob) };
    }));
    const bmps = media.map((m) => m.el || m.bmp);
    // Kartu penutup (nama brand) termasuk dalam durasi total, jadi scene terakhir dipendekkan.
    const endCard = 1.6;
    frames = frames.map((f) => Object.assign({}, f));
    const lastF = frames[frames.length - 1];
    if (lastF.seconds > endCard + 1.5) lastF.seconds -= endCard;
    const times = []; let tot = 0;
    frames.forEach((f) => { times.push(tot); tot += f.seconds; });
    const total = tot + (lastF.seconds !== undefined ? endCard : 0); const fade = 0.45;
    const mime = pickMime();
    const vstream = c.captureStream(30);
    const stream = dest ? new MediaStream(vstream.getVideoTracks().concat(dest.stream.getAudioTracks())) : vstream;
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 5e6 } : undefined);
    const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((r) => { rec.onstop = r; });

    const playing = new Set();
    const startVid = (m) => {
      if (m.started) return; m.started = true; playing.add(m.el);
      try { m.el.currentTime = 0; } catch (e) {}
      m.el.play().catch(() => { m.el.muted = true; m.el.play().catch(() => {}); });
    };
    const drawScene = (i, t, alpha) => {
      const p = Math.min(1, Math.max(0, t / frames[i].seconds));
      g.globalAlpha = alpha;
      const m = media[i];
      if (m.el) { if (alpha >= 1 || t > 0) startVid(m); drawCover(g, m.el, W, H, 1, 0, 0); }
      else { const dir = i % 2 ? -1 : 1; drawCover(g, bmps[i], W, H, 1.04 + 0.1 * p, dir * W * 0.03 * (p - 0.5), 0); }
      g.globalAlpha = 1;
    };
    let curScene = -1;
    const drawText = (txt, t) => {
      if (!txt) return;
      const a = Math.min(1, t / 0.35);
      const fs = W * 0.072; g.font = `800 ${fs}px "Plus Jakarta Sans", sans-serif`;
      const lines = wrapLines(g, txt, W * 0.8);
      const lh = fs * 1.2; const bh = lines.length * lh + fs * 0.7;
      const y0 = H * 0.72 - bh / 2 + (1 - a) * 20;
      g.globalAlpha = a;
      g.fillStyle = '#ffc72c'; roundRect(g, W * 0.06, y0, W * 0.88, bh, fs * 0.4); g.fill();
      g.fillStyle = '#181614'; g.textAlign = 'center'; g.textBaseline = 'top';
      lines.forEach((l, j) => g.fillText(l, W / 2, y0 + fs * 0.35 + j * lh));
      g.textAlign = 'start'; g.globalAlpha = 1;
    };
    const frameAt = (t) => {
      g.fillStyle = '#181614'; g.fillRect(0, 0, W, H);
      if (t >= tot) {
        drawScene(frames.length - 1, frames[frames.length - 1].seconds, 0.35);
        const a = Math.min(1, (t - tot) / 0.4);
        g.globalAlpha = a; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `800 ${W * 0.1}px "Plus Jakarta Sans", sans-serif`; g.fillText(brandName || 'Order sekarang', W / 2, H / 2);
        g.font = `600 ${W * 0.045}px "Plus Jakarta Sans", sans-serif`; g.fillText(brandName ? 'Order sekarang' : '', W / 2, H / 2 + W * 0.1);
        g.textAlign = 'start'; g.globalAlpha = 1; return;
      }
      let i = 0; while (i < frames.length - 1 && t >= times[i + 1]) i++;
      if (i !== curScene) { if (curScene >= 0 && media[curScene].el) media[curScene].el.pause(); curScene = i; }
      const lt = t - times[i];
      drawScene(i, lt, 1);
      const rem = frames[i].seconds - lt;
      if (rem < fade && i < frames.length - 1) drawScene(i + 1, 0, 1 - rem / fade);
      drawText(frames[i].text, lt);
    };

    frameAt(0);
    rec.start(250);
    const t0 = performance.now(); let lastP = 0;
    await new Promise((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        frameAt(Math.min(t, total));
        const p = t / total;
        if (progress && p - lastP >= 0.25 && p < 1) { lastP = p; progress(p); }
        if (t >= total) resolve(); else setTimeout(tick, 1000 / 30);
      };
      tick();
    });
    rec.stop();
    await done;
    playing.forEach((el) => { el.pause(); URL.revokeObjectURL(el.src); });
    vstream.getTracks().forEach((tr) => tr.stop());
    return new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] });
  }

  /* ---------- Tanya AI ----------
     Obrolan gratis: AI diberi ringkasan data app (profil brand, katalog produk & varian, daftar hasil)
     supaya jawabannya spesifik ke produkmu. Untuk tren, AI mencari di Google/web dan menyertakan sumbernya.
     Riwayat obrolan disimpan di HP (localStorage kd_chat) dan ikut di file backup. */
  const CHAT_KEY = 'kd_chat';
  const chatLoad = () => { try { return JSON.parse(localStorage.getItem(CHAT_KEY) || '[]'); } catch (e) { return []; } };
  function chatStore(list) {
    list = list.slice(-150);
    // Gambar kecil hanya disimpan untuk 20 pesan terakhir supaya penyimpanan tidak penuh.
    list.forEach((m, i) => { if (i < list.length - 20) delete m.thumb; });
    for (let n = 0; n < 5; n++) {
      try { localStorage.setItem(CHAT_KEY, JSON.stringify(list)); return; }
      catch (e) { list = list.slice(Math.floor(list.length / 3)); list.forEach((m) => delete m.thumb); }
    }
  }
  let chatMsgs = chatLoad(), chatBusy = false, chatImg = null; // chatImg = { dataUrl, thumb }
  const WF_NAME = () => Object.fromEntries((window.WORKFLOWS || []).map((w) => [w.id, w.title]));
  const SEARCH_RE = /tren|trend|viral|terbaru|terkini|minggu ini|bulan ini|tahun ini|sekarang|lagi ram[ea]i|hits|kekinian|update|berita|instagram|tiktok|youtube|reels|kompetitor|pesaing|harga pasar|musim|lebaran|ramadhan|natal|tahun baru|20\d\d/i;

  async function chatContext() {
    const b = brand();
    const L = [];
    const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    L.push('Hari ini: ' + today + '.');
    const bf = [['Nama brand', b.name], ['Produk utama', b.product], ['Target pembeli', b.target], ['Gaya visual', b.style], ['Warna brand', b.colors], ['Gaya bahasa', b.tone]].filter((x) => x[1]);
    L.push('PROFIL BRAND: ' + (bf.length ? bf.map((x) => x[0] + ': ' + x[1]).join('; ') : 'belum diisi (sarankan mengisinya di Pengaturan).'));
    const prods = await prodAll();
    if (prods.length) {
      L.push('KATALOG PRODUK (' + prods.length + '):');
      prods.slice(0, 25).forEach((p) => {
        const vs = (p.variants || []).map((v) => {
          const n = Object.keys(v.slots || {}).length || (v.photos || []).length;
          return (v.name || 'tanpa nama') + (v.color_id ? ' (' + v.color_id.trim().slice(0, 80) + ')' : '') + (v.fixed ? ', Fix' : ', belum Fix') + ', ' + n + ' foto';
        });
        L.push('- ' + (p.name || 'Produk') + (p.type ? ' [' + p.type + ']' : '') + ': ' + (p.shape_id || '').trim().slice(0, 300) + (p.notes ? ' Catatan: ' + p.notes.trim().slice(0, 150) : '') + (vs.length ? ' | Varian: ' + vs.join('; ') : ''));
      });
    } else L.push('KATALOG PRODUK: belum ada produk di Foto produk master.');
    const items = await dbAll();
    if (items.length) {
      const names = WF_NAME(), per = {};
      items.forEach((it) => { const k = names[it.wf] || it.wf || 'lainnya'; per[k] = (per[k] || 0) + 1; });
      L.push('HASIL DESAIN TERSIMPAN (' + items.length + '): ' + Object.entries(per).map(([k, n]) => k + ' ' + n).join(', ') + '.');
      L.push('Hasil terbaru: ' + items.slice(0, 15).map((it) => (it.title || it.kind) + ' (' + (names[it.wf] || it.wf || '-') + ', ' + new Date(it.created).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ')').join('; ') + '.');
    } else L.push('HASIL DESAIN TERSIMPAN: belum ada.');
    L.push('Menu di app Kang Design: Foto produk master; ' + (window.WORKFLOWS || []).map((w) => w.title).join('; ') + '.');
    return L.join('\n');
  }
  const CHAT_RULES = 'Kamu "Tanya AI" di app Kang Design: teman sharing dan konsultan konten untuk pemilik brand sandal (fashion alas kaki) di Indonesia. ' +
    'Bahasa: Indonesia santai, akrab, to the point, seperti teman yang paham marketing & desain. Jawab ringkas dulu, detail kalau diminta. ' +
    'Pakai data brand, katalog produk, dan hasil desain di bawah supaya saranmu spesifik (sebut nama produk/varian yang cocok). ' +
    'Untuk ide karosel: beri hook slide 1, isi tiap slide (teks singkat + arahan visual), CTA, caption, dan hashtag; sarankan menu app yang bisa dipakai untuk membuatnya. ' +
    'Kalau diberi foto desain, nilai dengan jujur: yang sudah bagus, yang perlu diperbaiki, dan saran konkret. ' +
    'Soal tren: kalau ada hasil pencarian, rangkum yang relevan untuk sandal/alas kaki di Indonesia, sebut tanggal/waktunya, dan jangan mengarang angka, nama akun, atau tren. ' +
    'Kalau tidak sedang mencari di internet, katakan bahwa info tren itu dari pengetahuan umum dan bisa sudah lewat. ' +
    'Jangan pakai tabel. Boleh pakai **tebal** dan daftar berpoin.';

  // Teks AI → HTML aman: hanya tebal, judul kecil, daftar, dan tautan https.
  function md(t) {
    const link = (s) => s.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (m, a, u) => '<a href="' + u + '" target="_blank" rel="noopener">' + a + '</a>')
      .replace(/(^|[\s(])(https:\/\/[^\s<)]+)/g, (m, p, u) => p + '<a href="' + u + '" target="_blank" rel="noopener">' + u.replace(/^https:\/\/(www\.)?/, '').slice(0, 40) + '</a>');
    const inline = (s) => link(esc(s)).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*([^*\s][^*]*)\*(?=\W|$)/g, '$1<i>$2</i>');
    let html = '', inList = false;
    String(t || '').replace(/\r/g, '').split('\n').forEach((line) => {
      const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
      if (li) {
        if (!inList) { html += '<ul>'; inList = true; }
        const num = /^\s*(\d+)[.)]/.exec(line);
        html += '<li' + (num ? ' data-n="' + num[1] + '." class="num"' : '') + '>' + inline(li[1]) + '</li>';
        return;
      }
      if (inList) { html += '</ul>'; inList = false; }
      const h = /^\s*#{1,4}\s+(.*)$/.exec(line);
      if (h) html += '<p class="h">' + inline(h[1]) + '</p>';
      else if (line.trim()) html += '<p>' + inline(line) + '</p>';
    });
    if (inList) html += '</ul>';
    return html;
  }
  function chatBubble(m) {
    const src = (m.sources || []).length ? '<div class="chat-src"><b>Sumber:</b>' + m.sources.slice(0, 8).map((s, i) => '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + (i + 1) + '. ' + esc(String(s.title).slice(0, 60)) + '</a>').join('') + '</div>' : '';
    const meta = m.role === 'assistant' && m.provider ? '<small class="chat-meta">' + esc(m.provider) + (m.searched ? ' · cari internet' : '') + (m.paid ? ' · berbayar' : /gratis/.test(m.provider) ? '' : ' · gratis') + '</small>' : '';
    const img = m.thumb ? '<img src="' + esc(m.thumb) + '" alt="foto terlampir">' : (m.hadImg ? '<small class="muted">[foto]</small>' : '');
    return '<div class="msg ' + (m.role === 'user' ? 'me' : 'ai') + (m.err ? ' err' : '') + '">' + img + (m.role === 'user' ? '<p>' + esc(m.text).replace(/\n/g, '<br>') + '</p>' : md(m.text)) + src + meta + '</div>';
  }
  async function chatQuickChips() {
    const box = $('#chatQuick');
    if (chatMsgs.length) { box.innerHTML = ''; return; }
    const b = brand();
    const seg = (b.product || 'sandal').split(',')[0].trim();
    const fix = (await prodAll()).find((p) => (p.variants || []).some((v) => v.fixed));
    const chips = [
      ['Tren ' + seg + ' yang lagi ramai minggu ini apa saja?', ''],
      [fix ? 'Ide karosel Instagram untuk ' + fix.name + ' minggu ini dong' : 'Ide karosel Instagram yang cocok untuk brandku minggu ini dong', ''],
      ['Gimana menurutmu desain ini? Apa yang perlu diperbaiki?', 'last'],
      ['Caption & hashtag sandal yang lagi efektif di TikTok sekarang?', '']
    ];
    box.innerHTML = '<small class="muted">Contoh pertanyaan:</small>' + chips.map((c, i) => '<button type="button" class="chip-q" data-q="' + i + '">' + esc(c[0]) + (c[1] ? ' <small>(lampirkan hasil terakhir)</small>' : '') + '</button>').join('');
    box.onclick = async (e) => {
      const q = e.target.closest('[data-q]'); if (!q) return;
      const c = chips[+q.dataset.q];
      if (c[1] === 'last') {
        const last = (await dbAll()).find((it) => it.kind === 'image');
        if (!last) { toast('Belum ada hasil gambar di galeri'); return; }
        await chatAttach(last.blob);
      }
      $('#chatIn').value = c[0]; chatSend();
    };
  }
  function renderChat() {
    const list = $('#chatList');
    list.innerHTML = chatMsgs.length ? chatMsgs.map(chatBubble).join('') : '<div class="chat-empty">Halo! Aku sudah baca profil brand, katalog produk, dan daftar hasil desainmu. Mau ngobrolin apa hari ini? Tren, ide konten, atau minta pendapat soal desain?</div>';
    chatQuickChips();
    const co = AI.chatOpt();
    $('#c_first').value = co.first; $('#c_search').value = co.search; $('#c_paid').checked = co.paid;
    const miss = [];
    if (!S.keys.geminiFree) miss.push('"Gemini gratis (khusus Tanya AI)"');
    if (!S.keys.groq) miss.push('"Groq"');
    $('#chatKeysNote').innerHTML = miss.length ? 'Supaya gratis dan ada cadangan, isi key ' + miss.join(' dan ') + ' di <a href="#settings" data-go="settings">Pengaturan → API key</a>.' : 'Key gratis lengkap: Gemini gratis + Groq (ChatGPT open-source).';
    if (miss.length === 2) $('#chatSet').open = true;
    requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
  }
  async function chatAttach(fileOrBlob) {
    try {
      const big = await prepPhoto(fileOrBlob, 1024), small = await prepPhoto(fileOrBlob, 240);
      chatImg = { dataUrl: big.dataUrl, thumb: small.dataUrl };
      $('#chatAtt').hidden = false;
      $('#chatAtt').innerHTML = '<img src="' + esc(small.dataUrl) + '" alt=""><span>Foto terlampir</span><button type="button" class="btn ghost sm" id="chatAttX">Hapus</button>';
      $('#chatAttX').onclick = () => { chatImg = null; $('#chatAtt').hidden = true; };
    } catch (e) { toast('Foto tidak bisa dibaca'); }
  }
  // job (opsional, dari tombol khusus seperti audit kompetitor) = { show, prompt, search, urls, temperature, waitText, after(out) → teks }
  async function chatSend(job) {
    const inp = $('#chatIn');
    const text = job ? job.show : inp.value.trim();
    if (chatBusy || (!text && !chatImg)) return;
    chatBusy = true; $('#chatSend').disabled = true; $('#compBtn').disabled = true;
    const co = AI.chatOpt();
    const search = job ? !!job.search : co.search === 'always' || (co.search === 'auto' && SEARCH_RE.test(text));
    const img = job ? null : chatImg;
    if (!job) { chatImg = null; $('#chatAtt').hidden = true; }
    const um = { role: 'user', text: text || 'Gimana menurutmu foto ini?', t: Date.now() };
    if (img) { um.thumb = img.thumb; um.hadImg = true; }
    chatMsgs.push(um); chatStore(chatMsgs);
    if (!job) { inp.value = ''; inp.style.height = ''; }
    renderChat();
    const wait = document.createElement('div'); wait.className = 'msg ai wait';
    wait.innerHTML = '<span class="spin"></span> <span>' + (job && job.waitText ? job.waitText : search ? 'Mencari di internet…' : 'Berpikir…') + '</span>';
    $('#chatList').appendChild(wait); window.scrollTo(0, document.body.scrollHeight);
    try {
      const system = CHAT_RULES + '\n\n' + await chatContext();
      // 20 pesan terakhir saja; foto hanya dikirim untuk pesan yang baru ini.
      const hist = chatMsgs.filter((m) => !m.err).slice(-20).map((m) => ({ role: m.role, text: (m.hadImg && m !== um ? '[melampirkan foto] ' : '') + m.text }));
      if (img) hist[hist.length - 1].images = [img.dataUrl];
      if (job) hist[hist.length - 1].text = job.prompt;
      const out = await AI.chat({ system, messages: hist, search, urls: !!(job && job.urls), freeOnly: !!(job && job.freeOnly), temperature: job ? job.temperature : undefined }, (name) => { wait.lastChild.textContent = name + (search ? ' sedang mencari…' : ' sedang menjawab…'); });
      let txt = job && job.after ? job.after(out) : out.text;
      if (search && !out.searched) txt += '\n\n*Catatan: pencarian internet sedang tidak tersedia (kuota gratis habis), jadi jawaban ini dari pengetahuan umum AI dan bisa sudah tidak terbaru.*';
      chatMsgs.push({ role: 'assistant', text: txt, sources: out.sources || [], provider: out.provider + (out.model ? ' (' + out.model.replace(/^openai\//, '') + ')' : ''), searched: !!out.searched, paid: out.paid, t: Date.now() });
    } catch (e) {
      chatMsgs.push({ role: 'assistant', err: true, text: 'Maaf, belum bisa menjawab: ' + e.message, t: Date.now() });
    }
    chatStore(chatMsgs); chatBusy = false; $('#chatSend').disabled = false; $('#compBtn').disabled = false;
    renderChat();
  }

  /* ---------- Cek perkembangan kompetitor ----------
     Satu tombol di Tanya AI: AI membuka halaman toko resmi kompetitor di Tokopedia (alat url_context Gemini,
     ditambah Google Search), mengambil angka yang benar-benar terlihat, lalu membandingkannya dengan
     catatan cek sebelumnya. Tiap hasil cek disimpan sebagai "catatan" (localStorage kd_comphist) supaya
     cek berikutnya bisa bilang apa yang naik/turun. Catatan pertama = audit manual 18 Des 2026.
     Link Shopee & TikTok ikut dicoba, tapi biasanya ditolak situsnya (butuh login/JavaScript). */
  const COMP_KEY = 'kd_comp', COMP_HIST = 'kd_comphist';
  const COMP_DEFAULT = [
    { name: 'Saoki', toped: 'https://www.tokopedia.com/saoki', shopee: 'https://s.shopee.co.id/907d3snDXS', tiktok: 'https://vt.tiktok.com/ZS9ayJWTxrTsa-P237K/' },
    { name: 'Kurva Footwear', toped: 'https://www.tokopedia.com/kurvafootwear', shopee: 'https://s.shopee.co.id/BWEXgieHG', tiktok: 'https://vt.tiktok.com/ZS9ayeR137jyF-3IbPb/' },
    { name: 'Boehajj', toped: 'https://www.tokopedia.com/boehajj', shopee: 'https://s.shopee.co.id/3LTGJav2Yk', tiktok: 'https://vt.tiktok.com/ZS9ayekmceFWe-nymKR/' }
  ];
  const COMP_BASE = { date: '2026-12-18', src: 'audit awal (manual)', shops: [
    { name: 'Saoki', rating: '4.9', rating_count: '1.265', total_sold: '19rb (mayoritas sandal dewasa)', kids_price: 'Rp198.000–235.000 (coret Rp250.000–470.000)', top_kids: 'Arcil Black 500+, model anak lain 6–60', kids_models: 'Arcil, Locil, Khancil, Primcil (hitam/putih/coklat)', promo: 'harga coret, Pakai Bonus, Hemat s.d 8%, GoPayLater cicil 0%', video: 'ada di 2 SKU Arcil' },
    { name: 'Kurva Footwear', rating: '4.9', rating_count: '405', total_sold: '3.726', kids_price: 'Rp132.000 (coret Rp220.000, -40%)', top_kids: 'LEONS Moss Grey 1rb+, Full Black 750+, Navy 250+, Black Grey 100+, Tan 100+', kids_models: 'LEONS, ARLOT', promo: 'coret 40%, Bisa COD', video: 'tidak terlihat' },
    { name: 'Boehajj', rating: '4.9', rating_count: '1.491', total_sold: '9.758', kids_price: 'Rp179.000–217.000 (coret Rp299.000–349.000)', top_kids: 'Nobu Tan clogs 500+, Nobu Black 250+, Aoki Black 100+, Gia Brown 100+', kids_models: 'Aoki, Kato, Nobu, Luca, Saint, Kai, Gia, boots', promo: 'coret 30–40%', video: 'tidak terlihat' }
  ] };
  const compList = () => { try { const v = JSON.parse(localStorage.getItem(COMP_KEY) || 'null'); return Array.isArray(v) && v.length ? v : COMP_DEFAULT; } catch (e) { return COMP_DEFAULT; } };
  const compHist = () => { try { const v = JSON.parse(localStorage.getItem(COMP_HIST) || 'null'); return Array.isArray(v) && v.length ? v : [COMP_BASE]; } catch (e) { return [COMP_BASE]; } };
  function compHistAdd(snap) {
    const h = compHist(); h.push(snap);
    try { localStorage.setItem(COMP_HIST, JSON.stringify(h.slice(-30))); } catch (e) {}
  }
  const shortName = (s) => String(s || '').toLowerCase().replace(/footwear|official|store|\.id/g, '').replace(/[^a-z0-9]/g, '');
  function compPrompt(list, prev) {
    const today = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const L = [];
    L.push('TUGAS: cek perkembangan kompetitor hari ini (' + today + ') berdasarkan DATA ASLI dari toko resmi mereka di Tokopedia (satu sistem dengan TikTok Shop).');
    L.push('Buka setiap link di bawah dengan alat baca URL. Kalau halaman toko kurang lengkap, cari juga di Google (misalnya "site:tokopedia.com <nama toko> sandal anak") dan buka halaman produk anak yang ketemu.');
    L.push('');
    list.forEach((c) => {
      const t = (c.toped || '').replace(/\/+$/, '');
      L.push('- ' + c.name + ': ' + [t, t && t + '/product', t && t + '/review', c.shopee, c.tiktok].filter(Boolean).join(' , '));
    });
    L.push('');
    L.push('Fokus produk ANAK (sandal/sepatu anak). Ambil: rating toko & jumlah rating, total terjual toko, harga jual produk anak (dan harga coret), produk anak terlaris + label terjualnya (mis. "500+"), model anak baru, promo/voucher yang terlihat, ada tidaknya video produk.');
    L.push('ATURAN KEJUJURAN: tulis hanya angka yang benar-benar terbaca dari halaman/sumber. Kalau tidak terbaca, tulis "tidak terbaca". Jangan menebak atau mengarang angka, nama produk, atau promo. Link Shopee & TikTok sering ditolak; kalau gagal, sebutkan saja.');
    L.push('');
    if (prev) {
      L.push('DATA CEK SEBELUMNYA (' + prev.date + (prev.src ? ', ' + prev.src : '') + '):');
      L.push(JSON.stringify(prev.shops));
      L.push('Bandingkan data hari ini dengan data sebelumnya: sebut apa yang naik, turun, tetap, baru muncul, atau hilang, lengkap dengan angka lama → angka baru.');
    } else L.push('Belum ada data cek sebelumnya; ini jadi data awal.');
    L.push('');
    L.push('FORMAT JAWABAN (bahasa Indonesia santai, tanpa tabel):');
    L.push('**Ringkasan perubahan** (maks 4 poin paling penting sejak cek sebelumnya)');
    L.push('Lalu satu bagian per toko (judul = nama toko): angka hari ini, dan tanda ⬆️ ⬇️ ➖ 🆕 untuk perubahannya.');
    L.push('**Artinya untuk brandku**: 3 aksi konkret minggu ini, sebut nama produk/varian di katalogku yang cocok.');
    L.push('**Yang belum bisa dicek**: link/data yang gagal dibuka.');
    L.push('PALING AKHIR, tambahkan blok ```json berisi data hari ini dengan bentuk persis: {"shops":[{"name":"","rating":"","rating_count":"","total_sold":"","kids_price":"","top_kids":"","kids_models":"","promo":"","video":""}]} satu objek per toko, nilai berupa teks, isi "tidak terbaca" kalau tidak ada datanya. Blok ini untuk disimpan app, jangan dijelaskan.');
    return L.join('\n');
  }
  function compRun() {
    if (chatBusy) return;
    const list = compList();
    const hist = compHist(), prev = hist[hist.length - 1];
    // Cek kompetitor selalu gratis: hanya key "Gemini gratis" (project tanpa billing) dan Groq.
    const gemFree = S.keys.geminiFree && S.keys.geminiFree !== S.keys.gemini;
    if (!gemFree && !S.keys.groq) {
      chatMsgs.push({ role: 'assistant', err: true, text: (S.keys.geminiFree ? 'Key "Gemini gratis" kamu sama dengan key Gemini berbayar, jadi pemakaiannya akan ditagih.' : 'Cek kompetitor hanya memakai AI gratis, dan key gratisnya belum diisi.') + ' Isi key **Gemini gratis (khusus Tanya AI)** dari project Google baru tanpa billing di Pengaturan → API key. Supaya tidak ada biaya, cek kompetitor tidak pernah memakai key berbayar.', t: Date.now() });
      chatStore(chatMsgs); renderChat(); return;
    }
    chatSend({
      show: 'Cek perkembangan kompetitor: ' + list.map((c) => c.name).join(', '),
      prompt: compPrompt(list, prev), search: true, urls: true, freeOnly: true, temperature: 0.2,
      waitText: 'Membuka toko ' + list.map((c) => c.name).join(', ') + ' di Tokopedia… (bisa 1–2 menit)',
      after: (out) => {
        let txt = out.text;
        const m = /```(?:json)?\s*(\{[\s\S]*\})\s*```\s*$/i.exec(txt) || /```(?:json)?\s*(\{[\s\S]*?"shops"[\s\S]*\})\s*```/i.exec(txt);
        let saved = false;
        if (m) {
          txt = txt.replace(m[0], '').trim();
          try {
            const j = JSON.parse(m[1]);
            const shops = (j.shops || []).filter((x) => x && x.name);
            // Simpan hanya kalau ada angka yang benar-benar terbaca, supaya catatan lama tidak tertimpa data kosong.
            const real = shops.filter((x) => ['rating_count', 'total_sold', 'kids_price', 'top_kids'].some((k) => x[k] && !/tidak terbaca|^-?$/i.test(String(x[k]).trim())));
            if (real.length) {
              // Toko yang gagal dibaca hari ini memakai catatan lama, supaya perbandingan berikutnya tetap ada patokannya.
              const keep = (prev.shops || []).filter((o) => !real.some((x) => shortName(x.name) === shortName(o.name))).map((o) => Object.assign({}, o, { stale: prev.date }));
              compHistAdd({ date: new Date().toISOString().slice(0, 10), src: out.provider, shops: real.concat(keep) });
              saved = true;
            }
          } catch (e) {}
        }
        const bad = (out.opened || []).filter((u) => !u.ok).map((u) => u.url);
        const okN = (out.opened || []).filter((u) => u.ok).length;
        if (out.opened && out.opened.length) txt += '\n\n*Link yang berhasil dibuka AI: ' + okN + ' dari ' + out.opened.length + '.' + (bad.length ? ' Gagal: ' + bad.map((u) => u.replace(/^https:\/\/(www\.)?/, '')).join(', ') + '.' : '') + '*';
        else if (out.searched) txt += '\n\n*Data diambil lewat pencarian web (AI cadangan tidak bisa membuka link toko secara langsung), jadi cek ulang angka pentingnya di Tokopedia.*';
        txt += saved ? '\n\n*Data hari ini disimpan. Cek berikutnya akan dibandingkan dengan hari ini.*' : '\n\n*Data hari ini tidak disimpan karena angkanya tidak terbaca, jadi cek berikutnya tetap dibandingkan dengan data ' + prev.date + '.*';
        return txt;
      }
    });
  }
  function compEditor() {
    const box = $('#compPanel');
    if (!box.hidden) { box.hidden = true; return; }
    const list = compList(), hist = compHist();
    box.innerHTML = '<p class="muted" style="margin:0 0 6px">Satu baris per kompetitor: <b>Nama | link toko Tokopedia | link Shopee | link TikTok</b>. Link Tokopedia yang paling penting (Shopee & TikTok biasanya menolak dibuka AI).</p>' +
      '<textarea id="compTxt" rows="5" spellcheck="false">' + esc(list.map((c) => [c.name, c.toped, c.shopee, c.tiktok].map((x) => x || '').join(' | ')).join('\n')) + '</textarea>' +
      '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn sm" id="compSave">Simpan</button><button type="button" class="btn ghost sm" id="compReset">Kembalikan bawaan</button></div>' +
      '<small class="muted" style="display:block;margin-top:8px">Catatan cek tersimpan: ' + hist.slice(-6).reverse().map((h) => esc(new Date(h.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })) + (/manual/.test(h.src || '') ? ' (audit awal)' : '')).join(', ') + '. Cek berikutnya dibandingkan dengan yang paling baru.</small>';
    box.hidden = false;
    $('#compSave').onclick = () => {
      const rows = $('#compTxt').value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((r) => r[0]);
      if (!rows.length) { toast('Isi minimal satu kompetitor'); return; }
      const bad = rows.find((r) => r[1] && !/^https:\/\//.test(r[1]));
      if (bad) { toast('Link ' + bad[0] + ' harus diawali https://'); return; }
      localStorage.setItem(COMP_KEY, JSON.stringify(rows.map((r) => ({ name: r[0], toped: r[1] || '', shopee: r[2] || '', tiktok: r[3] || '' }))));
      box.hidden = true; toast('Daftar kompetitor tersimpan');
    };
    $('#compReset').onclick = () => { localStorage.removeItem(COMP_KEY); box.hidden = true; compEditor(); toast('Kembali ke Saoki, Kurva, Boehajj'); };
  }
  function bindChat() {
    $('#chatForm').onsubmit = (e) => { e.preventDefault(); chatSend(); };
    $('#compBtn').onclick = compRun;
    $('#compSet').onclick = compEditor;
    const inp = $('#chatIn');
    inp.addEventListener('input', () => { inp.style.height = ''; inp.style.height = Math.min(160, inp.scrollHeight) + 'px'; });
    $('#chatFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) chatAttach(f); };
    const setOpt = (k, v) => { const o = AI.chatOpt(); o[k] = v; AI.saveChatOpt(o); toast('Tersimpan'); };
    $('#c_first').onchange = (e) => setOpt('first', e.target.value);
    $('#c_search').onchange = (e) => setOpt('search', e.target.value);
    $('#c_paid').onchange = (e) => setOpt('paid', e.target.checked);
    let arm = false;
    $('#chatNew').onclick = () => {
      if (!chatMsgs.length) return;
      if (!arm) { arm = true; $('#chatNew').textContent = 'Ketuk lagi untuk hapus'; setTimeout(() => { arm = false; $('#chatNew').textContent = 'Obrolan baru'; }, 3000); return; }
      arm = false; $('#chatNew').textContent = 'Obrolan baru';
      chatMsgs = []; chatStore(chatMsgs); renderChat();
    };
    $('#vAsk').onclick = async () => {
      if (!viewing || viewing.kind !== 'image') { toast('Hanya untuk gambar'); return; }
      const blob = viewing.blob; $('#vClose').onclick(); go('chat');
      await chatAttach(blob);
      if (!$('#chatIn').value) $('#chatIn').value = 'Gimana menurutmu desain ini? Apa yang perlu diperbaiki?';
      $('#chatIn').focus();
    };
  }

  /* ---------- Backup & pulihkan ----------
     iPhone tidak mengizinkan app web menulis file sendiri di latar belakang.
     Jadi file backup disiapkan dulu, lalu satu ketukan membuka lembar Bagikan → Simpan ke File. */
  const BK_KEY = 'kd_backup';
  const bkState = () => { try { return Object.assign({ remind: true, media: true, keys: false }, JSON.parse(localStorage.getItem(BK_KEY) || '{}')); } catch (e) { return { remind: true, media: true, keys: false }; } };
  const bkSave = (st) => { try { localStorage.setItem(BK_KEY, JSON.stringify(st)); } catch (e) {} };
  const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  let bkFileCache = null;
  async function prepareBackup() {
    const st = bkState();
    const ls = {};
    ['kd_settings', 'kd_brand', 'kd_budget', 'kd_lastprod', 'kd_qc', 'kd_tidy', 'kd_chat', 'kd_chatopt', 'kd_comp', 'kd_comphist'].forEach((k) => { const v = localStorage.getItem(k); if (v) ls[k] = v; });
    if (ls.kd_settings && !st.keys) { try { const o = JSON.parse(ls.kd_settings); o.keys = {}; ls.kd_settings = JSON.stringify(o); } catch (e) {} }
    const items = [];
    if (st.media) for (const it of await dbAll()) items.push({ kind: it.kind, title: it.title, wf: it.wf, created: it.created, data: await blobToDataURL(it.blob) });
    // Katalog produk selalu ikut (foto master penting & ukurannya kecil).
    const products = [];
    for (const p of await prodAll()) {
      products.push(Object.assign({}, p, { variants: await Promise.all((p.variants || []).map((v) => slotsConv(migrate(Object.assign({}, v, { slots: Object.assign({}, v.slots) })), blobToDataURL))) }));
    }
    const data = { app: 'kang-design', version: 2, created: Date.now(), withKeys: !!st.keys, localStorage: ls, items, products };
    const d = new Date(); const pad = (n) => String(n).padStart(2, '0');
    const name = 'kangdesign-backup-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
    bkFileCache = new File([JSON.stringify(data)], name, { type: 'application/json' });
    return bkFileCache;
  }
  async function deliverBackup(file) {
    // Dipanggil langsung dari ketukan supaya iPhone mau membuka lembar Bagikan.
    let ok = false;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Backup Kang Design' }); ok = true; }
      catch (e) { if (e.name === 'AbortError') return false; }
    }
    if (!ok) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); ok = true; }
    const st = bkState(); st.last = Date.now(); bkSave(st); bkFileCache = null;
    renderBackup(); $('#bkBanner').hidden = true; toast('Backup tersimpan');
    return true;
  }
  const mb = (n) => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';
  function renderBackup() {
    const st = bkState();
    $('#bkLast').textContent = st.last ? 'Backup terakhir: ' + new Date(st.last).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Belum pernah backup';
    $('#bkRemind').checked = st.remind; $('#bkMedia').checked = st.media; $('#bkKeys').checked = st.keys;
  }
  async function bindBackup() {
    renderBackup();
    ['remind', 'media', 'keys'].forEach((k) => {
      $('#bk' + k[0].toUpperCase() + k.slice(1)).onchange = (e) => { const st = bkState(); st[k] = e.target.checked; bkSave(st); bkFileCache = null; resetGo(); };
    });
    const bkGo = $('#bkGo');
    const resetGo = () => { bkGo.disabled = false; bkGo.textContent = 'Backup sekarang'; };
    bkGo.onclick = async () => {
      if (bkFileCache) { await deliverBackup(bkFileCache); resetGo(); return; }
      bkGo.disabled = true; bkGo.innerHTML = '<span class="spin"></span> Menyiapkan file…';
      try {
        const f = await prepareBackup();
        bkGo.disabled = false; bkGo.textContent = 'Simpan file backup (' + mb(f.size) + ')';
        $('#bkMsg').textContent = 'File siap. Ketuk tombol di atas, pilih "Simpan ke File", lalu folder backup-mu.';
      } catch (e) { resetGo(); $('#bkMsg').textContent = 'Gagal menyiapkan backup: ' + e.message; }
    };
    // Pulihkan: ketuk dua kali untuk konfirmasi supaya tidak tertimpa tanpa sengaja.
    $('#bkFile').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.app !== 'kang-design') throw new Error('ini bukan file backup Kang Design');
        const when = new Date(data.created).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        $('#bkMsg').innerHTML = '';
        const msg = document.createElement('span'); msg.textContent = 'Backup tanggal ' + when + ' berisi ' + (data.products || []).length + ' produk katalog, ' + (data.items || []).length + ' hasil' + (data.withKeys ? ' dan API key' : '') + '. Pengaturan di HP ini akan diganti. ';
        const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'btn sun'; yes.textContent = 'Ya, pulihkan';
        $('#bkMsg').append(msg, yes);
        yes.onclick = async () => {
          yes.disabled = true; yes.innerHTML = '<span class="spin"></span> Memulihkan…';
          const cur = (() => { try { return JSON.parse(localStorage.getItem('kd_settings') || '{}'); } catch (e2) { return {}; } })();
          Object.entries(data.localStorage || {}).forEach(([k, v]) => {
            if (k === 'kd_settings' && !data.withKeys) { try { const o = JSON.parse(v); o.keys = cur.keys || {}; v = JSON.stringify(o); } catch (e2) {} }
            localStorage.setItem(k, v);
          });
          const have = new Set((await dbAll()).map((x) => x.created + '|' + x.title));
          let n = 0;
          for (const it of data.items || []) {
            if (have.has(it.created + '|' + it.title)) continue;
            const blob = await (await fetch(it.data)).blob();
            await dbPut({ kind: it.kind, title: it.title, wf: it.wf, created: it.created, blob }); n++;
          }
          // Produk dengan id yang sama diganti versi dari backup; produk lain di HP ini tetap ada.
          let np = 0;
          for (const p of data.products || []) {
            const variants = [];
            const toBlob = async (d) => (await fetch(d)).blob();
            for (const v of p.variants || []) {
              const x = Object.assign({}, v);
              // backup versi 17 masih berupa daftar foto
              if (x.photos) { x.photos = await Promise.all(x.photos.map(toBlob)); x.cuts = await Promise.all((x.cuts || []).map((d) => (d ? toBlob(d) : null))); }
              variants.push(await slotsConv(migrate(x), toBlob));
            }
            await prodPut(Object.assign({}, p, { variants })); np++;
          }
          $('#bkMsg').textContent = 'Berhasil dipulihkan (' + np + ' produk, ' + n + ' hasil ditambahkan). App dimuat ulang…';
          setTimeout(() => location.reload(), 1200);
        };
      } catch (err) { $('#bkMsg').textContent = 'File tidak bisa dipulihkan: ' + err.message; }
    };
    // Pengingat mingguan saat app dibuka.
    const st = bkState();
    const hasData = Object.values(S.keys).some(Boolean) || localStorage.getItem('kd_brand') || (await dbAll()).length || (await prodAll()).length;
    if (st.remind && hasData && (!st.last || Date.now() - st.last >= 7 * 864e5)) {
      if (st.snooze && Date.now() < st.snooze) return;
      const banner = $('#bkBanner'), bgo = $('#bkBannerGo');
      banner.hidden = false; bgo.disabled = true;
      $('#bkBannerTxt').textContent = st.last ? 'Backup terakhir ' + Math.floor((Date.now() - st.last) / 864e5) + ' hari lalu. Simpan ke folder backup di app File.' : 'Belum pernah backup. Simpan data app ke folder backup di app File.';
      try { const f = await prepareBackup(); bgo.disabled = false; bgo.textContent = 'Backup sekarang (' + mb(f.size) + ')'; }
      catch (e) { bgo.disabled = false; bgo.textContent = 'Buka pengaturan backup'; bgo.onclick = () => go('settings'); }
      bgo.onclick = bgo.onclick || (async () => { if (bkFileCache) await deliverBackup(bkFileCache); else go('settings'); });
      $('#bkBannerLater').onclick = () => { const s2 = bkState(); s2.snooze = Date.now() + 864e5; bkSave(s2); banner.hidden = true; };
    }
  }

  /* ---------- Mulai ---------- */
  window.APP = { brand, overlayText, renderSlideshow, toast, cutout };
  renderHome(); renderKeys(); renderPrefs(); bindBrand(); bindOptions(); bindSaldo(); bindChat(); bindBackup();
  go(location.hash.slice(1) || 'home');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
    // Saat versi baru aktif, muat ulang sekali agar tampilan baru langsung dipakai.
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && !running) { reloaded = true; location.reload(); } });
  }
  $('#forceUpdate').onclick = async () => {
    toast('Memuat versi terbaru…');
    try {
      const regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : [];
      await Promise.all(regs.map((r) => r.unregister()));
      if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); }
    } catch (e) {}
    location.replace(location.pathname + '?u=' + Date.now() + '#settings');
  };
}
