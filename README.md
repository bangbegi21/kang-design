# Kang Design — Desainer AI untuk brand sandal

Web app (PWA) yang bisa dipasang di layar utama iPhone. Isinya 4 workflow (prompt yang sudah "dibekukan"):

1. **Foto produk marketplace** — ganti background, produk tetap sama.
2. **Samakan dengan foto referensi** — tiru gaya foto referensi ke produkmu.
3. **Karosel Instagram & TikTok** — ide, teks slide, caption, hashtag, gambar slide bertulisan.
4. **Video komersial pendek** — skrip, storyboard, voice over, lalu video (AI atau slideshow gratis yang dirender di HP).

## Katalog produk (tab Produk)
Simpan tiap produk sekali: nama, deskripsi bentuk yang terkunci (bisa diisi otomatis oleh AI dari foto), dan varian warna. Tiap varian punya foto master sendiri (maks 4 sisi) dan keterangan warnanya. Varian baru bisa ditambah kapan saja. Di setiap workflow, pilih produk & warna dari katalog: foto masternya dipakai sebagai acuan dan deskripsi terkuncinya selalu ikut dikirim ke AI, tanpa analisis foto ulang. Katalog disimpan di IndexedDB (`kangdesign`, tabel `products`) dan selalu ikut di file backup.

## Tempel produk asli
Workflow yang menjamin produk 100% sama: AI hanya membuat latar kosong, lalu potongan foto produk asli ditempel di atasnya dan diatur di HP (ukuran, posisi, bayangan, kecerahan). Potongan dibuat di HP tanpa AI (tombol ✂ di foto master katalog, atau otomatis saat workflow jalan). Paling rapi dengan foto background polos yang kontras dengan produk.

## AI & cadangan otomatis
Di Pengaturan → "AI utama untuk tiap tugas" kamu bisa memilih AI favorit per tugas. AI pilihanmu dicoba duluan, sisanya jadi cadangan.

| Kemampuan | Pilihan (urutan bawaan) |
|---|---|
| Menulis & membaca foto | Gemini (gratis) → Claude (berbayar) → ChatGPT (berbayar) → Groq (gratis) → Pollinations → Pollinations tanpa key |
| Membuat gambar | Gemini Image (berbayar, billing Google) → Nano Banana via Pollinations (pollen) → Pollinations gratis → Hugging Face → Pollinations tanpa key |
| Edit foto produk | Gemini Image → Nano Banana via Pollinations → Pollinations Edit gratis → buat ulang dari deskripsi |
| Video | Pollinations grok-video → slideshow gratis di perangkat |

API key disimpan di localStorage perangkat saja, tidak ada di kode ini.
