import React from 'react';

// Ecrã inicial antes de abrir a câmara e entrar no jogo
export default function MenuScreen({ onStart }) {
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
      <button className="btn-primary" onClick={onStart}>
        Entrar no Jogo
      </button>
    </div>
  );
}