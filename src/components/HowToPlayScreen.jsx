import React from 'react';
import { useNavigate } from 'react-router-dom';

// Instructions screen explaining camera controls, PokéAPI waves, and fallback mode
export default function HowToPlayScreen() {
  const navigate = useNavigate();

  return (
    <div className="menu-screen">
      <h1>📖 Como Jogar</h1>
      <p>
        <strong>Mão (Agarrar e Puxar):</strong> Fecha a mão em punho ou faz pinça na câmara para agarrar o curral e
        aproximar os inimigos do feixe central.
      </p>
      <p>
        <strong>Cabeça (Rodar o Feixe):</strong> Vira a cabeça para a esquerda ou para a direita para orientar o
        feixe defensivo e eliminar os inimigos.
      </p>
      <p>
        <strong>Ondas e PokéAPI:</strong> Cada vaga gera inimigos com base nos dados da PokéAPI (com alternativa
        local caso a API falhe). Protege o núcleo até não sobrar energia.
      </p>
      <div className="menu-actions">
        <button className="btn-primary" onClick={() => navigate('/jogo')}>
          Jogar Agora
        </button>
        <button className="btn-secondary" onClick={() => navigate('/definicoes')}>
          Definições
        </button>
        <button className="btn-primary btn-gold" onClick={() => navigate('/')}>
          Voltar ao Menu
        </button>
      </div>
    </div>
  );
}