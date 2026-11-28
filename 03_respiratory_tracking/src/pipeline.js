// Tahap sinyal: dari posisi bahu per frame menjadi laju napas.
// Semua isi file ini adalah BAGIAN RANCANGAN PIPELINE yang harus ditentukan sendiri.
// Implementasi di bawah hanya baseline paling polos supaya app bisa berjalan.

export const PARAMS = {
  windowSec: 30,  // TODO: panjang jendela analisis (detik)
  minSec: 15,     // TODO: data minimal sebelum laju ditampilkan (detik)
  updateMs: 1000, // TODO: interval pembaruan angka laju (milidetik)
};

// t: waktu tiap sampel dalam detik, v: posisi bahu (piksel, naik = positif).
// Sampel TIDAK berjarak sama karena fps webcam naik-turun, jadi pakai t.
// Kembalikan array baru sepanjang v.
export function preprocess(t, v) {
  // TODO: langkah preprocessing pilihanmu dan urutannya.
  return v.slice();
}

// x: sinyal hasil preprocess. Kembalikan napas/menit, atau null kalau belum bisa dihitung.
export function estimateRate(t, x) {
  // BASELINE: hitung berapa kali sinyal naik melewati rata-ratanya.
  // Tanpa preprocessing, noise membuat angka ini terlalu besar.
  // TODO: ganti dengan metode penghitungan laju pilihanmu.
  const n = x.length;
  if (n < 2) return null;
  const mean = x.reduce((a, b) => a + b, 0) / n;
  let naik = 0;
  for (let i = 1; i < n; i++) {
    if (x[i - 1] < mean && x[i] >= mean) naik++;
  }
  return (naik / (t[n - 1] - t[0])) * 60;
}
