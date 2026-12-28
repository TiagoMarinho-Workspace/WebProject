import React from 'react';

const MAX_HP = 100;
const HIT_DAMAGE = 10;
// Barra superior com controlos/estatísticas e indicadores permanentes de deteção
export default function GameHud({ onExit, waveTitle, coreHp, score, hudDetection }) {

  const maxHits = MAX_HP / HIT_DAMAGE;
  const hitsLeft = Math.ceil(coreHp / HIT_DAMAGE);

  return (
    <>
      <header className="game-header">
        <button className="btn-secondary" onClick={onExit}>
          ← Sair e Desligar Câmara
        </button>

        <div className="world-info">
          <strong>{waveTitle}</strong>
        </div>

        <div className="stats">
          <span>
            Núcleo: <strong>{coreHp}%</strong>
          </span>
          <span>
            Pontos: <strong>{score}</strong>
          </span>
        </div>
      </header>

      <div className={`health-bar ${hitsLeft <= 3 ? 'low' : ''}`}>
        {Array.from({ length: maxHits }, (_, i) => (<div key={i} className={`health-block ${i < hitsLeft ? 'full' : ''}`} />))}
      </div>

      <div className="detection-bar">
        <div className={`det-pill ${hudDetection.handDetected ? 'ok' : 'warn'}`}>
          {hudDetection.handDetected
            ? `✋ Mão detetada (${hudDetection.grabbing ? 'A puxar mapa' : 'Livre'})`
            : '⚠️ Mão não detetada'}
        </div>
        <div className={`det-pill ${hudDetection.faceDetected ? 'ok' : 'warn'}`}>
          {hudDetection.faceDetected
            ? `🙂 Cabeça detetada (Virar: ${(hudDetection.headTurn * 100).toFixed(0)}%)`
            : '⚠️ Cabeça não detetada'}
        </div>
      </div>
    </>
  );
}
