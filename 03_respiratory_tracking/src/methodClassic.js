// Metode A: tanpa model pose. ROI bahu dipilih manual dengan menyeret kotak.
// BASELINE: template matching vertikal (SAD) di sekitar ROI awal.
// TODO: teknik tracking, cara memilih ROI, dan preprocessing frame adalah
// rancangan pipeline; ganti bagian ini sesuai pilihanmu.

const SEARCH = 15;   // TODO: rentang pencarian naik/turun (piksel)
const MIN_SIZE = 16; // ukuran ROI minimal (piksel)

export function createClassicMethod() {
  const work = document.createElement('canvas');
  const wctx = work.getContext('2d', { willReadFrequently: true });
  let roi = null;     // {x, y, w, h} posisi awal di koordinat video
  let tpl = null;     // isi ROI (grayscale) saat dipilih
  let pending = null; // ROI baru yang menunggu frame berikutnya untuk diambil template-nya
  let drag = null;

  function gray(x, y, w, h) {
    const d = wctx.getImageData(x, y, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) {
      g[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
    }
    return g;
  }

  function kotakDrag() {
    const x = Math.round(Math.max(0, Math.min(drag.x0, drag.x1)));
    const y = Math.round(Math.max(0, Math.min(drag.y0, drag.y1)));
    const w = Math.round(Math.min(work.width, Math.max(drag.x0, drag.x1)) - x);
    const h = Math.round(Math.min(work.height, Math.max(drag.y0, drag.y1)) - y);
    return { x, y, w, h };
  }

  return {
    label: 'Metode A (klasik)',
    title: 'Metode A · Klasik',
    desc: 'Kotak di garis bahu yang kamu seret, dilacak tanpa model pose.',

    async init() {},

    reset() {
      roi = tpl = pending = drag = null;
    },

    hint: () => (roi ? null : 'Seret kotak di garis bahu pada video untuk memilih area yang dilacak.'),

    // x, y sudah dalam koordinat video (bukan koordinat layar yang dicerminkan).
    onPointer(type, x, y) {
      if (type === 'down') drag = { x0: x, y0: y, x1: x, y1: y };
      if (!drag) return;
      drag.x1 = x;
      drag.y1 = y;
      if (type === 'up') {
        const box = kotakDrag();
        drag = null;
        if (box.w >= MIN_SIZE && box.h >= MIN_SIZE) pending = box;
      }
    },

    track(video) {
      if (work.width !== video.videoWidth || work.height !== video.videoHeight) {
        work.width = video.videoWidth;
        work.height = video.videoHeight;
      }
      wctx.drawImage(video, 0, 0);

      if (pending) {
        roi = pending;
        tpl = gray(roi.x, roi.y, roi.w, roi.h);
        pending = null;
      }
      if (!roi) return { y: null, points: [], boxes: drag ? [kotakDrag()] : [] };

      const top = Math.max(0, roi.y - SEARCH);
      const bottom = Math.min(work.height, roi.y + roi.h + SEARCH);
      const area = gray(roi.x, top, roi.w, bottom - top);

      let best = Infinity;
      let bestY = roi.y;
      for (let oy = 0; oy + roi.h <= bottom - top; oy++) {
        let sad = 0;
        for (let r = 0; r < roi.h; r += 2) {
          const a = (oy + r) * roi.w;
          const b = r * roi.w;
          for (let c = 0; c < roi.w; c += 2) sad += Math.abs(area[a + c] - tpl[b + c]);
        }
        if (sad < best) {
          best = sad;
          bestY = top + oy;
        }
      }

      const box = { ...roi, y: bestY };
      const y = bestY + roi.h / 2;
      return {
        y,
        points: [],
        lines: [{ x: roi.x, w: roi.w, y }], // garis bahu yang terlacak
        boxes: drag ? [box, kotakDrag()] : [box],
      };
    },
  };
}
