import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameContext } from '../context/GameContext';

// Settings screen for sound toggle, control mode, and default player name
export default function SettingsScreen() {
  const navigate = useNavigate();
  const {
    soundEnabled,
    setSoundEnabled,
    controlMode,
    setControlMode,
    playerName,
    setPlayerName,
  } = useGameContext();

  return (
    <div className="menu-screen">
      <h1>⚙️ Definições</h1>

      <div className="settings-group">
        <label htmlFor="settings-player-name">Nome predefinido do jogador:</label>
        <input
          id="settings-player-name"
          type="text"
          maxLength={24}
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
        />
      </div>

      <div className="settings-group">
        <label htmlFor="settings-control-mode">Modo de controlo:</label>
        <select
          id="settings-control-mode"
          value={controlMode}
          onChange={(e) => setControlMode(e.target.value)}
        >
          <option value="camera">Câmara (MediaPipe — Mão e Cabeça)</option>
          <option value="fallback">Modo alternativo (Teclado / Rato)</option>
        </select>
      </div>

      <div className="settings-group">
        <label className="settings-checkbox">
          <input
            type="checkbox"
            checked={soundEnabled}
            onChange={(e) => setSoundEnabled(e.target.checked)}
          />
          <span>Ativar som e efeitos sonoros</span>
        </label>
      </div>

      <div className="menu-actions">
        <button className="btn-primary" onClick={() => navigate('/jogo')}>
          Ir para o Jogo
        </button>
        <button className="btn-primary btn-gold" onClick={() => navigate('/')}>
          Voltar ao Menu
        </button>
      </div>
    </div>
  );
}