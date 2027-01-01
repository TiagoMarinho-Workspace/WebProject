import React, { useEffect, useState } from 'react';
import { saveScore } from '../utils/rankingStorage';

// Overlays for camera states and wave start/game-over screens
export default function CameraOverlay({
  cameraState,
  errorMsg,
  isPlaying,
  coreHp,
  waveNumber,
  score = 0,
  onExit,
  onStartWave,
  onOpenRanking,
}) {
  const [playerName, setPlayerName] = useState('Jogador');
  const [saved, setSaved] = useState(false);

  const isGameOver = cameraState === 'ready' && !isPlaying && coreHp <= 0;

  useEffect(() => {
    if (isGameOver) {
      setSaved(false);
    }
  }, [isGameOver]);

  const handleSaveScore = (e) => {
    e.preventDefault();
    if (saved) return;
    saveScore({ playerName, score });
    setSaved(true);
  };

  if (cameraState !== 'ready') {
    return (
      <div className="overlay">
        {cameraState === 'requesting' && (
          <>
            <h2>A pedir permissão da câmara...</h2>
            <p>Autoriza o acesso à câmara no navegador e aguarda o carregamento do MediaPipe.</p>
          </>
        )}
        {cameraState === 'denied' && (
          <>
            <h2>Permissão negada</h2>
            <p>{errorMsg}</p>
            <button className="btn-primary" onClick={onExit}>
              Voltar
            </button>
          </>
        )}
        {cameraState === 'searching' && (
          <>
            <h2>À procura do jogador...</h2>
            <p>Mostra o rosto e/ou a mão na câmara para preparar o jogo.</p>
          </>
        )}
      </div>
    );
  }

  if (!isPlaying) {
    if (coreHp <= 0) {
      return (
        <div className="overlay">
          <h2>O núcleo ficou sem energia!</h2>
          <p>
            Pontuação final: <strong>{score}</strong>
          </p>

          <form onSubmit={handleSaveScore} className="ranking-form">
            <label htmlFor="player-name">Nome do jogador:</label>
            <input
              id="player-name"
              type="text"
              maxLength={24}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              disabled={saved}
            />
            <button type="submit" className="btn-primary" disabled={saved}>
              {saved ? 'Pontuação guardada' : 'Guardar no Ranking'}
            </button>
          </form>

          <div className="overlay-actions">
            <button className="btn-primary" onClick={onStartWave}>
              Recomeçar
            </button>
            {onOpenRanking && (
              <button className="btn-primary btn-gold" onClick={onOpenRanking}>
                Ver Ranking
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="overlay">
        <h2>{`Onda ${waveNumber} pronta`}</h2>
        <p>
          Fecha ou pinça a mão para <strong>agarrar e puxar o mapa</strong> e vira a cabeça para a esquerda ou
          direita para <strong>rodar o feixe</strong>.
        </p>
        <button className="btn-primary" onClick={onStartWave}>
          {`Iniciar Onda ${waveNumber}`}
        </button>
      </div>
    );
  }

  return null;
}