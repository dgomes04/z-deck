// Regras do Simulador de PvP, lidas dos arquivos públicos do jogo por uma conta aberta, e a leitura do Mercado que o
// Precificador faz quando você clica. Nada aqui muda algo no jogo.
async function pageRegrasPvp() {
  const m = (n) => import('/shared/' + n + '.mjs');
  const [O, AJ, GP, HB, GE, MG, CD, TB, PS, TM, NT, MI, TE] = await Promise.all(['outland', 'ajustes-especie-espelho', 'golpes-planilhas', 'herdar-base-outland', 'golpes-especiais', 'megas',
    'cooldown-golpes', 'pvp-tabuleiro', 'pvp-passivas', 'tm-elemental', 'nota-pokemon', 'mistico', 'tipo-efetividade'].map(m));
  const j = (f) => fetch('/assets/' + f + '.json').then(r => { if (!r.ok) throw new Error(f); return r.json(); });
  const partes = await Promise.all(['creatures', 'creatures-novos', 'creatures-outland-novos', 'creatures-formas'].map(j)), aud = await j('creatures-audit-overrides');
  // a mesma montagem que o jogo faz ao abrir
  const lista = partes.flatMap(p => p.creatures || []).filter(c => !O.isEspelhoFantasmaPokeId(c.pokeId));
  O.aplicarRemapOutlandLista(lista);
  const por = new Map(); for (const c of lista) { if (!por.has(c.pokeId)) por.set(c.pokeId, []); por.get(c.pokeId).push(c); }
  for (const o of aud.overrides || []) {
    const c = por.get(o.pokeId)?.[0]; if (!c) continue;
    for (const k of ['baseHp', 'baseAtk', 'baseDef', 'baseSpAtk', 'baseSpDef', 'baseSpeed']) if (typeof o[k] === 'number') c[k] = o[k];
    if (Array.isArray(o.attacks)) c.attacks = o.attacks.map(a => ({ ...a }));
  }
  const busca = (id) => lista.filter(c => c.pokeId === id);
  AJ.aplicarAjustesTipos(busca); GP.aplicarGolpesDasPlanilhas(busca); HB.herdarBaseOutland(lista);
  for (const c of lista) GE.injetarGolpesEspeciais(c);
  const todas = new Map(lista.map(c => [c.pokeId, c])); for (const e of MG.criarEspeciesMega(lista)) todas.set(e.pokeId, e);
  const especies = {};
  for (const c of todas.values()) {
    if (!c.attacks?.length || !c.type1) continue;
    especies[c.pokeId] = { n: c.name, t: [c.type1, c.type2].filter(Boolean), b: [c.baseHp, c.baseAtk, c.baseDef, c.baseSpAtk, c.baseSpDef], alc: TB.alcanceDaEspecie(c), pas: PS.passivaDaEspecie(c)?.id || null, apoio: PS.recebeDoAliado(c) ? 1 : 0,
      lend: MI.ehLendarioOuMitico(c.pokeId) ? 1 : 0, rec: CD.descontoDoSpeedPct(c.baseSpeed, 32) / 100, g: c.attacks.map(a => [a.name, a.type, a.power, a.category === 'SPECIAL' ? 1 : 0, a.cooldownMs, a.learnLevel || 1]) };
  }
  const mult = {}; for (const p of [1, 2, 3, 4, 5]) for (const s of [0, 1]) for (const l of [0, 1]) mult[`${p}${s}${l}`] = NT.multDeNascenca(p, !!s, !!l);
  const ordem = {}; for (const a of [1, 2, 3, 4]) ordem[a] = TB.casasDaEquipe([null, null, null, null, null], [a, a, a, a, a]);
  if (Object.keys(especies).length < 500) throw new Error('catálogo incompleto');
  return { v: 1, em: Date.now(), especies, mult, ordem, expo: NT.EXPO_QUALIDADE, diag: TE.DIAGONAL_DE_TIPOS, passivas: PS.PASSIVAS, vida: TB.VIDA_TABULEIRO, z: [TM.powerDoZmove({ pvp: true }), TM.powerDoZmove({ pvp: true, inicial: true })], zCd: TM.TM_ELEMENTAL_CD_MS };
}
// pede uma coisa ao jogo pela conexão da conta e espera a resposta certa
function pagePedirPvp({ msg, t, tem, so, deixa, ms }) {
  return new Promise((ok) => {
    const w = window.__plWs;
    if (window.__plLeve?.L.desafio) return ok({ error: 'o jogo pediu uma verificação nesta conta' });
    if (!w || w.readyState !== 1) return ok({ error: 'a conta está desconectada' });
    if (!window.__plEspera) return ok({ error: 'recarregue a conta para usar as ferramentas' });
    const e = { t, tem, so, deixa, ok: (m) => { clearTimeout(q); ok(m); } };
    const q = setTimeout(() => { const i = window.__plEspera.indexOf(e); if (i >= 0) window.__plEspera.splice(i, 1); ok({ error: 'o jogo não respondeu' }); }, ms);
    window.__plEspera.push(e); w.send(JSON.stringify(msg));
  });
}
const PVP_PEDIDOS = {}; // o que pode ser perguntado: só as duas leituras do Mercado, em precos.js
window.pedirPvp = async function (id, qual, arg) {
  const wv = pokeViews[id]; if (!wv) return { error: 'a conta não está aberta' };
  if (!Object.hasOwn(PVP_PEDIDOS, qual)) return { error: 'pedido desconhecido' };
  const p = PVP_PEDIDOS[qual](arg);
  let r; try { r = await runIn(wv, pagePedirPvp, p, p.ms + 3e3); } catch { return { error: 'não deu para falar com a conta' }; }
  return r;
};
window.regrasPvp = async function () {
  for (const a of cfg.settings.pokeAccounts) {
    const wv = pokeViews[a.id]; if (!wv) continue;
    try { const r = await runIn(wv, pageRegrasPvp, null, 40e3); r.tipos = await runIn(wv, () => window.__plTipos || null).catch(() => null); return r; } catch (e) { console.warn('[pvp] regras', a.name, e?.message || e); }
  }
  return null;
};
