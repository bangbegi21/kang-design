# Kang Design — Desainer AI untuk brand sandal

Web app (PWA) yang bisa dipasang di layar utama iPhone. Isinya 4 workflow (prompt yang sudah "dibekukan"):

1. **Foto produk marketplace** — ganti background, produk tetap sama.
2. **Samakan dengan foto referensi** — tiru gaya foto referensi ke produkmu.
3. **Karosel Instagram & TikTok** — ide, teks slide, caption, hashtag, gambar slide bertulisan.
4. **Video komersial pendek** — skrip, storyboard, voice over, lalu video (AI atau slideshow gratis yang dirender di HP).

## AI & cadangan otomatis
Di Pengaturan → "AI utama untuk tiap tugas" kamu bisa memilih AI favorit per tugas. AI pilihanmu dicoba duluan, sisanya jadi cadangan.

| Kemampuan | Pilihan (urutan bawaan) |
|---|---|
| Menulis & membaca foto | Gemini (gratis) → Claude (berbayar) → ChatGPT (berbayar) → Groq (gratis) → Pollinations → Pollinations tanpa key |
| Membuat gambar | Gemini Image (berbayar, billing Google) → Nano Banana via Pollinations (pollen) → Pollinations gratis → Hugging Face → Pollinations tanpa key |
| Edit foto produk | Gemini Image → Nano Banana via Pollinations → Pollinations Edit gratis → buat ulang dari deskripsi |
| Video | Pollinations grok-video → slideshow gratis di perangkat |

API key disimpan di localStorage perangkat saja, tidak ada di kode ini.
