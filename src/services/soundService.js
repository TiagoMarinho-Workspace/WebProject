// Efeitos sonoros gerados pelo navegador (sem ficheiros de áudio)
const DEFAULT_SOUND_VOLUME = 0.12;
let soundVolume = DEFAULT_SOUND_VOLUME; // 0 desliga o som

let audioCtx = null;

export function setSoundEnabled(enabled) {
  soundVolume = enabled ? DEFAULT_SOUND_VOLUME : 0;
}

// Os navegadores só permitem som depois de um clique, por isso é chamado no botão da onda
export function unlockSound() {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    audioCtx.resume();
  } catch {
    audioCtx = null; // sem suporte de áudio: o jogo continua em silêncio
  }
}

// Toca uma nota curta que desliza de uma frequência para outra
function playTone(fromHz, toHz, seconds, type, loudness) {
  if (!audioCtx || soundVolume <= 0) return;
  const start = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, start);
  osc.frequency.exponentialRampToValueAtTime(toHz, start + seconds);
  gain.gain.setValueAtTime(soundVolume * loudness, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);

  osc.connect(gain).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(start + seconds);
}

export const playHit = () => playTone(520, 380, 0.06, 'triangle', 0.5);
export const playDefeat = () => playTone(420, 980, 0.16, 'triangle', 1);
export const playCoreDamage = () => playTone(170, 55, 0.32, 'sawtooth', 1);