// Uji kecil tanpa browser: `node --test src/pipeline.test.js` dari folder 03_respiratory_tracking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preprocess, estimateRate, resetRate, analyzeWindow, rawComparisonRate } from './pipeline.js';

// Sinus murni berfrekuensi hz selama 30 detik, fps naik-turun seperti webcam.
function sinus(hz) {
  const t = [];
  for (let x = 0, i = 0; x < 30; i++) {
    t.push(x);
    x += 0.03 + 0.03 * ((i * 7) % 5) / 4;
  }
  return { t, x: t.map((ti) => Math.sin(2 * Math.PI * hz * ti)) };
}

// 30 detik, fps naik-turun (jarak sampel 30-60 ms), napas 0,25 Hz + drift + jitter 3 Hz.
function sinyal() {
  const t = [];
  for (let x = 0, i = 0; x < 30; i++) {
    t.push(x);
    x += 0.03 + 0.03 * ((i * 7) % 5) / 4;
  }
  const napas = t.map((ti) => Math.sin(2 * Math.PI * 0.25 * ti));
  const v = t.map((ti, i) => napas[i] + 0.3 * ti + 40 + 0.5 * Math.sin(2 * Math.PI * 3 * ti));
  return { t, v, napas };
}

test('preprocess mempertahankan napas, membuang drift, offset, dan jitter', () => {
  const { t, v, napas } = sinyal();
  const out = preprocess(t, v);
  assert.equal(out.length, v.length);
  // Abaikan tepi jendela (transien filter); di tengah, hasil harus mendekati napas murni.
  const mid = t.map((ti, i) => i).filter((i) => t[i] > 6 && t[i] < 24);
  const err = Math.max(...mid.map((i) => Math.abs(out[i] - napas[i])));
  assert.ok(err < 0.2, `galat maks ${err}`);
});

test('preprocess mengembalikan salinan bila data terlalu pendek', () => {
  const out = preprocess([0, 0.1], [5, 6]);
  assert.deepEqual(out, [5, 6]);
});

test('estimateRate membaca 0,25 Hz sebagai 15 napas/menit', () => {
  resetRate();
  const { t, x } = sinus(0.25);
  assert.ok(Math.abs(estimateRate(t, x).rate - 15) < 0.5);
});

test('estimateRate menolak sinyal datar dan sinyal dengan terlalu sedikit puncak', () => {
  resetRate();
  const { t, x } = sinus(0.05); // 1,5 siklus dalam 30 detik
  assert.equal(estimateRate(t, x).rate, null);
  assert.match(estimateRate(t, x.map(() => 0)).reason, /puncak/);
});

test('median 5 estimasi meredam satu lonjakan, dan resetRate mengosongkan riwayat', () => {
  resetRate();
  const a = sinus(0.25);
  const b = sinus(0.3); // 18 napas/menit
  for (let i = 0; i < 4; i++) estimateRate(a.t, a.x);
  assert.ok(Math.abs(estimateRate(b.t, b.x).rate - 15) < 0.5); // median {15,15,15,15,18}
  resetRate();
  assert.ok(Math.abs(estimateRate(b.t, b.x).rate - 18) < 0.5);
});

test('angka ditahan selama 2 penolakan, dikosongkan pada penolakan ketiga', () => {
  resetRate();
  const { t, x } = sinus(0.25);
  const datar = x.map(() => 0);
  estimateRate(t, x);
  for (let i = 0; i < 2; i++) assert.ok(Math.abs(estimateRate(t, datar).rate - 15) < 0.5);
  assert.equal(estimateRate(t, datar).rate, null);
  // jendela yang diterima mengulang hitungan penolakan dari nol
  estimateRate(t, x);
  estimateRate(t, datar);
  estimateRate(t, datar);
  estimateRate(t, x);
  assert.ok(estimateRate(t, datar).rate != null);
});

test('analyzeWindow dan rawComparisonRate pada sinus 0,25 Hz', () => {
  const { t, x } = sinus(0.25);
  const { peaks, gap } = analyzeWindow(t, x);
  assert.ok(peaks.length >= 7 && peaks.every((p) => t.includes(p)));
  assert.ok(Math.abs(gap - 4) < 0.1);
  // offset besar (posisi piksel mentah bernilai negatif) tidak boleh menggagalkan pembanding
  assert.ok(Math.abs(rawComparisonRate(t, x.map((v) => v - 300)) - 15) < 0.5);
});
