# Tugas 3 — Respiratory Tracking dari Gerak Bahu

**Mohd. Musyaffa Alief Athallah — 123140184**
IF25-40305 Sistem Teknologi Multimedia, Week 12
Program Studi Teknik Informatika, Institut Teknologi Sumatera

Aplikasi webcam live yang melacak naik-turun bahu, mengubahnya menjadi sinyal napas, lalu menghitung laju napas (napas/menit) dengan dua metode: klasik dan pose.

## Tautan

| Item       | Tautan              |
| ---------- | ------------------- |
| URL app    | _(belum di-deploy)_ |
| Video demo | _(belum diunggah)_  |

## Cara Pakai

1. Buka URL app dan izinkan akses kamera.
2. Duduk tegak sekitar 70 cm dari kamera. Kepala dan kedua bahu terlihat, cahaya dari depan.
3. Pilih metode. Untuk **A (klasik)**, seret kotak tipis di garis bahu tanpa mengenai wajah atau dada. **B (pose)** berjalan otomatis.
4. Bernapas seperti biasa tanpa banyak bergerak. Angka muncul setelah sekitar 20 detik dan diperbarui tiap 2 detik.
5. **Ulangi pengukuran** memulai dari awal tanpa mematikan kamera.

Lokal: jalankan `python -m http.server` di folder ini, lalu buka `http://localhost:8000`.

## Rancangan Pipeline

```
Webcam → Tracking bahu (A atau B) → Sinyal y(t)
       → Resampling 10 Hz → Detrend linear → Band-pass 0,1–0,5 Hz
       → Peak detection → 60 ÷ median peak interval → Validasi → Median 5 estimasi
```

**Tracking**

- **A — klasik:** optical flow Lucas-Kanade piramida (`src/lk.js`, tanpa OpenCV) di ROI yang diseret manual. Frame diubah ke grayscale, di-blur 5×5, lalu histogram equalization (blur lebih dulu agar noise tidak ikut diperkuat). Sinyal = median posisi y dari maksimal 60 corner point. Jika titik tersisa kurang dari 8, titik dicari ulang dan sinyal disambung.
- **B — pose:** MediaPipe Pose Landmarker `lite`, titik 11, 12 (bahu), dan 0 (hidung). Sinyal = (rata-rata y bahu − y hidung) ÷ lebar bahu. Pengurangan hidung membatalkan gerak seluruh badan, pembagian lebar bahu menghilangkan pengaruh jarak duduk.

**Preprocessing sinyal** (`src/pipeline.js`, sama untuk kedua metode)

1. Resampling ke 10 Hz dengan interpolasi linear, karena fps webcam tidak tetap.
2. Detrend linear untuk membuang offset dan drift.
3. Band-pass Butterworth 0,1–0,5 Hz, forward-backward (zero-phase).

**Estimasi laju**

1. Laju = 60 ÷ median interval antar-peak.
2. Window ditolak jika peak kurang dari 4, interval tidak teratur, atau laju di luar 6–30.
3. Angka tampil = median 5 estimasi valid terakhir. Saat ditolak, angka lama di-hold; pada penolakan ketiga beruntun, angka dikosongkan.

Layar juga menampilkan marker peak, jumlah peak, median interval, dan **laju tanpa preprocessing** (sinyal mentah dikurangi mean, dengan peak detection dan validasi yang sama) sebagai pembanding.

## Parameter

| Parameter                | Nilai                   | Alasan                                                                |
| ------------------------ | ----------------------- | --------------------------------------------------------------------- |
| Window analisis          | 30 detik                | Cukup untuk beberapa peak; 60 detik terasa terlalu lama               |
| Minimum data             | 20 detik                | Angka muncul lebih cepat                                              |
| Update interval          | 2 detik                 | Cukup responsif tanpa angka yang berkedip                             |
| Resampling rate          | 10 Hz                   | Jauh di atas batas Nyquist untuk napas                                |
| Band-pass                | 0,1–0,5 Hz              | Setara 6–30 napas/menit                                               |
| Mode filter              | zero-phase              | Posisi peak tidak bergeser                                            |
| Peak threshold           | 20% dari peak tertinggi | Pada 30%, satu spike gerak badan membuat peak napas kecil terbuang    |
| Minimum peak distance    | 2 detik                 | Setara 30 napas/menit                                                 |
| Minimum peak             | 4                       | Tiga interval untuk median                                            |
| Maksimum interval spread | 100% median             | Pada 50%, napas yang teratur pun hampir selalu ditolak                |
| Rentang laju valid       | 6–30 napas/menit        | Mengikuti band-pass                                                   |
| Smoothing                | median 5 estimasi       | Meredam spike                                                         |
| Hold                     | 3 penolakan beruntun    | Satu gangguan singkat tidak langsung menghapus angka                  |
| Tinggi ROI maksimum (A)  | 120 px                  | ROI lebih tinggi ikut mengambil wajah atau dada                       |

## Sinyal Sebelum dan Sesudah Preprocessing

Jalur atas sinyal mentah, jalur bawah setelah preprocessing, titik hitam peak.

**Metode A**

![Sinyal Metode A sebelum dan sesudah preprocessing](img/sinyal-A.png)

Ada gangguan setelah sekitar 20 detik. Spike teredam dan lompatan baseline hilang, tetapi bagian sesudahnya menjadi hampir datar.

**Metode B**

![Sinyal Metode B sebelum dan sesudah preprocessing](img/sinyal-B.png)

Jitter pada sinyal mentah hilang dan peak menjadi jelas.

**Pengaruh pada angka laju** (napas/menit)

| Metode | Manual | Tanpa preprocessing | Dengan preprocessing |
| ------ | ------ | ------------------- | -------------------- |
| A      | 21     | 19,9                | 20,4                 |
| B      | 24     | 23,5                | 25,7                 |

## Uji Mandiri

Napas dihitung manual selama 1 menit sambil app berjalan; angka app dicatat di akhir hitungan.

| Skenario     | Manual (saat A) | Metode A | Manual (saat B) | Metode B |
| ------------ | --------------- | -------- | --------------- | -------- |
| Napas normal | 21              | 20,4     | 24              | 25,7     |
| Napas pelan  | 13              | 9,5      | 12              | 10,7     |
| Napas cepat  | 29              | 28,8     | 27              | 29,2     |

## Kesimpulan

**Terbaik: Metode A dengan preprocessing sinyal.** Rata-rata selisihnya 1,43 napas/menit, sedangkan Metode B 1,73. Bedanya tipis dan tiap skenario hanya diuji sekali.

- A paling dekat pada napas normal (0,6) dan cepat (0,2), tetapi paling meleset pada napas pelan (3,5).
- B lebih merata (selisih 1,3–2,2) dan lebih praktis karena tanpa ROI.
- Preprocessing membuat sinyal jauh lebih bersih, tetapi tidak selalu membuat angka lebih akurat: membantu pada A, tidak pada B.

## Keterbatasan

- Pada napas pelan, kedua metode membaca lebih rendah dari hitungan manual.
- Napas di atas 30/menit bisa terbaca sekitar separuhnya; di bawah sekitar 9/menit angka mungkin tidak tampil.
- Tidak ada validasi amplitudo, sehingga gerakan beraturan yang bukan napas masih bisa menghasilkan angka.
- Gerak badan, perubahan cahaya, dan pakaian longgar diperkirakan mengganggu.
- A bergantung pada letak ROI dan tekstur bahu. B butuh kepala dan bahu terlihat serta internet untuk memuat model.
- Angka baru muncul setelah 20 detik, dan angka lama bisa bertahan beberapa detik saat window ditolak.
- Hanya satu orang yang diproses.

## Privasi

Video diproses sepenuhnya di browser; tidak ada frame yang disimpan atau dikirim, dan tidak ada analytics. Metode B hanya mengunduh pustaka MediaPipe (jsDelivr) dan model (Google Cloud Storage).

## Penggunaan AI

Claude Code (Anthropic) dipakai sebagai asisten.

- **Dipilih penulis** dari opsi yang diberikan: sumber sinyal tiap metode, langkah preprocessing, cara menghitung laju, window 30 detik, minimum data 20 detik, dan update 2 detik.
- **Diusulkan AI, dipilih setelah dicoba:** peak threshold 20%, interval spread 100%, dan hold 3 penolakan.
- **Nilai usulan AI yang dipakai apa adanya:** resampling rate, band-pass, mode filter, minimum peak distance, minimum peak, dan rentang laju valid.
- **Dibantu AI:** kode antarmuka, kamera, optical flow, preprocessing dan estimasi laju, tes unit, debugging, serta penyusunan README termasuk uraian grafik dan kesimpulan.
- **Dari penulis:** hitungan manual, pengambilan data uji, gambar grafik, dan hasil uji.

## Struktur

- `index.html`, `css/`, `fonts/`: tampilan
- `src/main.js`: kamera dan alur utama
- `src/methodClassic.js`, `src/lk.js`: Metode A
- `src/methodPose.js`: Metode B
- `src/pipeline.js`: preprocessing, estimasi laju, dan parameter
- `src/chart.js`: grafik
- `src/*.test.js`: tes (`node --test src/lk.test.js src/pipeline.test.js`)
