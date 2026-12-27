// Tela do Simulador de PvP
const $ = (i) => document.getElementById(i), API = window.ZDeckPvp, N = 1000, ULT = 20;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => Math.round(v).toLocaleString('pt-BR'), pc = (v) => Math.round(v * 100) + '%', espera = (ms) => new Promise((r) => setTimeout(r, ms));
const relogio = (ms) => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
const porExtenso = (ms) => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m ? `${m} min${s % 60 ? ' ' + (s % 60) : ''}` : `${s} s`; };
const ha = (em) => { const m = Math.max(0, Math.round((Date.now() - new Date(em)) / 60e3)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} d`; };
const nome = (pk) => R.especies[pk.speciesId]?.n || pk.nome || '#' + pk.speciesId;
const im = (pk) => { const s = window.PI_SPRITES?.[pk.speciesId], a = s && ((pk.shiny && s[1]) || s[0]); return a ? `<img src="../sprites/${esc(a)}.webp" alt="${esc(nome(pk))}" title="${esc(nome(pk))}">` : `<b class="sm">${esc(nome(pk).slice(0, 4))}</b>`; };
const PASSIVA = { rocky_helmet: 'Rocky Helmet', rain_dance: 'Rain Dance', swarm: 'Swarm', intimidate: 'Intimidate', iron_defense: 'Iron Defense', burn: 'Burn', poison: 'Poison', freeze: 'Freeze', paralyze: 'Paralyze', leech_seed: 'Leech Seed', dig: 'Dig', confusion: 'Confusion', fear: 'Fear', rock_smash: 'Rock Smash', whirlwind: 'Whirlwind', assurance: 'Assurance', charm: 'Charm', recover: 'Recover' };
const guarda = { ler: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, por: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* cheio */ } } };

let R = null, contas = [], conta = null, lado = 'a', vista = 'sim';
// partidas gravadas pelo app: a posição real de cada time
let VISTO = { vistas: [], por: new Map(), todas: [] };
async function lerVistas() {
  const l = (await API.partidas?.()) || [], v = { vistas: [], por: new Map(), todas: l };
  for (const p of l) { if (!v.por.has(p.nick)) v.por.set(p.nick, []); v.por.get(p.nick).push(p); }
  // uma por adversário, para quem aparece muito não pesar demais
  for (const ps of v.por.values()) { const p = ps.at(-1); if (p.ele.length !== 5) continue; const u = p.ele.map((x) => ({ hp: x.hp, alc: R.especies[x.e]?.alc || 1 })); v.vistas.push(PvpGeral.papeis(u).map((i) => p.ele[i].casa)); }
  VISTO = v;
}
// casas de um lado gravado, na ordem do time dado (ou null, se o time não é o mesmo)
function casasDe(lado, pks) { if (lado.length !== pks.length) return null; const livre = [...lado], r = []; for (const p of pks) { const i = livre.findIndex((x) => x.e === p.speciesId); if (i < 0) return null; r.push(livre.splice(i, 1)[0].casa); } return r; }
// as formações do adversário: as que ele já usou contra você ou, se ainda não há, oito prováveis
function formacoes(nick, pks) {
  const dele = []; for (const p of [...(VISTO.por.get(nick) || [])].reverse()) { const c = casasDe(p.ele, pks); if (c && !dele.some((x) => x.join() === c.join())) dele.push(c); if (dele.length === 4) break; }
  return { vars: PvpGeral.provaveis(luta(pks.map((pk) => ({ pk, casa: 0 }))), nick, { vistas: VISTO.vistas, dele }), real: dele.length > 0 };
}
const comVars = (nick, pks, casas) => { const f = casas ? { vars: PvpGeral.VARS.map(() => casas), real: true } : formacoes(nick, pks); return { l: pks.map((pk, i) => ({ pk, casa: f.vars[0][i] })), vars: f.vars, real: f.real }; };
const lutasDe = (eu, l, vars) => vars.map((v) => [eu, luta(l.map((x, i) => ({ ...x, casa: v[i] })))]);
async function chancesDe(pares, n) { // cada par: [meu time, adversário com as formações dele]
  const c = await chances(pares.flatMap(([eu, o]) => lutasDe(eu, o.l, o.vars)), Math.ceil(n / 8)); let i = 0;
  return pares.map(([, o]) => { let s = 0; for (const _ of o.vars) s += c[i++]; return s / o.vars.length; });
}
const DE = {}; // por conta: { base: [{pk, casa}], de: de onde veio o time, advs: adversários salvos }
let A = [], E = [], adv = null, sel = null, ultimo = null; // meu time, o do adversário e a casa escolhida: ['a'|'b', índice]
const limpo = (p) => ({ id: p.id, speciesId: p.speciesId, level: p.level, quality: p.quality, potencia: p.potencia, shiny: !!p.shiny, ivs: p.ivs, refino: p.refino, tmElemental: p.tmElemental || null, tmFisico: p.tmFisico === true, zmoveInicial: p.zmoveInicial === true });
const luta = (l) => l.map((x) => PvpConta.lutador(R, PvpMotor.nivelPvp, x.pk, x.casa, x.nv));
const padrao = (pks) => { const c = PvpConta.casasPadrao(R, pks.map((p) => p.speciesId)); return pks.map((pk, i) => ({ pk, casa: c[i] })); };

// ---------- cálculo fora da tela ----------
const NW = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
let time = [], pid = 0; const pend = new Map();
function ligarCalculo() {
  time.forEach((w) => w.terminate());
  time = Array.from({ length: NW }, () => { const w = new Worker('trabalho.js'); w.postMessage({ regras: R }); w.onmessage = (e) => { pend.get(e.data.id)?.(e.data.r); pend.delete(e.data.id); }; return w; });
}
const mandar = (w, lutas, n, curto) => new Promise((ok) => { const id = ++pid; pend.set(id, ok); time[w].postMessage({ id, lutas, n, curto }); });
async function chances(lutas, n) { // divide entre os processos
  const partes = Array.from({ length: NW }, () => []); lutas.forEach((l, i) => partes[i % NW].push(l));
  const r = await Promise.all(partes.map((p, w) => (p.length ? mandar(w, p, n, true) : []))), out = [];
  lutas.forEach((_, i) => out.push(r[i % NW][Math.floor(i / NW)].chance)); return out;
}

// ---------- times ----------
// Nada aqui é pedido ao jogo: o seu time vem da última ranqueada gravada ou do que você guardou, e os adversários, das
// partidas gravadas enquanto o app estava aberto e das fichas que já estavam salvas neste PC.
const valido = (l) => l?.length > 0 && l.every((p) => p && R.especies[p.speciesId]);
const partidasDe = (c) => VISTO.todas.filter((p) => p.conta === c.id).sort((a, b) => b.em - a.em);
const mesmos = (pks, lado) => pks.length === lado.length && casasDe(lado, pks) !== null;
// os Pokémon da conta que lutaram: pelo número dele ou pela espécie com a vida mais próxima. perto: só serve se ainda for quase igual
function meusDe(c, lado, perto) {
  const usados = new Set(); return lado.map((x) => {
    const o = !perto && x.id != null && c.pokemons.find((p) => String(p.id) === String(x.id)); if (o && R.especies[o.speciesId]) { usados.add(o.id); return limpo(o); } // o mesmo, mesmo que tenha evoluído
    const l = c.pokemons.filter((p) => p.speciesId === x.e && !usados.has(p.id) && R.especies[x.e]).map((p) => [Math.abs(Math.log(PvpConta.lutador(R, PvpMotor.nivelPvp, p, 0, x.nv).hp / x.hp)) || 0, p]).sort((a, b) => a[0] - b[0]);
    const a = l.find((y) => x.id != null && String(y[1].id) === String(x.id)) || l[0]; if (!a || (perto && a[0] > .08)) return null;
    usados.add(a[1].id); return limpo(a[1]);
  });
}
function timeDele(p) { const g = guarda.ler('pvp.f.' + p.id)?.time; return valido(g) && mesmos(g, p.ele) ? g : p.ele.map((x) => PvpConta.estimar(R, x)); }
function advsDe(c) { // um por jogador, do mais recente para o mais antigo
  const m = new Map(), antes = (guarda.ler('pvp.adv.' + c.id) || []).filter((x) => valido(x.time)), sabe = new Map(antes.map((x) => [x.nick, x.time]));
  for (const p of partidasDe(c)) { if (m.has(p.nick)) continue; const s = sabe.get(p.nick), t = s && mesmos(s, p.ele) ? s : timeDele(p); if (valido(t)) m.set(p.nick, { nick: p.nick, pontos: p.pontos, em: p.em, time: t }); }
  for (const x of antes) if (!m.has(x.nick)) m.set(x.nick, x);
  return [...m.values()].sort((a, b) => new Date(b.em) - new Date(a.em));
}
const kMeu = (c) => 'pvp.meu.' + c.id;
function abrirDados(c) {
  const g = guarda.ler(kMeu(c)), u = partidasDe(c)[0]; let base = null, de = '';
  if (u && !(g?.em > u.em)) { const l = meusDe(c, u.eu).map((pk, i) => ({ pk, casa: u.eu[i].casa })).filter((x) => x.pk); if (l.length * 2 >= u.eu.length) { base = l; de = 'partida'; } } // quem saiu da conta fica de fora
  if (!base && g?.l) { base = g.l.map(([id, casa]) => { const p = c.pokemons.find((x) => String(x.id) === String(id)); return p && R.especies[p.speciesId] ? { pk: limpo(p), casa } : null; }).filter(Boolean); de = 'guardado'; if (!base.length) base = null; }
  if (!base) { base = padrao(c.pokemons.filter((p) => R.especies[p.speciesId]).map((p) => [forca(p), p]).sort((a, b) => b[0] - a[0]).slice(0, 5).map((x) => limpo(x[1]))); de = 'fortes'; }
  return DE[c.id] = { base, de, advs: advsDe(c) };
}

// ---------- tabuleiro ----------
const { LG, casaDe, ondeFica } = PvpGeral, retrato = (l) => l.map((x) => x.pk.id + ':' + x.casa).sort().join();
const xy = (g, casa) => { const [x, y] = PvpMotor.CASAS[casa]; return g === 'b' ? [29 - x, 25 - y] : [x, y]; };
function pintarTab() {
  let h = ''; const T = { a: A, b: E }, s = sel && T[sel[0]][sel[1]], alc = s && R.especies[s.pk.speciesId].alc, de = s && xy(sel[0], s.casa);
  for (let r = 0; r < 10; r++) {
    if (r === 5) h += '<div class="meio"><i></i></div>';
    const g = r > 4 ? 'a' : 'b', l = r > 4 ? r - 5 : 4 - r;
    for (let k = 0; k < 8; k++) {
      const c = g === 'b' ? 7 - k : k, [a, b] = LG[l]; if (c < a || c > b) { h += '<span></span>'; continue; }
      const casa = casaDe(l, c), i = T[g].findIndex((p) => p.casa === casa), p = T[g][i], o = xy(g, casa);
      const al = s && sel[0] !== g && Math.max(Math.abs(o[0] - de[0]), Math.abs(o[1] - de[1])) <= alc;
      h += `<button class="casa ${g === 'a' ? 'm' : 'e'}${p ? ' tem' : ''}${sel && sel[0] === g && sel[1] === i && p ? ' sel' : ''}${al ? ' alc' : ''}" data-g="${g}" data-casa="${casa}" aria-label="${p ? esc(nome(p.pk)) + (g === 'a' ? ', seu' : ', do adversário') : 'Casa vazia'}">${p ? im(p.pk) + `<small>${R.especies[p.pk.speciesId].alc}</small>` : ''}</button>`;
    }
  }
  $('tab').innerHTML = h; $('outro').hidden = !(sel && sel[0] === 'a');
  const d = DE[conta.id], mudou = retrato(A) !== retrato(d.base); $('voltar').hidden = !mudou; $('guardar').hidden = !mudou && d.de !== 'fortes';
  $('dica').textContent = s ? `${nome(s.pk)} alcança as casas marcadas. Clique na casa nova dele.` : d.de === 'fortes' ? 'Comecei pelos mais fortes da conta. Clique em um Pokémon para trocar ou mudar de casa e guarde o seu time.' : 'O número é o alcance. Clique em um Pokémon e depois na casa nova.';
}
$('tab').onclick = (e) => {
  const b = e.target.closest('[data-casa]'); if (!b) return;
  const g = b.dataset.g, casa = +b.dataset.casa, T = g === 'a' ? A : E, i = T.findIndex((p) => p.casa === casa);
  if (!sel || sel[0] !== g) { if (i >= 0) sel = [g, i]; else return; }
  else if (i === sel[1]) sel = null;
  else { const s = T[sel[1]]; if (i >= 0) T[i].casa = s.casa; s.casa = casa; if (g === 'b') adv.mexido = true; sel = null; simular(); subAdv(); }
  pintarTab(); $('tab').querySelector(`[data-g="${g}"][data-casa="${casa}"]`)?.focus();
};

// ---------- resultado ----------
let vez = 0;
async function simular() {
  const v = ++vez; if (!A.length || !E.length) return;
  $('pct').style.opacity = '.45';
  // posição desconhecida e ninguém mexeu no tabuleiro dele: vale a média das prováveis
  const vars = adv.vars && !adv.mexido ? adv.vars : [E.map((x) => x.casa)], r = juntar(await mandar(0, lutasDe(luta(A), E, vars), Math.round(N / vars.length))); if (v !== vez) return;
  ultimo = r; $('pct').style.opacity = ''; $('pct').textContent = pc(r.chance); $('barra').style.width = r.chance * 100 + '%';
  $('tempo').textContent = `A luta dura ${porExtenso(r.tempo)}, em média`; const mg = Math.max(1, Math.round(196 * Math.sqrt(r.chance * (1 - r.chance) / N))); $('margem').textContent = `Margem de ${mg} ponto${mg > 1 ? 's' : ''}`;
  porque(r); pintarPks();
}
function juntar(l) {
  const m = (f) => l.reduce((s, x) => s + f(x), 0) / l.length, lado = (k) => l[0][k].map((_, i) => { const c = l.reduce((s, x) => s + x[k][i].caiu, 0); return { dano: m((x) => x[k][i].dano), caiu: c / l.length, quando: c ? l.reduce((s, x) => s + (x[k][i].quando || 0) * x[k][i].caiu, 0) / c : null }; });
  return { chance: m((x) => x.chance), tempo: m((x) => x.tempo), a: lado('a'), b: lado('b') };
}
function porque(r) {
  const tot = (k) => r[k].reduce((s, x) => s + x.dano, 0) || 1, maior = (k) => r[k].map((x, i) => [x.dano / tot(k), i]).sort((a, b) => b[0] - a[0])[0];
  const cai = r.a.map((x, i) => [x.caiu > .5 ? x.quando : Infinity, i]).sort((a, b) => a[0] - b[0])[0], [ma, ia] = maior('a'), [mb, ib] = maior('b');
  if (r.chance >= .5) { $('pqT').textContent = `O seu ${nome(A[ia].pk)} carrega a luta`; $('pqD').textContent = `Ele faz ${pc(ma)} do dano do seu time e termina de pé em ${pc(1 - r.a[ia].caiu)} das lutas.`; }
  else { $('pqT').textContent = `O ${nome(E[ib].pk)} deles é o maior problema`; $('pqD').textContent = `Ele faz ${pc(mb)} do dano deles e termina de pé em ${pc(1 - r.b[ib].caiu)} das lutas.`; }
  if (cai && cai[0] < 20e3) $('pqD').textContent += ` O seu ${nome(A[cai[1]].pk)} costuma cair primeiro, em ${relogio(cai[0])}.`;
}
function pintarPks() {
  const T = lado === 'a' ? A : E, r = ultimo?.[lado]; if (!r || r.length !== T.length) return;
  const tot = r.reduce((s, x) => s + x.dano, 0) || 1, mx = Math.max(...r.map((x) => x.dano)) || 1;
  $('pks').innerHTML = T.map((x, i) => [x, r[i]]).sort((a, b) => b[1].dano - a[1].dano).map(([x, s]) => `<div class="pk">${im(x.pk)}<span><b>${esc(nome(x.pk))}</b><br><span class="mu sm">nível ${num(x.pk.level)}${R.especies[x.pk.speciesId].pas ? ', ' + PASSIVA[R.especies[x.pk.speciesId].pas] : ''}</span></span><div class="tr"><i style="width:${s.dano / mx * 100}%"></i></div><span><b>${pc(s.dano / tot)}</b> do dano<br><span class="sm ${s.caiu > .5 ? 'mu' : 'ok'}">${s.caiu > .5 ? 'cai em ' + relogio(s.quando) : 'fica de pé'}</span></span></div>`).join('');
}
function porAdv(a, l) { adv = a; E = l.map((x) => ({ ...x })); sel = null; $('nomeAdv').textContent = a.nick; subAdv(); pintarTab(); simular(); }
function subAdv() { const a = adv; $('subAdv').textContent = [a.pontos != null ? num(a.pontos) + ' PR' : '', a.exato ? '' : a.mexido ? 'posição mudada por você' : a.real ? (new Set(a.vars.map(String)).size > 1 ? 'nas posições que já usou contra você' : 'na posição que usou contra você') : 'média de 8 posições prováveis, dá para mudar', a.est ? 'força estimada pela partida gravada' : ''].filter(Boolean).join(', '); }

// ---------- escolher adversário ----------
let fonte = 'ult', foco = null, vezJ = 0;
function janela(t, comFontes) { foco = document.activeElement; $('cxT').textContent = t; $('fonte').hidden = !comFontes; $('busca').hidden = true; $('adv').innerHTML = ''; $('fundo').hidden = false; $('fechar').focus(); }
const fechar = () => { if ($('fundo').hidden) return; vezJ++; $('fundo').hidden = true; foco?.focus?.(); };
$('fechar').onclick = fechar; $('fundo').onclick = (e) => { if (e.target === $('fundo')) fechar(); };
addEventListener('keydown', (e) => {
  if ($('fundo').hidden) { if (e.key === 'Escape' && sel) { sel = null; pintarTab(); } return; }
  if (e.key === 'Escape') return fechar();
  if (e.key !== 'Tab') return;
  const f = [...$('fundo').querySelectorAll('button,input,select')].filter((x) => x.offsetParent && !x.disabled), i = f.indexOf(document.activeElement);
  if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
});
$('trocar').onclick = () => { janela('Contra quem?', true); mostrarFonte(fonte); };
$('fonte').onclick = (e) => { const b = e.target.closest('button'); if (b) mostrarFonte(b.dataset.f); };
const linhaAdv = (k, n, sub, pks, c) => `<button data-k="${k}"><span><b>${esc(n)}</b><br><span class="mu sm">${esc(sub)}</span></span><span class="tm">${pks.map(im).join('')}</span><span>${c == null ? '' : `<b>${pc(c)}</b><br><span class="mu sm">de chance</span>`}</span></button>`;
const vazio = (t) => { $('adv').innerHTML = `<p class="mu vazio">${esc(t)}</p>`; };
let opcoes = [];
async function mostrarFonte(f) {
  fonte = f; const v = ++vezJ, eu = luta(A); [...$('fonte').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.f === f)); $('busca').hidden = true; opcoes = [];
  if (f === 'ult') {
    const l = DE[conta.id].advs.slice(0, ULT); if (!l.length) return vazio('Nenhuma ranqueada gravada nesta conta. Elas entram aqui sozinhas quando você joga com o Z Deck aberto. Enquanto isso, use Montar.');
    vazio('Calculando…'); opcoes = l.map((x) => { const o = comVars(x.nick, x.time); return { a: { nick: x.nick, pontos: x.pontos, vars: o.vars, real: o.real, est: x.time.some((p) => p.estimado) }, l: o.l, em: x.em }; });
    const c = await chancesDe(opcoes.map((o) => [eu, o]).map(([m, o]) => [m, { l: o.l, vars: o.a.vars }]), 200); if (v === vezJ) $('adv').innerHTML = opcoes.map((o, i) => linhaAdv(i, o.a.nick, `${num(o.a.pontos || 0)} PR, ${ha(o.em)}`, o.l.map((x) => x.pk), c[i])).join('');
  } else if (f === 'minhas') {
    vazio('Calculando…'); opcoes = contas.filter((c) => c.id !== conta.id).map((c) => ({ a: { nick: c.nome, exato: true }, l: (DE[c.id] || abrirDados(c)).base, de: DE[c.id].de })).filter((o) => o.l.length);
    if (!opcoes.length) return vazio('Nenhuma outra conta aberta.');
    const c = await chances(opcoes.map((o) => [eu, luta(o.l)]), 200); if (v === vezJ) $('adv').innerHTML = opcoes.map((o, i) => linhaAdv(i, o.a.nick, o.de === 'fortes' ? 'os mais fortes da conta' : o.de === 'partida' ? 'time da última ranqueada' : 'time guardado', o.l.map((x) => x.pk), c[i])).join('');
  } else montar();
}
$('busca').oninput = () => pintarTroca();
$('adv').onclick = async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k != null) { const o = opcoes[+b.dataset.k]; fechar(); return porAdv(o.a, o.l); }
  if (b.dataset.pk) { const p = conta.pokemons.find((x) => String(x.id) === b.dataset.pk); if (p && alvoTroca != null) A[alvoTroca].pk = limpo(p); sel = null; fechar(); pintarTab(); return simular(); }
  if (b.id === 'monOk') lerMontagem();
};
// Montar: começa do time que está na tela. Dá para digitar ou colar fichas copiadas do jogo, uma por linha
let mont = [], proxima = 0;
const ivMedio = (p) => Math.round(Object.values(p?.ivs || {}).reduce((a, b) => a + b, 0) / 6) || 16;
function lerColada() {
  const t = $('col').value.trim(); if (!t) return; let n = 0, erro = '';
  for (const s of t.split(/(?=^[-*]\s*(?:Esp[eé]cie|Species)\s*:)/mi).filter((x) => x.trim())) {
    const f = window.lerFicha(s), r = window.Precos.daFicha(f, s); if (r.erro) { erro ||= r.erro; continue; }
    const id = Number(Object.keys(R.especies).find((x) => R.especies[x].n.toLowerCase() === String(r.p.especieNome || '').toLowerCase())) || r.p.speciesId; if (!R.especies[id]) { erro ||= `Não conheço a espécie "${r.p.especieNome || '#' + id}".`; continue; }
    const i = proxima, p = mont[i] = { speciesId: id, level: r.p.level, quality: r.p.quality || 1, potencia: r.p.potencia, shiny: r.p.shiny, ivs: r.p.ivs || { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }, refino: r.p.refino, tmElemental: r.p.tmElemental, tmFisico: f.fisico, zmoveInicial: f.inicial };
    const l = $('adv').querySelector(`.mont[data-i="${i}"]`), c = (k) => l.querySelector(`[data-c=${k}]`); l.firstElementChild.innerHTML = im(p); c('n').value = nome(p); c('level').value = p.level; c('quality').value = String(p.quality).replace('.', ','); c('potencia').value = p.potencia; c('iv').value = ivMedio(p); c('shiny').checked = p.shiny;
    proxima = (proxima + 1) % 5; n++; $('colE').textContent = `${nome(p)} entrou na linha ${i + 1}.`;
  }
  if (n > 1) $('colE').textContent = `${n} Pokémon entraram.`; if (erro) $('colE').textContent = (n ? $('colE').textContent + ' ' : '') + erro; if (n) $('col').value = '';
}
$('adv').addEventListener('input', (e) => { if (e.target.id === 'col') lerColada(); });
function montar() {
  mont = E.map((x) => x.pk); proxima = 0;
  if (!$('nomes').children.length) $('nomes').innerHTML = Object.values(R.especies).map((e) => `<option value="${esc(e.n)}">`).join('');
  $('adv').innerHTML = `<div class="colar"><label for="col"><b>Colar ficha</b> <span class="mu">do Copiar p/ ChatGPT do jogo, uma por vez</span></label><textarea id="col" rows="2" spellcheck="false" autocomplete="off"></textarea><span class="mu sm" id="colE" role="status"></span></div><div class="mont cab"><span></span><span>Pokémon</span><span>Nível</span><span>Qualidade</span><span>Potência</span><span>IV médio</span><span>Shiny</span></div>` + [0, 1, 2, 3, 4].map((i) => {
    const p = mont[i], iv = ivMedio(p);
    return `<div class="mont" data-i="${i}"><span>${p ? im(p) : ''}</span><input data-c="n" list="nomes" value="${p ? esc(nome(p)) : ''}" aria-label="Pokémon ${i + 1}"><input data-c="level" inputmode="numeric" value="${p?.level || 1000}" aria-label="Nível"><input data-c="quality" inputmode="decimal" value="${String(+(p?.quality || 1).toFixed(3)).replace('.', ',')}" aria-label="Qualidade"><select data-c="potencia" aria-label="Potência">${[1, 2, 3, 4, 5].map((x) => `<option${x === (p?.potencia || 1) ? ' selected' : ''}>${x}</option>`).join('')}</select><input data-c="iv" inputmode="numeric" value="${iv}" aria-label="IV médio"><label><input type="checkbox" data-c="shiny"${p?.shiny ? ' checked' : ''} aria-label="Shiny"></label></div>`;
  }).join('') + '<div class="pe"><span class="mu sm" id="monErro" role="status"></span><button class="bt a" id="monOk">Usar este time</button></div>';
}
function lerMontagem() {
  const pks = [];
  for (const l of $('adv').querySelectorAll('.mont[data-i]')) {
    const c = (k) => l.querySelector(`[data-c=${k}]`), n = c('n').value.trim(); if (!n) continue;
    const id = Number(Object.keys(R.especies).find((x) => R.especies[x].n.toLowerCase() === n.toLowerCase())), lv = Number(c('level').value.replace(/\D/g, '')), q = Number(c('quality').value.replace(',', '.')), iv = Math.min(32, Math.max(1, Math.round(Number(c('iv').value)) || 16)), antes = mont[+l.dataset.i];
    if (!id) return void ($('monErro').textContent = `Não achei "${n}".`);
    if (!(lv > 0) || !(q > 0 && q < 10)) return void ($('monErro').textContent = `Confira o nível e a qualidade de ${n}.`);
    const igual = antes?.speciesId === id, ivA = igual && ivMedio(antes) === iv, qA = igual && Math.abs(antes.quality - q) < .001;
    pks.push({ ...(igual ? antes : {}), speciesId: id, level: lv, quality: qA ? antes.quality : q, potencia: Number(c('potencia').value), shiny: c('shiny').checked, ivs: ivA ? antes.ivs : { hp: iv, atk: iv, def: iv, spAtk: iv, spDef: iv, speed: iv } });
  }
  if (!pks.length) return void ($('monErro').textContent = 'Escolha pelo menos um Pokémon.');
  const o = comVars('Time montado', pks); fechar(); porAdv({ nick: 'Time montado', vars: o.vars }, o.l);
}
// trocar um Pokémon do meu time por outro da conta
let alvoTroca = null;
$('outro').onclick = () => { alvoTroca = sel[1]; janela(`Quem entra no lugar do ${nome(A[alvoTroca].pk)}?`, false); $('busca').hidden = false; $('busca').value = ''; $('busca').placeholder = 'Procurar pelo nome'; pintarTroca(); };
const reservas = () => conta.pokemons.filter((p) => R.especies[p.speciesId] && !A.some((x) => x.pk.id === p.id)).map((p) => [p, forca(p)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
const forca = (p) => { const l = PvpConta.lutador(R, PvpMotor.nivelPvp, p, 0); return l.hp * Math.max(l.atk, l.spAtk) * (l.def + l.spDef) * l.nv; };
function pintarTroca() { const q = $('busca').value.trim().toLowerCase(), l = reservas().filter((p) => !q || nome(p).toLowerCase().includes(q)).slice(0, 60); $('adv').innerHTML = l.length ? `<div class="grade">${l.map((p) => `<button data-pk="${esc(p.id)}">${im(p)}<b>${esc(nome(p))}</b><span class="mu">nível ${num(p.level)}</span></button>`).join('')}</div>` : '<p class="mu vazio">Nenhum Pokémon com esse nome nesta conta.</p>'; }

// ---------- melhorar: posição geral e trocas ----------
let tarefa = null, ger = null, ideias = []; // tarefa: a busca em andamento; ger: o que está na tela
const MAX = 60;
function registrar(times, advs) { time.forEach((w) => w.postMessage({ grupo: { times, advs } })); }
async function rodarGrupo(fs, quais, vars, n) { // divide pelas formações ou, quando são poucas, pelos adversários
  const manda = (w, x) => new Promise((ok) => { const id = ++pid; pend.set(id, ok); time[w].postMessage({ id, n, vars, ...x }); });
  const porF = fs.length >= NW * 2, l = porF ? fs : quais, partes = Array.from({ length: NW }, () => []); l.forEach((_, i) => partes[i % NW].push(l[i]));
  const r = await Promise.all(partes.map((p, w) => (p.length ? manda(w, porF ? { fs: p, advs: quais } : { fs, advs: p }) : [])));
  return porF ? fs.map((_, i) => r[i % NW][Math.floor(i / NW)]) : fs.map((_, f) => quais.map((_, i) => r[i % NW][f][Math.floor(i / NW)]));
}
// adversários salvos: quem a conta já enfrentou e, se couber, os vizinhos de ranking que versões anteriores guardaram
function adversarios(c, d) {
  const todos = new Map(d.advs.slice(0, MAX).map((x) => [x.nick, x])); for (const x of guarda.ler('pvp.viz.' + c.id)?.times || []) if (todos.size < MAX && !todos.has(x.nick) && valido(x.time)) todos.set(x.nick, x);
  return [...todos.values()].map((x) => { const f = comVars(x.nick, x.time); return { nick: x.nick, pontos: x.pontos, real: f.real, l: luta(f.l), casas: f.vars }; });
}
const chaveTime = (b) => b.map((x) => x.pk.id).sort().join(), comCasas = (b, cs) => b.map((x, i) => ({ ...x, casa: cs[i] })), pts = (v) => { const n = Math.round(v * 100); return `${n} ${Math.abs(n) === 1 ? 'ponto' : 'pontos'}`; };
async function melhorar(forcar = false) {
  const c = conta; if (tarefa?.id === c.id && !forcar) return;
  const eu = tarefa = { id: c.id }, para = () => tarefa !== eu, kG = 'pvp.ger3.' + c.id;
  const diz = (t, f) => { if (para()) return; $('gerTxt').textContent = t; $('gerBar').hidden = f == null; if (f != null) { $('gerBar').firstElementChild.style.width = f * 100 + '%'; $('gerBar').setAttribute('aria-valuenow', Math.round(f * 100)); } };
  $('gerEsp').hidden = false; $('ger').hidden = true; $('trocas').hidden = true; $('gerDe').hidden = true; diz('Lendo as partidas gravadas…');
  try {
    await lerVistas(); if (para()) return; const d = abrirDados(c), advs = adversarios(c, d);
    const base = d.base, atual = base.map((x) => x.casa);
    if (advs.length < 3) { diz(`${advs.length ? `Só ${advs.length} ${advs.length > 1 ? 'adversários salvos' : 'adversário salvo'}` : 'Nenhum adversário salvo'} nesta conta, e a comparação precisa de pelo menos 3. Eles entram sozinhos quando você joga ranqueadas com o Z Deck aberto.`); $('gerDe').hidden = false; tarefa = null; return; }
    registrar([luta(base)], advs.map(({ l, casas }) => ({ l, casas })));
    const rodar = (fs, q, v, n) => rodarGrupo(fs.map((casas) => ({ casas })), q, v, n), nicks = advs.map((a) => a.nick + (a.real ? '*' : '')), g = guarda.ler(kG), serve = g && g.time === chaveTime(base) && base.every((x) => g.casas[x.pk.id] != null);
    const guardada = serve ? base.map((x) => g.casas[x.pk.id]) : null, novos = serve ? nicks.filter((n) => !g.nicks.includes(n)).length : 0; let r;
    if (!serve || forcar || novos >= 5) {
      const rapida = serve && !forcar;
      r = await PvpGeral.procurar({ atual, guardada, nicks, rodar, rapida, parar: para, avisa: (f) => diz(rapida ? `Conferindo a sua posição com ${novos} adversários novos…` : 'Procurando a posição que rende melhor contra todos. Leva menos de um minuto, e dá para usar as outras abas.', f) }); if (!r || para()) return;
      r.novos = rapida ? novos : 0; r.trocou = r.trocou && !!guardada;
      guarda.por(kG, { time: chaveTime(base), casas: Object.fromEntries(base.map((x, i) => [x.pk.id, r.casas[i]])), nicks, ganhoProva: r.ganhoProva, prova: r.prova, novos: r.novos, trocou: r.trocou });
    } else { // nada de novo: só refaz as contas da mesma recomendação
      const [a, b] = await rodar([atual, guardada], nicks.map((_, i) => i), PvpGeral.VARS, 20); if (para()) return; const md = (l) => l.reduce((s, x) => s + x, 0) / l.length;
      r = md(b) >= md(a) ? { casas: guardada, por: b, chance: md(b) } : { casas: atual, por: a, chance: md(a) }; r.antes = md(a); r.ganhoProva = g.ganhoProva; r.prova = g.prova; r.novos = g.novos; r.trocou = g.trocou;
    }
    ger = { base, advs, r, id: c.id }; pintarGeral(); await trocas(para); if (!para()) tarefa = null;
  } catch (e) { console.error(e); if (!para()) { diz('Não deu para terminar a busca agora.'); $('gerDe').hidden = false; tarefa = null; } }
}
function pintarGeral() {
  const { base, advs, r } = ger, atual = base.map((x) => x.casa), muda = base.map((_, i) => i).filter((i) => r.casas[i] !== atual[i]), nova = muda.length > 0;
  $('gerEsp').hidden = true; $('ger').hidden = false; let h = '';
  for (let l = 0; l < 5; l++) for (let k = 0; k < 8; k++) {
    if (k < LG[l][0] || k > LG[l][1]) { h += '<span></span>'; continue; }
    const casa = casaDe(l, k), p = base[r.casas.indexOf(casa)], o = !p && nova ? base[atual.indexOf(casa)] : null;
    h += `<div class="casa m${p ? ' tem' : o ? ' era' : ''}">${p ? im(p.pk) + `<small>${R.especies[p.pk.speciesId].alc}</small>` : o ? im(o.pk) : ''}</div>`;
  }
  $('gerTab').innerHTML = h; $('gerLeg').hidden = !nova; $('gerPct').textContent = pc(r.chance); $('gerN').textContent = `contra ${advs.length} adversários salvos`; { const n = advs.filter((a) => a.real).length; if (n) $('gerN').textContent += `, ${n} na posição real`; }
  $('gerDif').innerHTML = nova ? `<b class="ok">${pts(r.chance - r.antes)} a mais</b> <span class="mu">que a sua posição de hoje, que vence ${pc(r.antes)}.</span>` : '<span class="mu">É a posição que o seu time já usa.</span>';
  const [t, s] = !nova ? (r.novos ? ['Continua sendo a melhor', `Testada de novo com ${r.novos} adversários novos. Nenhuma outra ganhou com folga, então não precisa mexer.`] : ['Pode deixar como está', 'A busca testou milhares de posições, e nenhuma ganhou desta com folga.'])
    : r.trocou ? ['Surgiu uma posição melhor', `Ela ganhou com folga da que era recomendada antes${r.novos ? `, já com ${r.novos} adversários novos` : ''}.`]
    : !r.prova ? ['Ainda com poucos adversários', 'Jogue mais algumas partidas para esta posição ser posta à prova.']
    : r.ganhoProva >= .005 ? ['O ganho se repetiu na prova', `Contra ${r.prova} times que ficaram fora da busca, foram ${pts(r.ganhoProva)} a mais.`] : ['Ganho pequeno', 'Contra os times que ficaram fora da busca, ela rende quase o mesmo que a de hoje.'];
  $('gerProva').innerHTML = `<b>${esc(t)}</b><span class="mu">${esc(s)}</span>`;
  $('gerMov').hidden = !nova; $('gerMovL').innerHTML = muda.map((i) => `<li>${im(base[i].pk)}<b>${esc(nome(base[i].pk))}</b><span class="mu">${esc(movimento(atual[i], r.casas[i]))}</span></li>`).join(''); $('gerVer').hidden = !nova;
  const piores = r.por.map((x, i) => [x, advs[i]]).filter((x) => x[0] < .5).sort((a, b) => a[0] - b[0]).slice(0, 3);
  $('gerPior').hidden = !piores.length; $('gerPiorL').innerHTML = piores.map(([x, a]) => `<div><span><b>${esc(a.nick)}</b> <span class="mu">${num(a.pontos || 0)} PR</span></span><span class="mu">${pc(x)} de chance</span></div>`).join('');
}
function movimento(de, para) {
  const [l0, c0] = ondeFica(de), [l1, c1] = ondeFica(para), l = Math.abs(l1 - l0), c = Math.abs(c1 - c0);
  return [l ? `${l} para ${l1 < l0 ? 'a frente' : 'trás'}` : '', c ? `${c} para a ${c1 < c0 ? 'esquerda' : 'direita'}` : ''].filter(Boolean).join(' e ');
}
// troca de um Pokémon, já na posição geral e contra os mesmos adversários
async function trocas(para) {
  const { base, advs, r } = ger, meu = comCasas(base, r.casas), ids = []; $('trocas').hidden = false; $('sugs').innerHTML = '<p class="mu vazio">Testando os Pokémon que a conta já tem…</p>'; ideias = [];
  for (const p of conta.pokemons.filter((p) => R.especies[p.speciesId] && !base.some((x) => x.pk.id === p.id)).map((p) => [p, forca(p)]).sort((a, b) => b[1] - a[1]).slice(0, 24)) meu.forEach((x, i) => { const t = meu.map((y) => ({ ...y })); t[i].pk = limpo(p[0]); ids.push({ t, i }); });
  registrar([luta(meu), ...ids.map((x) => luta(x.t))], advs.map(({ l, casas }) => ({ l, casas }))); ids.forEach((x, i) => { x.k = i + 1; });
  const q = advs.map((_, i) => i), md = (l) => l.reduce((s, x) => s + x, 0) / l.length; let l = ids;
  for (const [v, n, fica] of [[[0], 1, 40], [[0, 1, 2, 3], 1, 14], [PvpGeral.VARS, 10, 14]]) { if (!l.length) break; const c = await rodarGrupo(l.map((x) => ({ t: x.k, casas: r.casas })), q, v, n); if (para()) return; l.forEach((x, i) => { x.c = md(c[i]); }); l = [...l].sort((a, b) => b.c - a.c).slice(0, fica); }
  const sai = {}, entra = {}; ideias = l.filter((x) => { const e = x.t[x.i].pk.speciesId; if (x.c - r.chance < .025 || sai[x.i] || entra[e]) return false; return sai[x.i] = entra[e] = true; }).slice(0, 3);
  $('sugs').innerHTML = ideias.map((x, k) => { const de = base[x.i].pk, p = x.t[x.i].pk; return `<div class="sg"><span class="g">+${pts(x.c - r.chance)}</span><span><b>${esc(nome(p))} no lugar do ${esc(nome(de))}</b><br><span class="mu">Entra na mesma casa. Nível ${num(p.level)}. Vai a ${pc(x.c)}.</span></span><span class="par">${im(de)}${im(p)}</span><button class="bt" data-k="${k}">Experimentar</button></div>`; }).join('')
    || `<p class="mu vazio">${r.chance < .15 ? 'Nenhuma troca sozinha resolve: esses times estão bem acima do seu. Subir de nível ajuda mais.' : 'Nenhuma troca com os Pokémon desta conta melhora o time de forma clara.'}</p>`;
}
const testar = (l) => { A = l.map((x) => ({ ...x })); sel = null; ver('sim'); pintarTab(); simular(); };
$('gerVer').onclick = () => testar(comCasas(ger.base, ger.r.casas));
$('gerDeNovo').onclick = $('gerDe').onclick = () => melhorar(true);
$('sugs').onclick = (e) => { const b = e.target.closest('button'); if (b) testar(ideias[+b.dataset.k].t); };

// ---------- acertos ----------
async function acertos() {
  const minha = conta; $('aceN').textContent = '…'; $('acs').innerHTML = ''; $('aceTxt').textContent = 'Lendo as partidas gravadas desta conta…';
  await lerVistas(); if (conta !== minha) return;
  // casas e nível dos dois como foram na partida. Só entra partida com o Z-Move conhecido, pela gravação ou pela ficha salva
  const prev = guarda.ler('pvp.prev4') || {}, l = [], falta = [], ps = partidasDe(conta).slice(0, ULT);
  for (const p of ps) {
    const ele = timeDele(p), meus = meusDe(conta, p.eu, true).map((x, i) => x || PvpConta.estimar(R, p.eu[i])); if (!valido(ele) || !valido(meus) || (ele.some((x) => x.estimado) && p.ele.some((x) => x.z === undefined))) continue;
    l.push(p); if (prev[p.id] != null) continue; const cs = casasDe(p.ele, ele), nv = (lado, pks) => { const r = [...lado]; return pks.map((k) => r.splice(r.findIndex((x) => x.e === k.speciesId), 1)[0].nv); };
    const nE = nv(p.ele, ele); falta.push([p.id, [luta(meus.map((pk, i) => ({ pk, casa: p.eu[i].casa, nv: p.eu[i].nv }))), luta(ele.map((pk, i) => ({ pk, casa: cs[i], nv: nE[i] })))]]);
  }
  if (falta.length) { const c = await chances(falta.map((x) => x[1]), 400); falta.forEach((x, i) => { prev[x[0]] = c[i]; }); const ks = Object.keys(prev); if (ks.length > 400) ks.sort((a, b) => a - b).slice(0, 200).forEach((k) => delete prev[k]); guarda.por('pvp.prev4', prev); }
  if (conta !== minha) return;
  const ok = l.filter((p) => (prev[p.id] >= .5) === p.venci).length, fora = ps.length - l.length;
  $('aceN').textContent = l.length ? `${ok} de ${l.length}` : 'Nenhuma';
  $('aceTxt').textContent = `${l.length ? 'Cada conta usa a posição real dos dois times. Quando não há a ficha do adversário, a força dele é estimada pelo nível e pela vida. Se este número cair de repente, o jogo pode ter mudado alguma regra.' : 'As ranqueadas entram aqui sozinhas quando você joga com o Z Deck aberto.'}${fora ? ` ${fora} ${fora > 1 ? 'partidas antigas ficaram' : 'partida antiga ficou'} de fora por falta de dados.` : ''}`;
  $('acs').innerHTML = l.map((p) => { const c = prev[p.id]; return `<div class="ac"><span><b>${esc(p.nick)}</b><br><span class="mu sm">${ha(p.em)}</span></span><div class="tr"><i style="width:${c * 100}%"></i></div><span>${pc(c)} <span class="mu">previsto</span></span><span class="${(c >= .5) === p.venci ? 'ok' : 'no'}">${p.venci ? 'Venceu' : 'Perdeu'}</span></div>`; }).join('');
}

// ---------- telas e contas ----------
function ver(v) { vista = v; for (const m of ['sim', 'mel', 'ace']) $(m).hidden = m !== v; [...$('seg').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === v)); if (v === 'mel') melhorar(); else if (v === 'ace') acertos(); }
$('seg').onclick = (e) => { const b = e.target.closest('button'); if (b && $('aviso').hidden) ver(b.dataset.v); };
$('quem').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; lado = b.dataset.t; [...$('quem').children].forEach((x) => x.setAttribute('aria-pressed', x === b)); pintarPks(); };
$('guardar').onclick = () => { guarda.por(kMeu(conta), { em: Date.now(), l: A.map((x) => [x.pk.id, x.casa]) }); abrirDados(conta); sel = null; pintarTab(); $('dica').textContent = 'Time guardado. Ele muda sozinho se a sua próxima ranqueada for com outro.'; };
$('voltar').onclick = () => { A = DE[conta.id].base.map((x) => ({ ...x })); sel = null; pintarTab(); simular(); };
$('contas').onclick = (e) => { const b = e.target.closest('button'); if (b) usarConta(contas.find((c) => c.id === b.dataset.id)); };
const avisar = (t) => { $('aviso').textContent = t; $('aviso').hidden = !t; if (t) for (const m of ['sim', 'mel', 'ace']) $(m).hidden = true; };
function usarConta(c) {
  conta = c; [...$('contas').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.id === c.id)); vez++; if (tarefa?.id !== c.id) tarefa = null;
  const d = abrirDados(c); if (!d.base.length) return avisar(`${c.nome} ainda não tem Pokémon que o simulador conheça.`);
  guarda.por('pvp.conta', c.id); A = d.base.map((x) => ({ ...x })); sel = null; avisar('');
  if (!E.length) { const x = d.advs[0]; if (x) { const o = comVars(x.nick, x.time); porAdv({ nick: x.nick, pontos: x.pontos, vars: o.vars, real: o.real, est: x.time.some((p) => p.estimado) }, o.l); } else porAdv({ nick: 'Seu próprio time', exato: true }, d.base); }
  pintarTab(); ver(vista); simular();
}
async function comecar() {
  if (!API) return avisar('Abra esta página pelo Z Deck.');
  R = await API.regras(); if (!R?.especies) return avisar('Para começar, deixe pelo menos uma conta do PokeIdle aberta. As regras vêm do próprio jogo.');
  if (!R.tipos) return avisar('Falta a tabela de tipos do jogo. Recarregue uma conta e abra esta página de novo.');
  ligarCalculo(); await lerVistas(); contas = (await API.contas()).filter((c) => c.pokemons.length);
  if (!contas.length) return avisar('Nenhuma conta do PokeIdle está aberta e logada.');
  $('contas').innerHTML = contas.map((c) => `<button data-id="${esc(c.id)}" aria-pressed="false">${esc(c.nome)}</button>`).join(''); $('contas').hidden = contas.length < 2;
  usarConta(contas.find((c) => c.id === guarda.ler('pvp.conta')) || contas[0]);
}
comecar();
