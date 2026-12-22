import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision';
import { VISION_WASM_URL, HAND_MODEL_URL, FACE_MODEL_URL } from '../constants/visionAndWaves';
import { fetchWaveEnemies } from '../services/pokeApiService';
import GameHud from './GameHud';
import CameraOverlay from './CameraOverlay';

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
    headTurn: 0,

    mapOffsetX: 0,
    mapOffsetY: 0,

    waveQueue: [],
    enemies: [],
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

  const runLoop = () => {
    let lastVideoTime = -1;
    let frameCount = 0;

    const tick = async (now) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const s = stateRef.current;

      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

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

              const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
              const midDist = Math.hypot(lm[12].x - lm[0].x, lm[12].y - lm[0].y);
              const isGrabGesture = pinchDist < 0.08 || midDist < 0.23;

              if (s.handDetected && s.grabbing && isGrabGesture) {
                const dx = (nx - s.prevHandX) * w * 1.35;
                const dy = (ny - s.prevHandY) * h * 1.35;
                s.mapOffsetX = Math.max(-220, Math.min(220, s.mapOffsetX + dx));
                s.mapOffsetY = Math.max(-160, Math.min(160, s.mapOffsetY + dy));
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
              s.headTurn = turn;
            } else {
              s.faceDetected = false;
              s.headTurn = 0;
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

        // Fundo de vídeo espelhado
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(video, -w, 0, w, h);
        ctx.restore();
        ctx.fillStyle = 'rgba(9, 14, 26, 0.82)';
        ctx.fillRect(0, 0, w, h);

        const centerX = w / 2;
        const centerY = h / 2;
        const aimAngle = -Math.PI / 2 + s.headTurn * 1.35;

        if (s.isPlaying && s.coreHp > 0) {
          const spawnInterval = Math.max(550, 1300 - s.wave * 75);
          if (s.waveQueue.length > 0 && now - s.lastSpawn > spawnInterval) {
            s.lastSpawn = now;
            const entry = s.waveQueue.shift();
            const angle = Math.random() * Math.PI * 2;
            const dist = 340;
            s.enemies.push({
              ...entry,
              mx: Math.cos(angle) * dist,
              my: Math.sin(angle) * dist,
            });
          }

          if (now - s.lastShot > 280 && s.enemies.length > 0) {
            s.lastShot = now;
            const dirX = Math.cos(aimAngle);
            const dirY = Math.sin(aimAngle);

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
                  if (e.hp <= 0) {
                    s.enemies.splice(i, 1);
                    s.score += 20;
                    setScore(s.score);
                  }
                }
              }
            }
          }

          for (let i = s.enemies.length - 1; i >= 0; i--) {
            const e = s.enemies[i];
            const toCenterX = -e.mx;
            const toCenterY = -e.my;
            const len = Math.hypot(toCenterX, toCenterY) || 1;

            e.mx += (toCenterX / len) * e.speed;
            e.my += (toCenterY / len) * e.speed;

            if (Math.hypot(e.mx, e.my) < 28) {
              s.enemies.splice(i, 1);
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
            await loadWave(nextWave);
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
          if (e.img && e.img.complete && e.img.naturalWidth > 0) {
            ctx.drawImage(e.img, e.mx - 22, e.my - 22, 44, 44);
          } else {
            ctx.beginPath();
            ctx.arc(e.mx, e.my, e.radius, 0, Math.PI * 2);
            ctx.fillStyle = '#f97316';
            ctx.fill();
          }

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${e.name} (${e.hp})`, e.mx, e.my + 28);
        });

        ctx.restore();

        // Feixe e núcleo central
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

        ctx.beginPath();
        ctx.arc(centerX, centerY, 24, 0, Math.PI * 2);
        ctx.fillStyle = '#0284c7';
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
          onStartWave={startNewGame}
        />
      </div>
    </div>
  );
}