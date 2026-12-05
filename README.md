# Kang Design — Desainer AI untuk brand sandal

Web app (PWA) yang bisa dipasang di layar utama iPhone. Isinya 4 workflow (prompt yang sudah "dibekukan"):

1. **Foto produk marketplace** — ganti background, produk tetap sama.
2. **Samakan dengan foto referensi** — tiru gaya foto referensi ke produkmu.
3. **Karosel Instagram & TikTok** — ide, teks slide, caption, hashtag, gambar slide bertulisan.
4. **Video komersial pendek** — skrip, storyboard, voice over, lalu video (AI atau slideshow gratis yang dirender di HP).

## AI & cadangan otomatis
| Kemampuan | Urutan penyedia |
|---|---|
| Menulis & membaca foto | Gemini → Groq → Pollinations → Pollinations tanpa key |
| Membuat gambar | Pollinations (zimage/flux/imagen-4) → Hugging Face FLUX → Pollinations tanpa key |
| Edit foto produk | Pollinations (gptimage/klein/flux-2-dev) → buat ulang dari deskripsi |
| Video | Pollinations grok-video → slideshow gratis di perangkat |

Model berbayar Pollinations (nanobanana, kontext, seedance, veo) hanya dipakai jika diizinkan di Pengaturan.

API key disimpan di localStorage perangkat saja, tidak ada di kode ini.
