import React, { useState } from 'react';
import MenuScreen from './components/MenuScreen';
import GameScreen from './components/GameScreen';
import './App.css';

// Componente raiz: alterna entre o menu inicial e o ecrã do jogo
export default function App() {
  const [route, setRoute] = useState('menu'); // 'menu' | 'game'

  return (
    <div className="app-container">
      {route === 'menu' ? (
        <MenuScreen onStart={() => setRoute('game')} />
      ) : (
        <GameScreen onExit={() => setRoute('menu')} />
      )}
    </div>
  );
}