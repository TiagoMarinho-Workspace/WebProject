import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision';
import { VISION_WASM_URL, HAND_MODEL_URL, FACE_MODEL_URL } from '../constants/visionAndWaves';
import { fetchWaveEnemies } from '../services/pokeApiService';
import { unlockSound, playHit, playDefeat, playCoreDamage } from '../services/soundService';
import GameHud from './GameHud';
import CameraOverlay from './CameraOverlay';

// Mola do núcleo: feedback visual quando o jogador puxa o mapa
const CORE_PULL = 10; // força do puxão por píxel de mapa arrastado
const CORE_STIFFNESS = 180; // rapidez com que o núcleo volta ao centro
const CORE_DAMPING = 18; // travagem da oscilação
const CORE_MAX_OFFSET = 18; // desvio máximo em píxeis

// Gesto de agarrar: distâncias em relação ao tamanho da mão, para funcionar perto ou longe da câmara.
// Os limites para largar são maiores do que os de agarrar, para o gesto não piscar.
const GRAB_PINCH = 0.3;
const GRAB_FIST = 1.4;
const RELEASE_PINCH = 0.4;
const RELEASE_FIST = 1.55;

// Mira com a cabeça
const AIM_RANGE = 1.7; // ângulo máximo para cada lado, em radianos (cerca de 97 graus)
const AIM_SMOOTH_SECONDS = 0.1; // suavização: maior = mais estável mas mais lento
const AIM_HOLD_MS = 800; // tempo que a mira se mantém se o rosto se perder

// Inimigos e efeitos de impacto
const SPAWN_DISTANCE = 340; // distância ao núcleo onde os inimigos aparecem
const HIT_FLASH_MS = 120; // duração do clarão ao ser atingido
const BURST_PARTICLES = 14; // pedaços da explosão ao ser derrotado
const BURST_SECONDS = 0.45;
const CORE_HURT_SECONDS = 0.4; // duração do tremor do núcleo ao sofrer dano

// Diz se a mão está a agarrar (pinça ou mão fechada)
function isGrabbing(lm, video, wasGrabbing) {
  const dist = (a, b) =>
    Math.hypot((lm[a].x - lm[b].x) * video.videoWidth, (lm[a].y - lm[b].y) * video.videoHeight);
  const handSize = Math.max(1, dist(0, 9)); // do pulso à base do dedo médio
  const pinch = dist(4, 8) / handSize;
  const fist = dist(12, 0) / handSize;
  return (
    pinch < (wasGrabbing ? RELEASE_PINCH : GRAB_PINCH) || fist < (wasGrabbing ? RELEASE_FIST : GRAB_FIST)
  );
}

// Componente do jogo: gere a câmara, o MediaPipe, o loop do canvas e a limpeza ao sair
export default function GameScreen({ onExit }) {
  // 'requesting' | 'denied' | 'searching' | 'ready'
  const [cameraState, setCameraState] = useState('requesting');
  const [errorMsg, setErrorMsg] = useState('');

  const [waveNumber, setWaveNumber] = useState(1);
  const [waveTitle, setWaveTitle] = useState('A carregar vaga...');
  const [score, setScore] = useState(0);
  const [coreHp, setCoreHp] = useState(100);
  const [isPlaying, setIsPlaying] = useState(false);

  const [hudDetection, setHudDetection] = useState({
    handDetected: false,
    faceDetected: false,
    grabbing: false,
    headTurn: 0,
  });

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameRef = useRef(null);
  const handLandmarkerRef = useRef(null);
  const faceLandmarkerRef = useRef(null);

  const stateRef = useRef({
    handDetected: false,
    handX: 0.5,
    handY: 0.5,
    prevHandX: 0.5,
    prevHandY: 0.5,
    grabbing: false,

    faceDetected: false,
    headTurn: 0, // valor suavizado, usado na mira
    headTarget: 0, // último valor lido da câmara
    lastFaceAt: 0,

    mapOffsetX: 0,
    mapOffsetY: 0,

    // Desvio e velocidade do núcleo (apenas visual, não afeta tiros nem colisões)
    coreOffsetX: 0,
    coreOffsetY: 0,
    coreVelX: 0,
    coreVelY: 0,
    coreHurt: 0, // 1 quando o núcleo sofre dano, desce até 0

    waveQueue: [],
    waveLoad: null, // carregamento da próxima onda, em curso ou terminado
    starting: false,
    enemies: [],
    particles: [],
    lastSpawn: 0,
    lastShot: 0,
    score: 0,
    coreHp: 100,
    isPlaying: false,
    wave: 1,
  });

  const loadWave = async (waveIdx) => {
    setWaveTitle(`A sincronizar vaga ${waveIdx} com a PokéAPI...`);
    const { enemies, title } = await fetchWaveEnemies(waveIdx);
    stateRef.current.waveQueue = enemies;
    setWaveTitle(title);
  };

  useEffect(() => {
    loadWave(1);
  }, []);

  useEffect(() => {
    let active = true;

    async function setupCameraAndVision() {
      try {
        setCameraState('requesting');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: 'user' },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);
        const [hand, face] = await Promise.all([
          HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
          }),
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numFaces: 1,
          }),
        ]);

        if (!active) {
          hand.close();
          face.close();
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        handLandmarkerRef.current = hand;
        faceLandmarkerRef.current = face;
        setCameraState('searching');
        runLoop();
      } catch (err) {
        if (!active) return;
        setCameraState('denied');
        setErrorMsg(
          err?.name === 'NotAllowedError'
            ? 'A permissão da câmara foi negada. Permite o acesso à câmara para jogar.'
            : 'Não foi possível iniciar a câmara ou carregar os modelos MediaPipe.'
        );
      }
    }

    setupCameraAndVision();

    // Desliga a câmara e liberta os modelos ao sair do ecrã do jogo
    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (handLandmarkerRef.current) {
        handLandmarkerRef.current.close();
        handLandmarkerRef.current = null;
      }
      if (faceLandmarkerRef.current) {
        faceLandmarkerRef.current.close();
        faceLandmarkerRef.current = null;
      }
    };
  }, []);

  const startNewGame = async () => {
    stateRef.current.score = 0;
    stateRef.current.coreHp = 100;
    stateRef.current.enemies = [];
    stateRef.current.particles = [];
    stateRef.current.coreHurt = 0;
    stateRef.current.mapOffsetX = 0;
    stateRef.current.mapOffsetY = 0;
    stateRef.current.wave = 1;
    setScore(0);
    setCoreHp(100);
    setWaveNumber(1);
    await loadWave(1);
    stateRef.current.isPlaying = true;
    setIsPlaying(true);
  };

  // Botão da sobreposição: recomeça do zero na onda 1 ou após derrota; caso contrário
  // continua para a onda seguinte, mantendo pontos e núcleo
  const startWave = async () => {
    const s = stateRef.current;
    if (s.starting) return; // ignora cliques repetidos
    s.starting = true;
    unlockSound();

    if (s.coreHp <= 0 || s.wave === 1) {
      await startNewGame();
    } else {
      await s.waveLoad; // espera se a onda ainda estiver a carregar
      s.isPlaying = true;
      setIsPlaying(true);
    }
    s.starting = false;
  };

  const runLoop = () => {
    let lastVideoTime = -1;
    let frameCount = 0;
    let lastFrameTime = performance.now();

    const tick = (now) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const s = stateRef.current;

      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const dt = Math.max(0, Math.min(0.05, (now - lastFrameTime) / 1000)); // segundos desde a última imagem
        lastFrameTime = now;

        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const ts = performance.now();

          // Mão: posição e gesto de pinça/fechar para agarrar e puxar o mapa
          if (handLandmarkerRef.current) {
            const res = handLandmarkerRef.current.detectForVideo(video, ts);
            if (res.landmarks && res.landmarks.length > 0) {
              const lm = res.landmarks[0];
              const nx = 1 - lm[9].x;
              const ny = lm[9].y;

              const isGrabGesture = isGrabbing(lm, video, s.grabbing);

              if (s.handDetected && s.grabbing && isGrabGesture) {
                const dx = (nx - s.prevHandX) * w * 1.35;
                const dy = (ny - s.prevHandY) * h * 1.35;
                const prevOffsetX = s.mapOffsetX;
                const prevOffsetY = s.mapOffsetY;
                s.mapOffsetX = Math.max(-220, Math.min(220, s.mapOffsetX + dx));
                s.mapOffsetY = Math.max(-160, Math.min(160, s.mapOffsetY + dy));

                // Puxa o núcleo só pelo que o mapa realmente andou (nada se já está no limite)
                s.coreVelX += (s.mapOffsetX - prevOffsetX) * CORE_PULL;
                s.coreVelY += (s.mapOffsetY - prevOffsetY) * CORE_PULL;
              }

              s.handDetected = true;
              s.grabbing = isGrabGesture;
              s.handX = nx;
              s.handY = ny;
              s.prevHandX = nx;
              s.prevHandY = ny;
            } else {
              s.handDetected = false;
              s.grabbing = false;
            }
          }

          // Cabeça: virar esquerda/direita para rodar o feixe defensivo
          if (faceLandmarkerRef.current) {
            const fRes = faceLandmarkerRef.current.detectForVideo(video, ts);
            if (fRes.faceLandmarks && fRes.faceLandmarks.length > 0) {
              const face = fRes.faceLandmarks[0];
              const leftEyeX = 1 - face[263].x;
              const rightEyeX = 1 - face[33].x;
              const noseX = 1 - face[1].x;
              const eyeMidX = (leftEyeX + rightEyeX) / 2;
              const eyeSpan = Math.max(0.04, Math.abs(rightEyeX - leftEyeX));

              let turn = ((noseX - eyeMidX) / eyeSpan) * 3.2;
              turn = Math.max(-1, Math.min(1, turn));

              s.faceDetected = true;
              s.headTarget = turn;
              s.lastFaceAt = now;
            } else {
              s.faceDetected = false;
              // Mantém a mira por instantes; só depois volta ao centro
              if (now - s.lastFaceAt > AIM_HOLD_MS) s.headTarget = 0;
            }
          }

          setCameraState((prev) =>
            prev === 'searching' && (s.handDetected || s.faceDetected) ? 'ready' : prev
          );

          frameCount++;
          if (frameCount % 8 === 0) {
            setHudDetection({
              handDetected: s.handDetected,
              faceDetected: s.faceDetected,
              grabbing: s.grabbing,
              headTurn: s.headTurn,
            });
          }
        }

        // Aproxima a mira do valor lido, sem saltos
        s.headTurn += (s.headTarget - s.headTurn) * (1 - Math.exp(-dt / AIM_SMOOTH_SECONDS));

        // Fundo de vídeo espelhado
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(video, -w, 0, w, h);
        ctx.restore();
        ctx.fillStyle = 'rgba(9, 14, 26, 0.82)';
        ctx.fillRect(0, 0, w, h);

        const centerX = w / 2;
        const centerY = h / 2;
        const aimAngle = -Math.PI / 2 + s.headTurn * AIM_RANGE;

        if (s.isPlaying && s.coreHp > 0) {
          const spawnInterval = Math.max(550, 1300 - s.wave * 50);
          if (s.waveQueue.length > 0 && now - s.lastSpawn > spawnInterval) {
            s.lastSpawn = now;
            const entry = s.waveQueue.shift();
            const angle = Math.random() * Math.PI * 2;
            // Aparece sempre à mesma distância do núcleo, mesmo com o mapa arrastado
            s.enemies.push({
              ...entry,
              mx: Math.cos(angle) * SPAWN_DISTANCE - s.mapOffsetX,
              my: Math.sin(angle) * SPAWN_DISTANCE - s.mapOffsetY,
              hitAt: -Infinity,
            });
          }

          if (now - s.lastShot > 280 && s.enemies.length > 0) {
            s.lastShot = now;
            const dirX = Math.cos(aimAngle);
            const dirY = Math.sin(aimAngle);
            let anyHit = false;
            let anyDefeat = false;

            for (let i = s.enemies.length - 1; i >= 0; i--) {
              const e = s.enemies[i];
              const ex = centerX + s.mapOffsetX + e.mx;
              const ey = centerY + s.mapOffsetY + e.my;
              const vx = ex - centerX;
              const vy = ey - centerY;
              const proj = vx * dirX + vy * dirY;
              if (proj > 0 && proj < 260) {
                const perpDist = Math.abs(vx * dirY - vy * dirX);
                if (perpDist < e.radius + 20) {
                  e.hp -= 1;
                  e.hitAt = now;
                  anyHit = true;
                  if (e.hp <= 0) {
                    anyDefeat = true;
                    for (let p = 0; p < BURST_PARTICLES; p++) {
                      const pAngle = Math.random() * Math.PI * 2;
                      const pSpeed = 60 + Math.random() * 140;
                      s.particles.push({
                        x: e.mx,
                        y: e.my,
                        vx: Math.cos(pAngle) * pSpeed,
                        vy: Math.sin(pAngle) * pSpeed,
                        life: 1,
                      });
                    }
                    s.enemies.splice(i, 1);
                    s.score += 20;
                    setScore(s.score);
                  }
                }
              }
            }

            if (anyDefeat) playDefeat();
            else if (anyHit) playHit();
          }

          // Inimigos andam para o núcleo no ecrã, e não para o centro do mapa.
          // speed é em píxeis por 1/60 de segundo, igual em qualquer ecrã.
          for (let i = s.enemies.length - 1; i >= 0; i--) {
            const e = s.enemies[i];
            const toCoreX = -s.mapOffsetX - e.mx;
            const toCoreY = -s.mapOffsetY - e.my;
            const len = Math.hypot(toCoreX, toCoreY) || 1;
            const step = Math.min(len, e.speed * dt * 60);

            e.mx += (toCoreX / len) * step;
            e.my += (toCoreY / len) * step;

            if (len - step < 28) {
              s.enemies.splice(i, 1);
              s.coreHurt = 1;
              playCoreDamage();
              s.coreHp = Math.max(0, s.coreHp - 10);
              setCoreHp(s.coreHp);
              if (s.coreHp <= 0) {
                s.isPlaying = false;
                setIsPlaying(false);
              }
            }
          }

          if (s.waveQueue.length === 0 && s.enemies.length === 0 && s.coreHp > 0) {
            const nextWave = s.wave + 1;
            s.wave = nextWave;
            setWaveNumber(nextWave);
            s.isPlaying = false;
            setIsPlaying(false);
            s.waveLoad = loadWave(nextWave); // carrega sem parar a imagem
          }
        }

        // Mapa arrastável e criaturas
        ctx.save();
        ctx.translate(centerX + s.mapOffsetX, centerY + s.mapOffsetY);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1;
        for (let gx = -320; gx <= 320; gx += 64) {
          ctx.beginPath();
          ctx.moveTo(gx, -240);
          ctx.lineTo(gx, 240);
          ctx.stroke();
        }
        for (let gy = -240; gy <= 240; gy += 64) {
          ctx.beginPath();
          ctx.moveTo(-320, gy);
          ctx.lineTo(320, gy);
          ctx.stroke();
        }

        s.enemies.forEach((e) => {
          const isFlashing = now - e.hitAt < HIT_FLASH_MS;
          const scale = isFlashing ? 1.25 : 1; // cresce um pouco ao ser atingido

          if (e.img && e.img.complete && e.img.naturalWidth > 0) {
            const size = 44 * scale;
            ctx.drawImage(e.img, e.mx - size / 2, e.my - size / 2, size, size);
            if (isFlashing) {
              // Soma a imagem a si própria para a tornar mais clara
              ctx.globalCompositeOperation = 'lighter';
              ctx.drawImage(e.img, e.mx - size / 2, e.my - size / 2, size, size);
              ctx.drawImage(e.img, e.mx - size / 2, e.my - size / 2, size, size);
              ctx.globalCompositeOperation = 'source-over';
            }
          } else {
            ctx.beginPath();
            ctx.arc(e.mx, e.my, e.radius * scale, 0, Math.PI * 2);
            ctx.fillStyle = isFlashing ? '#ffffff' : '#f97316';
            ctx.fill();
          }

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${e.name} (${e.hp})`, e.mx, e.my + 28);
        });

        // Explosões dos inimigos derrotados
        s.particles.forEach((p) => {
          p.life -= dt / BURST_SECONDS;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.life > 0) {
            ctx.globalAlpha = p.life;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1 + 4 * p.life, 0, Math.PI * 2);
            ctx.fillStyle = '#fde047';
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;
        s.particles = s.particles.filter((p) => p.life > 0);

        ctx.restore();

        // Mola que devolve o núcleo ao centro
        s.coreVelX += (-CORE_STIFFNESS * s.coreOffsetX - CORE_DAMPING * s.coreVelX) * dt;
        s.coreVelY += (-CORE_STIFFNESS * s.coreOffsetY - CORE_DAMPING * s.coreVelY) * dt;
        s.coreOffsetX += s.coreVelX * dt;
        s.coreOffsetY += s.coreVelY * dt;
        const coreDist = Math.hypot(s.coreOffsetX, s.coreOffsetY);
        if (coreDist > CORE_MAX_OFFSET) {
          s.coreOffsetX *= CORE_MAX_OFFSET / coreDist;
          s.coreOffsetY *= CORE_MAX_OFFSET / coreDist;
        }

        // Feixe (fixo no centro, onde os tiros são calculados) e núcleo
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(aimAngle);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(250, -28);
        ctx.lineTo(250, 28);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // O núcleo treme e fica vermelho quando sofre dano
        s.coreHurt = Math.max(0, s.coreHurt - dt / CORE_HURT_SECONDS);
        const shakeX = Math.sin(now * 0.07) * 9 * s.coreHurt;
        const shakeY = Math.cos(now * 0.09) * 5 * s.coreHurt;

        ctx.beginPath();
        ctx.arc(centerX + s.coreOffsetX + shakeX, centerY + s.coreOffsetY + shakeY, 24, 0, Math.PI * 2);
        ctx.fillStyle = s.coreHurt > 0 ? '#dc2626' : '#0284c7';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#bae6fd';
        ctx.stroke();

        // Feedback visual permanente da mão no canvas
        if (s.handDetected) {
          const hx = s.handX * w;
          const hy = s.handY * h;
          ctx.beginPath();
          ctx.arc(hx, hy, s.grabbing ? 18 : 26, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = s.grabbing ? '#22c55e' : '#facc15';
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(s.grabbing ? 'A PUXAR MAPA' : 'MÃO ABERTA (FECHA P/ PUXAR)', hx, hy - 32);
        }
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
  };

  return (
    <div className="game-wrapper">
      <GameHud
        onExit={onExit}
        waveTitle={waveTitle}
        coreHp={coreHp}
        score={score}
        hudDetection={hudDetection}
      />

      <div className="canvas-box">
        <video ref={videoRef} playsInline muted style={{ display: 'none' }} />
        <canvas ref={canvasRef} width={780} height={500} className="game-canvas" />

        <CameraOverlay
          cameraState={cameraState}
          errorMsg={errorMsg}
          isPlaying={isPlaying}
          coreHp={coreHp}
          waveNumber={waveNumber}
          onExit={onExit}
          onStartWave={startWave}
        />
      </div>
    </div>
  );
}
