import React from 'react';

// Barra superior com controlos/estatísticas e indicadores permanentes de deteção
export default function GameHud({ onExit, waveTitle, coreHp, score, hudDetection }) {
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