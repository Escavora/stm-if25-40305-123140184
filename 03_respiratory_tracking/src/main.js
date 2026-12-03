import { createClassicMethod } from "./methodClassic.js";
import { createPoseMethod } from "./methodPose.js";
import {
  PARAMS,
  preprocess,
  estimateRate,
  resetRate,
  analyzeWindow,
  rawComparisonRate,
} from "./pipeline.js";
import { drawSignal } from "./chart.js";

const $ = (id) => document.getElementById(id);
const video = $("video");
const overlay = $("overlay");
const octx = overlay.getContext("2d");
const chart = $("chart");
const stage = $("stage");
const methodButtons = document.querySelectorAll("[data-method]");
const css = getComputedStyle(document.documentElement);
const PENCIL = css.getPropertyValue("--pencil").trim();
const PAPER = css.getPropertyValue("--paper").trim();
const rateFormat = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const methods = { A: createClassicMethod(), B: createPoseMethod() };
let method = null;
let switchId = 0;
let startTime = 0;
let samples = [];
let lastUpdate = 0;
let frameTimes = [];

function setStatus(text, kind = "") {
  $("status").textContent = text;
  $("status").dataset.kind = kind;
}

function setRate(rate) {
  const el = $("rate");
  el.textContent = rate == null ? "—" : rateFormat.format(rate);
  el.toggleAttribute("data-empty", rate == null);
}

// Tiga angka pendukung di bawah status; tanpa argumen berarti dikosongkan.
function setStats({ peaks = null, gap = null, rawRate = null } = {}) {
  const show = (id, v, f = rateFormat) => ($(id).textContent = v == null ? "—" : f.format(v));
  show("stat-peaks", peaks, new Intl.NumberFormat("id-ID"));
  show("stat-gap", gap);
  show("stat-raw", rawRate);
}

async function startCamera() {
  $("start").disabled = true;
  setStatus("Meminta izin kamera...", "wait");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: "user" },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
  } catch (e) {
    $("start").disabled = false;
    setStatus(
      `Kamera tidak bisa dibuka (${e.name}). Izinkan akses kamera di browser, lalu coba lagi.`,
      "error",
    );
    return;
  }
  overlay.width = video.videoWidth;
  overlay.height = video.videoHeight;
  $("stage-empty").hidden = true;
  methodButtons.forEach((b) => (b.disabled = false));
  $("reset").disabled = false;
  startTime = performance.now();
  scheduleNext();
  selectMethod("B");
}

async function selectMethod(key) {
  const id = ++switchId;
  const m = methods[key];
  method = null;
  samples = [];
  resetRate();
  setRate(null);
  setStats();
  stage.dataset.method = key;
  $("guide").dataset.method = key; // panduan menyembunyikan poin khusus Metode A saat B aktif
  $("prep").hidden = key !== "A"; // saklar preprocessing frame hanya untuk Metode A
  methodButtons.forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.method === key)),
  );
  $("plate-title").textContent = m.title;
  $("plate-desc").textContent = m.desc;
  setStatus(`Memuat ${m.label}...`, "wait");
  try {
    await m.init();
  } catch (e) {
    if (id === switchId)
      setStatus(
        `${m.label} gagal dimuat (${e.message}). Muat ulang halaman atau coba metode lain.`,
        "error",
      );
    return;
  }
  if (id !== switchId) return; // pengguna sudah pindah metode lagi saat memuat
  m.reset();
  method = m;
}

// Dipanggil sekali per frame kamera baru (requestAnimationFrame hanya cadangan untuk browser lama).
function scheduleNext() {
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop);
  else requestAnimationFrame(loop);
}

function loop(now) {
  scheduleNext();
  if (!method) return;

  const result = method.track(video, now);
  drawOverlay(result);

  // Waktu nyata tiap frame dicatat; fps tidak dianggap tetap.
  const t = (now - startTime) / 1000;
  if (result.y != null) samples.push({ t, v: -result.y }); // y layar ke bawah, jadi dibalik: bahu naik = sinyal naik
  while (samples.length && t - samples[0].t > PARAMS.windowSec) samples.shift();

  frameTimes.push(t);
  while (t - frameTimes[0] > 1) frameTimes.shift();
  $("fps").textContent = `${frameTimes.length} fps`;
  $("buffer").textContent = samples.length ? Math.round(t - samples[0].t) : 0;

  const ts = samples.map((s) => s.t);
  const raw = samples.map((s) => s.v);
  const processed = ts.length ? preprocess(ts, raw) : [];
  drawSignal(
    chart,
    t,
    ts,
    [
      { values: raw, color: "raw", width: 2 },
      {
        values: processed,
        color: "pencil",
        width: 3.5,
        marks: ts.length ? analyzeWindow(ts, processed).peaks : [],
      },
    ],
    PARAMS.windowSec,
  );

  if (now - lastUpdate >= PARAMS.updateMs) {
    lastUpdate = now;
    updateRate(result, ts, raw, processed);
  }
}

function updateRate(result, ts, raw, processed) {
  const hint = method.hint();
  if (hint || result.y == null) {
    // Angka lama tidak boleh tertinggal di layar saat bahu tidak terlacak.
    setRate(null);
    setStats();
    resetRate();
    return setStatus(
      hint || "Bahu tidak terdeteksi. Mundur sedikit sampai kedua bahu terlihat.",
      "warn",
    );
  }

  const span = ts.length > 1 ? ts[ts.length - 1] - ts[0] : 0;
  if (span < PARAMS.minSec) {
    setRate(null);
    setStats();
    return setStatus(
      `Mengumpulkan data... ${Math.floor(span)} dari ${PARAMS.minSec} detik`,
      "wait",
    );
  }
  const { rate, reason } = estimateRate(ts, processed);
  setRate(rate);
  const { peaks, gap } = analyzeWindow(ts, processed);
  setStats({ peaks: peaks.length, gap, rawRate: rawComparisonRate(ts, raw) });
  if (!reason)
    return setStatus(`Bahu terlacak. Angka diperbarui tiap ${PARAMS.updateMs / 1000} detik.`);
  setStatus(
    rate == null
      ? `Bahu terlacak, tapi laju belum bisa dihitung: ${reason}.`
      : `Menahan angka terakhir: ${reason}.`,
    "warn",
  );
}

// Setiap tanda digambar dua kali: halo kertas di bawah, biru pensil di atas,
// supaya tetap terlihat di baju gelap, proyektor, dan rekaman layar.
function drawOverlay({ points, boxes, lines = [], dots = [] }) {
  octx.clearRect(0, 0, overlay.width, overlay.height);
  octx.lineJoin = "round";
  octx.lineCap = "round";

  // titik-titik kecil yang dilacak optical flow (Metode A)
  for (const d of dots) {
    octx.beginPath();
    octx.arc(d.x, d.y, 3, 0, Math.PI * 2);
    octx.fillStyle = PENCIL;
    octx.fill();
    octx.lineWidth = 1.5;
    octx.strokeStyle = PAPER;
    octx.stroke();
  }

  for (const [color, width] of [
    [PAPER, 8],
    [PENCIL, 4],
  ]) {
    octx.strokeStyle = color;
    octx.lineWidth = width;
    for (const b of boxes) octx.strokeRect(b.x, b.y, b.w, b.h);
  }

  for (const [color, width] of [
    [PAPER, 10],
    [PENCIL, 5],
  ]) {
    octx.strokeStyle = color;
    octx.lineWidth = width;
    for (const l of lines) {
      octx.beginPath();
      octx.moveTo(l.x - 12, l.y);
      octx.lineTo(l.x + l.w + 12, l.y);
      octx.stroke();
    }
  }

  for (const p of points) {
    octx.beginPath();
    octx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    octx.fillStyle = PAPER;
    octx.fill();
    octx.lineWidth = 4;
    octx.strokeStyle = PENCIL;
    octx.stroke();
    if (p.label) drawLabel(p.label, p.x, p.y - 22);
  }
}

// Kanvas dicerminkan lewat CSS, jadi teks dibalik sekali lagi agar terbaca normal.
function drawLabel(text, x, y) {
  octx.save();
  octx.translate(x, y);
  octx.scale(-1, 1);
  octx.font = '700 18px "Archivo", sans-serif';
  const w = octx.measureText(text).width + 14;
  octx.fillStyle = PENCIL;
  octx.fillRect(-w / 2, -14, w, 26);
  octx.fillStyle = PAPER;
  octx.textAlign = "center";
  octx.textBaseline = "middle";
  octx.fillText(text, 0, 0);
  octx.restore();
}

// Ubah posisi pointer di layar ke koordinat video (layar dicerminkan, object-fit: contain).
function toVideoCoords(e) {
  const r = overlay.getBoundingClientRect();
  const scale = Math.min(r.width / overlay.width, r.height / overlay.height);
  const offX = (r.width - overlay.width * scale) / 2;
  const offY = (r.height - overlay.height * scale) / 2;
  const xMirrored = r.width - (e.clientX - r.left);
  return [(xMirrored - offX) / scale, (e.clientY - r.top - offY) / scale];
}

for (const type of ["down", "move", "up"]) {
  overlay.addEventListener("pointer" + type, (e) => {
    if (!method?.onPointer) return;
    if (type === "down") overlay.setPointerCapture(e.pointerId);
    method.onPointer(type, ...toVideoCoords(e));
  });
}

document.querySelectorAll("[data-window]").forEach((el) => (el.textContent = PARAMS.windowSec));
chart.setAttribute("aria-label", `Grafik sinyal napas ${PARAMS.windowSec} detik terakhir`);
methodButtons.forEach((b) => {
  b.disabled = true; // aktif setelah kamera menyala
  b.addEventListener("click", () => selectMethod(b.dataset.method));
});
$("start").addEventListener("click", startCamera);
$("help").addEventListener("click", () => $("guide").showModal());
$("guide").addEventListener("click", (e) => e.target === e.currentTarget && e.currentTarget.close()); // klik di luar kotak
// Ulangi pengukuran: kosongkan data dan mulai lagi dengan metode yang sama, kamera tetap menyala.
$("reset").addEventListener("click", () => selectMethod(stage.dataset.method));
$("prep").addEventListener("change", (e) => methods.A.setPrep(e.target.name, e.target.checked));
drawSignal(chart, PARAMS.windowSec, [], [], PARAMS.windowSec);
