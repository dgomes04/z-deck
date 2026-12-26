// Tela do Simulador de PvP
const $ = (i) => document.getElementById(i), API = window.ZDeckPvp, N = 1000, ULT = 20;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => Math.round(v).toLocaleString('pt-BR'), pc = (v) => Math.round(v * 100) + '%', espera = (ms) => new Promise((r) => setTimeout(r, ms));
const relogio = (ms) => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
const porExtenso = (ms) => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m ? `${m} min${s % 60 ? ' ' + (s % 60) : ''}` : `${s} s`; };
const ha = (iso) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60e3)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} d`; };
const nome = (pk) => R.especies[pk.speciesId]?.n || pk.nome || '#' + pk.speciesId;
const im = (pk) => { const s = window.PI_SPRITES?.[pk.speciesId], a = s && ((pk.shiny && s[1]) || s[0]); return a ? `<img src="../sprites/${esc(a)}.webp" alt="${esc(nome(pk))}" title="${esc(nome(pk))}">` : `<b class="sm">${esc(nome(pk).slice(0, 4))}</b>`; };
const PASSIVA = { rocky_helmet: 'Rocky Helmet', rain_dance: 'Rain Dance', swarm: 'Swarm', intimidate: 'Intimidate', iron_defense: 'Iron Defense', burn: 'Burn', poison: 'Poison', freeze: 'Freeze', paralyze: 'Paralyze', leech_seed: 'Leech Seed', dig: 'Dig', confusion: 'Confusion', fear: 'Fear', rock_smash: 'Rock Smash', whirlwind: 'Whirlwind', assurance: 'Assurance', charm: 'Charm', recover: 'Recover' };
const guarda = { ler: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, por: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* cheio */ } } };

let R = null, contas = [], conta = null, lado = 'a', vista = 'sim';
// partidas gravadas pelo app: a posição real de cada time
let VISTO = { vistas: [], por: new Map(), id: new Map() };
async function lerVistas() {
  const l = (await API.partidas?.()) || [], v = { vistas: [], por: new Map(), id: new Map() };
  for (const p of l) { if (!conta || p.conta === conta.id) v.id.set(p.id, p); if (!v.por.has(p.nick)) v.por.set(p.nick, []); v.por.get(p.nick).push(p); }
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
const DE = {}; // por conta: { info, base: [{pk, casa}], fichas }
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

// ---------- jogo ----------
let fila = Promise.resolve();
const pedir = (qual, arg, id = conta.id) => { const p = fila.then(() => API.pedir(id, qual, arg)); fila = p.then(() => espera(150), () => {}); return p; };
async function abrirDados(c) {
  if (DE[c.id]) return DE[c.id];
  const info = await pedir('info', null, c.id); if (info.error) return { error: info.error };
  return DE[c.id] = lerInfo(c, info);
}
function lerInfo(c, info) {
  const casas = info.casas || {}, pks = (info.time || []).map((x) => c.pokemons.find((p) => p.id === (x?.id ?? x))).filter((p) => p && R.especies[p.speciesId]).map(limpo);
  const pd = padrao(pks), base = pks.map((pk, i) => ({ pk, casa: casas[pk.id] ?? pd[i].casa }));
  return { info, base, historico: (info.historico || []).slice(0, ULT), fichas: [] };
}
async function ficha(h, id) { // o relatório de uma partida não muda: fica guardado
  const k = 'pvp.f.' + h.id, g = guarda.ler(k); if (g) return g;
  const r = await pedir('ficha', h.id, id), f = r.ficha; if (!f) return null;
  const v = { id: h.id, em: f.em || h.criadoEm, venci: !!f.venci, nick: f.oponente?.nick || h.oponente, pontos: f.oponente?.pontos ?? h.oponentePontos, eu: (f.eu?.pks || []).map((p) => [p.id, p.nivel]), ele: (f.ele?.pks || []).map((p) => [p.id, p.nivel]), time: (f.equipeAtual || []).map(limpo) };
  const ks = Object.keys(localStorage).filter((x) => x.startsWith('pvp.f.')); if (ks.length > 160) ks.sort((a, b) => a.slice(6) - b.slice(6)).slice(0, 60).forEach((x) => localStorage.removeItem(x));
  guarda.por(k, v); return v;
}
// o time do relatório só serve se ainda for o mesmo que lutou
const mesmos = (pks, lados) => pks.length === lados.length && lados.every(([id]) => pks.some((p) => p.speciesId === id));
const comNivel = (l, lados) => l.map((x) => ({ ...x, nv: lados.find(([id]) => id === x.pk.speciesId)?.[1] }));
const lerFichas = (d, id) => (d.lendo ||= (async () => { for (const h of d.historico) { const f = await ficha(h, id); if (f) { d.fichas.push(f); d.aoLer?.(); } } })());
// o time, as casas e as partidas podem ter mudado no jogo desde que a página abriu
async function atualizarDados(c) {
  const d = DE[c.id], info = await pedir('info', null, c.id); if (info.error || !info.time) return d;
  const n = lerInfo(c, info), igual = (d.historico[0]?.id === n.historico[0]?.id); d.info = info; if (n.base.length) d.base = n.base;
  if (!igual) { await d.lendo; d.historico = n.historico; d.fichas = []; d.lendo = null; }
  return d;
}

// ---------- tabuleiro ----------
const { LG, casaDe, ondeFica } = PvpGeral;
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
  $('dica').textContent = s ? `${nome(s.pk)} alcança as casas marcadas. Clique na casa nova dele.` : 'O número é o alcance. Clique em um Pokémon e depois na casa nova.';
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
function subAdv() { const a = adv; $('subAdv').textContent = [a.pontos != null ? num(a.pontos) + ' PR' : '', a.exato ? '' : a.mexido ? 'posição mudada por você' : a.real ? (new Set(a.vars.map(String)).size > 1 ? 'nas posições que já usou contra você' : 'na posição que usou contra você') : 'média de 8 posições prováveis, dá para mudar'].filter(Boolean).join(', '); }

// ---------- escolher adversário ----------
let fonte = 'ult', foco = null, vezJ = 0, rank = { linhas: [], pagina: 0 };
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
  fonte = f; const v = ++vezJ, eu = luta(A); [...$('fonte').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.f === f)); $('busca').hidden = f !== 'rank'; opcoes = [];
  if (f === 'ult') {
    const d = DE[conta.id]; if (!d.historico.length) return vazio('Esta conta ainda não tem partidas ranqueadas.');
    const vistos = new Map(), pinta = async () => {
      const novos = d.fichas.filter((x) => x.time.length && !vistos.has(x.nick) && x.time.every((p) => R.especies[p.speciesId])); novos.forEach((x) => vistos.set(x.nick, null));
      if (novos.length) { const c = await chancesDe(novos.map((x) => [eu, comVars(x.nick, x.time)]), 200); novos.forEach((x, i) => vistos.set(x.nick, c[i])); }
      if (v !== vezJ) return;
      opcoes = [...new Map(d.fichas.filter((x) => vistos.get(x.nick) != null).map((x) => [x.nick, x])).values()].map((x) => { const o = comVars(x.nick, x.time); return { a: { nick: x.nick, pontos: x.pontos, vars: o.vars, real: o.real }, l: o.l }; });
      if (opcoes.length) $('adv').innerHTML = opcoes.map((o, i) => linhaAdv(i, o.a.nick, num(o.a.pontos) + ' PR, ' + ha(d.fichas.find((x) => x.nick === o.a.nick).em), o.l.map((x) => x.pk), vistos.get(o.a.nick))).join('');
    };
    vazio('Lendo as últimas lutas…'); d.aoLer = pinta; await pinta(); await lerFichas(d, conta.id); await pinta(); if (v === vezJ && !opcoes.length) vazio('Não deu para ler as últimas lutas agora.');
  } else if (f === 'minhas') {
    vazio('Lendo os times das suas contas…');
    for (const c of contas) if (c.id !== conta.id) { const d = await abrirDados(c); if (v !== vezJ) return; if (!d.error && d.base.length) opcoes.push({ a: { nick: c.nome, pontos: d.info.rank?.pontos, exato: true }, l: d.base }); }
    if (!opcoes.length) return vazio('Nenhuma outra conta aberta com time de PvP.');
    const c = await chances(opcoes.map((o) => [eu, luta(o.l)]), 200); if (v === vezJ) $('adv').innerHTML = opcoes.map((o, i) => linhaAdv(i, o.a.nick, num(o.a.pontos || 0) + ' PR', o.l.map((x) => x.pk), c[i])).join('');
  } else if (f === 'rank') {
    $('busca').placeholder = 'Procurar pelo nome'; if (!rank.linhas.length) { vazio('Lendo o ranking…'); await maisRank(); } if (v === vezJ) pintarRank();
  } else montar();
}
async function maisRank() { const r = await pedir('tabela', rank.pagina + 1); if (r.linhas?.length) { rank.pagina++; rank.linhas.push(...r.linhas); rank.fim = rank.pagina >= (r.paginas || 1); rank.paginas = r.paginas; if (rank.pagina === 1) rank.tam = r.linhas.length; } else rank.erro = r.error || 'O ranking não veio agora.'; }
function pintarRank() {
  if (!rank.linhas.length) return vazio(rank.erro);
  const q = $('busca').value.trim().toLowerCase(), l = rank.linhas.filter((x) => !q || String(x[1]).toLowerCase().includes(q)).slice(0, q ? 60 : 1000);
  $('adv').innerHTML = l.map((x) => `<button data-nick="${esc(x[1])}" data-pr="${Number(x[4]) || 0}"><span><b>${esc(x[1])}</b><br><span class="mu sm">${num(x[0])}º, ${num(x[4])} PR</span></span><span></span><span class="mu sm">${num(x[5])} V, ${num(x[6])} D</span></button>`).join('') + (l.length ? '' : `<p class="mu vazio">${q ? 'Ninguém com esse nome na parte já lida.' : ''}</p>`) + (rank.fim ? '' : '<button data-mais="1"><b>Ver mais</b></button>');
}
$('busca').oninput = () => { if (!$('fonte').hidden) pintarRank(); else pintarTroca(); };
$('adv').onclick = async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k != null) { const o = opcoes[+b.dataset.k]; fechar(); return porAdv(o.a, o.l); }
  if (b.dataset.mais) { b.disabled = true; await maisRank(); return pintarRank(); }
  if (b.dataset.nick) {
    const v = vezJ; b.lastElementChild.textContent = 'Abrindo…'; const r = await pedir('perfil', b.dataset.nick); if (v !== vezJ) return;
    const pks = (r.perfil?.pvpTime || []).map(limpo).filter((p) => R.especies[p.speciesId]); if (!pks.length) { b.lastElementChild.textContent = r.error ? 'Não abriu agora' : 'Sem time à mostra'; return; }
    const o = comVars(b.dataset.nick, pks); fechar(); return porAdv({ nick: b.dataset.nick, pontos: +b.dataset.pr, vars: o.vars, real: o.real }, o.l);
  }
  if (b.dataset.pk) { const p = conta.pokemons.find((x) => String(x.id) === b.dataset.pk); if (p && alvoTroca != null) A[alvoTroca].pk = limpo(p); sel = null; fechar(); pintarTab(); return simular(); }
  if (b.id === 'monOk') lerMontagem();
};
// Montar: começa do time que está na tela
function montar() {
  if (!$('nomes').children.length) $('nomes').innerHTML = Object.values(R.especies).map((e) => `<option value="${esc(e.n)}">`).join('');
  $('adv').innerHTML = `<div class="mont cab"><span></span><span>Pokémon</span><span>Nível</span><span>Qualidade</span><span>Potência</span><span>IV médio</span><span>Shiny</span></div>` + [0, 1, 2, 3, 4].map((i) => {
    const p = E[i]?.pk, iv = p ? Math.round(Object.values(p.ivs || {}).reduce((a, b) => a + b, 0) / 6) || 16 : 16;
    return `<div class="mont" data-i="${i}"><span>${p ? im(p) : ''}</span><input data-c="n" list="nomes" value="${p ? esc(nome(p)) : ''}" aria-label="Pokémon ${i + 1}"><input data-c="level" inputmode="numeric" value="${p?.level || 1000}" aria-label="Nível"><input data-c="quality" inputmode="decimal" value="${String(p?.quality || 1).replace('.', ',')}" aria-label="Qualidade"><select data-c="potencia" aria-label="Potência">${[1, 2, 3, 4, 5].map((x) => `<option${x === (p?.potencia || 1) ? ' selected' : ''}>${x}</option>`).join('')}</select><input data-c="iv" inputmode="numeric" value="${iv}" aria-label="IV médio"><label><input type="checkbox" data-c="shiny"${p?.shiny ? ' checked' : ''} aria-label="Shiny"></label></div>`;
  }).join('') + '<div class="pe"><span class="mu sm" id="monErro" role="status"></span><button class="bt a" id="monOk">Usar este time</button></div>';
}
function lerMontagem() {
  const pks = [];
  for (const l of $('adv').querySelectorAll('.mont[data-i]')) {
    const c = (k) => l.querySelector(`[data-c=${k}]`), n = c('n').value.trim(); if (!n) continue;
    const id = Number(Object.keys(R.especies).find((x) => R.especies[x].n.toLowerCase() === n.toLowerCase())), lv = Number(c('level').value.replace(/\D/g, '')), q = Number(c('quality').value.replace(',', '.')), iv = Math.min(32, Math.max(1, Math.round(Number(c('iv').value)) || 16)), antes = E[+l.dataset.i]?.pk;
    if (!id) return void ($('monErro').textContent = `Não achei "${n}".`);
    if (!(lv > 0) || !(q > 0 && q < 10)) return void ($('monErro').textContent = `Confira o nível e a qualidade de ${n}.`);
    const igual = antes?.speciesId === id, ivA = igual && Math.round(Object.values(antes.ivs || {}).reduce((a, b) => a + b, 0) / 6) === iv;
    pks.push({ ...(igual ? antes : {}), speciesId: id, level: lv, quality: q, potencia: Number(c('potencia').value), shiny: c('shiny').checked, ivs: ivA ? antes.ivs : { hp: iv, atk: iv, def: iv, spAtk: iv, spDef: iv, speed: iv } });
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

// ---------- Treino ----------
let livre = {}, rel = null;
$('treino').onclick = async () => {
  const id = conta.id; livre[id] = { t: 'Lutando…', ate: Infinity }; pintarTreino();
  const teste = (p) => ({ speciesId: p.speciesId, level: p.level, shiny: !!p.shiny, potencia: p.potencia || 1, qualidade: p.quality, ivs: p.ivs, tmElemental: p.tmElemental || null, tmFisico: !!p.tmFisico });
  const r = await pedir('treino', { a: A.map((x) => ({ meu: x.pk.id, casa: x.casa })), b: E.map((x) => ({ teste: teste(x.pk), casa: x.casa })) }, id);
  const semRef = E.some((x) => Object.values(x.pk.refino || {}).some((v) => v > 0));
  if (r.resultado) livre[id] = { t: `${r.resultado.venceuA ? 'Você venceu' : 'Você perdeu'} esta em ${porExtenso(r.resultado.duracaoMs)}.${semRef ? ' O Treino não aceita o refino deles, então o time de lá estava um pouco mais fraco.' : ''}`, ate: Date.now() + (r.resultado.cooldownMs || 3e5) };
  else livre[id] = { t: r.recusa?.restaMs ? 'O Treino ainda está em espera nesta conta.' : `O jogo não aceitou a luta${r.error ? ': ' + r.error : ''}.`, ate: Date.now() + (r.recusa?.restaMs || 3000) };
  pintarTreino();
};
function pintarTreino() {
  clearTimeout(rel); const l = livre[conta?.id], f = l ? l.ate - Date.now() : 0, b = $('treino'); b.disabled = f > 0;
  b.textContent = f === Infinity ? 'Lutando…' : f > 0 ? `De novo em ${relogio(f)}` : 'Lutar no Treino';
  $('treTxt').textContent = l && f !== Infinity ? l.t : 'O Treino do próprio jogo faz esta mesma luta. Não vale pontos e libera a cada 5 minutos.';
  if (f > 0 && f !== Infinity) rel = setTimeout(pintarTreino, 1000);
}

// ---------- melhorar: posição geral e trocas ----------
let tarefa = null, ger = null, ideias = []; // tarefa: a busca em andamento; ger: o que está na tela
const IDADE = 24 * 3600e3, MAX = 60, PERTO = 40;
const valido = (l) => l?.length && l.every((p) => R.especies[p.speciesId]);
function registrar(times, advs) { time.forEach((w) => w.postMessage({ grupo: { times, advs } })); }
async function rodarGrupo(fs, quais, vars, n) { // divide pelas formações ou, quando são poucas, pelos adversários
  const manda = (w, x) => new Promise((ok) => { const id = ++pid; pend.set(id, ok); time[w].postMessage({ id, n, vars, ...x }); });
  const porF = fs.length >= NW * 2, l = porF ? fs : quais, partes = Array.from({ length: NW }, () => []); l.forEach((_, i) => partes[i % NW].push(l[i]));
  const r = await Promise.all(partes.map((p, w) => (p.length ? manda(w, porF ? { fs: p, advs: quais } : { fs, advs: p }) : [])));
  return porF ? fs.map((_, i) => r[i % NW][Math.floor(i / NW)]) : fs.map((_, f) => quais.map((_, i) => r[i % NW][f][Math.floor(i / NW)]));
}
// adversários do nível da conta: as últimas lutas e quem está perto no ranking (relido uma vez por dia)
async function adversarios(c, d, diz, para) {
  diz('Lendo as últimas partidas…'); await lerFichas(d, c.id); if (para()) return [];
  const kA = 'pvp.adv.' + c.id, m = new Map((guarda.ler(kA) || []).map((x) => [x.nick, x]));
  for (const f of d.fichas) if (valido(f.time) && !(Date.parse(m.get(f.nick)?.em) >= Date.parse(f.em))) m.set(f.nick, { nick: f.nick, pontos: f.pontos, em: f.em, time: f.time });
  const lutas = [...m.values()].sort((a, b) => Date.parse(b.em) - Date.parse(a.em)).slice(0, 24); guarda.por(kA, lutas);
  const kV = 'pvp.viz.' + c.id, meus = d.info.rank?.pontos || 0, pos = d.info.posicao || d.info.rank?.posicao; let v = guarda.ler(kV);
  if ((!v || Date.now() - v.em > IDADE) && pos > 0) {
    diz('Procurando jogadores do seu nível…'); if (!rank.linhas.length) await maisRank(); if (para()) return [];
    const tam = rank.tam || 0, linhas = [], ultima = rank.paginas || 1, p0 = tam ? Math.min(ultima, Math.ceil(pos / tam)) : 0;
    if (p0) for (const p of [p0, p0 - 1, p0 + 1, p0 - 2, p0 + 2]) { if (p < 1 || p > ultima) continue; const r = await pedir('tabela', p, c.id); if (para()) return []; if (r.linhas) linhas.push(...r.linhas); }
    const nomes = new Set([...contas.map((x) => String(x.nome).toLowerCase()), String(d.info.nick || '').toLowerCase()]), l = [];
    const perto = linhas.filter((x) => Number(x[0]) !== pos && !nomes.has(String(x[1]).toLowerCase()) && Math.abs(x[4] - meus) <= Math.max(300, meus * .15)).sort((a, b) => Math.abs(a[4] - meus) - Math.abs(b[4] - meus)).slice(0, 56);
    for (const x of perto) { if (l.length >= PERTO) break; diz(`Lendo jogadores do seu nível: ${l.length} de ${Math.min(PERTO, perto.length)}…`); const r = await pedir('perfil', x[1], c.id); if (para()) return []; const tm = (r.perfil?.pvpTime || []).map(limpo); if (valido(tm)) l.push({ nick: x[1], pontos: Number(x[4]) || 0, time: tm }); }
    if (l.length) guarda.por(kV, v = { em: Date.now(), times: l });
  }
  const todos = new Map(lutas.filter((x) => valido(x.time)).map((x) => [x.nick, x])); for (const x of v?.times || []) if (todos.size < MAX && !todos.has(x.nick) && valido(x.time)) todos.set(x.nick, x);
  return [...todos.values()].map((x) => { const f = comVars(x.nick, x.time); return { nick: x.nick, pontos: x.pontos, real: f.real, l: luta(f.l), casas: f.vars }; });
}
const chaveTime = (b) => b.map((x) => x.pk.id).sort().join(), comCasas = (b, cs) => b.map((x, i) => ({ ...x, casa: cs[i] })), pts = (v) => { const n = Math.round(v * 100); return `${n} ${Math.abs(n) === 1 ? 'ponto' : 'pontos'}`; };
async function melhorar(forcar = false) {
  const c = conta; if (tarefa?.id === c.id && !forcar) return;
  const eu = tarefa = { id: c.id }, para = () => tarefa !== eu, kG = 'pvp.ger3.' + c.id;
  const diz = (t, f) => { if (para()) return; $('gerTxt').textContent = t; $('gerBar').hidden = f == null; if (f != null) { $('gerBar').firstElementChild.style.width = f * 100 + '%'; $('gerBar').setAttribute('aria-valuenow', Math.round(f * 100)); } };
  $('gerEsp').hidden = false; $('ger').hidden = true; $('trocas').hidden = true; $('gerDe').hidden = true; diz('Lendo o seu time no jogo…');
  try {
    const d = await atualizarDados(c); if (para()) return;
    await lerVistas(); const advs = await adversarios(c, d, diz, para); if (para()) return;
    const base = d.base, atual = base.map((x) => x.casa);
    if (advs.length < 3) { diz('Ainda há poucos adversários para comparar. Jogue algumas partidas ranqueadas e volte aqui.'); $('gerDe').hidden = false; tarefa = null; return; }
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
  $('gerTab').innerHTML = h; $('gerLeg').hidden = !nova; $('gerPct').textContent = pc(r.chance); $('gerN').textContent = `contra ${advs.length} adversários do seu nível`; { const n = advs.filter((a) => a.real).length; if (n) $('gerN').textContent += `, ${n} na posição real`; }
  $('gerDif').innerHTML = nova ? `<b class="ok">${pts(r.chance - r.antes)} a mais</b> <span class="mu">que a sua posição de hoje, que vence ${pc(r.antes)}.</span>` : '<span class="mu">É a posição que já está no jogo.</span>';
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
  const d = DE[conta.id], minha = conta; $('aceN').textContent = '…'; $('acs').innerHTML = ''; $('aceTxt').textContent = 'Lendo as partidas desta conta…';
  await lerFichas(d, conta.id); if (conta !== minha) return;
  await lerVistas(); if (conta !== minha) return;
  // com a gravação da partida, valem as casas reais dos dois; sem ela, a do seu time hoje e as prováveis do adversário
  const prev = guarda.ler('pvp.prev3') || {}, meus = d.base.map((x) => x.pk), falta = [];
  for (const f of d.fichas) {
    if (!mesmos(f.time, f.ele) || !mesmos(meus, f.eu) || !f.time.every((p) => R.especies[p.speciesId])) continue;
    const g = VISTO.id.get(f.id), ca = g && casasDe(g.eu, meus), cb = g && casasDe(g.ele, f.time), real = !!(ca && cb); if (prev[f.id] && prev[f.id][1] === (real ? 1 : 0)) continue;
    const o = comVars(f.nick, f.time, real ? cb : null); falta.push([f.id, real ? 1 : 0, [luta(comNivel(real ? comCasas(d.base, ca) : d.base, f.eu)), { vars: o.vars, l: comNivel(o.l, f.ele) }]]);
  }
  if (falta.length) { const c = await chancesDe(falta.map((x) => x[2]), 1600); falta.forEach((x, i) => { prev[x[0]] = [c[i], x[1]]; }); const ks = Object.keys(prev); if (ks.length > 400) ks.sort((a, b) => a - b).slice(0, 200).forEach((k) => delete prev[k]); guarda.por('pvp.prev3', prev); }
  if (conta !== minha) return;
  const l = d.fichas.filter((f) => prev[f.id] != null), ok = l.filter((f) => (prev[f.id][0] >= .5) === f.venci).length, reais = l.filter((f) => prev[f.id][1]).length, fora = d.fichas.length - l.length;
  $('aceN').textContent = l.length ? `${ok} de ${l.length}` : 'Nenhuma';
  $('aceTxt').textContent = `${reais ? `${reais} ${reais > 1 ? 'usam' : 'usa'} a posição real dos dois times, gravada pelo app. ` : ''}${reais < l.length ? 'Sem a gravação, a posição do adversário é estimada e a sua é a de hoje. As próximas partidas são gravadas enquanto o Z Deck estiver aberto.' : 'Se este número cair de repente, o jogo pode ter mudado alguma regra.'}${fora ? ` ${fora} ${fora > 1 ? 'partidas ficaram' : 'partida ficou'} de fora porque um dos times já mudou.` : ''}`;
  $('acs').innerHTML = l.map((f) => { const [p, real] = prev[f.id]; return `<div class="ac"><span><b>${esc(f.nick)}</b><br><span class="mu sm">${ha(f.em)}${real ? ', posição real' : ''}</span></span><div class="tr"><i style="width:${p * 100}%"></i></div><span>${pc(p)} <span class="mu">previsto</span></span><span class="${(p >= .5) === f.venci ? 'ok' : 'no'}">${f.venci ? 'Venceu' : 'Perdeu'}</span></div>`; }).join('');
}

// ---------- telas e contas ----------
function ver(v) { vista = v; for (const m of ['sim', 'mel', 'ace']) $(m).hidden = m !== v; [...$('seg').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === v)); if (v === 'mel') melhorar(); else if (v === 'ace') acertos(); }
$('seg').onclick = (e) => { const b = e.target.closest('button'); if (b && $('aviso').hidden) ver(b.dataset.v); };
$('quem').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; lado = b.dataset.t; [...$('quem').children].forEach((x) => x.setAttribute('aria-pressed', x === b)); pintarPks(); };
$('voltar').onclick = () => { A = DE[conta.id].base.map((x) => ({ ...x })); sel = null; pintarTab(); simular(); };
$('contas').onclick = (e) => { const b = e.target.closest('button'); if (b) usarConta(contas.find((c) => c.id === b.dataset.id)); };
const avisar = (t) => { $('aviso').textContent = t; $('aviso').hidden = !t; if (t) for (const m of ['sim', 'mel', 'ace']) $(m).hidden = true; };
async function usarConta(c) {
  conta = c; [...$('contas').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.id === c.id)); vez++; if (tarefa?.id !== c.id) tarefa = null;
  if (!DE[c.id]) avisar(`Lendo o time de ${c.nome}…`);
  const d = await abrirDados(c); if (conta !== c) return;
  if (d.error) return avisar(`Não deu para ler o time de ${c.nome}: ${d.error}.`);
  if (!d.base.length) return avisar(`${c.nome} ainda não tem um time de PvP salvo no jogo.`);
  guarda.por('pvp.conta', c.id); A = d.base.map((x) => ({ ...x })); sel = null;
  if (!E.length) { for (const h of d.historico) { const f = await ficha(h, c.id); if (conta !== c) return; if (f?.time.length && f.time.every((p) => R.especies[p.speciesId])) { const o = comVars(f.nick, f.time); porAdv({ nick: f.nick, pontos: f.pontos, vars: o.vars, real: o.real }, o.l); break; } } }
  if (!E.length) porAdv({ nick: 'Seu próprio time', exato: true }, d.base);
  avisar(''); pintarTab(); pintarTreino(); ver(vista); simular();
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
