// Uji kecil tanpa browser: `node --test src/lk.test.js` dari folder 03_respiratory_tracking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pyramid, goodFeatures, trackPoints, blur5, equalize } from './lk.js';

// Gambar bertekstur halus; dx, dy menggeser isinya.
function scene(dx, dy, w = 160, h = 120) {
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const X = x - dx;
      const Y = y - dy;
      data[y * w + x] = 128 + 60 * Math.sin(X / 6) * Math.cos(Y / 7) + 40 * Math.sin((X + Y) / 9);
    }
  }
  return { data, w, h };
}

test('LK menemukan geseran sub-piksel', () => {
  const prev = scene(0, 0);
  const next = scene(1.5, -2.25); // seperti bahu yang naik 2,25 piksel
  const pts = goodFeatures(prev, { x: 30, y: 30, w: 100, h: 60 });
  assert.ok(pts.length >= 8, `titik sudut terlalu sedikit: ${pts.length}`);

  const moved = trackPoints(pyramid(prev, 2), pyramid(next, 2), pts);
  const dy = moved.flatMap((p, i) => (p ? [p[1] - pts[i][1]] : []));
  assert.ok(dy.length >= pts.length * 0.8, 'terlalu banyak titik hilang');
  const meanDy = dy.reduce((s, v) => s + v, 0) / dy.length;
  assert.ok(Math.abs(meanDy - -2.25) < 0.1, `geseran y ${meanDy.toFixed(3)}, seharusnya -2.25`);
});

test('titik di tepi gambar tidak dilacak, bukan dijepit', () => {
  const img = scene(0, 0);
  // ROI menempel tepi bawah: tidak boleh ada titik yang jendelanya keluar gambar
  const pts = goodFeatures(img, { x: 20, y: 100, w: 120, h: 20 });
  assert.ok(pts.every(([, y]) => y < img.h - 9), 'ada titik terlalu dekat tepi bawah');
  // titik yang ditarik keluar gambar dikembalikan sebagai null
  const lost = trackPoints(pyramid(img, 2), pyramid(scene(0, 12), 2), [[80, img.h - 12]]);
  assert.equal(lost[0], null);
});

test('blur 5×5 menjaga gambar rata dan meredam noise', () => {
  const w = 40;
  const h = 30;
  const flat = blur5({ data: new Float32Array(w * h).fill(100), w, h });
  assert.ok(flat.data.every((v) => Math.abs(v - 100) < 1e-4), 'gambar rata ikut berubah');

  const noisy = new Float32Array(w * h).map((_, i) => 100 + (i % 2 ? 20 : -20));
  const out = blur5({ data: noisy, w, h }).data;
  // bagian dalam saja: di 2 piksel tepi, piksel di luar gambar diganti piksel terdekat
  const inner = out.filter((_, i) => i % w >= 2 && i % w < w - 2);
  const spread = (a) => Math.max(...a) - Math.min(...a);
  assert.ok(spread(inner) < spread(noisy) / 4, 'noise tidak teredam');
});

test('equalisasi merentangkan kontras rendah ke 0–255 tanpa membalik urutan terang', () => {
  const w = 50;
  const h = 2;
  const data = new Float32Array(w * h).map((_, i) => 100 + (i % w) / 5); // hanya 100–110
  const out = equalize({ data, w, h }).data;
  assert.ok(Math.min(...out) < 5 && Math.max(...out) > 250, 'kontras tidak direntangkan');
  for (let i = 1; i < w; i++) assert.ok(out[i] >= out[i - 1], 'urutan terang-gelap terbalik');
});
