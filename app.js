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
  const VIEWS = ['home', 'run', 'results', 'settings'];
  function go(name) {
    if (!VIEWS.includes(name)) name = 'home';
    VIEWS.forEach((v) => { $('#v-' + v).hidden = v !== name; });
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === name || (name === 'run' && b.dataset.go === 'home')));
    if (name === 'results') renderGallery();
    if (name === 'home') updateSetupNote();
    window.scrollTo(0, 0);
    if (name !== 'run' && location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  }
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go); }
  });
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));

  /* ---------- Ilustrasi kartu workflow ---------- */
  const sandal = (x, y, r, sole, strap) =>
    `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-22" y="-56" width="44" height="112" rx="22" fill="#181614"/><rect x="-17" y="-51" width="34" height="102" rx="17" fill="${sole}"/>` +
    `<path d="M0 -30 L-15 6 M0 -30 L15 6" stroke="${strap}" stroke-width="8" stroke-linecap="round"/><circle cx="0" cy="-30" r="5" fill="#181614"/></g>`;
  const ART = {
    studio: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><path d="M0 92 Q150 70 300 92 V130 H0z" fill="#fff8e1"/><ellipse cx="150" cy="104" rx="60" ry="8" fill="#0002"/>${sandal(132, 62, -14, '#fff', '#e84828')}${sandal(170, 64, 10, '#fff', '#e84828')}<rect x="236" y="18" width="40" height="28" rx="6" fill="#181614"/><circle cx="256" cy="32" r="8" fill="#ffc72c" stroke="#fff" stroke-width="3"/></svg>`,
    ref: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="22" y="20" width="92" height="92" rx="10" fill="#7fd1d8" stroke="#181614" stroke-width="3"/><path d="M22 84 Q68 66 114 84 V102 a10 10 0 0 1-10 10 H32 a10 10 0 0 1-10-10z" fill="#f2d49b"/><circle cx="92" cy="40" r="10" fill="#fff4"/><path d="M128 66 h34 m-10 -10 l10 10 l-10 10" stroke="#181614" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="176" y="20" width="102" height="92" rx="10" fill="#7fd1d8" stroke="#181614" stroke-width="3"/><path d="M176 84 Q227 66 278 84 V102 a10 10 0 0 1-10 10 H186 a10 10 0 0 1-10-10z" fill="#f2d49b"/>${sandal(227, 66, 18, '#fff', '#e84828')}</svg>`,
    carousel: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="14" y="22" width="78" height="96" rx="10" fill="#fff8e1" stroke="#181614" stroke-width="3"/><rect x="111" y="14" width="78" height="104" rx="10" fill="#181614"/><rect x="208" y="22" width="78" height="96" rx="10" fill="#fff8e1" stroke="#181614" stroke-width="3"/><rect x="122" y="26" width="56" height="8" rx="4" fill="#ffc72c"/><rect x="122" y="40" width="40" height="6" rx="3" fill="#fff8"/>${sandal(150, 84, 20, '#fff', '#e84828')}<rect x="24" y="34" width="44" height="7" rx="3" fill="#181614"/><rect x="218" y="34" width="50" height="7" rx="3" fill="#181614"/>${sandal(52, 86, -12, '#fff', '#181614')}${sandal(248, 86, 14, '#e84828', '#181614')}</svg>`,
    video: `<svg viewBox="0 0 300 130" preserveAspectRatio="xMidYMid slice"><rect width="300" height="130" fill="#ffc72c"/><rect x="98" y="8" width="104" height="114" rx="14" fill="#181614"/><rect x="106" y="16" width="88" height="98" rx="8" fill="#e84828"/>${sandal(150, 62, -22, '#fff', '#181614')}<circle cx="150" cy="98" r="0" /><path d="M40 50 l18 14 -18 14z" fill="#181614"/><rect x="226" y="40" width="50" height="8" rx="4" fill="#181614"/><rect x="226" y="56" width="36" height="8" rx="4" fill="#181614"/><rect x="226" y="72" width="44" height="8" rx="4" fill="#181614"/></svg>`
  };

  function renderHome() {
    $('#wfGrid').innerHTML = WORKFLOWS.map((w) =>
      `<button class="wf" data-wf="${w.id}">${ART[w.art] || ''}<b>${esc(w.title)}</b><span>${esc(w.desc)}</span></button>`).join('');
    $('#wfGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-wf]');
      if (b) openWorkflow(b.dataset.wf);
    });
  }
  function updateSetupNote() {
    $('#setupNote').hidden = Object.values(S.keys).some(Boolean);
    const n = ['gemini', 'claude', 'openai', 'groq', 'poll', 'hf'].filter((k) => S.keys[k]).length;
    $('#statusChip').textContent = n ? n + ' AI aktif' : 'Isi API key';
  }

  /* ---------- Foto: perkecil sebelum dikirim ---------- */
  async function prepPhoto(file, maxSide) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, (maxSide || 1024) / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.86);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    return { blob, dataUrl };
  }

  /* ---------- Formulir workflow ---------- */
  let current = null, running = false;
  const photoStore = {};
  function fieldHTML(f) {
    const lab = esc(f.label) + (f.required ? ' *' : '');
    if (f.type === 'photos') return `<div class="drop"><b>${lab}</b><input type="file" accept="image/*" ${f.max > 1 ? 'multiple' : ''} id="f_${f.id}"><div class="thumbs" id="t_${f.id}"></div></div>`;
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
    current.fields.filter((f) => f.type === 'photos').forEach((f) => {
      photoStore[f.id] = [];
      const show = () => {
        const list = photoStore[f.id];
        $('#t_' + f.id).innerHTML = list.map((p) => `<img src="${p.dataUrl}" alt="">`).join('') +
          (list.length ? `<button type="button" class="btn ghost" style="min-height:40px;padding:4px 12px;font-size:14px" data-clear="${f.id}">Hapus ${list.length > 1 ? 'semua (' + list.length + ')' : ''}</button>` : '');
      };
      $('#f_' + f.id).addEventListener('change', async (e) => {
        // Foto bisa dipilih sekaligus atau ditambah satu per satu, sampai batas maksimal.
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
        if (e.target.closest('[data-clear]')) { photoStore[f.id] = []; show(); updateEstimate(); }
      });
    });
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
        ctx.log('Selesai! Hasil juga tersimpan di tab Hasil.', 'ok step');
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
      const who = ((meta && meta.provider) || '') + (meta && meta.model ? ' · ' + meta.model : '');
      el.innerHTML = media + `<div class="meta"><span>${esc(who)}${esc(note)}</span><div class="acts"><button class="btn sun" data-a="share">Simpan</button></div></div>`;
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
      board(plan, scenes) {
        const el = document.createElement('div'); el.className = 'copybox';
        el.innerHTML = `<h4>Storyboard: ${esc(plan.title || '')}</h4><div class="board">` + scenes.map((s, i) =>
          `<div class="scene"><b>Scene ${i + 1} · ${esc(s.seconds)} dtk · “${esc(s.on_screen_text)}”</b>${esc(s.voiceover)}</div>`).join('') + '</div>';
        out.appendChild(el);
      }
    };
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
  async function shareMany(items) {
    const files = items.map((it, i) => fileFor(it.blob, 'slide', i));
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    for (const it of items) await shareBlob(it.blob, it.title);
  }

  /* ---------- Galeri (IndexedDB) ---------- */
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('kangdesign', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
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
    { k: 'claude', name: 'Claude (Anthropic)', what: 'Menulis skrip, caption & membaca foto. Berbayar per pemakaian (isi saldo minimal di Console).', url: 'https://platform.claude.com/settings/keys', how: 'Daftar di Claude Console → isi saldo → Create Key. Ini terpisah dari langganan claude.ai.' },
    { k: 'openai', name: 'ChatGPT (OpenAI)', what: 'Menulis skrip, caption & membaca foto. Berbayar per pemakaian.', url: 'https://platform.openai.com/api-keys', how: 'Daftar di OpenAI Platform → isi saldo → Create new secret key. Terpisah dari langganan ChatGPT Plus.' },
    { k: 'poll', name: 'Pollinations', what: 'Gratis: gambar Flux/Z-Image, edit, video eksperimen. Berbayar (saldo pollen): Gemini Nano Banana tanpa perlu billing Google.', url: 'https://enter.pollinations.ai', how: 'Masuk dengan GitHub/Google → buat key (pk_ atau sk_).' },
    { k: 'groq', name: 'Groq', what: 'Cadangan untuk menulis & membaca foto, sangat cepat. Gratis.', url: 'https://console.groq.com/keys', how: 'Daftar → Create API Key.' },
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
    ['kd_settings', 'kd_brand', 'kd_budget'].forEach((k) => { const v = localStorage.getItem(k); if (v) ls[k] = v; });
    if (ls.kd_settings && !st.keys) { try { const o = JSON.parse(ls.kd_settings); o.keys = {}; ls.kd_settings = JSON.stringify(o); } catch (e) {} }
    const items = [];
    if (st.media) for (const it of await dbAll()) items.push({ kind: it.kind, title: it.title, wf: it.wf, created: it.created, data: await blobToDataURL(it.blob) });
    const data = { app: 'kang-design', version: 1, created: Date.now(), withKeys: !!st.keys, localStorage: ls, items };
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
        const msg = document.createElement('span'); msg.textContent = 'Backup tanggal ' + when + ' berisi ' + (data.items || []).length + ' hasil' + (data.withKeys ? ' dan API key' : '') + '. Pengaturan di HP ini akan diganti. ';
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
          $('#bkMsg').textContent = 'Berhasil dipulihkan (' + n + ' hasil ditambahkan). App dimuat ulang…';
          setTimeout(() => location.reload(), 1200);
        };
      } catch (err) { $('#bkMsg').textContent = 'File tidak bisa dipulihkan: ' + err.message; }
    };
    // Pengingat mingguan saat app dibuka.
    const st = bkState();
    const hasData = Object.values(S.keys).some(Boolean) || localStorage.getItem('kd_brand') || (await dbAll()).length;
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
  window.APP = { brand, overlayText, renderSlideshow, toast };
  renderHome(); renderKeys(); renderPrefs(); bindBrand(); bindOptions(); bindSaldo(); bindBackup();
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
