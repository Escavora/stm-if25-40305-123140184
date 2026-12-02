// Tahap sinyal: dari posisi bahu per frame menjadi laju napas.
// Semua isi file ini adalah BAGIAN RANCANGAN PIPELINE yang harus ditentukan sendiri.
// Implementasi di bawah hanya baseline paling polos supaya app bisa berjalan.

export const PARAMS = {
  windowSec: 30,  // TODO: panjang jendela analisis (detik)
  minSec: 15,     // TODO: data minimal sebelum laju ditampilkan (detik)
  updateMs: 1000, // TODO: interval pembaruan angka laju (milidetik)
  resampleHz: 10, // TODO: laju grid tetap hasil resampling (Hz)
  bandLowHz: 0.1, // TODO: batas bawah band-pass (Hz) = 6 napas/menit
  bandHighHz: 0.5, // TODO: batas atas band-pass (Hz) = 30 napas/menit
  zeroPhase: true, // TODO: filter dua arah (tanpa pergeseran fase) atau satu arah
};

// Interpolasi linear: nilai (xs, ys) di tiap titik `at`. xs naik, `at` naik.
function interp(xs, ys, at) {
  const out = new Array(at.length);
  let j = 0;
  for (let i = 0; i < at.length; i++) {
    while (j < xs.length - 2 && xs[j + 1] < at[i]) j++;
    const dx = xs[j + 1] - xs[j];
    const f = dx > 0 ? Math.min(1, Math.max(0, (at[i] - xs[j]) / dx)) : 0;
    out[i] = ys[j] + f * (ys[j + 1] - ys[j]);
  }
  return out;
}

// Kurangi garis lurus kuadrat-terkecil dari y (sumbu x = indeks).
function detrendLinear(y) {
  const n = y.length;
  const mx = (n - 1) / 2;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (i - mx) * (y[i] - my);
    sxx += (i - mx) ** 2;
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  return y.map((yi, i) => yi - my - slope * (i - mx));
}

// Biquad Butterworth (Q = 1/sqrt2) dari resep RBJ; type "lp" atau "hp".
function biquad(type, fc, fs) {
  const w = (2 * Math.PI * fc) / fs;
  const c = Math.cos(w);
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const lp = type === "lp";
  const b0 = (lp ? 1 - c : 1 + c) / 2 / a0;
  return { b: [b0, (lp ? 1 : -1) * 2 * b0, b0], a: [(-2 * c) / a0, (1 - alpha) / a0] };
}

function runBiquad({ b, a }, x) {
  const y = new Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    y[i] = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y[i];
  }
  return y;
}

// Band-pass = high-pass orde 2 lalu low-pass orde 2. zeroPhase: ulangi ke arah balik.
// shortcut: awal jendela masih ada transien (tanpa padding), tambah padding kalau mengganggu.
function bandpass(x, fs) {
  const stages = [biquad("hp", PARAMS.bandLowHz, fs), biquad("lp", PARAMS.bandHighHz, fs)];
  const pass = (s) => stages.reduce((acc, st) => runBiquad(st, acc), s);
  const fwd = pass(x);
  return PARAMS.zeroPhase ? pass(fwd.reverse()).reverse() : fwd;
}

// t: waktu tiap sampel dalam detik, v: posisi bahu (piksel, naik = positif).
// Sampel TIDAK berjarak sama karena fps webcam naik-turun, jadi pakai t.
// Kembalikan array baru sepanjang v.
// Urutan: resample ke grid tetap -> detrend linear -> band-pass -> kembali ke t.
export function preprocess(t, v) {
  const n = t.length;
  const span = n > 1 ? t[n - 1] - t[0] : 0;
  const fs = PARAMS.resampleHz;
  if (span * fs < 3) return v.slice(); // terlalu pendek untuk diproses
  const grid = Array.from({ length: Math.floor(span * fs) + 1 }, (_, i) => t[0] + i / fs);
  const y = bandpass(detrendLinear(interp(t, v, grid)), fs);
  return interp(grid, y, t.map((ti) => Math.min(ti, grid[grid.length - 1])));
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
