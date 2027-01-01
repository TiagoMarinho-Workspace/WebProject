import React, { useEffect, useState } from 'react';
import { getRanking } from '../utils/rankingStorage';

// Ranking screen displaying sorted scores stored in localStorage
export default function RankingScreen({ onBack }) {
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    setEntries(getRanking());
  }, []);

  return (
    <div className="ranking-screen">
      <h1>Ranking — Dragging for Survival</h1>

      {entries.length === 0 ? (
        <p>Ainda não existem pontuações registadas. Termina uma partida para aparecer aqui.</p>
      ) : (
        <table className="ranking-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Jogador</th>
              <th>Pontuação</th>
              <th>Data</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((item, idx) => (
              <tr key={item.id}>
                <td>{idx + 1}</td>
                <td>{item.playerName}</td>
                <td>{item.score}</td>
                <td>{item.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <button className="btn-primary" onClick={onBack}>
        Voltar ao Menu
      </button>
    </div>
  );
}