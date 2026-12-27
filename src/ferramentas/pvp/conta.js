// Transforma um Pokémon da conta (ou de um adversário) no lutador que o cálculo usa, com os atributos do PvP.
(function (raiz) {
  // no PvP o jogo troca os multiplicadores de tipo: o forte vale 2,5 e o fraco, um terço (medido em lutas do Treino)
  const NO_PVP = (v) => (v > 1 ? 2.5 : v === 1 ? 1 : v >= 0.5 ? 1 / 3 : v > 0 ? 1 / 6 : 0);
  function fazerEfeito(R) {
    const cache = new Map(), um = (a, d) => (a === d ? R.diag[a] ?? 1 : R.tipos?.[a]?.[d] ?? 1);
    return (a, ds) => { const k = a + ds.join(); let v = cache.get(k); if (v === undefined) { v = NO_PVP(ds.reduce((s, d, i) => (i && d === ds[0] ? s : s * um(a, d)), 1)); cache.set(k, v); } return v; };
  }
  // p: { speciesId, level, quality, potencia, shiny, ivs, refino, tmElemental, tmFisico, zmoveInicial }; nv: nível já convertido, quando vem do relatório da partida
  function lutador(R, nivelPvp, p, casa, nv) {
    const e = R.especies[p.speciesId]; if (!e) return null;
    const n = nv || nivelPvp(Number(p.level) || 1), q = Number(p.quality) || 1, m = R.mult[`${Math.min(5, Math.max(1, p.potencia || 1))}${p.shiny ? 1 : 0}${e.lend}`];
    let [hp, atk, def, spAtk, spDef] = ['hp', 'atk', 'def', 'spAtk', 'spDef'].map((k, i) => Math.round((e.b[i] + (Number(p.refino?.[k]) || 0) + 2 * (p.ivs?.[k] ?? 16)) * (n / 100) * (q ** R.expo[k] * m)));
    if (p.estimado) [atk, def, spAtk, spDef] = [atk, def, spAtk, spDef].map((v) => Math.round(v * AJUSTE));
    const iv = p.ivs?.speed ?? 16, golpes = e.g.filter((g) => g[5] <= n).map(([nome, t, pw, s, cd]) => ({ n: nome, t, pw, cat: s ? 'SPECIAL' : 'PHYSICAL', cd }));
    if (p.tmElemental) golpes.push({ n: 'Z-Move ' + p.tmElemental, t: p.tmElemental, pw: R.z[p.zmoveInicial ? 1 : 0], cat: p.tmFisico ? 'PHYSICAL' : 'SPECIAL', cd: R.zCd, z: true });
    return { nome: e.n, nv: n, hp: Math.round(hp * 12 * R.vida), atk, def, spAtk, spDef, iv, tipos: e.t, alc: e.alc, apoio: !!e.apoio, casa, desconto: 1 - e.rec * iv / 32, passiva: e.pas, golpes };
  }
  // Pokémon de uma partida gravada: a gravação só mostra espécie, nível, vida e o Z-Move que ele usou. A qualidade é a que
  // dá aquela vida, com IVs bons. Medido em 32 partidas: acerta o vencedor em 23, o mesmo que com a ficha completa.
  const IV = 24, AJUSTE = 1.06;
  function estimar(R, x) { // x: { e, nv, hp, sh, z: [tipo, poder] }
    const e = R.especies[x.e]; if (!e || !(x.nv > 0) || !(x.hp > 0)) return null;
    let q = 1, p = 0; do { p++; q = (x.hp / (12 * R.vida) / ((e.b[0] + 2 * IV) * x.nv / 100) / R.mult[`${p}${x.sh ? 1 : 0}${e.lend}`]) ** (1 / R.expo.hp); } while (q > 1.8 && p < 5);
    return { speciesId: x.e, level: x.nv <= 150 ? x.nv : Math.round(150 * (x.nv / 150) ** (1 / 0.45)), quality: q, potencia: p, shiny: !!x.sh, ivs: { hp: IV, atk: IV, def: IV, spAtk: IV, spDef: IV, speed: 27 }, refino: {},
      tmElemental: x.z?.[0] || null, tmFisico: e.b[1] > e.b[3], zmoveInicial: !!x.z && x.z[1] === R.z[1], estimado: true };
  }
  // casas que o jogo dá a quem não escolheu posição
  function casasPadrao(R, especies) {
    const usadas = new Set();
    return especies.map((id) => { const c = R.ordem[R.especies[id]?.alc || 1].find((x) => !usadas.has(x)); usadas.add(c); return c; });
  }
  const api = { fazerEfeito, lutador, estimar, casasPadrao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.PvpConta = api;
})(typeof self !== 'undefined' ? self : globalThis);
