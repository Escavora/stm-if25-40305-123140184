// Tahap sinyal: dari posisi bahu per frame menjadi laju napas.
// Semua isi file ini adalah BAGIAN RANCANGAN PIPELINE yang harus ditentukan sendiri.
// Implementasi di bawah hanya baseline paling polos supaya app bisa berjalan.

export const PARAMS = {
  windowSec: 30, // panjang jendela analisis (detik)
  // Data minimal sebelum laju tampil. Jendela belum penuh pun boleh: gerbang puncak
  // (minPeaks) tetap menahan angka sampai datanya cukup.
  minSec: 20,
  updateMs: 2000, // interval pembaruan angka laju (milidetik)
  resampleHz: 10, // TODO: laju grid tetap hasil resampling (Hz)
  bandLowHz: 0.1, // TODO: batas bawah band-pass (Hz) = 6 napas/menit
  bandHighHz: 0.5, // TODO: batas atas band-pass (Hz) = 30 napas/menit
  zeroPhase: true, // TODO: filter dua arah (tanpa pergeseran fase) atau satu arah
  minPeakFrac: 0.2, // puncak harus setinggi sekian x puncak tertinggi di jendela
  minPeakGapSec: 2, // TODO: jarak minimum antarpuncak (detik) = 30 napas/menit
  minPeaks: 4, // TODO: gerbang: jumlah puncak minimum (3 selang)
  maxSpread: 1.0, // gerbang: (selang terpanjang - terpendek) / median selang
  minRate: 6, // TODO: gerbang: laju minimum yang dianggap masuk akal (napas/menit)
  maxRate: 30, // TODO: gerbang: laju maksimum yang dianggap masuk akal (napas/menit)
  smoothN: 5, // jumlah estimasi terakhir untuk median
  holdRejects: 3, // penolakan gerbang beruntun sebelum angka dikosongkan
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

const median = (a) => {
  const s = [...a].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Waktu puncak: maksimum lokal setinggi minimal minPeakFrac x puncak tertinggi.
// Dua puncak yang lebih dekat dari minPeakGapSec dianggap satu (yang lebih tinggi dipakai).
function findPeaks(t, x) {
  const top = Math.max(...x);
  const peaks = [];
  if (top <= 0) return peaks;
  for (let i = 1; i < x.length - 1; i++) {
    if (x[i] <= x[i - 1] || x[i] < x[i + 1] || x[i] < PARAMS.minPeakFrac * top) continue;
    const last = peaks.length - 1;
    if (last < 0 || t[i] - t[peaks[last]] >= PARAMS.minPeakGapSec) peaks.push(i);
    else if (x[i] > x[peaks[last]]) peaks[last] = i;
  }
  return peaks.map((i) => t[i]);
}

// Satu estimasi dari jendela ini: 60 / median selang antarpuncak, atau alasan gerbang menolak.
// peaks (waktu puncak) dan gap (median selang, detik) ikut dikembalikan untuk ditampilkan.
export function analyzeWindow(t, x) {
  const peaks = findPeaks(t, x);
  const gaps = peaks.slice(1).map((v, i) => v - peaks[i]);
  const gap = gaps.length ? median(gaps) : null;
  const reject = (reason) => ({ peaks, gap, reason });
  if (peaks.length < PARAMS.minPeaks) return reject(`puncak napas kurang dari ${PARAMS.minPeaks}`);
  if ((Math.max(...gaps) - Math.min(...gaps)) / gap > PARAMS.maxSpread)
    return reject("jarak antarpuncak tidak teratur");
  const rate = 60 / gap;
  if (rate < PARAMS.minRate || rate > PARAMS.maxRate)
    return reject(`laju di luar ${PARAMS.minRate}-${PARAMS.maxRate} napas/menit`);
  return { peaks, gap, rate };
}

// Pembanding tanpa preprocessing: hanya dikurangi rata-rata, lalu cara hitung dan gerbang yang sama.
// Satu jendela saja, tanpa median dan penahanan. null kalau ditolak.
export function rawComparisonRate(t, v) {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return analyzeWindow(t, v.map((vi) => vi - mean)).rate ?? null;
}

// Estimasi terakhir untuk perataan median, dan jumlah penolakan beruntun.
const recent = [];
let rejects = 0;
export function resetRate() {
  recent.length = 0;
  rejects = 0;
}

// x: sinyal hasil preprocess. Kembalikan { rate, reason }:
// rate = median dari smoothN estimasi terakhir (napas/menit), atau null kalau belum ada;
// reason = alasan gerbang menolak jendela ini, atau null kalau diterima.
// Saat ditolak, angka lama ditahan sampai holdRejects penolakan beruntun.
export function estimateRate(t, x) {
  const { rate, reason = null } = analyzeWindow(t, x);
  if (reason) {
    if (++rejects >= PARAMS.holdRejects) recent.length = 0;
  } else {
    rejects = 0;
    recent.push(rate);
    if (recent.length > PARAMS.smoothN) recent.shift();
  }
  return { rate: recent.length ? median(recent) : null, reason };
}
