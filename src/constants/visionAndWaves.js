// URLs do WASM e dos modelos pré-treinados do MediaPipe Tasks Vision
// A versão do WASM tem de ser igual à de @mediapipe/tasks-vision instalada (ver package-lock.json)
export const VISION_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';

export const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Conjuntos de IDs de Pokémon usados para gerar cada vaga
export const WAVE_POKE_IDS = [
  [19, 16, 41, 10, 13, 21, 23, 27],
  [25, 37, 52, 54, 58, 60, 66, 74],
  [92, 95, 109, 118, 120, 129, 81, 84],
];