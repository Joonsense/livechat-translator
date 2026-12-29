# Penerjemah Chat Live

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [Español](README.es.md) | Bahasa Indonesia

Baca chat live dalam bahasamu, lalu jawab langsung dalam bahasa mereka. Chat dari TikTok, YouTube, Twitch, dan CHZZK tampil di satu layar dengan terjemahan, plus tiga balasan singkat beserta cara mengucapkannya.

![Chat contoh diterjemahkan ke bahasa Indonesia dengan pilihan balasan](docs/demo-id.gif)

Chat dan nama di atas hanya contoh. Terjemahannya adalah hasil asli `translategemma:4b` yang berjalan di Mac.

> **Baca ini dulu.** Yang sudah diuji di live sungguhan hanya chat TikTok. YouTube, Twitch, CHZZK, dan semua gift baru diuji dengan data simulasi. Lihat [Yang belum diuji](#yang-belum-diuji).

## Coba dulu tampilannya

Tidak perlu akun atau model, cukup Node 22.13 atau lebih baru.

```
git clone https://github.com/Joonsense/livechat-translator.git
cd livechat-translator
npm ci
npm run demo
```

Buka http://localhost:4871. Tampilan awalnya berbahasa Korea: buka `설정` (tab terakhir), lalu ubah `내 언어` ke bahasa Indonesia. Terjemahan di mode contoh sudah ditulis sebelumnya.

## Fitur

- Menerjemahkan chat dengan model di komputermu sendiri. Tanpa API berbayar dan tanpa API key.
- Menampilkan tiga balasan per pesan, lengkap dengan arti, tulisan asli, dan cara baca. Tekan `1`, `2`, atau `3` untuk memperbesar, lalu ucapkan sendiri. Aplikasi ini tidak pernah mengirim pesan ke chat.
- Menampilkan gift dengan ukuran besar dan menyimpan daftarnya.
- Menyimpan riwayat chat dan statistik di file lokal.
- Menerjemahkan ke 14 bahasa. Tampilan tersedia dalam bahasa Korea, Inggris, Jepang, Mandarin, Spanyol, dan Indonesia.

| Statistik | Gift |
|---|---|
| ![Statistik dengan data contoh](docs/stats.png) | ![Daftar gift dengan data contoh](docs/gifts.png) |

## Pakai saat live

File peluncurnya dibuat untuk macOS.

1. Pasang [Ollama](https://ollama.com/download), lalu jalankan `ollama pull translategemma:4b`. Kalau ingin balasan sesuai profilmu, jalankan juga `ollama pull qwen3:4b`.
2. Klik dua kali `라이브채팅.command`, atau jalankan `npm start` saat Ollama menyala dan buka http://localhost:4871.
3. Pasang [Social Stream Ninja](https://socialstream.ninja), ekstensi browser terpisah yang membaca jendela chat. Aktifkan `Send chat messages to API server` di setelannya.
4. Buka jendela chat live, tempel ID sesi Social Stream di `Hubungkan chat`, lalu hubungkan.

## Ke mana datamu pergi

- Chat masuk lewat server perantara Social Stream Ninja. Terjemahan dan balasan dibuat di komputermu.
- Riwayat, profil, dan setelan disimpan di `data/` dan `config.local.json`. Keduanya diabaikan oleh git.
- Perlakukan ID sesi seperti kata sandi, dan jangan lampirkan `config.local.json` atau `data/` ke issue.

## Yang belum diuji

- Chat asli dari YouTube, Twitch, dan CHZZK, serta gift asli di semua platform.
- Apakah penutur asli memahami cara baca yang ditampilkan. Bahasa Arab, Thai, dan Hindi paling kurang akurat.
- Kestabilan kecepatan saat live. Di luar live, terjemahan rata-rata sekitar 0,6 detik dan balasan sesuai profil 5 sampai 17 detik. Ada juga terjemahan yang salah.
- Chat bahasa Filipina, yang pernah salah dikenali di live sungguhan.

## Lisensi

[AGPL-3.0](LICENSE). Kalau kamu menyediakan versi modifikasi sebagai layanan, perubahanmu harus dipublikasikan. Sumber materi ada di [THIRD_PARTY.md](THIRD_PARTY.md). Tidak berafiliasi dengan platform mana pun di atas.

Dokumen ini belum ditinjau penutur asli. Kalau ada yang janggal, silakan buka issue.
