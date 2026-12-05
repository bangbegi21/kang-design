/* Kang Design — lapisan penyedia AI dengan cadangan otomatis.
   Setiap kemampuan (teks, analisis gambar, buat gambar, edit gambar, video) punya
   daftar penyedia berurutan. Jika satu gagal, otomatis mencoba yang berikutnya. */
(function () {
  'use strict';

  const DEFAULT_GEM = 'gemini-3.8-flash, gemini-3.6-flash, gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-2.5-flash';
  const DEFAULT_GROQ = 'openai/gpt-oss-120b, llama-3.3-70b-versatile, qwen/qwen3-32b';
  const GROQ_VISION = ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'];
  const POLL = 'https://gen.pollinations.ai';

  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('kd_settings') || '{}'); } catch (e) { s = {}; }
    s.keys = s.keys || {};
    s.gem = s.gem || DEFAULT_GEM;
    s.groq = s.groq || DEFAULT_GROQ;
    s.allowPaid = !!s.allowPaid;
    return s;
  }
  const S = load();
  function save() { try { localStorage.setItem('kd_settings', JSON.stringify(S)); } catch (e) {} }
  const list = (str) => String(str || '').split(',').map((x) => x.trim()).filter(Boolean);

  class AIError extends Error {
    constructor(msg, opts) { super(msg); Object.assign(this, opts || {}); }
  }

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
    clearTimeout(t);
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 300); } catch (e) {}
      const code = res.status;
      let msg = 'error ' + code;
      if (code === 401 || code === 403) msg = 'API key salah atau tidak punya akses';
      else if (code === 402) msg = 'saldo/kuota gratis habis';
      else if (code === 429) msg = 'kuota sedang habis, coba lagi nanti';
      else if (code === 404) msg = 'model tidak ditemukan';
      else if (code >= 500) msg = 'server penyedia sedang bermasalah';
      throw new AIError(msg, { status: code, detail });
    }
    return res;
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

  /* ---------- TEKS & ANALISIS GAMBAR ---------- */
  async function geminiText(o) {
    const key = S.keys.gemini;
    let last;
    for (const model of list(S.gem)) {
      const parts = (o.images || []).map((d) => { const p = dataUrlParts(d); return { inline_data: { mime_type: p.mime, data: p.b64 } }; });
      parts.push({ text: o.prompt });
      const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: o.temperature ?? 0.8 } };
      if (o.system) body.system_instruction = { parts: [{ text: o.system }] };
      if (o.json) body.generationConfig.responseMimeType = 'application/json';
      try {
        const r = await http('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body)
        });
        const j = await r.json();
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

  async function oaChat(url, key, models, o) {
    let last;
    for (const model of models) {
      const body = { model, messages: oaMessages(o), temperature: o.temperature ?? 0.8 };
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

  async function pollImage(o) {
    let last;
    const models = ['zimage', 'flux', 'imagen-4'].concat(S.allowPaid ? ['nanobanana', 'seedream5'] : []);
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

  async function pollFreeImage(o) {
    // Jalur klasik tanpa key: maks ±768px, antre 1 gambar per ±45 detik per jaringan.
    const scale = Math.min(1, Math.sqrt((768 * 768) / (o.w * o.h)));
    const q = new URLSearchParams({ width: Math.round(o.w * scale), height: Math.round(o.h * scale), seed: seed(), nologo: 'true' });
    const r = await http('https://image.pollinations.ai/prompt/' + encodeURIComponent(o.prompt) + '?' + q, {}, 150000);
    return { blob: await asImageBlob(r), model: 'pollinations klasik' };
  }

  /* ---------- EDIT GAMBAR (pakai foto produk + referensi) ---------- */
  function gptSize(w, h) { return w === h ? '1024x1024' : (h > w ? '1024x1536' : '1536x1024'); }

  async function pollEdit(o) {
    let last;
    const models = ['gptimage', 'klein', 'flux-2-dev'].concat(S.allowPaid ? ['nanobanana', 'kontext', 'seedream5'] : []);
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

  /* ---------- VIDEO ---------- */
  async function pollVideo(o) {
    let last;
    const models = ['grok-video'].concat(S.allowPaid ? ['seedance', 'ltx-2', 'wan', 'veo'] : []);
    for (const m of models) {
      const q = new URLSearchParams({ model: m, duration: o.duration, aspectRatio: o.aspect === '16:9' ? '16:9' : '9:16', seed: seed(), nologo: 'true' });
      try {
        const r = await http(POLL + '/image/' + encodeURIComponent(o.prompt) + '?' + q, { headers: { authorization: 'Bearer ' + S.keys.poll } }, 360000);
        const ct = r.headers.get('content-type') || '';
        if (!ct.startsWith('video/')) throw new AIError('server tidak mengirim video');
        return { blob: await r.blob(), model: m };
      } catch (e) { last = e; if (e.status === 401) throw e; }
    }
    throw last;
  }

  /* ---------- RANTAI CADANGAN ---------- */
  const has = (k) => () => !!S.keys[k];
  const always = () => true;
  const CHAINS = {
    text: [
      { name: 'Gemini', ok: has('gemini'), fn: geminiText },
      { name: 'Groq', ok: has('groq'), fn: groqText },
      { name: 'Pollinations', ok: has('poll'), fn: pollText },
      { name: 'Pollinations gratis (tanpa key)', ok: always, fn: pollFreeText }
    ],
    vision: [
      { name: 'Gemini', ok: has('gemini'), fn: geminiText },
      { name: 'Groq Vision', ok: has('groq'), fn: groqText },
      { name: 'Pollinations', ok: has('poll'), fn: pollText },
      { name: 'Pollinations gratis (tanpa key)', ok: always, fn: pollFreeText }
    ],
    image: [
      { name: 'Pollinations', ok: has('poll'), fn: pollImage },
      { name: 'Hugging Face', ok: has('hf'), fn: hfImage },
      { name: 'Pollinations gratis (tanpa key)', ok: always, fn: pollFreeImage }
    ],
    edit: [
      { name: 'Pollinations Edit', ok: has('poll'), fn: pollEdit }
    ],
    video: [
      { name: 'Pollinations Video', ok: has('poll'), fn: pollVideo }
    ]
  };

  const LABEL = { text: 'menulis', vision: 'menganalisis foto', image: 'membuat gambar', edit: 'mengedit foto', video: 'membuat video' };

  // Penyedia yang baru kehabisan kuota dilewati sementara (10 menit) supaya lebih cepat.
  const cooldown = {};
  async function run(cap, opts, log) {
    log = log || (() => {});
    const all = CHAINS[cap].filter((p) => p.ok());
    const now = Date.now();
    let chain = all.filter((p) => !(cooldown[cap + p.name] > now));
    if (!chain.length) chain = all;
    if (!chain.length) throw new AIError('belum ada AI untuk ' + LABEL[cap] + ' (isi API key di Pengaturan)', { none: true });
    let lastErr;
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i];
      log('… ' + p.name + ' sedang ' + LABEL[cap]);
      try {
        const out = await p.fn(opts);
        if ((cap === 'text' || cap === 'vision') && opts.json) out.data = parseJSON(out.text);
        log('✓ ' + p.name + (out.model ? ' (' + out.model + ')' : '') + ' berhasil', 'ok');
        out.provider = p.name;
        return out;
      } catch (e) {
        lastErr = e;
        if (e.status === 429 || e.status === 402) cooldown[cap + p.name] = Date.now() + 600000;
        log('✗ ' + p.name + ': ' + e.message + (i < chain.length - 1 ? ' → pindah ke cadangan' : ''), 'err');
      }
    }
    throw new AIError('semua AI untuk ' + LABEL[cap] + ' gagal. Terakhir: ' + (lastErr && lastErr.message));
  }

  /* ---------- TES KEY ---------- */
  const TESTS = {
    gemini: async () => { await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': S.keys.gemini } }, 20000); },
    groq: async () => { await http('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + S.keys.groq } }, 20000); },
    poll: async () => { await oaChat(POLL + '/v1/chat/completions', S.keys.poll, ['openai-fast', 'openai'], { prompt: 'Jawab: ok', temperature: 0 }); },
    hf: async () => { await http('https://huggingface.co/api/whoami-v2', { headers: { authorization: 'Bearer ' + S.keys.hf } }, 20000); }
  };

  window.AI = { S, save, run, parseJSON, TESTS, CHAINS, DEFAULT_GEM, DEFAULT_GROQ, AIError };
})();
