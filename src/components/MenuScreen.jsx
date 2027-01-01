import React from 'react';
import { useNavigate } from 'react-router-dom';

// Main menu screen with navigation to gameplay, instructions, settings, and ranking
export default function MenuScreen() {
  const navigate = useNavigate();

  return (
    <div className="menu-screen">
      <h1>🛡️ Defesa do Mapa — PokéAPI</h1>
      <p>
        <strong>O Mundo (PokéAPI):</strong> Cada onda carrega criaturas reais com estatísticas de{' '}
        <code>speed</code> e <code>hp</code> para definir a velocidade e resistência dos inimigos.
      </p>
      <p>
        <strong>O Corpo (MediaPipe):</strong> Fecha ou pinça a mão para <strong>agarrar e puxar o mapa</strong> e
        levar os inimigos para o raio central. Vira a <strong>cabeça</strong> para a esquerda ou direita para rodar o
        raio.
      </p>
      <div className="menu-actions">
        <button className="btn-primary" onClick={() => navigate('/jogo')}>
          Entrar no Jogo
        </button>
        <button className="btn-secondary" onClick={() => navigate('/como-jogar')}>
          Como Jogar
        </button>
        <button className="btn-secondary" onClick={() => navigate('/definicoes')}>
          Definições
        </button>
        <button className="btn-primary btn-gold" onClick={() => navigate('/ranking')}>
          Ranking
        </button>
      </div>
    </div>
  );
}