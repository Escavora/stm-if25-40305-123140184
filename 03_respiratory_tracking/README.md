# Tugas 3 — Respiratory Tracking dari Gerak Bahu

**Mohd. Musyaffa Alief Athallah — 123140184**
IF25-40305 Sistem Teknologi Multimedia, Week 12
Program Studi Teknik Informatika, Institut Teknologi Sumatera

Aplikasi webcam live yang melacak naik-turun bahu saat bernapas, mengubahnya menjadi sinyal napas, lalu menghitung laju napas (napas per menit). Dua metode tracking dibandingkan: metode klasik (tanpa model pose) dan landmark pose.

> **DRAF.** Bagian bertanda DRAF ditulis dari isi kode dan pilihan rancangan yang sudah diputuskan, belum diperiksa ulang oleh penulis. Semua bagian yang butuh data uji (grafik, hasil uji mandiri, kesimpulan) sengaja dibiarkan kosong. Periksa setiap kalimat sebelum dikumpulkan.

## Tautan

| Item       | Tautan              |
| ---------- | ------------------- |
| URL app    | _(belum di-deploy)_ |
| Video demo | _(belum diunggah)_  |

## Cara Pakai

1. Buka URL app, lalu izinkan akses kamera (kamera hanya bisa dibuka di HTTPS atau `localhost`).
2. Duduk tegak menghadap kamera pada jarak 70 cm. Kepala dan kedua bahu harus terlihat, kamera setinggi dada, cahaya dari depan.
3. Pilih metode tracking: **Metode A (klasik)** atau **Metode B (pose)**.
   - Metode A: seret kotak tipis di garis bahu pada video, sertakan sedikit latar di atasnya, tanpa wajah atau dada.
   - Metode B: tidak perlu memilih apa-apa, titik bahu dan hidung dikenali otomatis.
4. Badan diam, bernapas seperti biasa. Angka laju napas dihitung dari 30 detik terakhir, muncul sekitar 20 detik sejak pengukuran dimulai (lebih lama kalau napasnya terlalu pelan atau tidak teratur untuk lolos gerbang), dan diperbarui tiap 2 detik.
5. Tombol **Ulangi pengukuran** mengosongkan sinyal dan angka lalu memulai dari awal tanpa mematikan kamera.

Menjalankan secara lokal: `python -m http.server` di folder ini, lalu buka `http://localhost:8000`.

## Rancangan Pipeline

> **DRAF.** Uraian di bawah mengikuti isi kode saat ini. Penulis harus bisa menjelaskan setiap langkah dan alasannya saat crosscheck.

```
Webcam → Lacak bahu (A atau B) → Sinyal y(t)
       → Resample 10 Hz → Detrend linear → Band-pass 0,1–0,5 Hz → Kembali ke waktu asli
       → Cari puncak → 60 ÷ median selang antarpuncak → Gerbang → Median 5 estimasi (ditahan saat ditolak) → Laju napas
```

**Metode A — Klasik:** optical flow Lucas-Kanade piramida (ditulis sendiri di `src/lk.js`, tanpa OpenCV) di dalam kotak bahu yang diseret pengguna.

- ROI dipilih manual, dengan tinggi maksimal 120 px supaya wajah dan dada tidak ikut terambil.
- Di dalam ROI dicari sampai 60 titik sudut, lalu dilacak frame demi frame. Sinyal = median posisi y semua titik.
- Kalau titik yang tersisa kurang dari 8, titik dicari ulang di ROI yang sama dan sinyal disambung dari nilai terakhir supaya tidak melompat.
- Sebelum dilacak, tiap frame diolah: grayscale → Gaussian blur 5×5 → equalisasi histogram. Blur lebih dulu supaya noise tidak ikut diperkuat equalisasi. Tiap langkah punya saklar di layar untuk perbandingan.
- _(Alasan memilih ROI manual dan optical flow: isi sendiri.)_

**Metode B — Pose:** MediaPipe Pose Landmarker (model `lite`, `@mediapipe/tasks-vision@1.2.3`), titik 11 (bahu kiri), 12 (bahu kanan), dan 0 (hidung).

- Sinyal = (rata-rata y bahu − y hidung) ÷ lebar bahu.
- Dikurangi hidung: kepala yang ikut naik-turun bersama badan dibatalkan.
- Dibagi lebar bahu: hasil tidak bergantung pada jarak duduk ke kamera.
- Deteksi dianggap gagal kalau lebar bahu kurang dari 20 px.

**Preprocessing sinyal** (sama untuk kedua metode, `preprocess` di `src/pipeline.js`):

1. **Resample** ke grid tetap 10 Hz dengan interpolasi linear, karena fps webcam naik-turun.
2. **Detrend linear:** kurangi garis lurus kuadrat-terkecil untuk membuang offset dan drift.
3. **Band-pass** Butterworth 0,1–0,5 Hz (high-pass orde 2 lalu low-pass orde 2), dijalankan maju lalu mundur supaya tanpa pergeseran fase.
4. Hasil diinterpolasi kembali ke waktu sampel asli.

**Estimasi laju napas** (`estimateRate`):

1. Cari puncak lokal yang setinggi minimal 20% puncak tertinggi di jendela, dengan jarak minimal 2 detik.
2. Laju = 60 ÷ median selang waktu antarpuncak.
3. Gerbang: jendela ditolak kalau puncak kurang dari 4, selisih selang terpanjang dan terpendek lebih dari 100% median, atau laju di luar 6–30 napas/menit.
4. Angka yang tampil = median dari 5 estimasi terakhir yang diterima.
5. Saat jendela ditolak, angka terakhir ditahan dan alasannya tampil di status. Pada penolakan ketiga beruntun, angka dikosongkan (tampil "—") beserta riwayatnya. Riwayat juga dikosongkan saat bahu tidak terlacak atau pengukuran diulang.

## Parameter Penting

> **DRAF.** Kolom alasan ditulis dari pertimbangan saat memilih. Nilai bertanda _(tinjau)_ belum diuji pada data nyata.

| Parameter                         | Nilai                           | Alasan                                                                                                                                                                                                                             |
| --------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panjang jendela analisis          | 30 detik                        | Kompromi: cukup panjang untuk beberapa puncak pada napas normal sampai cepat, tapi tidak membuat pengguna menunggu lama. Jendela 60 detik terasa terlalu lama. Napas di bawah sekitar 9/menit mungkin belum menghasilkan 4 puncak. |
| Data minimal sebelum angka tampil | 20 detik                        | Angka muncul lebih awal dari jendela yang belum penuh. Gerbang jumlah puncak tetap menahan angka sampai datanya cukup. Angka awal bisa kurang stabil.                                                                              |
| Interval pembaruan angka          | 2 detik                         | Median 5 estimasi mencakup 10 detik; berguna meredam satu lonjakan pemilihan puncak.                                                                                                                                               |
| Laju resampling                   | 10 Hz _(tinjau)_                | Napas di bawah 0,5 Hz, jadi 10 Hz sudah jauh di atas batas Nyquist.                                                                                                                                                                |
| Pita filter                       | 0,1–0,5 Hz _(tinjau)_           | Setara 6–30 napas/menit. Membuang drift di bawah pita dan jitter di atasnya.                                                                                                                                                       |
| Arah filter                       | maju lalu mundur _(tinjau)_     | Puncak tidak bergeser waktunya. Konsekuensi: sampel paling baru di ujung jendela paling kurang andal.                                                                                                                              |
| Tinggi puncak minimum             | 20% puncak tertinggi _(tinjau)_ | Membuang riak kecil yang bukan napas.                                                                                                                                                                                              |
| Jarak minimum antarpuncak         | 2 detik _(tinjau)_              | Setara 30 napas/menit, batas atas pita filter.                                                                                                                                                                                     |
| Gerbang jumlah puncak             | minimal 4 _(tinjau)_            | Tiga selang cukup untuk median yang bermakna.                                                                                                                                                                                      |
| Gerbang keteraturan selang        | selisih ≤ 100% median _(tinjau)_ | Menolak jendela yang puncaknya tidak beraturan.                                                                                                                                                                                    |
| Gerbang laju                      | 6–30 napas/menit _(tinjau)_     | Rentang lebar di sekitar napas istirahat yang umum (12–20/menit), selaras dengan pita filter.                                                                                                                                      |
| Perataan angka                    | median 5 estimasi               | Meredam satu lonjakan tanpa terlalu memperlambat angka.                                                                                                                                                                            |
| Penahanan angka                   | 3 penolakan beruntun _(tinjau)_ | Satu gerak badan atau napas dangkal tidak langsung menghapus angka. Angka yang tampil bisa angka lama.                                                                                                                             |
| ROI maksimal Metode A             | tinggi 120 px                   | Lebih tinggi dari ini ikut mengambil wajah atau dada.                                                                                                                                                                              |

## Sinyal Sebelum dan Sesudah Preprocessing

_(Grafik sinyal mentah dan sinyal hasil preprocessing, disimpan di `img/`, beserta pengaruhnya pada angka laju napas. Diisi dari data uji sendiri.)_

## Uji Mandiri

Napas dihitung manual selama 1 menit sambil app berjalan. Angka di app adalah laju dari 30 detik terakhir, jadi napas dijaga stabil selama menit itu dan angka dicatat di akhir hitungan.

| Skenario     | Hitungan manual (napas/menit) | Metode A | Metode B |
| ------------ | ----------------------------- | -------- | -------- |
| Napas normal |                               |          |          |
| Napas pelan  |                               |          |          |
| Napas cepat  |                               |          |          |

## Kesimpulan

> **DRAF.** Belum bisa ditulis sebelum ada hasil uji mandiri.

_(Metode dan preprocessing terbaik beserta alasannya, berdasarkan tabel uji di atas.)_

## Keterbatasan

> **DRAF.** Poin berikut berasal dari rancangan dan kode, belum dibuktikan lewat pengujian. Tambahkan yang ditemukan saat uji mandiri.

- Angka laju baru muncul sekitar 20 detik setelah pengukuran dimulai, dan juga setelah ganti metode atau menekan "Ulangi pengukuran". Angka awal dihitung dari data yang belum penuh sehingga bisa kurang stabil.
- Napas di atas 30 napas/menit tidak bisa dibaca dengan benar. Jarak minimum 2 detik antarpuncak bisa membuat laju terbaca sekitar separuhnya, bukan ditolak.
- Napas di bawah 6 napas/menit ditolak gerbang laju, dan napas di bawah sekitar 9 napas/menit mungkin belum menghasilkan 4 puncak dalam jendela 30 detik, sehingga angka tidak tampil.
- Tidak ada gerbang amplitudo: skala sinyal berbeda tiap metode (piksel di Metode A, rasio lebar bahu di Metode B). Sinyal yang tidak berasal dari napas masih bisa menghasilkan angka kalau puncaknya kebetulan beraturan.
- Gerak badan, perubahan cahaya, dan pakaian longgar diperkirakan mengganggu kedua metode. _(Konfirmasi lewat uji sendiri.)_
- Metode A butuh ROI yang diseret manual dan area bahu yang cukup bertekstur. Kotak lebih tinggi dari 120 px ditolak.
- Metode B butuh kepala dan kedua bahu terlihat, serta koneksi internet saat pertama memuat model dan WASM dari CDN.
- Saat gerbang menolak, angka lama masih tampil sekitar 4 detik sebelum dikosongkan.
- Filter dua arah membuat sampel paling baru di ujung jendela paling kurang andal.
- Hanya satu orang yang diproses (`numPoses: 1`).

## Privasi

Video diproses sepenuhnya di browser. Tidak ada frame yang disimpan, diunggah, atau dikirim ke server mana pun, dan app tidak memakai analytics atau pelacak. Metode B mengunduh pustaka MediaPipe (jsDelivr) dan berkas model (Google Cloud Storage) ke browser, tetapi hanya mengunduh, bukan mengirim gambar. Font diunduh dari berkas di repository ini, bukan dari server font pihak ketiga.

## Penggunaan AI

> **DRAF.** Penulis harus memeriksa dan menyesuaikan bagian ini supaya sesuai kenyataan.

Claude Code (Anthropic) dipakai sebagai asisten selama pengerjaan tugas ini. Penulis memilih rancangan pipeline dari beberapa opsi beserta konsekuensinya: sumber sinyal tiap metode, langkah preprocessing sinyal (resample, detrend linear, band-pass Butterworth), cara menghitung laju napas (jarak antarpuncak, gerbang, median 5 estimasi), dan pengaturan jendela (30 detik, minimal 20 detik, pembaruan tiap 2 detik). Nilai angka bertanda _(tinjau)_ di tabel parameter, yaitu laju resampling 10 Hz, pita filter 0,1–0,5 Hz, arah filter, dan semua ambang puncak dan gerbang, adalah nilai awal yang diisi AI dan belum diputuskan penulis. Bagian yang dibantu AI:

- penulisan kode antarmuka (HTML, CSS, grafik sinyal);
- pemanggilan kamera dan alur utama aplikasi (`src/main.js`);
- implementasi optical flow Lucas-Kanade, blur, dan equalisasi (`src/lk.js`);
- implementasi preprocessing sinyal dan estimasi laju sesuai pilihan penulis (`src/pipeline.js`);
- penulisan tes unit untuk `src/lk.js` dan `src/pipeline.js`;
- debugging dan draf README ini.

Hitungan manual, pengambilan data uji, grafik, hasil uji mandiri, dan kesimpulan berasal dari penulis.

## Daftar Berkas

| Berkas                                   | Keterangan                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `index.html`                             | Halaman utama                                                           |
| `css/style.css`                          | Tampilan                                                                |
| `fonts/`                                 | Font yang dihosting sendiri beserta keterangan sumbernya                |
| `src/main.js`                            | Alur utama: kamera, pergantian metode, grafik, tampilan angka           |
| `src/methodClassic.js`                   | Metode A: ROI manual dan pelacakan optical flow                         |
| `src/methodPose.js`                      | Metode B: MediaPipe Pose Landmarker                                     |
| `src/lk.js`                              | Lucas-Kanade piramida, blur 5×5, equalisasi, deteksi titik sudut        |
| `src/pipeline.js`                        | Preprocessing sinyal dan estimasi laju napas, beserta parameternya      |
| `src/chart.js`                           | Grafik sinyal napas                                                     |
| `src/lk.test.js`, `src/pipeline.test.js` | Tes kecil, jalankan `node --test src/lk.test.js src/pipeline.test.js`   |
| `CHANGELOG.md`                           | Riwayat perubahan                                                       |
| `img/`                                   | Grafik sinyal sebelum dan sesudah preprocessing _(diisi dari data uji)_ |
