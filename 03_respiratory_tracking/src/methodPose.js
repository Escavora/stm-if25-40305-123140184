// Metode B: landmark bahu dari MediaPipe Pose Landmarker.
import { FilesetResolver, PoseLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const BAHU_KIRI = 11;
const BAHU_KANAN = 12;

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
    desc: 'Titik bahu kiri (11) dan kanan (12) dari MediaPipe Pose Landmarker.',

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
      const points = [[pose[BAHU_KIRI], '11'], [pose[BAHU_KANAN], '12']]
        .map(([p, label]) => ({ x: p.x * W, y: p.y * H, label }));

      // TODO: cara menggabungkan titik bahu menjadi satu angka. Baseline: rata-rata y dua bahu.
      return { y: (points[0].y + points[1].y) / 2, points, boxes: [] };
    },
  };
}
