// Uji kecil tanpa browser: `node --test src/pipeline.test.js` dari folder 03_respiratory_tracking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preprocess } from './pipeline.js';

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
