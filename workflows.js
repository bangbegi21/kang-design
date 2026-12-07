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
          '"details" (straps, logo, sole pattern, texture, shape seen from each side), "description_en" (one or two precise English sentences describing the product so an image model can redraw it faithfully). ' +
          (notes ? 'Extra info from the seller: ' + notes : '')
      }, ctx.log);
      return r.data;
    } catch (e) {
      ctx.log('Analisis foto gagal, pakai deskripsi dari kamu saja', 'err');
      return { name_id: 'produk', description_en: notes || 'a pair of sandals', type: 'sandal' };
    }
  }

  /* --- Edit pakai foto asli; kalau gagal, buat ulang dari deskripsi --- */
  async function editOrGenerate(ctx, prompt, images, size, fallbackPrompt) {
    const [w, h] = size;
    if (images && images.length) {
      try {
        const r = await AI.run('edit', { prompt, images, w, h }, ctx.log);
        return Object.assign(r, { faithful: true });
      } catch (e) {
        const [why, tip] = e.message.split('. Solusi: ');
        ctx.log('Edit foto asli belum bisa (' + why + '). Membuat gambar baru dari deskripsi produk (kemiripan lebih rendah)', 'err');
        if (tip && !ctx.tipShown) { ctx.tipShown = true; ctx.log('💡 Saran: ' + tip, 'step'); }
      }
    }
    const r = await AI.run('image', { prompt: fallbackPrompt || prompt, w, h }, ctx.log);
    return Object.assign(r, { faithful: false });
  }

  /* ================= WORKFLOW 1: Foto produk marketplace ================= */
  const W1 = {
    id: 'marketplace',
    title: 'Foto produk marketplace',
    desc: 'Foto produk rapi untuk Shopee, Tokopedia, TikTok Shop. Background diganti, produk tetap sama.',
    art: 'studio',
    estimate: (v) => ({ items: [{ cap: 'vision', n: 1 }, { cap: 'edit', n: +v.n || 1 }] }),
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (boleh beberapa sisi, maks 4)', max: 4, required: true },
      { id: 'bg', type: 'seg', label: 'Background', options: [['putih', 'Putih polos'], ['abu', 'Studio abu'], ['kayu', 'Lantai kayu'], ['pantai', 'Pantai'], ['batu', 'Batu & air'], ['kaki', 'Dipakai model'], ['warna', 'Warna brand'], ['custom', 'Tulis sendiri']], value: 'putih' },
      { id: 'custom', type: 'text', label: 'Background tulis sendiri (jika pilih "Tulis sendiri")', placeholder: 'contoh: di atas handuk pantai bergaris biru' },
      { id: 'ratio', type: 'seg', label: 'Ukuran', options: [['1:1', '1:1 marketplace'], ['3:4', '3:4'], ['9:16', '9:16 story']], value: '1:1' },
      { id: 'n', type: 'seg', label: 'Jumlah variasi', options: [['1', '1'], ['2', '2'], ['3', '3']], value: '2' },
      { id: 'notes', type: 'textarea', label: 'Catatan (opsional)', placeholder: 'contoh: sandal karet hitam, logo putih di tali, sol bergerigi' }
    ],
    async run(v, ctx) {
      const photos = v.photo, pb = photos.map((p) => p.blob);
      const info = await analyzeProduct(ctx, photos, v.notes);
      const bg = v.bg === 'custom' ? (v.custom || BACKGROUNDS.putih) : BACKGROUNDS[v.bg];
      const size = RATIOS[v.ratio];
      const prompt = angleNote(photos.length) + 'Professional e-commerce product photo of this exact product: ' + info.description_en + '. ' +
        'Keep the product IDENTICAL to the input photo(s): same shape, colours, straps, logo, texture and sole. Do not redesign it. ' +
        'Remove the original background and place the product on: ' + bg + '. ' +
        'Soft diffused studio lighting, realistic shadow, tack-sharp focus, true-to-life colours, product centred with comfortable margin, ' +
        v.ratio + ' framing. No text, no watermark, no extra products.';
      const n = +v.n;
      for (let i = 0; i < n; i++) {
        ctx.step('Membuat foto ' + (i + 1) + ' dari ' + n);
        const angle = ['', ' Slight three-quarter angle.', ' Top-down flat lay angle.'][i] || '';
        const r = await editOrGenerate(ctx, prompt + angle, pb, size);
        await ctx.addImage(r.blob, W1.title + ' · ' + (info.name_id || ''), r);
      }
    }
  };

  /* ================= WORKFLOW 2: Samakan dengan referensi ================= */
  const W2 = {
    id: 'reference',
    title: 'Foto berdasarkan referensi',
    desc: 'Unggah foto produkmu dan foto contoh yang kamu suka. AI membuat foto baru dengan suasana yang mirip, memakai produkmu.',
    art: 'ref',
    estimate: (v) => ({ items: [{ cap: 'vision', n: 2 }, { cap: 'edit', n: +v.n || 1 }] }),
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produkmu (boleh beberapa sisi, maks 4)', max: 4, required: true },
      { id: 'refs', type: 'photos', label: 'Foto contoh / referensi (1–4)', max: 4, required: true },
      { id: 'people', type: 'seg', label: 'Orang di foto contoh', options: [['similar', 'Ganti orang lain yang mirip tipenya'], ['same', 'Usahakan mirip orangnya'], ['none', 'Tanpa orang, produk saja']], value: 'similar' },
      { id: 'copy', type: 'checks', label: 'Yang ditiru dari foto contoh', options: [['location', 'Tempat & background'], ['lighting', 'Pencahayaan'], ['pose', 'Pose & gaya orang'], ['composition', 'Angle kamera & komposisi'], ['color', 'Warna & mood'], ['props', 'Properti / aksesoris'], ['outfit', 'Gaya pakaian']], value: ['location', 'lighting', 'pose', 'composition', 'color', 'props'] },
      { id: 'close', type: 'seg', label: 'Seberapa mirip', options: [['loose', 'Mirip suasananya saja'], ['close', 'Cukup mirip, tapi bukan copy']], value: 'loose' },
      { id: 'ratio', type: 'seg', label: 'Ukuran', options: [['1:1', '1:1'], ['4:5', '4:5 feed'], ['9:16', '9:16 story']], value: '4:5' },
      { id: 'n', type: 'seg', label: 'Jumlah variasi', options: [['1', '1'], ['2', '2'], ['3', '3']], value: '2' },
      { id: 'notes', type: 'textarea', label: 'Catatan tambahan (opsional)', placeholder: 'contoh: anak laki-laki umur 6 tahun, suasana pagi, lebih cerah' }
    ],
    async run(v, ctx) {
      const photos = v.photo, np = photos.length;
      const info = await analyzeProduct(ctx, photos, '');
      ctx.step('Membaca foto contoh: tempat, orang, pose, suasana');
      let ref = {};
      try {
        const r = await AI.run('vision', {
          json: true, temperature: 0.3, images: v.refs.map((x) => x.dataUrl),
          prompt: 'These are reference photos for a footwear promo shoot. Describe them so a photographer can shoot a SIMILAR (not identical) new photo. Ignore the exact product in them. Answer in JSON with keys: ' +
            '"has_people" (true/false), "people" (English: how many, age group, gender, look, e.g. "one Indonesian girl about 6 years old"), ' +
            '"pose" (English: body pose, action, where the feet are, how the footwear is shown), "outfit" (English: clothing style and colours), ' +
            '"location" (English: place and background), "lighting" (English), "composition" (English: camera angle, distance, framing, focus), ' +
            '"color" (English: palette and colour grading), "props" (English), "mood" (English, a few words), ' +
            '"summary_id" (2 short Indonesian sentences describing the scene for the seller).'
        }, ctx.log);
        ref = r.data || {};
      } catch (e) {
        ctx.log('Foto contoh tidak bisa dibaca dengan rinci, AI gambar akan melihat contohnya langsung', 'err');
      }
      const has = (k) => (v.copy || []).includes(k) && ref[k];
      // Bagian orang: inilah yang menentukan apakah ada model di foto.
      let person = '';
      const b = window.APP.brand();
      if (v.people === 'none') person = 'No people in the photo; show the product on its own (placed naturally in the scene).';
      else if (ref.has_people === false && !/orang|anak|model|kid|child|person/i.test(v.notes || '')) person = 'No people needed unless the notes ask for them.';
      else {
        const who = ref.people || ('a person matching the brand target' + (b.target ? ' (' + b.target + ')' : ''));
        person = (v.people === 'same'
          ? 'Include a model who looks similar to the person in the reference (' + who + '), similar age, look and styling.'
          : 'Include a DIFFERENT person of the same type as the reference (' + who + '): same age group and gender, but a new face, new hairstyle and a different individual, not a copy of the reference person.') +
          ' The person is WEARING THE PRODUCT on their feet, clearly visible and in focus.' +
          (has('pose') ? ' Pose similar to the reference: ' + ref.pose + ' (natural variation is fine).' : ' Natural, relaxed pose that shows the footwear well.') +
          (has('outfit') ? ' Outfit in a similar style: ' + ref.outfit + '.' : ' Casual outfit that suits the product.') +
          ' Wholesome, age-appropriate, fully clothed, natural expression.';
      }
      const scene = [
        has('location') ? 'Setting similar to: ' + ref.location : '',
        has('lighting') ? 'Lighting: ' + ref.lighting : '',
        has('composition') ? 'Camera and framing similar to: ' + ref.composition : '',
        has('color') ? 'Colour and mood: ' + ref.color + (ref.mood ? ', ' + ref.mood : '') : '',
        has('props') ? 'Props like: ' + ref.props : ''
      ].filter(Boolean).join('. ');
      const sendRefs = v.close === 'close' || !ref.location;
      const prodRef = np > 1 ? 'Images 1-' + np + ' show the PRODUCT from different sides' : 'Image 1 is the PRODUCT';
      const intro = sendRefs
        ? prodRef + '; the last ' + v.refs.length + ' image(s) are MOOD REFERENCES: take inspiration from them, but create a NEW, different photo, not a copy. '
        : prodRef + '. ';
      const base = intro + 'Create a photorealistic promotional photo featuring this exact product (' + info.description_en + '). ' +
        'The product must be IDENTICAL to the product photos: same shape, colours, straps, logo, sole and texture. Do not use the footwear from the references. ' +
        person + ' ' + (scene ? scene + '. ' : '') +
        'Professional commercial photography, sharp focus on the product, ' + v.ratio + ' framing, no text, no watermark. ' + (v.notes ? 'Extra request from the seller: ' + v.notes : '');
      const fallback = 'Promotional photo of ' + info.description_en + '. ' + person + ' ' + scene + '. Photorealistic, no text.';
      const plan = (ref.summary_id ? 'Foto contoh: ' + ref.summary_id + '\n\n' : '') + 'Yang akan dibuat: ' +
        (v.people === 'none' ? 'produk saja tanpa orang' : (ref.has_people === false ? 'tanpa orang (foto contoh tidak ada orangnya)' : (v.people === 'same' ? 'model yang mirip dengan foto contoh' : 'orang lain yang mirip tipenya')) + ' memakai sandalmu') +
        ', ' + (v.close === 'close' ? 'cukup mirip dengan foto contoh' : 'mirip suasananya saja') + '.';
      ctx.text('Rencana foto', plan);
      const variations = ['', ' Use a slightly different camera angle and pose from the first version.', ' Try a closer shot that highlights the product on the feet.'];
      const size = RATIOS[v.ratio];
      const n = +v.n;
      for (let i = 0; i < n; i++) {
        ctx.step('Membuat foto ' + (i + 1) + ' dari ' + n);
        const imgs = photos.map((p) => p.blob).concat(sendRefs ? v.refs.map((x) => x.blob) : []);
        const r = await editOrGenerate(ctx, base + (variations[i] || ''), imgs, size, fallback);
        await ctx.addImage(r.blob, W2.title, r);
      }
    }
  };

  /* ================= WORKFLOW 3: Karosel IG / TikTok ================= */
  const W3 = {
    id: 'carousel',
    title: 'Karosel Instagram & TikTok',
    desc: 'Ide konten, teks tiap slide, caption, hashtag, dan gambar slide yang siap posting.',
    art: 'carousel',
    estimate: (v) => ({ items: [{ cap: 'vision', n: (v.photo || []).length ? 1 : 0 }, { cap: 'text', n: 1 }, { cap: (v.photo || []).length ? 'edit' : 'image', n: +v.count || 5 }] }),
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (disarankan, boleh beberapa sisi, maks 4)', max: 4 },
      { id: 'goal', type: 'seg', label: 'Tujuan konten', options: [['promo', 'Promo / diskon'], ['launch', 'Produk baru'], ['edu', 'Edukasi / tips'], ['why', 'Kenapa pilih kami'], ['ootd', 'Lookbook / OOTD']], value: 'promo' },
      { id: 'ratio', type: 'seg', label: 'Platform', options: [['4:5', 'Instagram 4:5'], ['3:4', 'TikTok foto 3:4'], ['1:1', 'Kotak 1:1']], value: '4:5' },
      { id: 'count', type: 'seg', label: 'Jumlah slide', options: [['3', '3'], ['5', '5'], ['7', '7']], value: '5' },
      { id: 'info', type: 'textarea', label: 'Info penting', placeholder: 'contoh: harga 49rb, diskon 20% sampai Minggu, anti licin, ringan, tersedia 5 warna', required: true },
      { id: 'overlay', type: 'checks', label: 'Teks di gambar', options: [['on', 'Tempel judul & teks di setiap slide']], value: ['on'] }
    ],
    async run(v, ctx) {
      const photos = v.photo, photo = photos[0], pb = photos.map((p) => p.blob);
      const info = photo ? await analyzeProduct(ctx, photos, v.info) : { description_en: 'stylish sandals', name_id: 'sandal' };
      const goals = { promo: 'promo/diskon yang bikin orang segera beli', launch: 'pengenalan produk baru', edu: 'edukasi/tips seputar sandal (cara memilih, merawat, padu padan)', why: 'alasan memilih brand ini dibanding yang lain', ootd: 'inspirasi gaya/OOTD memakai sandal ini' };
      ctx.step('Menyusun ide & teks karosel');
      const r = await AI.run('text', {
        json: true,
        system: 'Kamu copywriter media sosial untuk brand sandal lokal Indonesia. Tulis dalam Bahasa Indonesia yang natural. Jawab hanya JSON.',
        prompt: brand() + '\nProduk: ' + (info.name_id || '') + ' — ' + (info.description_en || '') + '\nInfo: ' + v.info +
          '\nBuat karosel ' + v.count + ' slide dengan tujuan: ' + goals[v.goal] + '. Slide 1 harus hook kuat yang bikin berhenti scroll, slide terakhir ajakan bertindak.' +
          '\nFormat JSON: {"slides":[{"headline":"maks 7 kata","body":"maks 18 kata","visual_en":"English description of the photo for this slide, featuring the product, no text in image"}],"caption":"caption 2-4 kalimat dengan emoji secukupnya","hashtags":["10 hashtag relevan Indonesia"],"cta":"ajakan singkat"}'
      }, ctx.log);
      const plan = r.data;
      const slides = (plan.slides || []).slice(0, +v.count);
      if (!slides.length) throw new Error('AI tidak mengirim isi slide. Coba jalankan lagi atau ganti AI utama untuk menulis.');
      const size = RATIOS[v.ratio];
      const items = [];
      let failMsg = '';
      for (let i = 0; i < slides.length; i++) {
        const s = slides[i];
        ctx.step('Membuat gambar slide ' + (i + 1) + ' dari ' + slides.length);
        const prompt = (photo ? angleNote(photos.length) + 'Use the exact product from the input photo(s) (' + info.description_en + '), keep its design identical. ' : '') +
          s.visual_en + '. Social media photo, ' + (window.APP.brand().style || 'bright, clean, modern') + ' style, leave calm empty space at the top for text, photorealistic, no text, no watermark.';
        try {
          const res = await editOrGenerate(ctx, prompt, photo ? pb : null, size, s.visual_en + ', featuring ' + info.description_en + ', photorealistic, empty space at top, no text');
          let blob = res.blob;
          if ((v.overlay || []).includes('on')) blob = await window.APP.overlayText(blob, size, s.headline, s.body, i, slides.length);
          items.push({ blob, title: 'Slide ' + (i + 1) + ': ' + s.headline, meta: res });
        } catch (e) {
          failMsg = e.message;
          ctx.log('Slide ' + (i + 1) + ' dilewati: ' + e.message, 'err');
        }
      }
      if (items.length) await ctx.addCarousel(items);
      if (items.length < slides.length) ctx.log((slides.length - items.length) + ' slide belum jadi. Teks semua slide tetap ada di bawah, jadi kamu bisa jalankan lagi nanti.', 'err step');
      const tags = (plan.hashtags || []).map((t) => (t.startsWith('#') ? t : '#' + t)).join(' ');
      ctx.text('Caption', (plan.caption || '') + '\n\n' + (plan.cta || '') + '\n\n' + tags);
      ctx.text('Teks per slide', slides.map((s, i) => (i + 1) + '. ' + s.headline + '\n   ' + s.body).join('\n'));
      if (!items.length) throw new Error(failMsg || 'gambar slide gagal dibuat');
    }
  };

  /* ================= WORKFLOW 4: Video komersial ================= */
  /* Pembagian scene supaya durasi pas dengan pilihan dan klip Veo (4/6/8 dtk) tidak boros. */
  const SCENES_FOR = { 8: 2, 15: 4, 30: 5 };
  const clipLen = (sec) => [4, 6, 8].find((d) => d >= sec - 0.01) || 8;

  const W4 = {
    id: 'video',
    title: 'Video komersial pendek',
    desc: 'Skrip, storyboard, voice over, lalu video untuk Reels/TikTok dengan durasi sesuai pilihan.',
    art: 'video',
    fields: [
      { id: 'photo', type: 'photos', label: 'Foto produk (boleh beberapa sisi, maks 4)', max: 4, required: true },
      { id: 'goal', type: 'seg', label: 'Tujuan', options: [['promo', 'Promo'], ['launch', 'Produk baru'], ['story', 'Storytelling brand'], ['feature', 'Pamer keunggulan']], value: 'promo' },
      { id: 'dur', type: 'seg', label: 'Durasi', options: [['8', '8 detik'], ['15', '15 detik'], ['30', '30 detik']], value: '15' },
      { id: 'ratio', type: 'seg', label: 'Format', options: [['9:16', '9:16 Reels/TikTok'], ['1:1', '1:1'], ['16:9', '16:9 YouTube']], value: '9:16' },
      { id: 'info', type: 'textarea', label: 'Pesan utama', placeholder: 'contoh: sandal anti licin buat musim hujan, harga 59rb, gratis ongkir', required: true },
      { id: 'mode', type: 'seg', label: 'Hasil', options: [['veo', 'Video AI Veo (Gemini, berbayar)'], ['slideshow', 'Slideshow gambar AI'], ['pollai', 'Video AI gratis (eksperimen)'], ['script', 'Skrip saja']], value: 'veo' }
    ],
    estimate(v) {
      const n = SCENES_FOR[v.dur] || 4, per = (+v.dur) / n;
      const items = [{ cap: 'vision', n: 1 }, { cap: 'text', n: 1 }];
      if (v.mode !== 'script') items.push({ cap: 'edit', n });
      const extra = [];
      if (v.mode === 'veo') { const sec = n * clipLen(per); extra.push({ label: 'Veo ' + n + ' klip × ' + clipLen(per) + ' dtk', idr: AI.veoCostIDR(sec), gemini: true }); }
      return { items, extra };
    },
    async run(v, ctx) {
      const photos = v.photo, photo = photos[0], pb = photos.map((p) => p.blob);
      const info = await analyzeProduct(ctx, photos, v.info);
      const total = +v.dur, scenesN = SCENES_FOR[v.dur] || 4, per = total / scenesN;
      ctx.step('Menulis skrip & storyboard');
      const r = await AI.run('text', {
        json: true,
        system: 'Kamu sutradara iklan pendek untuk TikTok/Reels brand sandal lokal Indonesia. Bahasa Indonesia natural. Jawab hanya JSON.',
        prompt: brand() + '\nProduk: ' + (info.name_id || '') + ' — ' + info.description_en + '\nPesan utama: ' + v.info +
          '\nTujuan: ' + v.goal + '. Durasi total ' + total + ' detik, tepat ' + scenesN + ' scene masing-masing ±' + per.toFixed(1) + ' detik, format ' + v.ratio + '. Scene pertama harus hook kuat.' +
          '\nFormat JSON: {"title":"judul","hook":"kalimat hook","scenes":[{"seconds":angka,"shot_en":"English description of ONE continuous shot featuring the product, with camera motion (e.g. slow dolly-in, orbit), cinematic lighting, no text","on_screen_text":"teks di layar maks 6 kata","voiceover":"narasi singkat yang muat dalam durasi scene"}],' +
          '"caption":"caption posting","hashtags":["8 hashtag"],"music":"saran jenis musik"}'
      }, ctx.log);
      const plan = r.data;
      const scenes = (plan.scenes || []).slice(0, scenesN);
      if (!scenes.length) throw new Error('AI tidak mengirim storyboard. Coba jalankan lagi atau ganti AI utama untuk menulis.');
      // Durasi tiap scene disamakan supaya totalnya persis sesuai pilihan.
      scenes.forEach((s) => { s.seconds = +(total / scenes.length).toFixed(2); });
      ctx.board(plan, scenes);
      const vo = scenes.map((s, i) => 'Scene ' + (i + 1) + ' (' + s.seconds + ' dtk)\nTeks layar: ' + s.on_screen_text + '\nVoice over: ' + s.voiceover).join('\n\n');
      ctx.text('Skrip voice over', 'Hook: ' + (plan.hook || '') + '\n\n' + vo + '\n\nMusik: ' + (plan.music || ''));
      ctx.text('Caption', (plan.caption || '') + '\n\n' + (plan.hashtags || []).map((t) => (t.startsWith('#') ? t : '#' + t)).join(' '));
      if (v.mode === 'script') return;

      const size = RATIOS[v.ratio];
      const segs = [];
      for (let i = 0; i < scenes.length; i++) {
        const s = scenes[i];
        ctx.step('Scene ' + (i + 1) + ' dari ' + scenes.length + ': gambar produk');
        let key = null;
        try {
          const res = await editOrGenerate(ctx, angleNote(photos.length) + 'Use the exact product from the input photo(s) (' + info.description_en + '), keep its design identical. ' + s.shot_en + '. Cinematic commercial still, first frame of the shot, photorealistic, no text.', pb, size, s.shot_en + ', featuring ' + info.description_en + ', cinematic, photorealistic, no text');
          key = res.blob;
        } catch (e) { ctx.log('Gambar scene ' + (i + 1) + ' gagal: ' + e.message, 'err'); }
        let clip = null;
        if (v.mode === 'veo' || v.mode === 'pollai') {
          ctx.step('Scene ' + (i + 1) + ' dari ' + scenes.length + ': klip video ' + (v.mode === 'veo' ? '(Veo, ±1–3 menit)' : '(gratis, eksperimen)'));
          try {
            const vr = await AI.run('video', {
              only: v.mode === 'veo' ? 'veo' : 'poll', image: v.mode === 'veo' ? key : null,
              prompt: s.shot_en + '. Product: ' + info.description_en + '. Keep the product design exactly as in the image. Smooth cinematic camera motion, commercial look, no text, no subtitles.',
              duration: v.mode === 'veo' ? clipLen(s.seconds) : s.seconds, aspect: v.ratio === '16:9' ? '16:9' : '9:16'
            }, ctx.log);
            clip = vr.blob;
          } catch (e) { ctx.log('Klip scene ' + (i + 1) + ' gagal, scene ini memakai gambar bergerak: ' + e.message, 'err'); }
        }
        if (!key && !clip) { if (segs.length) { segs[segs.length - 1].seconds += s.seconds; continue; } key = photo.blob; }
        segs.push({ blob: key, video: clip, text: s.on_screen_text, seconds: s.seconds });
      }
      ctx.step('Menggabungkan ' + segs.length + ' scene jadi video ' + total + ' detik');
      const vid = await window.APP.renderSlideshow(segs, size, window.APP.brand().name || '', ctx.progress);
      const kind = v.mode === 'veo' ? 'Video Veo' : v.mode === 'pollai' ? 'Video AI' : 'Video slideshow';
      await ctx.addVideo(vid, kind + ' ' + total + ' dtk · ' + (plan.title || ''), { provider: segs.filter((x) => x.video).length + ' klip AI + ' + segs.filter((x) => !x.video).length + ' gambar bergerak' });
    }
  };

  window.WORKFLOWS = [W1, W2, W3, W4];
  window.WF_RATIOS = RATIOS;
})();
