// Atributos de um Pokémon num nível, pela conta pública do jogo (shared/ginasios.mjs, statsNoNivel):
// (base + refino + 2 × IV) × nível ÷ 100 × qualidade^expoente × potência × shiny × lendário. O refino não vale para a velocidade.
(function (raiz) {
  const NOMES = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'], POTENCIA = [1, 1.05, 1.1, 1.25, 2], SHINY = 3, LENDARIO = 4, NIVEL_MAX = 200000;
  const entre = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, inteiroEntre = (v, a, b) => Number.isInteger(v) && entre(v, a, b);
  // p: { level, potencia, quality, shiny, ivs, refino }; e: espécie do catálogo ({ b: [seis bases], lend }). Fora do que o jogo usa: null
  function atributos(p, e) {
    if (!p || e?.b?.length !== 6 || !e.b.every(Number.isFinite)) return null;
    if (!inteiroEntre(p.level, 1, NIVEL_MAX) || !inteiroEntre(p.potencia, 1, 5) || !entre(p.quality, 0.8, 1.8) || !NOMES.every((n) => inteiroEntre(p.ivs?.[n], 1, 32))) return null;
    const fixo = POTENCIA[p.potencia - 1] * (p.shiny ? SHINY : 1) * (e.lend ? LENDARIO : 1);
    return Object.fromEntries(NOMES.map((n, i) => {
      const refino = n === 'speed' ? 0 : Math.max(0, Math.min(9999, Math.floor(Number(p.refino?.[n]) || 0)));
      return [n, Math.round((e.b[i] + refino + 2 * p.ivs[n]) * (p.level / 100) * (p.quality ** (n === 'hp' || n === 'speed' ? 0.95 : 0.8) * fixo))];
    }));
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = atributos; else raiz.atributosDe = atributos;
})(typeof self !== 'undefined' ? self : globalThis);
