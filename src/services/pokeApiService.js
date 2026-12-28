import { WAVE_POKE_IDS } from '../constants/visionAndWaves';

// Busca os dados da PokéAPI para a vaga indicada e devolve a lista de inimigos
export async function fetchWaveEnemies(waveIdx) {
  const basePool = WAVE_POKE_IDS[(waveIdx - 1) % WAVE_POKE_IDS.length];
  const enemyCount = 5 + (waveIdx - 1) * 2;
  const selectedIds = Array.from({ length: enemyCount }, (_, i) => {
    const id = basePool[i % basePool.length];
    return ((id + (waveIdx - 1) * 7 - 1) % 151) + 1;
  });

  try {
    const results = await Promise.all(
      selectedIds.map(async (id) => {
        const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        // Extrai HP e Speed da resposta da PokéAPI
        const hpStat = data.stats?.find((s) => s.stat?.name === 'hp')?.base_stat ?? 50;
        const speedStat = data.stats?.find((s) => s.stat?.name === 'speed')?.base_stat ?? 50;
        const spriteUrl = data.sprites?.front_default || null;

        let img = null;
        if (spriteUrl) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = spriteUrl;
        }

        return {
          name: data.name,
          hp: Math.max(1, Math.min(5, Math.ceil(hpStat / 35) + Math.floor((waveIdx - 1) / 2))),
          speed: Math.max(0.8, Math.min(3.0,  (speedStat / 55) * (0.9 + waveIdx * 0.1))),
          radius: 20,
          img,
        };
      })
    );

    return {
      enemies: results,
      title: `Onda ${waveIdx} (${results.length} criaturas PokéAPI)`,
    };
  } catch {
    // Fallback local caso a API falhe ou não haja ligação
    const fallback = selectedIds.map((id, i) => ({
      name: `criatura-${id}`,
      hp: 1 + (i % 3),
      speed: 1.1 + waveIdx * 0.15 + (i % 2) * 0.3,
      radius: 20,
      img: null,
    }));

    return {
      enemies: fallback,
      title: `Onda ${waveIdx} (${fallback.length} criaturas - modo local)`,
    };
  }
}
