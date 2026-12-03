// Paranada sinyal: garis birama tiap 5 detik (bernomor sejak kamera menyala) bergeser ke kiri
// mengikuti waktu. Setiap seri dinormalisasi min-max supaya bentuk gelombangnya bisa dibandingkan.
const BAR_SEC = 5;
let colors = null;

function readColors(el) {
  const s = getComputedStyle(el);
  const v = (name) => s.getPropertyValue(name).trim();
  return { ink: v('--ink'), ink2: v('--ink-2'), rule: v('--rule'), raw: v('--raw'), pencil: v('--pencil') };
}

// tNow: waktu sekarang (detik sejak kamera menyala); t: waktu tiap sampel;
// series: [{ values, color: 'raw' | 'pencil', width, marks? }]; marks: waktu sampel yang diberi titik
export function drawSignal(canvas, tNow, t, series, windowSec) {
  colors ??= readColors(canvas);
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const top = 24;
  const bottom = h - 2;
  const plotW = w - 14; // sisa lebar untuk garis birama penutup di kanan ("kini")
  const xOf = (tt) => plotW - ((tNow - tt) / windowSec) * plotW;

  // garis tipis pemisah jalur: tiap seri punya jalurnya sendiri supaya tidak saling tumpang tindih
  const laneH = (bottom - top) / Math.max(1, series.length);
  ctx.fillStyle = colors.rule;
  for (let i = 1; i < series.length; i++) ctx.fillRect(0, Math.round(top + i * laneH), w, 1);

  // garis paranada atas dan bawah, garis birama pembuka, dan birama penutup tipis-tebal di "kini"
  ctx.fillStyle = colors.ink;
  ctx.fillRect(0, top, w, 2);
  ctx.fillRect(0, bottom - 2, w, 2);
  ctx.fillRect(0, top, 2, bottom - top);
  ctx.fillRect(w - 9, top, 2, bottom - top);
  ctx.fillRect(w - 5, top, 5, bottom - top);

  // garis birama + nomor birama
  ctx.font = '600 13px "Schibsted Grotesk", sans-serif';
  ctx.textBaseline = 'alphabetic';
  const first = Math.max(0, Math.ceil((tNow - windowSec) / BAR_SEC));
  for (let m = first; m * BAR_SEC <= tNow; m++) {
    const x = Math.round(xOf(m * BAR_SEC));
    ctx.fillStyle = colors.ink;
    ctx.fillRect(x, top, 2, bottom - top);
    if (x > plotW - 16) continue; // birama yang baru mulai di "kini" belum diberi nomor
    ctx.fillStyle = colors.ink2;
    ctx.fillText(String(m + 1), x + 5, top - 8);
  }

  if (t.length < 2) return;
  const pad = 10;

  series.forEach(({ values, color, width, marks = [] }, lane) => {
    const laneBottom = top + (lane + 1) * laneH;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const range = hi - lo || 1;
    ctx.strokeStyle = colors[color];
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    const yOf = (v) => laneBottom - pad - ((v - lo) / range) * (laneH - 2 * pad);
    ctx.beginPath();
    values.forEach((v, i) => {
      const x = xOf(t[i]);
      if (i === 0) ctx.moveTo(x, yOf(v));
      else ctx.lineTo(x, yOf(v));
    });
    ctx.stroke();

    ctx.fillStyle = colors.ink;
    for (const mt of marks) {
      ctx.beginPath();
      ctx.arc(xOf(mt), yOf(values[t.indexOf(mt)]), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
