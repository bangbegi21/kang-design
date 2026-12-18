/* Kang Design — lapisan penyedia AI dengan cadangan otomatis.
   Setiap kemampuan (teks, analisis gambar, buat gambar, edit gambar, video) punya
   daftar penyedia berurutan. Jika satu gagal, otomatis mencoba yang berikutnya. */
(function () {
  'use strict';

  const DEFAULT_GEM = 'gemini-3.8-flash, gemini-3.6-flash, gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-2.5-flash';
  const DEFAULT_GROQ = 'openai/gpt-oss-120b, llama-3.3-70b-versatile, qwen/qwen3-32b';
  const DEFAULT_GEMIMG = 'gemini-3.1-flash-image-preview, gemini-3.1-flash-image, gemini-2.5-flash-image';
  const DEFAULT_GEMIMG_PRO = 'gemini-3-pro-image, gemini-3-pro-image-preview';
  const DEFAULT_OAI = 'gpt-6.2-sol, gpt-6-luna, gpt-6.2-astra';
  const DEFAULT_VEO = 'veo-3.1-fast-generate-preview, veo-3.1-lite-generate-preview';
  // Harga Veo per detik (USD, 720p, dengan audio) dari halaman harga Gemini API, Des 2026.
  function veoPrice(model) { return /lite/.test(model) ? 0.05 : /fast/.test(model) ? 0.10 : /veo-2/.test(model) ? 0.35 : 0.40; }
  const DEFAULT_CLAUDE = 'claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5';
  const GROQ_VISION = ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'];
  const POLL = 'https://gen.pollinations.ai';

  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('kd_settings') || '{}'); } catch (e) { s = {}; }
    s.keys = s.keys || {};
    s.gem = s.gem || DEFAULT_GEM;
    s.groq = s.groq || DEFAULT_GROQ;
    s.allowPaid = !!s.allowPaid;
    s.gemImg = s.gemImg || DEFAULT_GEMIMG;
    s.gemImgPro = s.gemImgPro || DEFAULT_GEMIMG_PRO;
    s.oai = s.oai || DEFAULT_OAI;
    s.claude = s.claude || DEFAULT_CLAUDE;
    s.veo = s.veo || DEFAULT_VEO;
    s.pref = Object.assign({ text: 'auto', vision: 'auto', image: 'auto', edit: 'auto' }, s.pref || {});
    return s;
  }
  const S = load();
  function save() { try { localStorage.setItem('kd_settings', JSON.stringify(S)); } catch (e) {} }
  const list = (str) => String(str || '').split(',').map((x) => x.trim()).filter(Boolean);

  class AIError extends Error {
    constructor(msg, opts) { super(msg); Object.assign(this, opts || {}); }
  }

  // Batas waktu berlaku sampai isi jawaban (JSON/gambar/video) selesai diunduh, bukan hanya sampai server mulai menjawab.
  async function http(url, opt, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms || 90000);
    let res;
    try {
      res = await fetch(url, Object.assign({}, opt, { signal: ctl.signal }));
    } catch (e) {
      clearTimeout(t);
      if (e.name === 'AbortError') throw new AIError('waktu habis (server terlalu lama)', { soft: true });
      throw new AIError('tidak bisa terhubung (jaringan / diblokir)', { soft: true });
    }
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 600); } catch (e) {}
      clearTimeout(t);
      const code = res.status;
      let msg = 'error ' + code;
      if (code === 401 || code === 403) msg = 'API key salah atau tidak punya akses';
      else if (code === 402) msg = 'saldo/kuota gratis habis';
      else if (code === 429) msg = 'kuota sedang habis, coba lagi nanti';
      else if (code === 404) msg = 'model tidak ditemukan';
      else if (code >= 500) msg = 'server penyedia sedang bermasalah';
      else if (code === 400 && /not supported|unsupported|does not support/i.test(detail)) msg = 'model ini tidak mendukung permintaan tersebut';
      // Saran jeda dari server: header Retry-After, atau "retryDelay": "37s" di jawaban Gemini.
      let ra = parseFloat(res.headers.get('retry-after') || '');
      if (!isFinite(ra)) { const m = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(detail); if (m) ra = parseFloat(m[1]); }
      throw new AIError(msg, { status: code, detail: detail.slice(0, 300), retryAfter: isFinite(ra) ? ra : null });
    }
    const read = (fn) => async () => {
      try { return await fn(); }
      catch (e) { throw new AIError(e.name === 'AbortError' ? 'waktu habis saat mengunduh hasil' : 'koneksi terputus saat mengunduh hasil', { soft: true }); }
      finally { clearTimeout(t); }
    };
    return {
      ok: true, status: res.status, headers: res.headers,
      json: read(() => res.json()), text: read(() => res.text()), blob: read(() => res.blob()), arrayBuffer: read(() => res.arrayBuffer())
    };
  }

  function dataUrlParts(d) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(d);
    return m ? { mime: m[1], b64: m[2] } : { mime: 'image/jpeg', b64: d };
  }

  function parseJSON(text) {
    if (typeof text !== 'string') return text;
    let t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(t); } catch (e) {}
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
    throw new AIError('jawaban AI bukan JSON yang valid', { soft: true });
  }

  /* ---------- PERKIRAAN BIAYA GEMINI ----------
     Google tidak menyediakan cara membaca sisa saldo lewat API key, jadi app
     menghitung perkiraan dari jumlah token yang dilaporkan di setiap jawaban. */
  // Harga USD per 1 juta token (tarif berbayar standar, Des 2026). Yang tidak dikenal dihitung dengan tarif Flash termahal.
  const GEM_PRICES = [
    [/pro-image/, { i: 2, o: 12, img: 120 }],
    [/2\.5-flash-image/, { i: 0.3, o: 2.5, img: 30 }],
    [/image/, { i: 0.5, o: 3, img: 60 }],
    [/2\.5-flash-lite/, { i: 0.1, o: 0.4 }],
    [/flash-lite/, { i: 0.25, o: 1.5 }],
    [/2\.5-flash/, { i: 0.3, o: 2.5 }],
    [/pro/, { i: 2, o: 12 }],
    [/./, { i: 1.5, o: 9 }]
  ];
  // Harga 1 gambar 1K (USD) per jenis model, dari halaman harga Gemini API (dicek Des 2026).
  const imgFallbackUSD = (m) => /pro-image/.test(m) ? 0.134 : /2\.5-flash-image/.test(m) ? 0.039 : 0.067;
  const PRICE_DATE = 'Desember 2026';
  function budget() { try { return JSON.parse(localStorage.getItem('kd_budget') || 'null'); } catch (e) { return null; } }
  function saveBudget(b) { try { localStorage.setItem('kd_budget', JSON.stringify(b)); } catch (e) {} window.dispatchEvent(new Event('kd-budget')); }
  function trackGemini(model, um, isImage) {
    const b = budget(); if (!b) return;
    um = um || {};
    const pr = (GEM_PRICES.find(([re]) => re.test(model)) || [0, { i: 1.5, o: 9 }])[1];
    const out = (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0);
    let imgTok = 0;
    (um.candidatesTokensDetails || []).forEach((d) => { if (d.modality === 'IMAGE') imgTok += d.tokenCount || 0; });
    let usd = ((um.promptTokenCount || 0) * pr.i + Math.max(0, out - imgTok) * pr.o + imgTok * (pr.img || pr.o)) / 1e6;
    if (isImage && !imgTok) usd += imgFallbackUSD(model); // Google tidak melaporkan token gambar: pakai harga resmi 1 gambar 1K model itu
    const idr = usd * (b.rate || 16700);
    b.spent = (b.spent || 0) + idr;
    b.log = [{ t: Date.now(), m: model, idr: Math.round(idr) }].concat(b.log || []).slice(0, 30);
    saveBudget(b);
  }

  /* ---------- TEKS & ANALISIS GAMBAR ---------- */
  async function geminiText(o) {
    const key = S.keys.gemini;
    let last;
    for (const model of list(S.gem)) {
      const parts = (o.images || []).map((d) => { const p = dataUrlParts(d); return { inline_data: { mime_type: p.mime, data: p.b64 } }; });
      if (o.video) parts.unshift({ inline_data: { mime_type: o.video.mime, data: o.video.b64 } });
      parts.push({ text: o.prompt });
      const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: o.temperature ?? 0.8 } };
      if (o.system) body.system_instruction = { parts: [{ text: o.system }] };
      if (o.json) body.generationConfig.responseMimeType = 'application/json';
      try {
        const r = await http('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body)
        }, o.video ? 180000 : 90000);
        const j = await r.json();
        trackGemini(model, j.usageMetadata, false);
        const txt = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
        if (!txt) throw new AIError('jawaban kosong (mungkin terfilter)');
        return { text: txt, model };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
        if (e.status === 400 && /API key/i.test(e.detail || '')) throw new AIError('API key salah');
      }
    }
    throw last || new AIError('tidak ada model Gemini yang bisa dipakai');
  }

  function oaMessages(o) {
    const msgs = [];
    if (o.system) msgs.push({ role: 'system', content: o.system });
    if (o.images && o.images.length) {
      msgs.push({ role: 'user', content: [{ type: 'text', text: o.prompt }].concat(o.images.map((d) => ({ type: 'image_url', image_url: { url: d } }))) });
    } else msgs.push({ role: 'user', content: o.prompt });
    return msgs;
  }

  async function oaChat(url, key, models, o, noTemp) {
    let last;
    for (const model of models) {
      const body = { model, messages: oaMessages(o) };
      if (!noTemp) body.temperature = o.temperature ?? 0.8;
      if (o.json) body.response_format = { type: 'json_object' };
      const headers = { 'content-type': 'application/json' };
      if (key) headers.authorization = 'Bearer ' + key;
      try {
        const r = await http(url, { method: 'POST', headers, body: JSON.stringify(body) }, 120000);
        const ct = r.headers.get('content-type') || '';
        let txt;
        if (ct.includes('json')) { const j = await r.json(); txt = j.choices?.[0]?.message?.content; }
        else txt = await r.text();
        if (!txt) throw new AIError('jawaban kosong');
        return { text: txt, model };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
      }
    }
    throw last;
  }

  const groqText = (o) => oaChat('https://api.groq.com/openai/v1/chat/completions', S.keys.groq, o.images && o.images.length ? GROQ_VISION : list(S.groq), o);
  const pollText = (o) => oaChat(POLL + '/v1/chat/completions', S.keys.poll, ['openai', 'openai-fast', 'gemini-fast', 'mistral'], o);
  const openaiText = (o) => oaChat('https://api.openai.com/v1/chat/completions', S.keys.openai, list(S.oai), o, true);

  // Claude (Anthropic) langsung dari browser. Key milikmu sendiri, berbayar per pemakaian.
  async function claudeText(o) {
    let last;
    for (const model of list(S.claude)) {
      const content = (o.images || []).map((d) => { const p = dataUrlParts(d); return { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.b64 } }; });
      content.push({ type: 'text', text: o.prompt + (o.json ? '\n\nBalas hanya dengan satu objek JSON yang valid, tanpa teks lain.' : '') });
      const body = { model, max_tokens: 16000, messages: [{ role: 'user', content }], output_config: { effort: 'low' } };
      if (o.system) body.system = o.system;
      const headers = {
        'content-type': 'application/json', 'x-api-key': S.keys.claude, 'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      };
      // Cadangan otomatis di sisi server bila model menolak (didukung Opus 5.5 / Sonnet 5.5).
      if (/^claude-(opus-5-5|sonnet-5-5)/.test(model)) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
      try {
        const r = await http('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) }, 180000);
        const j = await r.json();
        if (j.stop_reason === 'refusal') throw new AIError('Claude menolak permintaan ini');
        const txt = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
        if (!txt) throw new AIError('jawaban kosong');
        return { text: txt, model };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
      }
    }
    throw last;
  }

  const pollFreeText = (o) => oaChat('https://text.pollinations.ai/openai', null, ['openai'], o);

  /* ---------- BUAT GAMBAR ---------- */
  async function asImageBlob(r) {
    const ct = r.headers.get('content-type') || '';
    if (ct.startsWith('image/')) return r.blob();
    if (ct.includes('json')) {
      const j = await r.json();
      const d = j.data?.[0] || j;
      if (d.b64_json) return b64ToBlob(d.b64_json, 'image/png');
      if (d.url) { const r2 = await http(d.url, {}, 120000); return r2.blob(); }
    }
    throw new AIError('server tidak mengirim gambar');
  }
  function b64ToBlob(b64, mime) {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: mime });
  }
  const seed = () => Math.floor(Math.random() * 2e9);

  const POLL_FREE_IMG = ['zimage', 'flux', 'imagen-4'];
  const POLL_NANO = ['nanobanana-2', 'nanobanana', 'nanobanana-pro'];
  async function pollImage(o, models) {
    let last;
    models = models || POLL_FREE_IMG;
    for (const m of models) {
      const q = new URLSearchParams({ model: m, width: o.w, height: o.h, seed: seed(), nologo: 'true' });
      try {
        const r = await http(POLL + '/image/' + encodeURIComponent(o.prompt) + '?' + q, { headers: { authorization: 'Bearer ' + S.keys.poll } }, 150000);
        return { blob: await asImageBlob(r), model: m };
      } catch (e) { last = e; if (e.status === 401) throw e; }
    }
    throw last;
  }

  async function hfImage(o) {
    const r = await http('https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell', {
      method: 'POST', headers: { authorization: 'Bearer ' + S.keys.hf, 'content-type': 'application/json' },
      body: JSON.stringify({ inputs: o.prompt, parameters: { width: o.w, height: o.h } })
    }, 150000);
    return { blob: await asImageBlob(r), model: 'FLUX.1-schnell' };
  }

  // Jalur klasik tanpa key: maks ±768px, antre 1 gambar per ±45 detik per jaringan.
  // App menunggu sendiri di antara gambar dan mencoba ulang bila antrean penuh.
  let lastFree = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function pollFreeImage(o) {
    const log = o.log || (() => {});
    const scale = Math.min(1, Math.sqrt((768 * 768) / (o.w * o.h)));
    for (let attempt = 0; attempt < 4; attempt++) {
      const wait = lastFree + 47000 - Date.now();
      if (wait > 0) { log('⏳ Jalur gratis tanpa key hanya 1 gambar per ±45 detik. Menunggu ' + Math.ceil(wait / 1000) + ' detik…'); await sleep(wait); }
      lastFree = Date.now();
      const q = new URLSearchParams({ width: Math.round(o.w * scale), height: Math.round(o.h * scale), seed: seed(), nologo: 'true' });
      try {
        const r = await http('https://image.pollinations.ai/prompt/' + encodeURIComponent(o.prompt) + '?' + q, {}, 150000);
        lastFree = Date.now();
        return { blob: await asImageBlob(r), model: 'pollinations klasik' };
      } catch (e) {
        if (!(e.status === 402 || e.status === 429) || attempt === 3) throw e;
        const ra = Math.min(120, Math.max(30, e.retryAfter || 50));
        lastFree = Date.now() + (ra - 47) * 1000;
        log('⏳ Antrean gratis penuh, mencoba lagi (' + (attempt + 2) + '/4)…');
      }
    }
  }

  /* ---------- EDIT GAMBAR (pakai foto produk + referensi) ---------- */
  function gptSize(w, h) { return w === h ? '1024x1024' : (h > w ? '1024x1536' : '1536x1024'); }

  async function pollEdit(o, models) {
    let last;
    models = models || ['gptimage', 'klein', 'flux-2-dev'];
    for (const m of models) {
      for (const field of ['image', 'image[]']) {
        const fd = new FormData();
        fd.append('prompt', o.prompt);
        fd.append('model', m);
        fd.append('size', gptSize(o.w, o.h));
        fd.append('nologo', 'true');
        o.images.forEach((b, i) => fd.append(field, b, 'input' + i + '.jpg'));
        try {
          const r = await http(POLL + '/v1/images/edits', { method: 'POST', headers: { authorization: 'Bearer ' + S.keys.poll }, body: fd }, 180000);
          return { blob: await asImageBlob(r), model: m };
        } catch (e) {
          last = e;
          if (e.status === 401) throw e;
          if (!(e.status === 400 || e.status === 422)) break; // ganti nama field hanya kalau format ditolak
        }
      }
    }
    throw last;
  }

  /* ---------- GEMINI IMAGE (Nano Banana) — buat & edit gambar ---------- */
  function aspectOf(w, h) {
    const opts = { '1:1': 1, '3:4': 0.75, '4:5': 0.8, '9:16': 0.5625, '16:9': 1.7778 };
    const r = w / h; let best = '1:1', d = 9;
    for (const k in opts) { const dd = Math.abs(Math.log(opts[k] / r)); if (dd < d) { d = dd; best = k; } }
    return best;
  }
  async function blobToB64(b) {
    const buf = new Uint8Array(await b.arrayBuffer()); let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function geminiImage(o) {
    // Kualitas Pro dicoba dulu; kalau gagal, otomatis turun ke Standar.
    if (o.quality === 'pro') {
      try { return await geminiImageModels(o, list(S.gemImgPro)); }
      catch (e) {
        if (e.status === 401 || e.status === 403) throw e;
        (o.log || (() => {}))('✗ Gemini Pro gagal (' + e.message + ') → pakai kualitas Standar', 'err');
      }
    }
    return geminiImageModels(o, list(S.gemImg).filter((m) => !/pro-image/.test(m)));
  }
  async function geminiImageModels(o, models) {
    let last;
    const parts = [];
    for (const b of (o.images || [])) parts.push({ inline_data: { mime_type: b.type || 'image/jpeg', data: await blobToB64(b) } });
    parts.push({ text: o.prompt });
    const call = async (model, mods) => {
      const body = { contents: [{ role: 'user', parts }], generationConfig: { responseModalities: mods, imageConfig: { aspectRatio: aspectOf(o.w, o.h) } } };
      const r = await http('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': S.keys.gemini }, body: JSON.stringify(body)
      }, 180000);
      const j = await r.json();
      const img = (j.candidates?.[0]?.content?.parts || []).map((p) => p.inlineData || p.inline_data).find((x) => x && x.data);
      trackGemini(model, j.usageMetadata, !!img);
      return img;
    };
    for (const model of models) {
      try {
        let img = await call(model, ['TEXT', 'IMAGE']);
        // Kadang Gemini hanya membalas teks (sering pada foto sol / tampak atas). Coba sekali lagi dengan mode gambar saja.
        if (!img) { (o.log || (() => {}))('… Gemini hanya membalas teks, mencoba lagi'); img = await call(model, ['IMAGE']); }
        if (!img) throw new AIError('Gemini tidak mengirim gambar (mungkin terfilter)');
        return { blob: b64ToBlob(img.data, img.mimeType || img.mime_type || 'image/png'), model };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
      }
    }
    if (last && last.status === 429) last.message = models.some((m) => /pro-image/.test(m)) ? 'kuota model Pro habis atau belum tersedia untuk akunmu' : 'kuota habis — gambar Gemini butuh billing aktif di Google AI Studio';
    throw last;
  }

  /* ---------- VIDEO ---------- */
  async function pollVideo(o) {
    let last;
    const models = ['grok-video'].concat(S.allowPaid ? ['seedance', 'ltx-2', 'wan', 'veo'] : []);
    for (const m of models) {
      const q = new URLSearchParams({ model: m, duration: Math.min(10, Math.max(2, Math.round(o.duration))), aspectRatio: o.aspect === '16:9' ? '16:9' : '9:16', seed: seed(), nologo: 'true' });
      try {
        const r = await http(POLL + '/image/' + encodeURIComponent(o.prompt) + '?' + q, { headers: { authorization: 'Bearer ' + S.keys.poll } }, 360000);
        const ct = r.headers.get('content-type') || '';
        if (!ct.startsWith('video/')) throw new AIError('server tidak mengirim video');
        return { blob: await r.blob(), model: m };
      } catch (e) { last = e; if (e.status === 401) throw e; }
    }
    throw last;
  }

  /* ---------- VEO (Gemini) — video AI berbayar per detik ---------- */
  function trackUSD(model, usd) {
    const b = budget(); if (!b) return;
    const idr = usd * (b.rate || 16700);
    b.spent = (b.spent || 0) + idr;
    b.log = [{ t: Date.now(), m: model, idr: Math.round(idr) }].concat(b.log || []).slice(0, 30);
    saveBudget(b);
  }
  async function veoVideo(o) {
    const log = o.log || (() => {});
    const G = 'https://generativelanguage.googleapis.com/v1beta/';
    const hdr = { 'content-type': 'application/json', 'x-goog-api-key': S.keys.gemini };
    const inst = { prompt: o.prompt };
    if (o.image) inst.image = { inlineData: { mimeType: o.image.type || 'image/jpeg', data: await blobToB64(o.image) } };
    const dur = [4, 6, 8].find((d) => d >= o.duration) || 8;
    let last;
    for (const model of list(S.veo)) {
      try {
        const body = { instances: [inst], parameters: { aspectRatio: o.aspect === '16:9' ? '16:9' : '9:16', durationSeconds: String(dur), resolution: '720p' } };
        const r = await http(G + 'models/' + encodeURIComponent(model) + ':predictLongRunning', { method: 'POST', headers: hdr, body: JSON.stringify(body) }, 60000);
        let op = await r.json();
        const t0 = Date.now();
        while (!op.done) {
          if (Date.now() - t0 > 420000) throw new AIError('Veo terlalu lama (lebih dari 7 menit)', { soft: true });
          await sleep(8000);
          log('… Veo masih membuat klip (' + Math.round((Date.now() - t0) / 1000) + ' dtk)');
          op = await (await http(G + op.name, { headers: { 'x-goog-api-key': S.keys.gemini } }, 30000)).json();
        }
        if (op.error) throw new AIError('Veo gagal: ' + (op.error.message || 'tidak diketahui'));
        const sample = op.response?.generateVideoResponse?.generatedSamples?.[0]?.video;
        if (!sample) {
          const why = op.response?.generateVideoResponse?.raiMediaFilteredReasons;
          throw new AIError('Veo tidak mengirim video' + (why ? ' (terfilter: ' + why + ')' : ''));
        }
        trackUSD(model, dur * veoPrice(model));
        let blob;
        if (sample.bytesBase64Encoded) blob = b64ToBlob(sample.bytesBase64Encoded, 'video/mp4');
        else {
          // Key lewat header (tidak muncul di alamat). Kalau server menolak cara itu, pakai cara lama (key di alamat, tetap hanya ke Google).
          try { blob = await (await http(sample.uri, { headers: { 'x-goog-api-key': S.keys.gemini } }, 180000)).blob(); }
          catch (e2) {
            const u = sample.uri + (sample.uri.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(S.keys.gemini);
            blob = await (await http(u, {}, 180000)).blob();
          }
        }
        return { blob: blob.type ? blob : new Blob([blob], { type: 'video/mp4' }), model, seconds: dur };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
      }
    }
    throw last;
  }

  /* ---------- RANTAI CADANGAN ---------- */
  const has = (k) => () => !!S.keys[k];
  const always = () => true;
  const nanoOk = (cap) => () => !!S.keys.poll && (S.allowPaid || S.pref[cap] === 'pollnano');
  const CHAINS = {
    text: [
      { id: 'gemini', name: 'Gemini', ok: has('gemini'), fn: geminiText },
      { id: 'claude', name: 'Claude', ok: has('claude'), fn: claudeText },
      { id: 'openai', name: 'ChatGPT (OpenAI)', ok: has('openai'), fn: openaiText },
      { id: 'groq', name: 'Groq', ok: has('groq'), fn: groqText },
      { id: 'poll', name: 'Pollinations', ok: has('poll'), fn: pollText },
      { id: 'pollfree', name: 'Pollinations gratis (tanpa key)', ok: always, fn: pollFreeText }
    ],
    vision: [
      { id: 'gemini', name: 'Gemini', ok: has('gemini'), fn: geminiText },
      { id: 'claude', name: 'Claude', ok: has('claude'), fn: claudeText },
      { id: 'openai', name: 'ChatGPT (OpenAI)', ok: has('openai'), fn: openaiText },
      { id: 'groq', name: 'Groq Vision', ok: has('groq'), fn: groqText },
      { id: 'poll', name: 'Pollinations', ok: has('poll'), fn: pollText },
      { id: 'pollfree', name: 'Pollinations gratis (tanpa key)', ok: always, fn: pollFreeText }
    ],
    image: [
      { id: 'geminiimg', name: 'Gemini Image (key Google)', ok: has('gemini'), fn: geminiImage },
      { id: 'pollnano', name: 'Gemini Nano Banana via Pollinations', ok: nanoOk('image'), fn: (o) => pollImage(o, POLL_NANO) },
      { id: 'poll', name: 'Pollinations gratis (Flux/Z-Image)', ok: has('poll'), fn: (o) => pollImage(o) },
      { id: 'hf', name: 'Hugging Face', ok: has('hf'), fn: hfImage },
      { id: 'pollfree', name: 'Pollinations gratis (tanpa key)', ok: always, fn: pollFreeImage }
    ],
    edit: [
      { id: 'geminiimg', name: 'Gemini Image (key Google)', ok: has('gemini'), fn: geminiImage },
      { id: 'pollnano', name: 'Gemini Nano Banana via Pollinations', ok: nanoOk('edit'), fn: (o) => pollEdit(o, ['nanobanana-2', 'nanobanana', 'kontext']) },
      { id: 'poll', name: 'Pollinations Edit gratis', ok: has('poll'), fn: (o) => pollEdit(o) }
    ],
    video: [
      { id: 'veo', name: 'Veo (Gemini)', ok: has('gemini'), fn: veoVideo },
      { id: 'poll', name: 'Pollinations Video', ok: has('poll'), fn: pollVideo }
    ]
  };
  function ordered(cap) {
    const c = CHAINS[cap]; const pref = S.pref[cap];
    const first = c.find((p) => p.id === pref);
    return first ? [first].concat(c.filter((p) => p !== first)) : c.slice();
  }

  const LABEL = { text: 'menulis', vision: 'menganalisis foto', image: 'membuat gambar', edit: 'mengedit foto', video: 'membuat video' };

  function hint(cap) {
    if (cap !== 'image' && cap !== 'edit') return '';
    const tips = [];
    if (!S.keys.poll) tips.push('isi API key Pollinations (gratis, daftar di enter.pollinations.ai) supaya gambar tidak antre dan bisa mengedit foto asli');
    if (S.keys.gemini) tips.push('atau aktifkan billing di Google AI Studio agar Gemini bisa membuat gambar');
    else tips.push('atau isi key Gemini dengan billing aktif');
    return '. Solusi: ' + tips.join(', ') + '.';
  }

  /* ---------- PERKIRAAN BIAYA PER PANGGILAN (untuk tombol Jalankan) ---------- */
  // status: 'paid' = tarif diketahui, 'free' = memang gratis, 'unknown' = berbayar tapi tarifnya tidak bisa dihitung app (mis. pollen).
  const FREE_IDS = ['groq', 'poll', 'pollfree', 'hf'];
  function unitCost(cap, quality) {
    const now = Date.now();
    const okList = ordered(cap).filter((x) => x.ok());
    const p = okList.filter((x) => !(coolUntil(cap, x) > now))[0] || okList[0];
    if (!p) return { idr: 0, id: '', name: '-', status: 'free' };
    const rate = (budget() || {}).rate || 16700;
    const cl = list(S.claude)[0] || '', gi = list(S.gemImg)[0] || '';
    const usd = {
      gemini: 0.012,
      claude: /haiku/.test(cl) ? 0.001 : /sonnet/.test(cl) ? 0.015 : 0.028,
      openai: 0.02,
      geminiimg: quality === 'pro' ? 0.137 : /2\.5-flash-image/.test(gi) ? 0.041 : /pro-image/.test(gi) ? 0.137 : 0.069
    }[p.id] || 0;
    const status = usd ? 'paid' : FREE_IDS.includes(p.id) ? 'free' : 'unknown';
    return { idr: usd * rate, id: p.id, name: p.name, status, gemini: p.id === 'gemini' || p.id === 'geminiimg', pollen: p.id === 'pollnano' };
  }
  // Gemini membaca video ±300 token per detik (gambar + suara). Ini hanya biaya membaca videonya;
  // biaya jawaban dihitung terpisah seperti baca foto biasa.
  function videoReadIDR(seconds) {
    const rate = (budget() || {}).rate || 16700;
    const m = list(S.gem)[0] || '';
    const pr = (GEM_PRICES.find(([re]) => re.test(m)) || [0, { i: 1.5 }])[1];
    return seconds * 300 * pr.i / 1e6 * rate + unitCost('vision').idr;
  }
  function veoCostIDR(seconds) {
    const rate = (budget() || {}).rate || 16700;
    return seconds * veoPrice(list(S.veo)[0] || '') * rate;
  }

  // Penyedia yang baru kehabisan kuota dilewati sementara. Lama jeda mengikuti saran server (Retry-After),
  // minimal 1 menit, maksimal 10 menit; tanpa saran = 10 menit. Disimpan supaya tetap berlaku setelah app dibuka ulang.
  const COOL_KEY = 'kd_cooldown';
  const cooldown = (() => { try { return JSON.parse(localStorage.getItem(COOL_KEY) || '{}'); } catch (e) { return {}; } })();
  function coolUntil(cap, p) { return cooldown[cap + ':' + p.id] || 0; }
  function setCool(cap, p, e) {
    const sec = e.retryAfter != null ? Math.min(600, Math.max(60, e.retryAfter)) : 600;
    cooldown[cap + ':' + p.id] = Date.now() + sec * 1000;
    const now = Date.now(); Object.keys(cooldown).forEach((k) => { if (cooldown[k] < now) delete cooldown[k]; });
    try { localStorage.setItem(COOL_KEY, JSON.stringify(cooldown)); } catch (e2) {}
    return sec;
  }
  async function run(cap, opts, log) {
    log = log || (() => {});
    const all = ordered(cap).filter((p) => p.ok() && (!opts.only || p.id === opts.only));
    const now = Date.now();
    const chain = all.filter((p) => !(coolUntil(cap, p) > now));
    if (all.length && !chain.length) {
      const mins = Math.ceil((Math.min(...all.map((p) => coolUntil(cap, p))) - now) / 60000);
      throw new AIError('AI untuk ' + LABEL[cap] + ' baru saja kehabisan kuota, dijeda sekitar ' + mins + ' menit lagi' + hint(cap));
    }
    if (!chain.length) throw new AIError('belum ada AI untuk ' + LABEL[cap] + ' (isi API key di Pengaturan)', { none: true });
    let lastErr;
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i];
      log('… ' + p.name + ' sedang ' + LABEL[cap]);
      try {
        const out = await p.fn(Object.assign({ log }, opts));
        if ((cap === 'text' || cap === 'vision') && opts.json) out.data = parseJSON(out.text);
        log('✓ ' + p.name + (out.model ? ' (' + out.model + ')' : '') + ' berhasil', 'ok');
        out.provider = p.name; out.providerId = p.id; out.attempts = i + 1;
        if (i > 0) log('ℹ Hasil ini dibuat oleh cadangan ' + p.name + ', bukan ' + chain[0].name + '. Biaya bisa berbeda dari perkiraan.', 'step');
        return out;
      } catch (e) {
        lastErr = e;
        let note = '';
        if ((e.status === 429 || e.status === 402) && p.id !== 'pollfree') note = ' (dijeda ' + Math.round(setCool(cap, p, e) / 60) + ' menit)';
        log('✗ ' + p.name + ': ' + e.message + note + (i < chain.length - 1 ? ' → pindah ke cadangan' : ''), 'err');
      }
    }
    throw new AIError('semua AI untuk ' + LABEL[cap] + ' gagal. Terakhir: ' + (lastErr && lastErr.message) + hint(cap));
  }

  /* ---------- TANYA AI (obrolan) ----------
     Khusus obrolan, dibuat supaya GRATIS: Gemini memakai key terpisah dari project Google TANPA billing
     (S.keys.geminiFree), jadi tidak mungkin memotong saldo. Cadangannya model ChatGPT open-source buatan
     OpenAI (gpt-oss-120b) lewat Groq yang juga gratis. Penyedia berbayar hanya dipakai kalau kamu
     sendiri mencentang izinnya di layar Tanya AI.
     Pencarian internet (dicek Des 2026): Gemini tier gratis hanya mengizinkan Google Search di model
     2.5 Flash / Flash-Lite (bersama maks 500 permintaan/hari, juga dibatasi kuota harian model itu sendiri).
     Groq punya alat browser_search untuk gpt-oss. */
  const GEM_SEARCH = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  const GROQ_CHAT = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
  function chatOpt() {
    let o = {};
    try { o = JSON.parse(localStorage.getItem('kd_chatopt') || '{}'); } catch (e) { o = {}; }
    return Object.assign({ first: 'gemini', search: 'auto', paid: false }, o);
  }
  function saveChatOpt(o) { try { localStorage.setItem('kd_chatopt', JSON.stringify(o)); } catch (e) {} }

  async function gemChat(o, key, models, search, paid) {
    let last;
    const contents = o.messages.map((m) => {
      const parts = [];
      (m.images || []).forEach((d) => { const p = dataUrlParts(d); parts.push({ inline_data: { mime_type: p.mime, data: p.b64 } }); });
      parts.push({ text: m.text || '(foto)' });
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
    for (const model of models) {
      const body = { contents, system_instruction: { parts: [{ text: o.system }] }, generationConfig: { temperature: o.temperature != null ? o.temperature : 0.8 } };
      // o.urls: AI boleh membuka link yang ada di pesan (alat url_context), misalnya halaman toko Tokopedia kompetitor.
      if (search) body.tools = [{ google_search: {} }].concat(o.urls ? [{ url_context: {} }] : []);
      try {
        const r = await http('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body)
        }, 120000);
        const j = await r.json();
        if (paid) trackGemini(model, j.usageMetadata, false);
        const c = j.candidates?.[0] || {};
        const txt = (c.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
        if (!txt) throw new AIError('jawaban kosong (mungkin terfilter)');
        const gm = c.groundingMetadata || {};
        const sources = (gm.groundingChunks || []).map((g) => g.web).filter((w) => w && w.uri).map((w) => ({ title: w.title || w.uri, url: w.uri }));
        // Hasil membuka link: mana yang berhasil dibaca, mana yang gagal (diblokir, butuh login, dll.).
        const um = (c.urlContextMetadata || c.url_context_metadata || {});
        const opened = (um.urlMetadata || um.url_metadata || []).map((u) => ({ url: u.retrievedUrl || u.retrieved_url, ok: /SUCCESS/.test(u.urlRetrievalStatus || u.url_retrieval_status || '') })).filter((u) => u.url);
        return { text: txt, model, sources, opened, searched: !!(search && (sources.length || opened.length || (gm.webSearchQueries || []).length)), queries: gm.webSearchQueries || [] };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
        if (e.status === 400 && /API key/i.test(e.detail || '')) throw new AIError('API key salah');
      }
    }
    throw last || new AIError('tidak ada model Gemini yang bisa dipakai');
  }

  // Chat model gaya OpenAI (Groq, OpenAI). Foto hanya dikirim pada pesan terakhir.
  async function oaChatMulti(url, key, models, o, extra) {
    let last;
    const msgs = [{ role: 'system', content: o.system }].concat(o.messages.map((m, i) => {
      const imgs = i === o.messages.length - 1 ? (m.images || []) : [];
      if (!imgs.length) return { role: m.role, content: m.text || '(foto)' };
      return { role: m.role, content: [{ type: 'text', text: m.text || 'Lihat foto ini.' }].concat(imgs.map((d) => ({ type: 'image_url', image_url: { url: d } }))) };
    }));
    for (const model of models) {
      const body = Object.assign({ model, messages: msgs }, o.temperature != null ? { temperature: o.temperature } : {}, extra || {});
      try {
        const r = await http(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(body) }, 120000);
        const j = await r.json();
        const msg = j.choices?.[0]?.message || {};
        let txt = (msg.content || '').trim();
        if (!txt) throw new AIError('jawaban kosong');
        // Groq browser_search: daftar sumber ada di executed_tools; tanda kutipan 【…】 di teks dibuang.
        const sources = [];
        (msg.executed_tools || []).forEach((t) => {
          const res = t.search_results?.results || t.search_results || [];
          (Array.isArray(res) ? res : []).forEach((x) => { if (x && x.url) sources.push({ title: x.title || x.url, url: x.url }); });
        });
        txt = txt.replace(/【[^】]*】/g, '');
        return { text: txt, model, sources, searched: !!(extra && extra.tools && (sources.length || (msg.executed_tools || []).length)) };
      } catch (e) {
        last = e;
        if (e.status === 401 || e.status === 403) throw e;
      }
    }
    throw last;
  }

  function chatChain(o) {
    const co = chatOpt();
    const hasImg = o.messages.some((m) => m.images && m.images.length);
    const groqModels = hasImg ? GROQ_VISION : GROQ_CHAT;
    const gem = [], oai = [];
    if (o.search) {
      gem.push({ id: 'gemsearch', name: 'Gemini gratis + Google Search' + (o.urls ? ' + buka link' : ''), ok: () => !!S.keys.geminiFree, fn: () => gemChat(o, S.keys.geminiFree, GEM_SEARCH, true) });
      if (!hasImg) oai.push({ id: 'groqsearch', name: 'ChatGPT open-source (gpt-oss) gratis + cari web', ok: () => !!S.keys.groq, fn: () => oaChatMulti('https://api.groq.com/openai/v1/chat/completions', S.keys.groq, GROQ_CHAT, o, { tools: [{ type: 'browser_search' }], tool_choice: 'required', reasoning_effort: 'low' }) });
    }
    gem.push({ id: 'gemfree', name: 'Gemini gratis', ok: () => !!S.keys.geminiFree, fn: () => gemChat(o, S.keys.geminiFree, list(S.gem), false) });
    oai.push({ id: 'groq', name: hasImg ? 'Groq Vision gratis' : 'ChatGPT open-source (gpt-oss) gratis', ok: () => !!S.keys.groq, fn: () => oaChatMulti('https://api.groq.com/openai/v1/chat/completions', S.keys.groq, groqModels, o, hasImg ? null : { reasoning_effort: 'low' }) });
    // Kalau sama-sama gagal mencari, gabungkan: semua yang mencari dulu, baru yang tanpa cari.
    const a = co.first === 'openai' ? oai : gem, b = co.first === 'openai' ? gem : oai;
    const chain = a.filter((p) => /search/.test(p.id)).concat(b.filter((p) => /search/.test(p.id)), a.filter((p) => !/search/.test(p.id)), b.filter((p) => !/search/.test(p.id)));
    // o.freeOnly (cek kompetitor): tidak pernah memakai AI berbayar, dan key "Gemini gratis" yang sama
    // dengan key Gemini berbayar ditolak, karena project-nya punya billing dan pemakaiannya akan ditagih.
    if (o.freeOnly) return chain.filter((p) => !/^gem/.test(p.id) || S.keys.geminiFree !== S.keys.gemini);
    if (co.paid) {
      if (o.search) chain.push({ id: 'gempaidsearch', name: 'Gemini berbayar + Google Search', paid: true, ok: () => !!S.keys.gemini && S.keys.gemini !== S.keys.geminiFree, fn: () => gemChat(o, S.keys.gemini, list(S.gem), true, true) });
      chain.push({ id: 'openai', name: 'ChatGPT (OpenAI, berbayar)', paid: true, ok: () => !!S.keys.openai, fn: () => oaChatMulti('https://api.openai.com/v1/chat/completions', S.keys.openai, list(S.oai), o) });
      chain.push({ id: 'gempaid', name: 'Gemini berbayar', paid: true, ok: () => !!S.keys.gemini && S.keys.gemini !== S.keys.geminiFree, fn: () => gemChat(o, S.keys.gemini, list(S.gem), false, true) });
    }
    return chain;
  }

  // o = { system, messages: [{role:'user'|'assistant', text, images?}], search: bool, urls?: bool, temperature?: number }
  async function chat(o, log) {
    log = log || (() => {});
    const all = chatChain(o).filter((p) => p.ok());
    if (!all.length) throw new AIError('belum ada AI gratis untuk Tanya AI. Isi key "Gemini gratis" atau "Groq" di Pengaturan.', { none: true });
    const now = Date.now();
    const chain = all.filter((p) => !(coolUntil('chat', p) > now));
    if (!chain.length) {
      const mins = Math.ceil((Math.min(...all.map((p) => coolUntil('chat', p))) - now) / 60000);
      throw new AIError('kuota gratis semua AI obrolan sedang habis. Coba lagi sekitar ' + mins + ' menit lagi.');
    }
    let lastErr; const tried = [];
    for (const p of chain) {
      log(p.name);
      try {
        const out = await p.fn();
        return Object.assign(out, { provider: p.name, providerId: p.id, paid: !!p.paid, fellBack: tried, searched: /search/.test(p.id) });
      } catch (e) {
        lastErr = e; tried.push(p.name + ': ' + e.message);
        if (e.status === 429 || e.status === 402) setCool('chat', p, e);
      }
    }
    throw new AIError('semua AI obrolan gagal. Terakhir: ' + (lastErr && lastErr.message));
  }

  /* ---------- TES KEY ---------- */
  const TESTS = {
    geminiFree: async () => {
      // Tes sungguhan (bukan hanya daftar model) supaya ketahuan kalau key salah atau project-nya tidak punya kuota gratis.
      await gemChat({ system: 'Jawab singkat.', messages: [{ role: 'user', text: 'Jawab: ok' }] }, S.keys.geminiFree, list(S.gem), false);
    },
    gemini: async () => {
      const r = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': S.keys.gemini } }, 20000);
      // Deteksi otomatis nama model gambar Gemini yang tersedia untuk key ini.
      try {
        const j = await r.json();
        const imgs = (j.models || []).filter((m) => /image/.test(m.name) && !/imagen/.test(m.name) && (m.supportedGenerationMethods || []).includes('generateContent'))
          .map((m) => m.name.replace(/^models\//, '')).sort().reverse();
        const std = imgs.filter((m) => !/pro-image/.test(m)), pro = imgs.filter((m) => /pro-image/.test(m));
        if (std.length) S.gemImg = std.join(', ');
        if (pro.length) S.gemImgPro = pro.join(', ');
        save();
      } catch (e) {}
    },
    openai: async () => { await http('https://api.openai.com/v1/models', { headers: { authorization: 'Bearer ' + S.keys.openai } }, 20000); },
    claude: async () => { await http('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': S.keys.claude, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }, 20000); },
    groq: async () => { await http('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + S.keys.groq } }, 20000); },
    poll: async () => { await oaChat(POLL + '/v1/chat/completions', S.keys.poll, ['openai-fast', 'openai'], { prompt: 'Jawab: ok', temperature: 0 }); },
    hf: async () => { await http('https://huggingface.co/api/whoami-v2', { headers: { authorization: 'Bearer ' + S.keys.hf } }, 20000); }
  };

  window.AI = { chat, chatOpt, saveChatOpt, videoReadIDR, PRICE_DATE, http, DEFAULT_GEMIMG_PRO, unitCost, veoCostIDR, veoPrice, DEFAULT_VEO, budget, saveBudget, S, save, run, parseJSON, TESTS, CHAINS, DEFAULT_GEM, DEFAULT_GROQ, DEFAULT_GEMIMG, DEFAULT_OAI, DEFAULT_CLAUDE, AIError };
})();
