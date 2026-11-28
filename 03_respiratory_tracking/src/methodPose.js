// Metode B: landmark bahu dari MediaPipe Pose Landmarker.
import { FilesetResolver, PoseLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const HIDUNG = 0;
const BAHU_KIRI = 11;
const BAHU_KANAN = 12;
const MIN_LEBAR_BAHU = 20; // piksel; lebih sempit dari ini dianggap deteksi gagal

async function buat(fileset, delegate) {
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
}

export function createPoseMethod() {
  let landmarker = null;

  return {
    label: 'Metode B (pose)',
    title: 'Metode B · Pose',
    desc: 'Tinggi bahu (titik 11 dan 12) relatif terhadap hidung (titik 0), dibagi lebar bahu.',

    async init() {
      if (landmarker) return;
      const fileset = await FilesetResolver.forVisionTasks(WASM);
      try {
        landmarker = await buat(fileset, 'GPU');
      } catch {
        landmarker = await buat(fileset, 'CPU'); // sebagian laptop tidak mendukung GPU delegate
      }
    },

    reset() {},

    hint: () => null,

    // tMs harus selalu naik (syarat mode VIDEO).
    track(video, tMs) {
      const pose = landmarker.detectForVideo(video, tMs).landmarks[0];
      if (!pose) return { y: null, points: [], boxes: [] };

      const W = video.videoWidth;
      const H = video.videoHeight;
      const [kiri, kanan, hidung] = [[pose[BAHU_KIRI], '11'], [pose[BAHU_KANAN], '12'], [pose[HIDUNG], '0']]
        .map(([p, label]) => ({ x: p.x * W, y: p.y * H, label }));
      const points = [kiri, kanan, hidung];

      // Sinyal = (rata-rata y bahu − y hidung) ÷ lebar bahu.
      // - dikurangi hidung: kepala yang ikut naik-turun bersama badan dibatalkan
      // - dibagi lebar bahu: hasil tidak bergantung jarak duduk ke kamera
      const lebar = Math.abs(kiri.x - kanan.x);
      if (lebar < MIN_LEBAR_BAHU) return { y: null, points, boxes: [] };
      const y = ((kiri.y + kanan.y) / 2 - hidung.y) / lebar;
      return { y, points, boxes: [] };
    },
  };
}
