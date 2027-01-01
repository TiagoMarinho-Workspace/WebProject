import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision';
import { VISION_WASM_URL, HAND_MODEL_URL, FACE_MODEL_URL } from '../constants/visionAndWaves';
import { fetchWaveEnemies } from '../services/pokeApiService';
import { unlockSound, playHit, playDefeat, playCoreDamage, setSoundEnabled } from '../services/soundService';
import { useGameContext } from '../context/GameContext';
import GameHud from './GameHud';
import CameraOverlay from './CameraOverlay';

// Core spring physics when dragging the map
const CORE_PULL_FACTOR = 10;
const SPRING_STIFFNESS = 180;
const SPRING_DAMPING = 18;
const MAX_CORE_OFFSET = 18;

// Hand grab/release thresholds normalized by hand size
const GRAB_PINCH_THRESHOLD = 0.3;
const GRAB_FIST_THRESHOLD = 1.4;
const RELEASE_PINCH_THRESHOLD = 0.4;
const RELEASE_FIST_THRESHOLD = 1.55;

// Head aiming configuration
const AIM_RANGE = 1.7;
const AIM_SMOOTHING = 0.1;
const AIM_HOLD_MS = 800;

// Enemies and visual effects constants
const SPAWN_DISTANCE = 340;
const HIT_FLASH_DURATION_MS = 120;
const EXPLOSION_PARTICLES = 14;
const EXPLOSION_DURATION_SEC = 0.45;
const CORE_DAMAGE_DURATION_SEC = 0.4;

// Corral background dimensions
const CORRAL_HALF_WIDTH = 320;
const CORRAL_HALF_HEIGHT = 240;

// Check whether the hand is closed into a fist or pinching
function isHandGrabbing(lm, video, wasGrabbing) {
  const dist = (a, b) =>
    Math.hypot((lm[a].x - lm[b].x) * video.videoWidth, (lm[a].y - lm[b].y) * video.videoHeight);
  const handSize = Math.max(1, dist(0, 9));
  const pinch = dist(4, 8) / handSize;
  const fist = dist(12, 0) / handSize;
  return (
    pinch < (wasGrabbing ? RELEASE_PINCH_THRESHOLD : GRAB_PINCH_THRESHOLD) ||
    fist < (wasGrabbing ? RELEASE_FIST_THRESHOLD : GRAB_FIST_THRESHOLD)
  );
}

// Draw the corral with translucent grass, grid, and fence
function drawCorral(ctx) {
  const x = -CORRAL_HALF_WIDTH;
  const y = -CORRAL_HALF_HEIGHT;
  const w = CORRAL_HALF_WIDTH * 2;
  const h = CORRAL_HALF_HEIGHT * 2;

  ctx.fillStyle = 'rgba(20, 83, 45, 0.22)';
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(134, 239, 172, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = x; gx <= CORRAL_HALF_WIDTH; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, CORRAL_HALF_HEIGHT);
    ctx.stroke();
  }
  for (let gy = y; gy <= CORRAL_HALF_HEIGHT; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(CORRAL_HALF_WIDTH, gy);
    ctx.stroke();
  }

  // Outer fence
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 6;
  ctx.strokeRect(x, y, w, h);

  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

  // Fence posts
  ctx.fillStyle = '#78350f';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.2;
  const postSize = 10;

  for (let px = x; px <= CORRAL_HALF_WIDTH; px += 64) {
    ctx.fillRect(px - postSize / 2, y - postSize / 2, postSize, postSize);
    ctx.strokeRect(px - postSize / 2, y - postSize / 2, postSize, postSize);

    ctx.fillRect(px - postSize / 2, CORRAL_HALF_HEIGHT - postSize / 2, postSize, postSize);
    ctx.strokeRect(px - postSize / 2, CORRAL_HALF_HEIGHT - postSize / 2, postSize, postSize);
  }

  for (let py = y + 64; py < CORRAL_HALF_HEIGHT; py += 64) {
    ctx.fillRect(x - postSize / 2, py - postSize / 2, postSize, postSize);
    ctx.strokeRect(x - postSize / 2, py - postSize / 2, postSize, postSize);

    ctx.fillRect(CORRAL_HALF_WIDTH - postSize / 2, py - postSize / 2, postSize, postSize);
    ctx.strokeRect(CORRAL_HALF_WIDTH - postSize / 2, py - postSize / 2, postSize, postSize);
  }
}

export default function GameScreen({ onExit, onOpenRanking }) {
  const { soundEnabled } = useGameContext();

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
    headTurn: 0,
    headTarget: 0,
    lastFaceAt: 0,

    mapOffsetX: 0,
    mapOffsetY: 0,

    coreOffsetX: 0,
    coreOffsetY: 0,
    coreVelX: 0,
    coreVelY: 0,
    coreHurt: 0,

    waveQueue: [],
    waveLoad: null,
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

  useEffect(() => {
    setSoundEnabled(soundEnabled);
  }, [soundEnabled]);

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

  const startWave = async () => {
    const s = stateRef.current;
    if (s.starting) return;
    s.starting = true;
    unlockSound();

    if (s.coreHp <= 0 || s.wave === 1) {
      await startNewGame();
    } else {
      await s.waveLoad;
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
        const dt = Math.max(0, Math.min(0.05, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const ts = performance.now();

          if (handLandmarkerRef.current) {
            const res = handLandmarkerRef.current.detectForVideo(video, ts);
            if (res.landmarks && res.landmarks.length > 0) {
              const lm = res.landmarks[0];
              const nx = 1 - lm[9].x;
              const ny = lm[9].y;

              const grabbingGesture = isHandGrabbing(lm, video, s.grabbing);

              if (s.handDetected && s.grabbing && grabbingGesture) {
                const dx = (nx - s.prevHandX) * w * 1.35;
                const dy = (ny - s.prevHandY) * h * 1.35;
                const prevOffsetX = s.mapOffsetX;
                const prevOffsetY = s.mapOffsetY;
                s.mapOffsetX = Math.max(-220, Math.min(220, s.mapOffsetX + dx));
                s.mapOffsetY = Math.max(-160, Math.min(160, s.mapOffsetY + dy));

                s.coreVelX += (s.mapOffsetX - prevOffsetX) * CORE_PULL_FACTOR;
                s.coreVelY += (s.mapOffsetY - prevOffsetY) * CORE_PULL_FACTOR;
              }

              s.handDetected = true;
              s.grabbing = grabbingGesture;
              s.handX = nx;
              s.handY = ny;
              s.prevHandX = nx;
              s.prevHandY = ny;
            } else {
              s.handDetected = false;
              s.grabbing = false;
            }
          }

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

        s.headTurn += (s.headTarget - s.headTurn) * (1 - Math.exp(-dt / AIM_SMOOTHING));

        // Mirrored video background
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
                    for (let p = 0; p < EXPLOSION_PARTICLES; p++) {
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
            s.waveLoad = loadWave(nextWave);
          }
        }

        // Corral and enemies
        ctx.save();
        ctx.translate(centerX + s.mapOffsetX, centerY + s.mapOffsetY);

        drawCorral(ctx);

        s.enemies.forEach((e) => {
          const isFlashing = now - e.hitAt < HIT_FLASH_DURATION_MS;
          const scale = isFlashing ? 1.25 : 1;

          if (e.img && e.img.complete && e.img.naturalWidth > 0) {
            const size = 44 * scale;
            ctx.drawImage(e.img, e.mx - size / 2, e.my - size / 2, size, size);
            if (isFlashing) {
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

        s.particles.forEach((p) => {
          p.life -= dt / EXPLOSION_DURATION_SEC;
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

        // Update core spring physics
        s.coreVelX += (-SPRING_STIFFNESS * s.coreOffsetX - SPRING_DAMPING * s.coreVelX) * dt;
        s.coreVelY += (-SPRING_STIFFNESS * s.coreOffsetY - SPRING_DAMPING * s.coreVelY) * dt;
        s.coreOffsetX += s.coreVelX * dt;
        s.coreOffsetY += s.coreVelY * dt;
        const coreDist = Math.hypot(s.coreOffsetX, s.coreOffsetY);
        if (coreDist > MAX_CORE_OFFSET) {
          s.coreOffsetX *= MAX_CORE_OFFSET / coreDist;
          s.coreOffsetY *= MAX_CORE_OFFSET / coreDist;
        }

        // Defensive beam
        const pulse = 1 + Math.sin(now * 0.012) * 0.08;
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(aimAngle);

        const outerGrad = ctx.createLinearGradient(0, 0, 255, 0);
        outerGrad.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
        outerGrad.addColorStop(1, 'rgba(56, 189, 248, 0.04)');
        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.moveTo(0, -10 * pulse);
        ctx.lineTo(255, -34 * pulse);
        ctx.lineTo(255, 34 * pulse);
        ctx.lineTo(0, 10 * pulse);
        ctx.closePath();
        ctx.fill();

        const innerGrad = ctx.createLinearGradient(0, 0, 250, 0);
        innerGrad.addColorStop(0, 'rgba(224, 242, 254, 0.78)');
        innerGrad.addColorStop(1, 'rgba(125, 211, 252, 0.1)');
        ctx.fillStyle = innerGrad;
        ctx.beginPath();
        ctx.moveTo(0, -4 * pulse);
        ctx.lineTo(250, -13 * pulse);
        ctx.lineTo(250, 13 * pulse);
        ctx.lineTo(0, 4 * pulse);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, 250, -0.14, 0.14);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.restore();

        // Central head tracking the beam
        s.coreHurt = Math.max(0, s.coreHurt - dt / CORE_DAMAGE_DURATION_SEC);
        const shakeX = Math.sin(now * 0.07) * 9 * s.coreHurt;
        const shakeY = Math.cos(now * 0.09) * 5 * s.coreHurt;

        ctx.save();
        ctx.translate(centerX + s.coreOffsetX + shakeX, centerY + s.coreOffsetY + shakeY);
        ctx.rotate(aimAngle);

        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fillStyle = s.coreHurt > 0 ? '#dc2626' : '#0284c7';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = s.coreHurt > 0 ? '#fecaca' : '#bae6fd';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(9, -9, 5, 0, Math.PI * 2);
        ctx.arc(9, 9, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(11, -9, 2.3, 0, Math.PI * 2);
        ctx.arc(11, 9, 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = s.coreHurt > 0 ? '#450a0a' : '#0c4a6e';
        ctx.beginPath();
        if (s.coreHurt > 0) {
          ctx.ellipse(18, 0, 5, 7, 0, 0, Math.PI * 2);
        } else {
          ctx.ellipse(18, 0, 4, 5.5, 0, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.restore();

        // Hand cursor drawn on canvas
        if (s.handDetected) {
          const hx = s.handX * w;
          const hy = s.handY * h;

          ctx.save();
          ctx.translate(hx, hy);

          if (s.grabbing) {
            ctx.beginPath();
            ctx.arc(0, 0, 18, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#22c55e';
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-7, 0);
            ctx.lineTo(7, 0);
            ctx.moveTo(0, -7);
            ctx.lineTo(0, 7);
            ctx.strokeStyle = '#86efac';
            ctx.lineWidth = 2;
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.setLineDash([7, 5]);
            ctx.arc(0, 0, 24, 0, Math.PI * 2);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#facc15';
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.beginPath();
            ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = '#fef08a';
            ctx.fill();
          }

          ctx.fillStyle = s.grabbing ? '#86efac' : '#fef08a';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(s.grabbing ? 'A PUXAR' : 'FECHA P/ PUXAR', 0, s.grabbing ? -25 : -30);

          ctx.restore();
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
          score={score}
          onExit={onExit}
          onStartWave={startWave}
          onOpenRanking={onOpenRanking}
        />
      </div>
    </div>
  );
}