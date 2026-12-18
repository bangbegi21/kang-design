# Kang Design — Desainer AI untuk brand sandal

Web app (PWA) yang bisa dipasang di layar utama iPhone. Isinya 4 workflow (prompt yang sudah "dibekukan"):

1. **Foto produk marketplace** — ganti background, produk tetap sama.
2. **Samakan dengan foto referensi** — tiru gaya foto referensi ke produkmu.
3. **Karosel Instagram & TikTok** — ide, teks slide, caption, hashtag, gambar slide bertulisan.
4. **Video komersial pendek** — skrip, storyboard, voice over, lalu video (AI atau slideshow gratis yang dirender di HP).

## Foto produk master (menu paling atas, tab Master)
Tiap produk disimpan sekali: nama, deskripsi bentuk yang terkunci (bisa diisi otomatis oleh AI), dan varian warna. Tiap varian punya slot foto per sisi (depan, belakang, kanan, kiri, atas, bawah, serong opsional). Foto yang diambil dirapikan AI jadi foto studio background putih tanpa mengubah produk; kalau kurang pas bisa diulangi, atau pakai foto asli. Setelah semua beres, varian ditandai **Fix**. Hanya varian Fix yang muncul di semua workflow, dan deskripsi terkuncinya selalu ikut dikirim ke AI. Data di IndexedDB (`kangdesign`, tabel `products`) dan selalu ikut di file backup.

## Tanya AI (gratis)
Tab obrolan untuk sharing ide: AI membaca profil brand, katalog produk (varian, status Fix), dan daftar hasil desainmu, jadi sarannya spesifik ke produkmu. Untuk pertanyaan tren (kata seperti "tren", "viral", "terbaru", "TikTok"), AI otomatis mencari di internet dan menampilkan sumbernya. Bisa melampirkan foto, atau dari Hasil tekan "Tanya AI soal ini" untuk minta pendapat soal desain. Riwayat tersimpan di HP dan ikut backup.

Supaya gratis, Tanya AI tidak memakai key Gemini berbayar:
1. **Gemini gratis** — key terpisah dari project Google baru tanpa billing (Pengaturan → "Gemini gratis (khusus Tanya AI)"). Pencarian Google di tier gratis hanya ada di gemini-2.5-flash / flash-lite (dicek Des 2026).
2. **ChatGPT open-source (gpt-oss-120b) lewat Groq** — model buatan OpenAI, gratis, dengan pencarian web. API ChatGPT asli (OpenAI) tidak punya tier gratis permanen.
3. Gemini/ChatGPT berbayar hanya dipakai kalau kamu centang izinnya di Pengaturan obrolan.

## Cek perkembangan kompetitor (di Tanya AI)
Tombol **📈 Cek perkembangan kompetitor** di atas kolom ketik Tanya AI. Sekali ketuk, AI membuka halaman toko resmi kompetitor di Tokopedia (alat *URL context* Gemini + Google Search), mengambil angka yang benar-benar terlihat (rating, jumlah rating, total terjual, harga & produk anak terlaris, model baru, promo, video), lalu membandingkannya dengan cek sebelumnya: ringkasan perubahan, per toko dengan tanda naik/turun, 3 aksi untuk brandmu, dan link yang gagal dibuka. Angka yang tidak terbaca ditulis "tidak terbaca", bukan ditebak.
- Daftar bawaan: Saoki, Kurva Footwear, Boehajj. Ubah lewat tombol **Atur** (satu baris: `Nama | link Tokopedia | link Shopee | link TikTok`).
- Tiap hasil cek disimpan sebagai catatan (`kd_comphist`, maks 30, ikut backup). Catatan pertama = audit manual 18 Des 2026. Toko yang gagal dibaca memakai catatan lamanya.
- Shopee & TikTok ikut dicoba tapi biasanya menolak dibuka AI. Selalu gratis: hanya memakai key "Gemini gratis" (project tanpa billing) dan cadangan Groq (lewat pencarian web saja). Tidak pernah memakai key berbayar, meskipun izin AI berbayar di Tanya AI dicentang. Kalau key gratis kosong atau sama dengan key berbayar, app menampilkan pesan.

## Tempel produk asli
Workflow yang menjamin produk 100% sama: AI hanya membuat latar kosong, lalu potongan foto produk asli ditempel di atasnya dan diatur di HP (ukuran, posisi, bayangan, kecerahan). Potongan dibuat di HP tanpa AI (tombol ✂ di foto master katalog, atau otomatis saat workflow jalan). Paling rapi dengan foto background polos yang kontras dengan produk.

## QC otomatis
Setiap gambar yang digambar ulang AI (marketplace, referensi, karosel, frame video) dibandingkan dengan foto produk master oleh AI pembaca foto. Hasil diberi tanda "QC lolos" atau peringatan beserta bedanya. Mode bawaan: kalau tidak lolos, diulang 1x otomatis dengan koreksi lalu diambil yang paling mirip. Bisa diubah ke "beri tanda saja" atau "mati" di Pengaturan → Opsi lanjutan.

## AI & cadangan otomatis
Di Pengaturan → "AI utama untuk tiap tugas" kamu bisa memilih AI favorit per tugas. AI pilihanmu dicoba duluan, sisanya jadi cadangan.

| Kemampuan | Pilihan (urutan bawaan) |
|---|---|
| Menulis & membaca foto | Gemini (gratis) → Claude (berbayar) → ChatGPT (berbayar) → Groq (gratis) → Pollinations → Pollinations tanpa key |
| Membuat gambar | Gemini Image (berbayar, billing Google) → Nano Banana via Pollinations (pollen) → Pollinations gratis → Hugging Face → Pollinations tanpa key |
| Edit foto produk | Gemini Image → Nano Banana via Pollinations → Pollinations Edit gratis → buat ulang dari deskripsi |
| Video | Pollinations grok-video → slideshow gratis di perangkat |

API key disimpan di localStorage perangkat saja, tidak ada di kode ini.
