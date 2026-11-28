# Tugas 3 — Respiratory Tracking dari Gerak Bahu

**Mohd. Musyaffa Alief Athallah — 123140184**
IF25-40305 Sistem Teknologi Multimedia, Week 12
Program Studi Teknik Informatika, Institut Teknologi Sumatera

Aplikasi webcam live yang melacak naik-turun bahu saat bernapas, mengubahnya menjadi sinyal napas, lalu menghitung laju napas (napas per menit). Dua metode tracking dibandingkan: metode klasik (tanpa model pose) dan landmark pose.

## Tautan

| Item       | Tautan             |
| ---------- | ------------------ |
| URL app    | _(belum di-deploy)_ |
| Video demo | _(belum diunggah)_  |

## Cara Pakai

1. Buka URL app, lalu izinkan akses kamera.
2. Duduk tegak menghadap kamera pada jarak _(isi)_ cm, pastikan kedua bahu terlihat jelas.
3. Pilih metode tracking: **Metode A (klasik)** atau **Metode B (pose)**.
4. Bernapas seperti biasa. Laju napas muncul setelah data cukup terkumpul (sekitar _(isi)_ detik).

## Rancangan Pipeline

_(Ditulis sendiri: diagram alur dan alasan setiap langkah.)_

```
Webcam → Lacak bahu → Sinyal y(t) → Preprocessing → Laju napas
```

**Metode A — Klasik:** _(teknik yang dipakai, cara memilih ROI, dan alasannya)_

**Metode B — Pose:** _(landmark yang dipakai, cara mengubah posisi bahu menjadi sinyal, dan alasannya)_

**Preprocessing:** _(urutan langkah dan alasannya)_

**Estimasi laju napas:** _(metode: hitung puncak, jarak antar puncak, atau FFT, beserta panjang jendela)_

## Parameter Penting

| Parameter                | Nilai | Alasan |
| ------------------------ | ----- | ------ |
| Panjang jendela analisis |       |        |
| Pita filter              |       |        |
| Interval pembaruan laju  |       |        |

## Sinyal Sebelum dan Sesudah Preprocessing

_(Grafik sinyal mentah dan sinyal hasil preprocessing, disimpan di `img/`, beserta pengaruhnya pada angka laju napas.)_

## Uji Mandiri

Napas dihitung manual selama 1 menit sambil app berjalan.

| Skenario     | Hitungan manual (napas/menit) | Metode A | Metode B |
| ------------ | ----------------------------- | -------- | -------- |
| Napas normal |                               |          |          |
| Napas pelan  |                               |          |          |
| Napas cepat  |                               |          |          |

## Kesimpulan

_(Metode dan preprocessing terbaik beserta alasannya.)_

## Keterbatasan

_(Kondisi saat app gagal atau kurang akurat, mis. gerak badan, cahaya redup, pakaian longgar.)_

## Privasi

_(Jelaskan apakah video diproses di browser atau di server, dan apakah ada frame yang disimpan atau diunggah.)_

## Penggunaan AI

_(Bagian mana yang dibantu AI, mis. penulisan UI, pemanggilan kamera, grafik, debugging.)_

## Daftar Berkas

| Berkas | Keterangan |
| ------ | ---------- |
| `img/` | Grafik sinyal sebelum dan sesudah preprocessing |
