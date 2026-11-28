// Titik sudut Shi-Tomasi + optical flow Lucas-Kanade piramida, tanpa library.
// Gambar = { data: Float32Array grayscale, w, h }. Titik = [x, y] dalam piksel.

const TEPI = 9; // setengah jendela LK (7) + 2 piksel untuk interpolasi

// Apakah jendela LK di sekitar (x, y) seluruhnya ada di dalam gambar?
function muat(img, x, y, half) {
  return x - half >= 0 && y - half >= 0 && x + half < img.w - 1 && y + half < img.h - 1;
}

export function toGray(rgba, w, h) {
  const data = new Float32Array(w * h);
  for (let i = 0; i < data.length; i++) {
    data[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
  }
  return { data, w, h };
}

// Piramida: level 0 = gambar asli, tiap level berikutnya setengah ukuran (rata-rata 2×2).
export function pyramid(img, levels) {
  const pyr = [img];
  for (let l = 1; l <= levels; l++) {
    const s = pyr[l - 1];
    const w = s.w >> 1;
    const h = s.h >> 1;
    const data = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = 2 * y * s.w + 2 * x;
        data[y * w + x] = (s.data[i] + s.data[i + 1] + s.data[i + s.w] + s.data[i + s.w + 1]) / 4;
      }
    }
    pyr.push({ data, w, h });
  }
  return pyr;
}

// Turunan arah x dan y (selisih tengah).
function gradients({ data, w, h }) {
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      gx[i] = (data[i + 1] - data[i - 1]) / 2;
      gy[i] = (data[i + w] - data[i - w]) / 2;
    }
  }
  return { gx, gy };
}

// Nilai di posisi pecahan (interpolasi bilinear); posisi di luar gambar dijepit ke tepi.
function sample(arr, w, h, x, y) {
  x = Math.min(Math.max(x, 0), w - 1.001);
  y = Math.min(Math.max(y, 0), h - 1.001);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * w + x0;
  return (arr[i] * (1 - fx) + arr[i + 1] * fx) * (1 - fy) + (arr[i + w] * (1 - fx) + arr[i + w + 1] * fx) * fy;
}

// Shi-Tomasi: skor tiap piksel = eigenvalue terkecil matriks gradien di jendela 5×5.
// Titik dengan skor ≥ quality × skor terbaik diambil, berjarak minimal minDist.
export function goodFeatures(img, box, { max = 60, quality = 0.01, minDist = 5 } = {}) {
  const { gx, gy } = gradients(img);
  const { w, h } = img;
  const r = 2;
  const m = TEPI; // titik terlalu dekat tepi gambar tidak bisa dilacak LK
  const cand = [];
  let best = 0;
  for (let y = Math.max(box.y, m); y < Math.min(box.y + box.h, h - m); y++) {
    for (let x = Math.max(box.x, m); x < Math.min(box.x + box.w, w - m); x++) {
      let a = 0;
      let b = 0;
      let c = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const i = (y + dy) * w + x + dx;
          a += gx[i] * gx[i];
          b += gx[i] * gy[i];
          c += gy[i] * gy[i];
        }
      }
      const score = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + b * b);
      if (score > 0) cand.push([score, x, y]);
      if (score > best) best = score;
    }
  }
  cand.sort((p, q) => q[0] - p[0]);
  const pts = [];
  for (const [score, x, y] of cand) {
    if (score < quality * best || pts.length >= max) break;
    if (pts.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 >= minDist * minDist)) pts.push([x, y]);
  }
  return pts;
}

// Lucas-Kanade piramida: cari posisi tiap titik di frame berikutnya.
// Mulai dari level terkecil (gerak besar terlihat kecil), lalu diperhalus ke level 0.
// Titik yang gagal (tekstur datar) dikembalikan sebagai null.
export function trackPoints(prevPyr, nextPyr, pts, { win = 15, iters = 10, eps = 0.03 } = {}) {
  const half = win >> 1;
  const grads = prevPyr.map(gradients);
  const top = prevPyr.length - 1;

  return pts.map(([px, py]) => {
    let gxs = 0; // tebakan gerak yang dibawa dari level di atasnya
    let gys = 0;
    for (let l = top; l >= 0; l--) {
      const P = prevPyr[l];
      const N = nextPyr[l];
      const { gx, gy } = grads[l];
      const ux = px / 2 ** l;
      const uy = py / 2 ** l;
      if (!muat(P, ux, uy, half)) {
        if (l === 0) return null; // jendela keluar gambar asli: titik dianggap hilang
        gxs *= 2; // level kecil tidak muat: lewati, bawa tebakan ke level berikutnya
        gys *= 2;
        continue;
      }

      // matriks gradien jendela (sama di setiap iterasi)
      const ix = [];
      const iy = [];
      const iv = [];
      let a = 0;
      let b = 0;
      let c = 0;
      for (let dy = -half; dy <= half; dy++) {
        for (let dx = -half; dx <= half; dx++) {
          const X = ux + dx;
          const Y = uy + dy;
          const gxv = sample(gx, P.w, P.h, X, Y);
          const gyv = sample(gy, P.w, P.h, X, Y);
          ix.push(gxv);
          iy.push(gyv);
          iv.push(sample(P.data, P.w, P.h, X, Y));
          a += gxv * gxv;
          b += gxv * gyv;
          c += gyv * gyv;
        }
      }
      const det = a * c - b * b;
      if (det < 1e-6) return null;

      let vx = 0;
      let vy = 0;
      for (let k = 0; k < iters; k++) {
        let ex = 0;
        let ey = 0;
        let n = 0;
        for (let dy = -half; dy <= half; dy++) {
          for (let dx = -half; dx <= half; dx++, n++) {
            const diff = iv[n] - sample(N.data, N.w, N.h, ux + dx + gxs + vx, uy + dy + gys + vy);
            ex += diff * ix[n];
            ey += diff * iy[n];
          }
        }
        const sx = (c * ex - b * ey) / det;
        const sy = (a * ey - b * ex) / det;
        vx += sx;
        vy += sy;
        if (l === 0 && !muat(N, ux + gxs + vx, uy + gys + vy, half)) return null;
        if (sx * sx + sy * sy < eps * eps) break;
      }
      if (l > 0) {
        gxs = 2 * (gxs + vx);
        gys = 2 * (gys + vy);
      } else {
        gxs += vx;
        gys += vy;
      }
    }
    const nx = px + gxs;
    const ny = py + gys;
    const { w, h } = prevPyr[0];
    return nx >= 0 && ny >= 0 && nx < w && ny < h ? [nx, ny] : null;
  });
}
