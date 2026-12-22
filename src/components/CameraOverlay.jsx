import React from 'react';

// Sobreposições para os estados da câmara e início/fim de cada onda
export default function CameraOverlay({
  cameraState,
  errorMsg,
  isPlaying,
  coreHp,
  waveNumber,
  onExit,
  onStartWave,
}) {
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
    return (
      <div className="overlay">
        <h2>{coreHp <= 0 ? 'O núcleo ficou sem energia!' : `Onda ${waveNumber} pronta`}</h2>
        <p>
          Fecha ou pinça a mão para <strong>agarrar e puxar o mapa</strong> e vira a cabeça para a esquerda ou
          direita para <strong>rodar o feixe</strong>.
        </p>
        <button className="btn-primary" onClick={onStartWave}>
          {coreHp <= 0 ? 'Recomeçar' : `Iniciar Onda ${waveNumber}`}
        </button>
      </div>
    );
  }

  return null;
}