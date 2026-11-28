// Metode A (klasik, tanpa model pose): optical flow Lucas-Kanade di ROI bahu.
// - ROI dipilih manual dengan menyeret kotak di garis bahu pada video.
// - Titik sudut di ROI dilacak frame demi frame; sinyal = median y semua titik.
// - Kalau titik tersisa terlalu sedikit, titik dicari ulang di ROI yang sama dan sinyal disambung tanpa lompatan.
import { toGray, blur5, equalize, pyramid, goodFeatures, trackPoints } from "./lk.js";

const MAX_TITIK = 60; // jumlah titik sudut maksimal di ROI
const MIN_TITIK = 8; // di bawah ini, titik dicari ulang
const MIN_SIZE = 16; // ukuran ROI minimal (piksel)
const MAX_TINGGI = 120; // tinggi ROI maksimal (piksel video); lebih dari ini ikut mengambil wajah/dada
const LEVEL = 2; // jumlah level piramida di atas gambar asli
const PESAN_SERET =
  "Seret kotak di garis bahu pada video, sertakan sedikit latar di atasnya.";
const PESAN_DATAR =
  "Area bahu kurang bertekstur. Seret kotak yang memuat tepi bahu dan sedikit latar.";
const PESAN_BESAR =
  "Kotak terlalu tinggi. Seret kotak yang lebih tipis, hanya di garis bahu, tanpa wajah atau dada.";

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function createClassicMethod() {
  const work = document.createElement("canvas");
  const wctx = work.getContext("2d", { willReadFrequently: true });

  let prevPyr = null; // piramida frame sebelumnya
  let pts = null; // titik yang dilacak, [[x, y], ...]
  let roi = null; // ROI yang diseret pengguna {x, y, w, h}
  let pending = null; // ROI baru, dipakai di frame berikutnya
  let drag = null;
  let offset = 0; // penyambung sinyal saat titik dicari ulang
  let lastY = null;
  let note = PESAN_SERET; // pesan petunjuk untuk pengguna
  const prep = { blur: true, equalize: true }; // preprocessing frame, diatur saklar di layar

  function clampRoi({ x, y, w, h }) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(work.width, Math.round(x + w));
    const y1 = Math.min(work.height, Math.round(y + h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // Cari titik sudut di dalam ROI. Kembalikan true kalau titiknya cukup.
  function seed(img, box) {
    const found = goodFeatures(img, box, { max: MAX_TITIK });
    if (found.length < MIN_TITIK) return false;
    pts = found;
    // sambung sinyal: posisi baru dimulai dari nilai terakhir, bukan melompat
    if (lastY != null) offset = lastY - median(pts.map((p) => p[1]));
    return true;
  }

  function kotakDrag() {
    return clampRoi({
      x: Math.min(drag.x0, drag.x1),
      y: Math.min(drag.y0, drag.y1),
      w: Math.abs(drag.x1 - drag.x0),
      h: Math.abs(drag.y1 - drag.y0),
    });
  }

  return {
    label: "Metode A (klasik)",
    title: "Metode A · Klasik",
    desc: "Titik di dalam kotak bahu yang kamu seret dilacak dengan optical flow Lucas-Kanade.",

    async init() {},

    reset() {
      prevPyr = pts = roi = pending = drag = null;
      offset = 0;
      lastY = null;
      note = PESAN_SERET;
    },

    hint: () => note,

    // Ganti langkah preprocessing. Frame sebelumnya diolah dengan cara lama, jadi
    // titik dicari ulang di kotak yang sama (sinyal tetap disambung, tidak melompat).
    setPrep(name, on) {
      prep[name] = on;
      prevPyr = pts = null;
    },

    // x, y sudah dalam koordinat video (bukan koordinat layar yang dicerminkan).
    onPointer(type, x, y) {
      if (type === "down") drag = { x0: x, y0: y, x1: x, y1: y };
      if (!drag) return;
      drag.x1 = x;
      drag.y1 = y;
      if (type === "up") {
        const box = kotakDrag();
        drag = null;
        if (box.h > MAX_TINGGI) {
          // tolak: kotak lama ikut dibatalkan supaya pesan ini terlihat
          roi = pts = pending = null;
          note = PESAN_BESAR;
        } else if (box.w >= MIN_SIZE && box.h >= MIN_SIZE) {
          pending = box;
        }
      }
    },

    track(video) {
      const W = video.videoWidth;
      const H = video.videoHeight;
      if (work.width !== W || work.height !== H) {
        work.width = W;
        work.height = H;
      }
      wctx.drawImage(video, 0, 0);
      // Preprocessing frame: grayscale → blur 5×5 → equalisasi histogram.
      // Blur lebih dulu supaya noise tidak ikut diperkuat equalisasi.
      let img = toGray(wctx.getImageData(0, 0, W, H).data, W, H);
      if (prep.blur) img = blur5(img);
      if (prep.equalize) img = equalize(img);
      const pyr = pyramid(img, LEVEL);

      // 1. Lacak titik dari frame sebelumnya dengan Lucas-Kanade
      if (pts && prevPyr) {
        pts = trackPoints(prevPyr, pyr, pts).filter(Boolean);
        if (pts.length < MIN_TITIK) pts = null;
      }

      // 2. ROI baru dari seretan pengguna (titiknya diambil dari frame ini)
      if (pending) {
        roi = pending;
        pending = null;
        pts = null;
        if (!seed(img, roi)) roi = null;
        note = roi ? null : PESAN_DATAR;
      } else if (!pts && roi) {
        // 3. Titik habis: cari ulang di ROI yang sama
        note = seed(img, roi) ? null : PESAN_DATAR;
      }

      prevPyr = pyr;

      const preview = drag ? [kotakDrag()] : [];
      if (!pts)
        return {
          y: null,
          points: [],
          dots: [],
          boxes: roi ? [roi, ...preview] : preview,
        };

      const yMedian = median(pts.map((p) => p[1]));
      lastY = yMedian + offset;

      return {
        y: lastY,
        points: [],
        dots: pts.map(([x, y]) => ({ x, y })),
        lines: [{ x: roi.x, w: roi.w, y: yMedian }], // garis bahu yang terlacak
        boxes: [roi, ...preview],
      };
    },
  };
}
