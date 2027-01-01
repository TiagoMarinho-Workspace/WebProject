import React from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { GameProvider } from './context/GameContext';
import RouteTransition from './components/RouteTransition';
import MenuScreen from './components/MenuScreen';
import HowToPlayScreen from './components/HowToPlayScreen';
import SettingsScreen from './components/SettingsScreen';
import GameScreen from './components/GameScreen';
import RankingScreen from './components/RankingScreen';

function AppRoutes() {
  const navigate = useNavigate();

  return (
    <div className="app-container">
      <RouteTransition />
      <Routes>
        <Route path="/" element={<MenuScreen />} />
        <Route path="/como-jogar" element={<HowToPlayScreen />} />
        <Route path="/definicoes" element={<SettingsScreen />} />
        <Route
          path="/jogo"
          element={
            <GameScreen
              onExit={() => navigate('/')}
              onOpenRanking={() => navigate('/ranking')}
            />
          }
        />
        <Route path="/ranking" element={<RankingScreen onBack={() => navigate('/')} />} />
        <Route path="*" element={<MenuScreen />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </GameProvider>
  );
}