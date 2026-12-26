// Resumo do dia: níveis/XP de cada conta do PokeIdle, pontos ganhos por canal, boosts e trocas de hunt.
// Fica salvo no config; quando muda o dia, vai para o histórico. A tela é a dia.js.

const XP_WINDOW = 60 * 60e3; // XP/h calculado na última hora
const xpSamples = {};        // id -> [{ t, tx, px }] (só em memória)

function today() { return new Date().toLocaleDateString('sv-SE'); } // AAAA-MM-DD
function stats() {
  if (!cfg.stats || cfg.stats.day !== today()) {
    if (cfg.stats?.day) guardarDia(cfg.stats); // fecha o dia anterior no histórico
    cfg.stats = { day: today(), acc: {}, points: {}, boosts: [], hunts: [] };
  }
  for (const p of Object.values(cfg.stats.points || {})) if (!(p.gained >= 0 && p.gained <= 50_000_000)) p.gained = 0;
  return cfg.stats;
}
let statsDirty = false;
setInterval(() => { if (statsDirty) { statsDirty = false; save(); } }, 60e3);

function statsAccount(id, i) {
  const s = stats();
  const a = (s.acc[id] ||= { tlvl0: i.tlvl, plvl0: i.plvl, pk0: i.pk });
  if (a.tlvl0 == null && i.tlvl != null) a.tlvl0 = i.tlvl;
  if (a.pk0 !== i.pk) { a.pk0 = i.pk; a.plvl0 = i.plvl; } // trocou de pokémon em campo: recomeça a conta do nível
  if (a.plvl0 == null && i.plvl != null) a.plvl0 = i.plvl;
  Object.assign(a, { name: accName(id), tlvl: i.tlvl, plvl: i.plvl, pk: i.pk, hunt: i.hunt, outland: !!i.outland });
  // drops do dia: soma só o que entrou na mochila (vender ou usar não desconta)
  if (i.items) {
    a.got ||= {};
    if (a.itemsLast) for (const [k, n] of Object.entries(i.items)) {
      const d = n - (a.itemsLast[k] ?? n);
      if (d > 0 && d < 500) a.got[k] = (a.got[k] || 0) + d;
    }
    a.itemsLast = i.items;
  }
  statsGanhos(a, i.achados);
  if (i.gold != null) { if (a.gold0 == null) a.gold0 = i.gold; a.gold = i.gold; }
  if (i.orbs != null) { if (a.orbs0 == null) a.orbs0 = i.orbs; a.orbs = i.orbs; }
  if (i.diamonds != null) a.diamonds = i.diamonds;
  statsBolas(id, i);
  if (i.tx != null || i.px != null) {
    const arr = (xpSamples[id] ||= []);
    arr.push({ t: Date.now(), tx: i.tx, px: i.px });
    while (arr.length && Date.now() - arr[0].t > XP_WINDOW) arr.shift();
  }
  statsDirty = true;
}

// gasto de pokebolas (as que a automação usa), pra estimar quanto tempo o estoque dura
const bolaSamples = {}; // id -> [{ t, n }]
function bolasTotalUsadas(i) {
  const usadas = (i.bolas || []).filter(b => b.usa);
  return (usadas.length ? usadas : (i.bolas || [])).reduce((t, b) => t + b.qtd, 0);
}
function statsBolas(id, i) {
  if (!i.bolas) return;
  const arr = (bolaSamples[id] ||= []);
  arr.push({ t: Date.now(), n: bolasTotalUsadas(i) });
  while (arr.length && Date.now() - arr[0].t > 60 * 60e3) arr.shift();
}
function bolasPorHora(id) {
  const arr = bolaSamples[id] || [];
  if (arr.length < 2) return null;
  let gasto = 0; // soma só as quedas (comprar bola no meio não atrapalha a conta)
  for (let k = 1; k < arr.length; k++) if (arr[k].n < arr[k - 1].n) gasto += arr[k - 1].n - arr[k].n;
  const h = (arr[arr.length - 1].t - arr[0].t) / 3600e3;
  return h >= 10 / 60 ? gasto / h : null;
}

function xpPerHour(id, k) {
  const arr = (xpSamples[id] || []).filter(x => x[k] != null);
  if (arr.length < 2) return null;
  const a = arr[0], b = arr[arr.length - 1];
  const h = (b.t - a.t) / 3600e3;
  if (h < 10 / 60 || b[k] < a[k]) return null; // precisa de pelo menos 10 min (e o XP não pode ter zerado)
  return (b[k] - a[k]) / h;
}

const POINTS_MAX = 50_000_000;   // saldo acima disso é leitura errada (outro número da página)
const POINTS_STEP_MAX = 100_000; // ninguém ganha isso entre duas leituras
// resumo de cada dia fechado (90 dias), pros gráficos; os 30 mais novos guardam também o detalhe do Relatório
const DIAS_DETALHE = 30;
const detalheDe = (st) => ({ acc: Object.fromEntries(Object.entries(st.acc || {}).map(([id, { itemsLast, sessao, ...a }]) => [id, a])), boosts: st.boosts || [], hunts: (st.hunts || []).slice(-200), shinies: st.shinies || [], shinyNovos: st.shinyNovos || [] });
function guardarDia(st) {
  const accs = Object.values(st.acc || {});
  const gemas = accs.reduce((t, a) => t + (window.valorGemas ? valorGemas(a.got) : 0), 0);
  const tokens = accs.reduce((t, a) => t + (a.got?.[70000] || 0), 0);
  const shinies = (st.shinyNovos || []).length;
  const pts = { twitch: {}, kick: {} }; // pontos do dia por canal
  for (const x of Object.values(st.points || {})) if (x.gained > 0 && pts[x.plat]) pts[x.plat][x.name] = x.gained;
  cfg.hist = [...(cfg.hist || []).filter(h => h.day !== st.day), { day: st.day, gemas, tokens, shinies, pts, det: detalheDe(st) }].slice(-90);
  for (const h of cfg.hist.slice(0, -DIAS_DETALHE)) delete h.det;
}
// quanto a conta ganhou no dia: soma o que os contadores da sessão do jogo subiram (eles zeram quando a sessão recomeça)
const GANHOS = { xpG: 'xpTreinador', ouroG: 'gold', msG: 'ms' };
function statsGanhos(a, x) {
  if (!x) return;
  const antes = a.sessao; a.sessao = {};
  for (const [k, campo] of Object.entries(GANHOS)) {
    const v = Number(x[campo]); if (!Number.isFinite(v)) continue;
    a.sessao[campo] = v;
    if (antes?.[campo] != null) a[k] = (a[k] || 0) + (v >= antes[campo] ? v - antes[campo] : v);
  }
}
// shiny novo na conta (com espécie, nível e potência), pra lista do dia
const shinyVistos = {}; // id da conta -> Set de ids de pokémon shiny já conhecidos
function statsShinyNovos(id, i) {
  if (!Array.isArray(i.shinyRecentes)) return;
  const conhecidos = shinyVistos[id];
  shinyVistos[id] = new Set(i.shinyRecentes.map(p => p.id));
  if (!conhecidos) return; // primeira leitura: só guarda
  for (const p of i.shinyRecentes) if (!conhecidos.has(p.id)) {
    (stats().shinyNovos ||= []).push({ t: Date.now(), conta: accName(id), nome: p.nome, nivel: p.nivel, pot: p.pot });
    if (window.festaShiny) festaShiny(id, p);
    statsDirty = true;
  }
}

function statsBau(c, n) {
  const p = (stats().points[key(c)] ||= { name: c.name, plat: c.platform, start: null, gained: 0 });
  p.baus = (p.baus || 0) + n; statsDirty = true;
}
function statsPoints(c, balance) {
  if (!(balance >= 0 && balance <= POINTS_MAX)) return;
  const s = stats();
  const p = (s.points[key(c)] ||= { name: c.name, plat: c.platform, start: balance, gained: 0 });
  if (!(p.gained >= 0 && p.gained <= POINTS_MAX)) p.gained = 0; // conserta o que uma leitura errada já tinha somado
  // soma só o que subiu (gasto com boost não conta como perda de "ganho"); salto absurdo é ignorado
  if (p.last != null && balance > p.last && balance - p.last <= POINTS_STEP_MAX) p.gained += balance - p.last;
  p.last = balance;
  statsDirty = true;
}

function statsBoost(label, ch, plat, cost, nomeCompleto) {
  stats().boosts.push({ t: Date.now(), label: nomeCompleto ? label : label + ' 1h', ch, plat, cost });
  statsDirty = true;
}

function statsShiny(acc, hunt, kind, n) {
  (stats().shinies ||= []).push({ t: Date.now(), acc, hunt, kind, n });
  statsDirty = true;
  save(); // shiny é raro: grava na hora
}

function statsHunt(acc, from, to, gain) {
  stats().hunts.push({ t: Date.now(), acc, from, to, gain });
  statsDirty = true;
}
