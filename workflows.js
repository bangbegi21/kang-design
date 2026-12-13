/* Kang Design — workflow = prompt yang "dibekukan".
   Tiap workflow berisi formulir sederhana dan resep prompt yang sudah jadi,
   jadi kamu tidak perlu menulis prompt dari awal. */
(function () {
  'use strict';

  const RATIOS = {
    '1:1': [1024, 1024], '3:4': [960, 1280], '4:5': [1024, 1280], '9:16': [864, 1536], '16:9': [1536, 864]
  };

  const BACKGROUNDS = {
    putih: 'pure seamless white background (#ffffff), clean e-commerce catalog style, soft natural contact shadow under the product',
    abu: 'soft light-grey studio sweep background with a gentle gradient, premium catalog look',
    kayu: 'warm light wooden floor with a small green potted plant softly blurred in the background, cozy lifestyle feel',
    pantai: 'fine golden beach sand with soft sunlight and a hint of turquoise sea blurred in the background, summer vibe',
    batu: 'smooth river stones with a little splash of clear water, fresh outdoor feel',
    kaki: 'worn on the feet of a young Indonesian person walking on a clean city sidewalk, shot at ground level, natural daylight, only feet and ankles visible',
    warna: 'bold solid colour background matching the brand colours, with a simple geometric podium, modern pop style'
  };

  function brand() {
    const b = window.APP.brand();
    const bits = [];
    if (b.name) bits.push('Nama brand: ' + b.name);
    if (b.product) bits.push('Produk: ' + b.product);
    if (b.target) bits.push('Target pembeli: ' + b.target);
    if (b.style) bits.push('Gaya visual: ' + b.style);
    if (b.colors) bits.push('Warna brand: ' + b.colors);
    bits.push('Gaya bahasa: ' + (b.tone || 'santai, akrab'));
    return bits.join('\n');
  }

  /* --- Analisis foto produk (dipakai semua workflow) --- */
  // Teks pembuka prompt saat ada beberapa foto produk (sisi berbeda dari produk yang sama).
  function angleNote(n) {
    return n > 1 ? 'The first ' + n + ' images all show the SAME single product from different sides/angles; use all of them together to understand its exact 3D shape, straps, sole and details. ' : '';
  }
  async function analyzeProduct(ctx, photos, notes) {
    photos = [].concat(photos);
    ctx.step('Menganalisis ' + (photos.length > 1 ? photos.length + ' foto produk (berbagai sisi)' : 'foto produk'));
    try {
      const r = await AI.run('vision', {
        json: true, temperature: 0.2, images: photos.map((p) => p.dataUrl),
        prompt: 'You are a footwear product photographer. ' + (photos.length > 1 ? 'These ' + photos.length + ' photos show the SAME product from different sides; combine them. ' : 'Look at this product photo. ') + 'Answer in JSON with keys: ' +
          '"name_id" (short Indonesian product name), "type" (e.g. flip-flop, slide sandal, sneaker), "colors", "material", ' +
          '"details" (straps, logo, sole pattern, texture, shape seen from each side), "description_id" (1-2 kalimat Bahasa Indonesia yang menjelaskan bentuk, warna, tali, logo dan sol produk), "description_en" (one or two precise English sentences describing the product so an image model can redraw it faithfully). ' +
          (notes ? 'Extra info from the seller: ' + notes : '')
      }, ctx.log);
      return r.data;
    } catch (e) {
      ctx.log('Analisis foto gagal, pakai deskripsi dari kamu saja', 'err');
      return { name_id: 'produk', description_en: notes || 'a pair of sandals', type: 'sandal' };
    }
  }

  // Produk dari katalog: pakai deskripsi terkunci, tanpa analisis foto ulang (lebih konsisten & hemat).
  const fromCat = (v) => !!(v.catalog && v.catalog.info);
  async function productInfo(ctx, v, notes) {
    if (fromCat(v)) {
      ctx.step('Memakai foto produk master: ' + v.catalog.name + ' · ' + v.catalog.variant + ' (deskripsi terkunci, ' + (v.photo || []).length + ' foto master)');
      return Object.assign({}, v.catalog.info);
    }
    return analyzeProduct(ctx, v.photo, notes);
  }

  /* --- Edit pakai foto asli; kalau gagal, buat ulang dari deskripsi --- */
  // strict = foto katalog: kalau edit foto asli gagal, berhenti dan tanya dulu (tidak diam-diam membuat ulang produk dari teks).
  async function editOrGenerateOnce(ctx, prompt, images, size, fallbackPrompt, strict) {
    const [w, h] = size;
    if (images && images.length) {
      try {
        const r = await AI.run('edit', { prompt, images, w, h, quality: ctx.quality }, ctx.log);
        return Object.assign(r, { faithful: true });
      } catch (e) {
        const [why, tip] = e.message.split('. Solusi: ');
        if (strict && !ctx.allowRecreate) {
          if (tip) ctx.log('💡 Saran: ' + tip, 'step');
          const err = new Error('edit foto asli gagal (' + why + '). Produk TIDAK dibuat ulang dari teks supaya tidak berbeda dari aslinya. Coba lagi nanti, atau pilih "Tetap buat dari deskripsi" (produk bisa sedikit berbeda).');
          err.needRecreate = true; throw err;
        }
        ctx.log('Edit foto asli belum bisa (' + why + '). Membuat gambar baru dari deskripsi produk (kemiripan lebih rendah)', 'err');
        if (tip && !ctx.tipShown) { ctx.tipShown = true; ctx.log('💡 Saran: ' + tip, 'step'); }
      }
    }
    const r = await AI.run('image', { prompt: fallbackPrompt || prompt, w, h, quality: ctx.quality }, ctx.log);
    return Object.assign(r, { faithful: false });
  }

  /* --- QC otomatis: AI pembaca foto membandingkan produk di hasil dengan foto master ---
     Mode (Pengaturan): off = tanpa cek, warn = cek & beri tanda, retry = cek, kalau tidak lolos ulang 1x lalu ambil yang terbaik.
     Cek memakai AI "membaca foto" (Gemini gratis lebih dulu), jauh lebih murah dari membuat gambar. */
  const qcMode = () => localStorage.getItem('kd_qc') || 'retry';
  const toDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  async function qcCheck(ctx, blob) {
    const refs = (ctx.qcRefs || []).slice(0, 3);
    if (!refs.length) return null;
    try {
      const r = await AI.run('vision', {
        json: true, temperature: 0, images: refs.concat([await toDataURL(blob)]),
        prompt: 'Quality control for product photos. Images 1-' + refs.length + ' are reference photos of the REAL product' + (ctx.qcDesc ? ' (' + ctx.qcDesc + ')' : '') + '. The LAST image is a generated marketing photo that must show exactly this product. ' +
          'Compare ONLY the product itself; ignore background, people, clothing, lighting, camera angle and how many products are shown. Check: overall shape and proportions, colours of each part, number and position of straps, logo design and placement, sole thickness and outsole pattern, motifs and textures. ' +
          'If the product is missing or hard to see, it fails. Be strict about logo and colour changes but tolerant of different viewing angles. ' +
          'Answer JSON: {"score": 0-100 similarity of the product, "pass": true if score >= 75 and there is no clear design change, "issues": ["each difference, short, in Bahasa Indonesia"]}'
      }, () => {});
      const d = r.data || {};
      const score = Math.max(0, Math.min(100, Math.round(+d.score || 0)));
      return { score, pass: d.pass === true && score >= 75, issues: (d.issues || []).map(String).slice(0, 4), by: r.provider };
    } catch (e) { ctx.log('QC dilewati: ' + e.message.split('. Solusi')[0], 'err'); return null; }
  }
  async function editOrGenerate(ctx, prompt, images, size, fallbackPrompt, strict) {
    const mode = qcMode();
    let r = await editOrGenerateOnce(ctx, prompt, images, size, fallbackPrompt, strict);
    if (mode === 'off' || !(ctx.qcRefs || []).length) return r;
    ctx.log('QC: membandingkan produk di hasil dengan foto master…');
    r.qc = await qcCheck(ctx, r.blob);
    if (!r.qc) return r;
    const say = (q) => (q.pass ? '✓ QC lolos, kemiripan ' + q.score + '/100' : '⚠ QC tidak lolos, kemiripan ' + q.score + '/100' + (q.issues.length ? ': ' + q.issues.join('; ') : ''));
    ctx.log(say(r.qc), r.qc.pass ? 'ok' : 'err');
    if (r.qc.pass || mode !== 'retry') return r;
    ctx.log('QC: mengulang 1x otomatis dengan koreksi…', 'step');
    const fix = ' QUALITY CONTROL: a previous attempt was REJECTED because the product did not match the real product photos' + (r.qc.issues.length ? ' (' + r.qc.issues.join('; ') + ')' : '') + '. Fix these differences and copy the product from the product photos exactly.';
    try {
      const r2 = await editOrGenerateOnce(ctx, prompt + fix, images, size, fallbackPrompt ? fallbackPrompt + fix : null, strict);
      r2.qc = await qcCheck(ctx, r2.blob);
      if (r2.qc) ctx.log('Ulang: ' + say(r2.qc), r2.qc.pass ? 'ok' : 'err');
      const best = !r2.qc || r2.qc.score >= r.qc.score ? r2 : r;
      if (best === r) ctx.log('Hasil pertama lebih mirip, itu yang dipakai.', 'step');
      best.qc = best.qc || r.qc; best.qcRetried = true;
      return best;
    } catch (e) { ctx.log('Ulang otomatis gagal: ' + e.message.split('. Solusi')[0] + '. Memakai hasil pertama.', 'err'); return r; }
  }

  /* --- Pola 2 langkah: plan() menyusun rencana yang bisa kamu edit, make() membuat hasil dari rencana itu --- */
  // Kunci identitas produk: bagian yang TIDAK boleh berubah, dipisah dari arahan kreatif (background, cahaya, angle, orang).
  const PRODUCT_LOCK = (n, desc) => angleNote(n) + 'NON-NEGOTIABLE PRODUCT IDENTITY: the product must be the exact same product as in the product photo(s)' + (desc ? ' (' + desc + ')' : '') + '. ' +
    'Do NOT change: shape and geometry, proportions and size relative to the foot, original colours, logo design and logo placement, number and position of straps, sole and outsole construction and pattern, materials and textures, stitching and structural details. ' +
    'Do not add, remove or redesign any part of the product. ONLY the environment, background, lighting, shadows, camera angle, composition, people and styling may change, as described below. ';
  // Satu sumber deskripsi produk: teks "Detail produk" di rencana. Kalau kamu mengeditnya, deskripsi lama hasil analisis tidak dipakai lagi.
  function productText(plan, vals, key) {
    const orig = ((plan.fields.find((f) => f.id === key) || {}).value || '').trim();
    const cur = (vals[key] || '').trim();
    const en = (plan.info && plan.info.description_en) || '';
    if (!cur) return en;
    if (cur === orig && en) return en + ' / ' + cur;
    return 'seller-corrected description in Indonesian, this is the truth and overrides anything else: ' + cur;
  }
  const productField = (info) => ({ id: 'product', label: 'Detail produk (harus sama persis, edit kalau ada yang salah)', value: info.description_id || info.description_en || '' });
  const RULES_CONSIST = 'Follow the plan below exactly; the plan was approved by the seller and overrides anything else. Keep everything consistent: clothing and hairstyle must match the person\'s gender and age. ';
  const planBlock = (vals, keys) => 'PLAN (written in Indonesian, follow it exactly):\n' + keys.filter(([k]) => vals[k]).map(([k, l]) => '- ' + l + ': ' + vals[k]).join('\n') + '\n';
  const NOTE_RULE = (notes) => notes ? 'CATATAN PENJUAL (prioritas tertinggi, menang atas apa pun yang terlihat di foto contoh): "' + notes + '". ' : '';

  /* ================= WORKFLOW 1: Foto produk marketplace ================= */
  const BG_ID = {
    putih: 'Background putih polos bersih ala katalog, bayangan halus di bawah produk',
    abu: 'Studio abu-abu muda dengan gradasi lembut, kesan premium',
    kayu: 'Lantai kayu terang, tanaman hijau kecil blur di belakang, suasana hangat',
    pantai: 'Pasir pantai keemasan, cahaya matahari lembut, laut biru blur di belakang',
    batu: 'Batu sungai halus dengan sedikit cipratan air jernih',
    kaki: 'Dipakai di kaki orang yang berjalan di trotoar kota yang bersih, kamera rendah, hanya kaki & pergelangan terlihat',
    warna: 'Background warna solid sesuai warna brand dengan podium geometris sederhana'
  };
  const W1 = {
    id: 'marketplace',
    title: 'Foto produk marketplace',
    desc: 'Foto produk rapi untuk Shopee, Tokopedia, TikTok Shop. Bisa meniru format foto contoh dari marketplace, produk tetap sama.',
    art: 'studio',
    makeLabel: 'foto',
    estimate: (v) => {
      const nr = (v.refs || []).length;
      return { items: [{ cap: 'vision', n: (fromCat(v) ? 0 : 1) + (nr ? 1 : 0), plan: true }, { cap: 'edit', n: nr || +v.n || 1, unit: 'foto', q: v.quality }] };
    },
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (boleh beberapa sisi, maks 4)', max: 4, required: true },
      { id: 'refs', type: 'photos', label: 'Foto contoh format marketplace (opsional, maks 4). 1 contoh = 1 foto hasil yang meniru posisi, angle & background-nya', max: 4 },
      { id: 'bg', type: 'seg', label: 'Background', options: [['ikut', 'Ikuti foto contoh'], ['putih', 'Putih polos'], ['abu', 'Studio abu'], ['kayu', 'Lantai kayu'], ['pantai', 'Pantai'], ['batu', 'Batu & air'], ['kaki', 'Dipakai model'], ['warna', 'Warna brand'], ['custom', 'Tulis sendiri']], value: 'ikut' },
      { id: 'custom', type: 'text', label: 'Background tulis sendiri (jika pilih "Tulis sendiri")', placeholder: 'contoh: di atas handuk pantai bergaris biru' },
      { id: 'quality', type: 'seg', label: 'Kualitas gambar (Gemini)', options: [['std', 'Standar ±Rp1.150/gambar'], ['pro', 'Pro ±Rp2.300/gambar, lebih detail']], value: 'std' },
      { id: 'ratio', type: 'seg', label: 'Ukuran', options: [['1:1', '1:1 marketplace'], ['3:4', '3:4'], ['9:16', '9:16 story']], value: '1:1' },
      { id: 'n', type: 'seg', label: 'Jumlah variasi (dipakai jika tanpa foto contoh)', options: [['1', '1'], ['2', '2'], ['3', '3']], value: '2' },
      { id: 'notes', type: 'textarea', label: 'Catatan (opsional, paling diutamakan)', placeholder: 'contoh: tampilkan sepasang, logo di tali harus terlihat' }
    ],
    async plan(v, ctx) {
      const info = await productInfo(ctx, v, v.notes);
      const refs = v.refs || [];
      const bgText = v.bg === 'custom' ? (v.custom || BG_ID.putih) : v.bg === 'ikut' ? (refs.length ? '' : BG_ID.putih) : BG_ID[v.bg];
      const fields = [productField(info)];
      let shots = [];
      if (refs.length) {
        ctx.step('Membaca ' + refs.length + ' foto contoh format marketplace');
        try {
          const r = await AI.run('vision', {
            json: true, temperature: 0.2, images: refs.map((x) => x.dataUrl),
            prompt: 'Ini ' + refs.length + ' foto contoh format foto produk marketplace, urut dari 1 sampai ' + refs.length + '. Untuk SETIAP foto, jelaskan formatnya supaya fotografer bisa meniru persis dengan produk lain: ' +
              'jumlah produk (satu / sepasang), posisi & arah produk (mis. miring 45°, menapak lantai, tampak atas, tampak sol), letak di frame, tinggi & sudut kamera, background, cahaya & bayangan, ruang kosong. Abaikan merek/teks/watermark di foto contoh. ' +
              'Jawab JSON: {"shots":["deskripsi format foto 1 dalam Bahasa Indonesia", "..."]}'
          }, ctx.log);
          shots = ((r.data || {}).shots || []).map(String);
        } catch (e) { ctx.log('Foto contoh tidak bisa dibaca rinci, AI gambar akan meniru contohnya langsung', 'err'); }
        refs.forEach((_, i) => fields.push({ id: 'shot' + i, label: 'Foto ' + (i + 1) + ' (meniru contoh ' + (i + 1) + ')', value: shots[i] || 'Tiru posisi, angle, background dan cahaya foto contoh ' + (i + 1) + '.', rows: 3, group: i === 0 }));
      } else {
        const angles = ['Tampak depan sedikit menyerong, produk di tengah', 'Tampak samping 3/4, menapak lantai', 'Flat lay dari atas'].slice(0, +v.n);
        angles.forEach((a, i) => fields.push({ id: 'shot' + i, label: 'Foto ' + (i + 1), value: a, rows: 2, group: i === 0 }));
      }
      fields.push({ id: 'bg', label: 'Background' + (refs.length ? ' (kosongkan = ikuti foto contoh)' : ''), value: bgText, group: true });
      fields.push({ id: 'light', label: 'Pencahayaan', value: refs.length ? '' : 'Cahaya studio lembut merata, bayangan natural, warna produk akurat' });
      fields.push({ id: 'notes', label: 'Catatan tambahan', value: v.notes || '' });
      return { info, count: refs.length || +v.n, useRefs: refs.length > 0, fields };
    },
    async make(v, plan, vals, ctx) {
      const size = RATIOS[v.ratio], pb = v.photo.map((p) => p.blob), np = pb.length;
      for (let i = 0; i < plan.count; i++) {
        ctx.step('Membuat foto ' + (i + 1) + ' dari ' + plan.count);
        const ref = plan.useRefs ? v.refs[i] : null;
        const intro = ref ? (np > 1 ? 'Images 1-' + np + ' show THE PRODUCT from different sides. ' : 'Image 1 is THE PRODUCT. ') +
          'The LAST image is a LAYOUT REFERENCE from a marketplace listing: copy its composition, product count and orientation, placement in the frame, camera height and angle, background, lighting and shadows as closely as possible, but REPLACE its product with THE PRODUCT. Never copy any text, logo, watermark or the reference product itself. ' : '';
        const prompt = intro + PRODUCT_LOCK(np, productText(plan, vals, 'product')) + RULES_CONSIST + 'Professional e-commerce product photo. ' +
          planBlock(Object.assign({}, vals, { shot: vals['shot' + i] }), [['shot', 'Format foto ini'], ['bg', 'Background'], ['light', 'Pencahayaan'], ['notes', 'Catatan']]) +
          'Tack-sharp, true-to-life colours, ' + v.ratio + ' framing. No text, no watermark, no extra products.';
        const r = await editOrGenerate(ctx, prompt, ref ? pb.concat([ref.blob]) : pb, size, null, true);
        await ctx.addImage(r.blob, W1.title + ' ' + (i + 1) + ' · ' + (plan.info.name_id || ''), r);
      }
    }
  };

  /* ================= WORKFLOW 2: Foto berdasarkan referensi ================= */
  const W2 = {
    id: 'reference',
    title: 'Foto berdasarkan referensi',
    desc: 'Unggah foto produkmu dan foto contoh yang kamu suka. Cek & edit rencananya dulu, baru AI membuat foto dengan suasana yang mirip.',
    art: 'ref',
    makeLabel: 'gambar',
    estimate: (v) => ({ items: [{ cap: 'vision', n: fromCat(v) ? 1 : 2, plan: true }, { cap: 'edit', n: +v.n || 1, q: v.quality }] }),
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produkmu (boleh beberapa sisi, maks 4)', max: 4, required: true },
      { id: 'refs', type: 'photos', label: 'Foto contoh / referensi (1–4)', max: 4, required: true },
      { id: 'people', type: 'seg', label: 'Orang di foto contoh', options: [['similar', 'Ganti orang lain yang mirip tipenya'], ['same', 'Usahakan mirip orangnya'], ['none', 'Tanpa orang, produk saja']], value: 'similar' },
      { id: 'copy', type: 'checks', label: 'Yang ditiru dari foto contoh', options: [['location', 'Tempat & background'], ['lighting', 'Pencahayaan'], ['pose', 'Pose & gaya orang'], ['composition', 'Angle kamera & komposisi'], ['color', 'Warna & mood'], ['props', 'Properti / aksesoris'], ['outfit', 'Gaya pakaian']], value: ['location', 'lighting', 'pose', 'composition', 'color', 'props'] },
      { id: 'close', type: 'seg', label: 'Seberapa mirip', options: [['loose', 'Mirip suasananya saja'], ['close', 'Cukup mirip, tapi bukan copy']], value: 'loose' },
      { id: 'quality', type: 'seg', label: 'Kualitas gambar (Gemini)', options: [['std', 'Standar ±Rp1.150/gambar'], ['pro', 'Pro ±Rp2.300/gambar, lebih detail']], value: 'std' },
      { id: 'ratio', type: 'seg', label: 'Ukuran', options: [['1:1', '1:1'], ['4:5', '4:5 feed'], ['9:16', '9:16 story']], value: '4:5' },
      { id: 'n', type: 'seg', label: 'Jumlah variasi', options: [['1', '1'], ['2', '2'], ['3', '3']], value: '2' },
      { id: 'notes', type: 'textarea', label: 'Catatan tambahan (opsional, paling diutamakan)', placeholder: 'contoh: anak laki-laki umur 6 tahun, pakai celana pendek, suasana pagi' }
    ],
    async plan(v, ctx) {
      const info = await productInfo(ctx, v, '');
      ctx.step('Membaca foto contoh & menyusun rencana foto');
      const copyNames = { location: 'tempat & background', lighting: 'pencahayaan', pose: 'pose', composition: 'angle kamera & komposisi', color: 'warna & mood', props: 'properti', outfit: 'gaya pakaian' };
      const copy = (v.copy || []).map((k) => copyNames[k]).join(', ') || 'suasana umum';
      const peopleRule = v.people === 'none' ? 'Tidak boleh ada orang; tampilkan produk saja di dalam suasana itu.'
        : v.people === 'same' ? 'Jika foto contoh ada orangnya, buat model yang mirip orang itu (umur, penampilan, gaya).'
        : 'Jika foto contoh ada orangnya, ganti dengan ORANG LAIN yang tipenya mirip (umur & jenis kelamin sama, wajah dan orangnya berbeda).';
      const r = await AI.run('vision', {
        json: true, temperature: 0.4, images: v.refs.map((x) => x.dataUrl),
        prompt: 'Kamu art director foto promosi alas kaki. Foto-foto ini adalah CONTOH suasana. Susun rencana foto BARU yang mirip (bukan salinan) untuk produk penjual: ' + (info.description_id || info.description_en) + '.\n' +
          'Yang ditiru dari contoh: ' + copy + '. Hal yang tidak ditiru boleh kamu tentukan sendiri agar cocok dengan produk.\n' +
          'Aturan orang: ' + peopleRule + ' Orang (jika ada) WAJIB memakai produk penjual di kakinya, terlihat jelas.\n' +
          NOTE_RULE(v.notes) + 'Kalau catatan menyebut jenis kelamin/umur, semua detail (pakaian, rambut, pose) harus konsisten dengan itu, misalnya anak laki-laki tidak memakai rok.\n' +
          'Target brand: ' + (window.APP.brand().target || '-') + '.\n' +
          'Jawab JSON berbahasa Indonesia dengan kunci: "contoh" (1 kalimat ringkasan foto contoh), "orang" (siapa, umur, jenis kelamin, penampilan; atau "Tanpa orang"), "pose", "pakaian", "tempat", "cahaya", "kamera" (angle, jarak, framing), "warna_mood", "properti".'
      }, ctx.log);
      const p = r.data || {};
      return {
        info, intro: p.contoh ? 'Foto contoh: ' + p.contoh : '',
        fields: [
          { id: 'orang', label: 'Orang / model', value: p.orang || '' },
          { id: 'pose', label: 'Pose', value: p.pose || '' },
          { id: 'pakaian', label: 'Pakaian', value: p.pakaian || '' },
          { id: 'tempat', label: 'Tempat & background', value: p.tempat || '' },
          { id: 'cahaya', label: 'Pencahayaan', value: p.cahaya || '' },
          { id: 'kamera', label: 'Angle kamera & komposisi', value: p.kamera || '' },
          { id: 'warna', label: 'Warna & mood', value: p.warna_mood || '' },
          { id: 'properti', label: 'Properti', value: p.properti || '' },
          productField(info)
        ]
      };
    },
    async make(v, plan, vals, ctx) {
      const pb = v.photo.map((p) => p.blob), np = pb.length;
      const sendRefs = v.close === 'close';
      const noPeople = /^tanpa orang/i.test(vals.orang || '') || v.people === 'none';
      const intro = (np > 1 ? 'Images 1-' + np + ' show the PRODUCT from different sides' : 'Image 1 is the PRODUCT') +
        (sendRefs ? '; the last ' + v.refs.length + ' image(s) are MOOD REFERENCES only: take inspiration, create a NEW photo, never copy the people or footwear in them. ' : '. ');
      const base = intro + PRODUCT_LOCK(np, productText(plan, vals, 'product')) + RULES_CONSIST + 'Photorealistic promotional photo. ' +
        (noPeople ? 'No people in the photo. ' : 'The person wears THE PRODUCT on their feet, clearly visible and in sharp focus. Wholesome, age-appropriate, fully clothed. ') +
        planBlock(vals, [['orang', 'Orang'], ['pose', 'Pose'], ['pakaian', 'Pakaian'], ['tempat', 'Tempat'], ['cahaya', 'Cahaya'], ['kamera', 'Kamera'], ['warna', 'Warna & mood'], ['properti', 'Properti']]) +
        'Professional commercial photography, ' + v.ratio + ' framing, no text, no watermark.';
      const variations = ['', ' Variation: slightly different camera angle and pose.', ' Variation: closer shot that highlights the product on the feet.'];
      const size = RATIOS[v.ratio], n = +v.n;
      for (let i = 0; i < n; i++) {
        ctx.step('Membuat foto ' + (i + 1) + ' dari ' + n);
        const r = await editOrGenerate(ctx, base + (variations[i] || ''), pb.concat(sendRefs ? v.refs.map((x) => x.blob) : []), size, null, true);
        await ctx.addImage(r.blob, W2.title, r);
      }
    }
  };

  /* ================= WORKFLOW 3: Karosel IG / TikTok ================= */
  const W3 = {
    id: 'carousel',
    title: 'Karosel Instagram & TikTok',
    desc: 'Ide konten, teks tiap slide, caption, hashtag. Cek & edit rencananya dulu, baru gambar slide dibuat.',
    art: 'carousel',
    makeLabel: 'gambar slide',
    estimate: (v) => ({ items: [{ cap: 'vision', n: (v.photo || []).length && !fromCat(v) ? 1 : 0, plan: true }, { cap: 'text', n: 1, plan: true }, { cap: (v.photo || []).length ? 'edit' : 'image', n: +v.count || 5, q: v.quality }] }),
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (disarankan, boleh beberapa sisi, maks 4)', max: 4 },
      { id: 'goal', type: 'seg', label: 'Tujuan konten', options: [['promo', 'Promo / diskon'], ['launch', 'Produk baru'], ['edu', 'Edukasi / tips'], ['why', 'Kenapa pilih kami'], ['ootd', 'Lookbook / OOTD']], value: 'promo' },
      { id: 'quality', type: 'seg', label: 'Kualitas gambar (Gemini)', options: [['std', 'Standar ±Rp1.150/gambar'], ['pro', 'Pro ±Rp2.300/gambar, lebih detail']], value: 'std' },
      { id: 'ratio', type: 'seg', label: 'Platform', options: [['4:5', 'Instagram 4:5'], ['3:4', 'TikTok foto 3:4'], ['1:1', 'Kotak 1:1']], value: '4:5' },
      { id: 'count', type: 'seg', label: 'Jumlah slide', options: [['3', '3'], ['5', '5'], ['7', '7']], value: '5' },
      { id: 'info', type: 'textarea', label: 'Info penting', placeholder: 'contoh: harga 49rb, diskon 20% sampai Minggu, anti licin, ringan, tersedia 5 warna', required: true },
      { id: 'overlay', type: 'checks', label: 'Teks di gambar', options: [['on', 'Tempel judul & teks di setiap slide']], value: ['on'] }
    ],
    async plan(v, ctx) {
      const photo = v.photo[0];
      const info = photo ? await productInfo(ctx, v, v.info) : { description_en: 'stylish sandals', description_id: 'sandal', name_id: 'sandal' };
      const goals = { promo: 'promo/diskon yang bikin orang segera beli', launch: 'pengenalan produk baru', edu: 'edukasi/tips seputar sandal (cara memilih, merawat, padu padan)', why: 'alasan memilih brand ini dibanding yang lain', ootd: 'inspirasi gaya/OOTD memakai sandal ini' };
      ctx.step('Menyusun ide & teks karosel');
      const r = await AI.run('text', {
        json: true,
        system: 'Kamu copywriter media sosial untuk brand sandal lokal Indonesia. Tulis dalam Bahasa Indonesia yang natural. Jawab hanya JSON.',
        prompt: brand() + '\nProduk: ' + (info.name_id || '') + ' — ' + (info.description_id || info.description_en || '') + '\nInfo & catatan penjual (wajib diikuti): ' + v.info +
          '\nBuat karosel ' + v.count + ' slide dengan tujuan: ' + goals[v.goal] + '. Slide 1 hook kuat yang bikin berhenti scroll, slide terakhir ajakan bertindak.' +
          '\nFormat JSON: {"slides":[{"headline":"maks 7 kata","body":"maks 18 kata","visual":"deskripsi foto untuk slide ini dalam Bahasa Indonesia, menampilkan produk, tanpa tulisan"}],"caption":"caption 2-4 kalimat dengan emoji secukupnya","hashtags":["10 hashtag"],"cta":"ajakan singkat"}'
      }, ctx.log);
      const p = r.data || {};
      const slides = (p.slides || []).slice(0, +v.count);
      if (!slides.length) throw new Error('AI tidak mengirim isi slide. Coba buat rencana lagi.');
      const fields = photo ? [productField(info)] : [];
      slides.forEach((s, i) => {
        fields.push({ id: 'h' + i, label: 'Slide ' + (i + 1) + ' · judul', value: s.headline || '', group: true });
        fields.push({ id: 'b' + i, label: 'Slide ' + (i + 1) + ' · teks', value: s.body || '' });
        fields.push({ id: 'v' + i, label: 'Slide ' + (i + 1) + ' · gambar', value: s.visual || s.visual_en || '' });
      });
      const tags = (p.hashtags || []).map((t) => (t.startsWith('#') ? t : '#' + t)).join(' ');
      fields.push({ id: 'caption', label: 'Caption', value: (p.caption || '') + '\n\n' + (p.cta || '') + '\n\n' + tags, rows: 5, group: true });
      return { info, count: slides.length, fields };
    },
    async make(v, plan, vals, ctx) {
      const photo = v.photo[0], pb = v.photo.map((p) => p.blob), size = RATIOS[v.ratio];
      const items = []; let failMsg = '';
      for (let i = 0; i < plan.count; i++) {
        ctx.step('Membuat gambar slide ' + (i + 1) + ' dari ' + plan.count);
        const prompt = (photo ? PRODUCT_LOCK(pb.length, productText(plan, vals, 'product')) : 'Product: ' + (plan.info.description_en || '') + '. ') + RULES_CONSIST + 'Social media photo for slide ' + (i + 1) + '. ' +
          planBlock(vals, [['v' + i, 'Isi foto']]) + 'Style: ' + (window.APP.brand().style || 'bright, clean, modern') +
          '. Leave calm empty space at the top for text, photorealistic, no text, no watermark.';
        try {
          const res = await editOrGenerate(ctx, prompt, photo ? pb : null, size);
          let blob = res.blob;
          if ((v.overlay || []).includes('on')) blob = await window.APP.overlayText(blob, size, vals['h' + i], vals['b' + i], i, plan.count);
          items.push({ blob, title: 'Slide ' + (i + 1) + ': ' + vals['h' + i], meta: res });
        } catch (e) { failMsg = e.message; ctx.log('Slide ' + (i + 1) + ' dilewati: ' + e.message, 'err'); }
      }
      if (items.length) await ctx.addCarousel(items);
      ctx.text('Caption', vals.caption || '');
      ctx.text('Teks per slide', Array.from({ length: plan.count }, (_, i) => (i + 1) + '. ' + vals['h' + i] + '\n   ' + vals['b' + i]).join('\n'));
      if (!items.length) throw new Error(failMsg || 'gambar slide gagal dibuat');
      if (items.length < plan.count) ctx.log((plan.count - items.length) + ' slide belum jadi. Teksnya tetap ada di bawah.', 'err step');
    }
  };

  /* ================= WORKFLOW 4: Video komersial ================= */
  const SCENES_FOR = { 8: 2, 15: 4, 30: 5 };
  const clipLen = (sec) => [4, 6, 8].find((d) => d >= sec - 0.01) || 8;
  const W4 = {
    id: 'video',
    title: 'Video komersial pendek',
    desc: 'Skrip & storyboard dulu (bisa kamu edit), lalu video untuk Reels/TikTok dengan durasi sesuai pilihan.',
    art: 'video',
    makeLabel: 'video',
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (boleh beberapa sisi, maks 4)', max: 4, required: true },
      { id: 'refvid', type: 'video', label: 'Video referensi (opsional). AI meniru alur, gerakan kamera & tempo-nya, bukan menyalin. Maks 60 detik pertama yang dibaca' },
      { id: 'goal', type: 'seg', label: 'Tujuan', options: [['promo', 'Promo'], ['launch', 'Produk baru'], ['story', 'Storytelling brand'], ['feature', 'Pamer keunggulan']], value: 'promo' },
      { id: 'dur', type: 'seg', label: 'Durasi', options: [['8', '8 detik'], ['15', '15 detik'], ['30', '30 detik']], value: '15' },
      { id: 'quality', type: 'seg', label: 'Kualitas gambar (Gemini)', options: [['std', 'Standar ±Rp1.150/gambar'], ['pro', 'Pro ±Rp2.300/gambar, lebih detail']], value: 'std' },
      { id: 'ratio', type: 'seg', label: 'Format', options: [['9:16', '9:16 Reels/TikTok'], ['1:1', '1:1'], ['16:9', '16:9 YouTube']], value: '9:16' },
      { id: 'info', type: 'textarea', label: 'Pesan utama & catatan', placeholder: 'contoh: sandal anti licin buat musim hujan, harga 59rb, model anak laki-laki', required: true },
      { id: 'mode', type: 'seg', label: 'Hasil', options: [['veo', 'Video AI Veo (Gemini, berbayar)'], ['slideshow', 'Slideshow gambar AI'], ['pollai', 'Video AI gratis (eksperimen)'], ['script', 'Skrip saja']], value: 'veo' }
    ],
    estimate(v) {
      const n = SCENES_FOR[v.dur] || 4, per = (+v.dur) / n;
      const items = [{ cap: 'vision', n: fromCat(v) ? 0 : 1, plan: true }, { cap: 'text', n: 1, plan: true }];
      const extra = [];
      const rv = (v.refvid || [])[0];
      if (rv) {
        if (rv.video && AI.S.keys.gemini) extra.push({ label: 'Analisis video referensi ' + Math.round(rv.read) + ' dtk', idr: AI.videoReadIDR(rv.read), gemini: true, plan: true });
        else items.push({ cap: 'vision', n: 1, plan: true, unit: 'baca video (cuplikan gambar)' });
      }
      if (v.mode !== 'script') items.push({ cap: 'edit', n, q: v.quality });
      if (v.mode === 'veo') extra.push({ label: 'Veo ' + n + ' klip × ' + clipLen(per) + ' dtk', idr: AI.veoCostIDR(n * clipLen(per)), gemini: true });
      return { items, extra };
    },
    async plan(v, ctx) {
      const info = await productInfo(ctx, v, v.info);
      const total = +v.dur, n = SCENES_FOR[v.dur] || 4, per = total / n;
      // Langkah opsional: baca alur video referensi (urutan shot, gerakan kamera, tempo, mood).
      let ref = null;
      const rv = (v.refvid || [])[0];
      if (rv) {
        ctx.step('Membaca alur video referensi (' + Math.round(rv.read) + ' detik)');
        const ask = 'Kamu editor video iklan. Ini video referensi (contoh gaya) berdurasi ±' + Math.round(rv.read) + ' detik. Bedah strukturnya supaya bisa ditiru untuk produk lain. Abaikan merek, logo, wajah dan produk di video itu. ' +
          'Jawab JSON Bahasa Indonesia: {"ringkasan":"1 kalimat","alur":"struktur cerita, mis. Hook → masalah → solusi → detail → ajakan","hook":"teknik 2 detik pertama","tempo":"jumlah potongan, rata-rata detik per shot, cepat/lambat","shots":[{"waktu":"0-2 dtk","jenis":"close-up/medium/wide/POV/dll","kamera":"diam/dolly/pan/handheld/orbit/dll","aksi":"apa yang terjadi","transisi":"cut/whip/match cut/dll"}],"gaya_visual":"warna, cahaya, lokasi, grading","teks_layar":"gaya & posisi teks","musik_audio":"jenis musik/suara, irama"}';
        const tries = [];
        if (rv.video && AI.S.keys.gemini) tries.push({ only: 'gemini', video: rv.video, label: 'video utuh' });
        tries.push({ images: rv.frames.map((f) => f.dataUrl), label: 'cuplikan', pre: 'Gambar-gambar ini adalah ' + rv.frames.length + ' cuplikan berurutan dari video tersebut pada detik: ' + rv.frames.map((f) => f.t.toFixed(1)).join(', ') + '. ' });
        for (const t of tries) {
          try {
            const r = await AI.run('vision', { json: true, temperature: 0.2, only: t.only, video: t.video, images: t.images, prompt: (t.pre || '') + ask }, ctx.log);
            ref = r.data || null; if (ref) { ctx.log('Video referensi terbaca (' + t.label + ')', 'ok'); break; }
          } catch (e) { ctx.log('Membaca video referensi (' + t.label + ') gagal: ' + e.message, 'err'); }
        }
        if (!ref) ctx.log('Video referensi tidak terbaca, storyboard dibuat tanpa referensi', 'err step');
      }
      ctx.step('Menulis skrip & storyboard');
      const refText = ref ? '\nVIDEO REFERENSI (tiru alur, hook, tempo, jenis shot, gerakan kamera, transisi dan gayanya; sesuaikan dengan produk penjual dan jumlah scene; JANGAN menyalin merek, orang atau produk di video itu):\n' + JSON.stringify(ref).slice(0, 4000) : '';
      const req = {
        json: true,
        system: 'Kamu sutradara iklan pendek untuk TikTok/Reels brand sandal lokal Indonesia. Kamu menyusun storyboard yang runtut: setiap scene punya peran jelas dalam alur cerita dan terhubung mulus ke scene berikutnya. Bahasa Indonesia natural. Jawab hanya JSON.',
        prompt: brand() + '\nProduk: ' + (info.name_id || '') + ' — ' + (info.description_id || info.description_en) + '\nPesan utama & catatan penjual (wajib diikuti, termasuk detail model): ' + v.info +
          '\nTujuan: ' + v.goal + '. Durasi total ' + total + ' detik, tepat ' + n + ' scene masing-masing ±' + per.toFixed(1) + ' detik, format ' + v.ratio + (v.ratio === '1:1' ? ' (produk & orang selalu di tengah frame karena video dipotong kotak)' : '') + '.' + refText +
          '\nAturan: scene 1 adalah hook kuat (berhenti scroll dalam 2 detik), scene terakhir ajakan bertindak. Produk penjual terlihat jelas di setiap scene. Orang, lokasi, warna dan cahaya KONSISTEN di semua scene. Setiap scene satu shot berkesinambungan (cocok untuk AI video).' +
          '\nFormat JSON: {"title":"judul","alur":"alur cerita 1-2 kalimat, mis. Hook → masalah → solusi → detail → ajakan","gaya":"gaya keseluruhan yang sama untuk semua scene: model (umur, gender, pakaian), lokasi, warna, cahaya, mood, tempo editing","scenes":[{"peran":"Hook/Masalah/Solusi/Detail produk/Bukti/Ajakan","shot":"jenis shot & framing","kamera":"gerakan kamera","aksi":"apa yang terjadi dan bagaimana produk terlihat","transisi":"cara pindah ke scene berikutnya","on_screen_text":"teks di layar maks 6 kata","voiceover":"narasi singkat yang muat dalam durasi scene"}],"caption":"caption posting","hashtags":["8 hashtag"],"music":"saran jenis musik & tempo"}'
      };
      const r = await AI.run('text', req, ctx.log);
      let p = r.data || {};
      // AI kadang memberi scene lebih sedikit dari yang diminta: minta ulang sekali, lalu beri tahu kalau tetap kurang.
      if ((p.scenes || []).length < n) {
        ctx.log('AI hanya memberi ' + (p.scenes || []).length + ' dari ' + n + ' scene, meminta ulang sekali…', 'err');
        try {
          const r2 = await AI.run('text', { json: true, system: req.system, prompt: req.prompt + '\nPENTING: array "scenes" WAJIB berisi tepat ' + n + ' scene.' }, ctx.log);
          if (((r2.data || {}).scenes || []).length > (p.scenes || []).length) p = r2.data;
        } catch (e) { ctx.log('Permintaan ulang gagal: ' + e.message, 'err'); }
        if ((p.scenes || []).length < n && (p.scenes || []).length) ctx.log('Storyboard tetap ' + p.scenes.length + ' scene (diminta ' + n + '). Total durasi tetap ' + total + ' detik, tiap scene jadi lebih panjang. Tekan "Buat ulang rencana" kalau mau coba lagi.', 'err step');
      }
      const scenes = (p.scenes || []).slice(0, n);
      if (!scenes.length) throw new Error('AI tidak mengirim storyboard. Coba buat rencana lagi.');
      if (v.ratio === '1:1' && (v.mode === 'veo' || v.mode === 'pollai')) ctx.log('Catatan: AI video hanya bisa membuat 9:16 atau 16:9. Untuk 1:1, klip dibuat 9:16 dengan produk di tengah, lalu dipotong jadi kotak.', 'step');
      const sec = +(total / scenes.length).toFixed(2);
      const fields = [productField(info)];
      fields.push({ id: 'alur', label: 'Alur cerita', value: p.alur || '', group: true });
      fields.push({ id: 'gaya', label: 'Gaya keseluruhan (dipakai sama di semua scene)', value: p.gaya || '', rows: 3 });
      scenes.forEach((s, i) => {
        const vis = s.peran || s.shot || s.aksi
          ? ['Peran: ' + (s.peran || ''), 'Shot: ' + (s.shot || ''), 'Kamera: ' + (s.kamera || ''), 'Aksi: ' + (s.aksi || s.visual || ''), 'Transisi: ' + (s.transisi || '')].join('\n')
          : (s.visual || '');
        fields.push({ id: 'v' + i, label: 'Scene ' + (i + 1) + ' (' + sec + ' dtk) · visual', value: vis, rows: 5, group: true });
        fields.push({ id: 't' + i, label: 'Scene ' + (i + 1) + ' · teks di layar', value: s.on_screen_text || '' });
        fields.push({ id: 'o' + i, label: 'Scene ' + (i + 1) + ' · voice over', value: s.voiceover || '' });
      });
      fields.push({ id: 'music', label: 'Musik', value: p.music || '', group: true });
      fields.push({ id: 'caption', label: 'Caption', value: (p.caption || '') + '\n\n' + (p.hashtags || []).map((t) => (t.startsWith('#') ? t : '#' + t)).join(' '), rows: 4 });
      return { info, title: p.title || '', count: scenes.length, sec, fields, intro: ref && ref.ringkasan ? 'Video referensi: ' + ref.ringkasan + (ref.alur ? ' · Alur: ' + ref.alur : '') : '' };
    },
    async make(v, plan, vals, ctx) {
      const total = +v.dur, pb = v.photo.map((p) => p.blob), size = RATIOS[v.ratio];
      const vo = Array.from({ length: plan.count }, (_, i) => 'Scene ' + (i + 1) + ' (' + plan.sec + ' dtk)\nTeks layar: ' + vals['t' + i] + '\nVoice over: ' + vals['o' + i]).join('\n\n');
      ctx.text('Skrip voice over', vo + '\n\nMusik: ' + (vals.music || ''));
      ctx.text('Caption', vals.caption || '');
      if (v.mode === 'script') return;
      const segs = [];
      const prod = productText(plan, vals, 'product');
      const centre = v.ratio === '1:1' ? 'Keep the product and people in the central square of the frame (the video will be cropped to a square). ' : '';
      for (let i = 0; i < plan.count; i++) {
        ctx.step('Scene ' + (i + 1) + ' dari ' + plan.count + ': gambar produk');
        let key = null;
        try {
          const res = await editOrGenerate(ctx, PRODUCT_LOCK(pb.length, prod) + RULES_CONSIST + 'Cinematic commercial still, the first frame of this shot. ' + planBlock(vals, [['gaya', 'Gaya keseluruhan (sama di semua scene)'], ['v' + i, 'Shot ini']]) + centre + 'Photorealistic, no text.', pb, size);
          key = res.blob;
        } catch (e) { ctx.log('Gambar scene ' + (i + 1) + ' gagal: ' + e.message, 'err'); }
        let clip = null;
        if (v.mode === 'veo' || v.mode === 'pollai') {
          ctx.step('Scene ' + (i + 1) + ' dari ' + plan.count + ': klip video ' + (v.mode === 'veo' ? '(Veo, ±1–3 menit)' : '(gratis, eksperimen)'));
          try {
            const vr = await AI.run('video', {
              only: v.mode === 'veo' ? 'veo' : 'poll', image: v.mode === 'veo' ? key : null,
              prompt: 'Overall style, identical in every scene (Indonesian): ' + (vals.gaya || '') + '\nThis shot (Indonesian, follow it exactly, including camera movement): ' + vals['v' + i] + '\nProduct: ' + prod + '. Keep the product design exactly as in the image: same shape, colours, logo, straps and sole in every frame. ' + centre + ' Smooth cinematic camera motion, commercial look, consistent people, no text, no subtitles.',
              duration: v.mode === 'veo' ? clipLen(plan.sec) : plan.sec, aspect: v.ratio === '16:9' ? '16:9' : '9:16'
            }, ctx.log);
            clip = vr.blob;
          } catch (e) { ctx.log('Klip scene ' + (i + 1) + ' gagal, scene ini memakai gambar bergerak: ' + e.message, 'err'); }
        }
        if (!key && !clip) { if (segs.length) { segs[segs.length - 1].seconds += plan.sec; continue; } key = pb[0]; }
        segs.push({ blob: key, video: clip, text: vals['t' + i], seconds: plan.sec });
      }
      ctx.step('Menggabungkan ' + segs.length + ' scene jadi video ' + total + ' detik');
      const vid = await window.APP.renderSlideshow(segs, size, window.APP.brand().name || '', ctx.progress);
      const kind = v.mode === 'veo' ? 'Video Veo' : v.mode === 'pollai' ? 'Video AI' : 'Video slideshow';
      await ctx.addVideo(vid, kind + ' ' + total + ' dtk · ' + (plan.title || ''), { provider: segs.filter((x) => x.video).length + ' klip AI + ' + segs.filter((x) => !x.video).length + ' gambar bergerak' });
    }
  };


  /* ================= WORKFLOW 5: Tempel produk asli ================= */
  // AI hanya membuat latar kosong. Produk = potongan foto aslimu, jadi bentuk, warna & logo 100% sama.
  const W5 = {
    id: 'composite',
    title: 'Tempel produk asli',
    desc: 'AI hanya membuat latar & suasananya, lalu foto produk aslimu ditempel di atasnya. Bentuk, warna dan logo dijamin sama persis.',
    art: 'paste',
    doneMsg: 'Latar siap. Atur produknya dengan penggeser, lalu tekan Simpan foto ini supaya masuk tab Hasil.',
    estimate: (v) => ({ items: [{ cap: (v.refs || []).length ? 'edit' : 'image', n: +v.n || 1, unit: 'latar', q: v.quality }] }),
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (background polos, maks 4). Lebih rapi kalau pilih dari foto produk master', max: 4, required: true },
      { id: 'bg', type: 'seg', label: 'Latar', options: [['putih', 'Putih polos'], ['abu', 'Studio abu'], ['kayu', 'Lantai kayu'], ['pantai', 'Pantai'], ['batu', 'Batu & air'], ['warna', 'Warna brand'], ['ref', 'Tiru foto contoh'], ['custom', 'Tulis sendiri']], value: 'kayu' },
      { id: 'refs', type: 'photos', label: 'Foto contoh suasana (jika pilih "Tiru foto contoh")', max: 1 },
      { id: 'custom', type: 'text', label: 'Latar tulis sendiri (jika pilih "Tulis sendiri")', placeholder: 'contoh: di atas handuk pantai bergaris biru, cahaya sore' },
      { id: 'cam', type: 'seg', label: 'Sudut kamera latar (samakan dengan foto produkmu)', options: [['eye', 'Sejajar / sedikit dari atas'], ['high', 'Dari atas 45°'], ['top', 'Tegak lurus dari atas (flat lay)']], value: 'eye' },
      { id: 'quality', type: 'seg', label: 'Kualitas latar (Gemini)', options: [['std', 'Standar'], ['pro', 'Pro, lebih detail']], value: 'std' },
      { id: 'ratio', type: 'seg', label: 'Ukuran', options: [['1:1', '1:1 marketplace'], ['4:5', '4:5 feed'], ['9:16', '9:16 story']], value: '1:1' },
      { id: 'n', type: 'seg', label: 'Jumlah latar', options: [['1', '1'], ['2', '2'], ['3', '3']], value: '1' },
      { id: 'notes', type: 'textarea', label: 'Catatan latar (opsional)', placeholder: 'contoh: ada daun tropis di pojok, nuansa hangat' }
    ],
    async run(v, ctx) {
      ctx.step('Menyiapkan potongan produk asli');
      // Dari foto master: semua sisi bisa dipilih di penyusun. Foto unggahan baru: maks 4.
      const src = v.catalog && v.catalog.all ? v.catalog.all : v.photo.map((p) => ({ blob: p.blob, cut: null }));
      const cuts = [];
      for (let i = 0; i < src.length; i++) {
        if (src[i].cut) { cuts.push(src[i].cut); continue; }
        try { cuts.push(await window.APP.cutout(src[i].blob)); }
        catch (e) { ctx.log('Foto ' + (i + 1) + ' tidak bisa dipotong otomatis: ' + e.message, 'err'); }
      }
      const cutsSaved = src.map((x) => x.cut);
      if (!cuts.length) throw new Error('produk belum bisa dipotong dari background. Buka tab Produk, ketuk ✂ di fotonya dan atur kepekaannya, atau foto ulang dengan background polos');
      ctx.log(cuts.length + ' potongan siap' + (cutsSaved.some(Boolean) ? ' (dari foto master)' : ' (dipotong otomatis, cek tepinya)'), 'ok');
      const cam = { eye: 'camera slightly above the surface, about 15-25 degrees, like a product shot on a table', high: 'camera looking down at about 45 degrees', top: 'camera pointing straight down (flat lay, top view)' }[v.cam];
      const scene = v.bg === 'custom' ? (v.custom || BACKGROUNDS.kayu) : v.bg === 'ref' ? '' : BACKGROUNDS[v.bg];
      const ref = v.bg === 'ref' && (v.refs || [])[0];
      const prompt = (ref ? 'Recreate the setting, background, surface, lighting and mood of this photo as a NEW empty scene. Remove every product, shoe, sandal, person, text and logo. ' : 'Photorealistic empty product photography backdrop: ' + scene + '. ') +
        'The scene must be EMPTY: absolutely no footwear, shoes, sandals, products, people, feet, hands, text or logos. ' +
        'Leave a clear, flat, uncluttered surface in the lower-centre of the frame where a product will be placed later; keep props only near the edges. ' + cam + '. Soft natural light, realistic depth of field, ' + v.ratio + ' framing. ' +
        (v.notes ? 'Seller notes (follow them): ' + v.notes : '');
      const size = RATIOS[v.ratio], n = +v.n || 1;
      const name = v.catalog ? v.catalog.name + ' ' + v.catalog.variant : 'produk';
      for (let i = 0; i < n; i++) {
        ctx.step('Membuat latar ' + (i + 1) + ' dari ' + n);
        const r = ref
          ? await AI.run('edit', { prompt, images: [ref.blob], w: size[0], h: size[1], quality: v.quality }, ctx.log)
          : await AI.run('image', { prompt: prompt + (i ? ' Variation ' + (i + 1) + ': slightly different arrangement.' : ''), w: size[0], h: size[1], quality: v.quality }, ctx.log);
        await ctx.addComposer(r.blob, cuts, W5.title + ' · ' + name, r, size);
      }
    }
  };

  window.WORKFLOWS = [W1, W5, W2, W3, W4];
  window.WF_RATIOS = RATIOS;
})();
