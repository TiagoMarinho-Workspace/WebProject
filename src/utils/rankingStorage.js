const RANKING_STORAGE_KEY = 'dragging_for_survival_ranking';

export function getRanking() {
  try {
    const raw = localStorage.getItem(RANKING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...parsed].sort((a, b) => b.score - a.score);
  } catch {
    return [];
  }
}

export function saveScore({ playerName, score }) {
  const cleanName = (playerName || '').trim() || 'Jogador';
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playerName: cleanName,
    score: Number(score) || 0,
    date: new Date().toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };

  const current = getRanking();
  const updated = [...current, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}