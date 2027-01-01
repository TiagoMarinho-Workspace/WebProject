import React, { createContext, useContext, useState } from 'react';

const GameContext = createContext(null);

// Shared application state across routes
export function GameProvider({ children }) {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [controlMode, setControlMode] = useState('camera'); // 'camera' | 'fallback'
  const [playerName, setPlayerName] = useState('Jogador');
  const [lastScore, setLastScore] = useState(0);
  const [currentWave, setCurrentWave] = useState(1);

  return (
    <GameContext.Provider
      value={{
        soundEnabled,
        setSoundEnabled,
        controlMode,
        setControlMode,
        playerName,
        setPlayerName,
        lastScore,
        setLastScore,
        currentWave,
        setCurrentWave,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGameContext() {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGameContext must be used within a GameProvider');
  }
  return ctx;
}