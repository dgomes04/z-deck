// Calculadora de poder (Z Deck): Poder no PvE e Poder no PvP de um Pokémon em qualquer nível, pela mesma conta da
// ficha do jogo (shared/ginasios.mjs: poderNoNivel, nivelNoGinasio). No PvP o nível é comprimido acima do 150 e o Z-Move
// tem power 1.800 (na caça, 2.800); o TM do inicial vale metade. A passiva do PvP não entra, como no jogo.
(() => {
 'use strict';
 const KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'], NIVEL_MAX = 200000;
 const nivelNoPvp = (n) => n <= 150 ? n : Math.max(150, Math.round(150 * (n / 150) ** .45));
 // pk: {level, potencia, quality, shiny, ivs, refino, zmove, fisico, inicial}; e: espécie do catálogo
 function noNivel(pk, e, nivel, powerZ) {
  const s = window.atributosDe({ ...pk, level: nivel }, e);
  if (!s) return null;
  const golpes = (e.m || []).filter(m => (m[5] ?? 1) <= nivel).map(m => ({ tipo: m[1], especial: m[2] === 1, power: m[3], cd: m[4] }));
  if (pk.zmove) golpes.push({ tipo: pk.zmove, especial: !pk.fisico, power: pk.inicial ? Math.round(powerZ * .5) : powerZ, cd: 60000, z: true });
  let g = { power: 30, cd: 2000 }, melhor = -1, danoZ = 0, danoOutros = 0;
  for (const x of golpes) {
   const nota = ((2 * nivel / 5 + 2) * x.power * ((x.especial ? s.spAtk : s.atk) / Math.max(1, x.especial ? s.spDef : s.def)) / 50 + 2) * (e.t.includes(x.tipo) ? 1.5 : 1);
   if (nota > melhor) { melhor = nota; g = x; }
   const dano = nota / Math.max(400, x.cd); if (x.z) danoZ += dano; else danoOutros += dano;
  }
  const dps = (2 * nivel / 5 + 2) * g.power * Math.max(s.atk, s.spAtk) / 50 / (Math.max(400, g.cd) / 1000);
  return { valor: Math.max(1, Math.round(dps * Math.max(24, Math.round(s.hp * 12)) * ((s.def + s.spDef) / 2) / 1e7)),
   parteZ: danoZ + danoOutros > 0 ? danoZ / (danoZ + danoOutros) : 0 };
 }
 function poder(pk, e, nivel) {
  const conta = nivelNoPvp(nivel), pve = noNivel(pk, e, nivel, 2800), pvp = noNivel(pk, e, conta, 1800);
  return pve == null || pvp == null ? null : { nivel, conta, pve: pve.valor, pvp: pvp.valor, parteZ: pve.parteZ };
 }
 // Caça com vários selvagens juntos (estimativa daqui, não é número do jogo): o poder PvE vezes os alvos de cada golpe,
 // pesados pelo dano que cada um faz. O Z-Move pega sempre 3×3 (até 9); os outros golpes, 1 alvo, ou todos com o TM AoE.
 const emArea = (r, aoe, alvos) => Math.round(r.pve * (r.parteZ * Math.min(9, alvos) + (1 - r.parteZ) * (aoe ? alvos : 1)));
 // com=true num Pokémon sem Z-Move: supõe um do tipo dele que dê mais poder, na categoria do ataque mais alto
 function comZ(pk, e, com) {
  if (!com) return { ...pk, zmove: null };
  if (pk.zmove) return pk;
  return e.t.map(t => ({ ...pk, zmove: t, inicial: false, fisico: e.b[1] >= e.b[3] })).reduce((a, b) => poder(b, e, pk.level).pve > poder(a, e, pk.level).pve ? b : a);
 }
 const especies = new Map((window.PI_ESPECIES || []).map(e => [e.id, e]));
 // texto da ficha (o do botão "Copiar p/ ChatGPT") → {pk, e} ou {erro}
 function daFicha(texto) {
  const f = window.lerFicha(texto), e = [...especies.values()].find(x => f.nome && x.n.toLowerCase() === f.nome.toLowerCase()) || especies.get(f.id); // o nome manda: nos de Outland o jogo escreve o número da espécie comum
  if (!e) return { erro: f.nome ? `Não conheço a espécie "${f.nome}".` : 'Não achei a espécie. Cole a ficha inteira.' };
  if (!f.level) return { erro: 'Não achei o nível na ficha.' };
  if (!KEYS.every(k => f.ivs[k])) return { erro: 'Faltam os IVs. Cole a ficha inteira, com a tabela de stats.' };
  const { id, nome, nota, ...pk } = f;
  return poder(pk, e, pk.level) ? { pk, e } : { erro: 'Algum número da ficha está fora do que o jogo usa.' };
 }

 window.PokeIdlePoder = { poder, nivelNoPvp, emArea, comZ, daFicha };

 const $ = (id) => document.getElementById(id);
 if (!$('poder-pagina')) return;
 const inteiro = new Intl.NumberFormat('pt-BR');
 const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
 function curto(v) {
  if (v < 1e5) return inteiro.format(v);
  const [d, u] = v >= 1e15 ? [1e15, 'qua'] : v >= 1e12 ? [1e12, 'tri'] : v >= 1e9 ? [1e9, 'bi'] : v >= 1e6 ? [1e6, 'mi'] : [1e3, 'mil'];
  const x = v / d;
  return `${x.toLocaleString('pt-BR', { maximumFractionDigits: x >= 100 ? 1 : 2 })} ${u}`;
 }
 const vezes = (a, b) => { const r = a / b; return `${r.toLocaleString('pt-BR', { maximumFractionDigits: r >= 100 ? 0 : r >= 10 ? 1 : 2 })}×`; };

 let atual = null, alvo = null, comZmove = false, comAoe = false, alvos = 5;
 function usar(novo) {
  atual = novo;
  // sugestão: o próximo milhar redondo, com uma folga (6.978 → 8.000)
  alvo = novo ? Math.min(NIVEL_MAX, Math.ceil((novo.pk.level + 500) / 1000) * 1000) : null;
  $('poder-alvo').value = alvo ? inteiro.format(alvo) : '';
  comZmove = !!novo?.pk.zmove; comAoe = !!novo?.pk.aoe; // começa como o Pokémon está hoje
  if (novo) { const r = $('poder-faixa'); r.min = novo.pk.level; r.max = Math.min(NIVEL_MAX, Math.max(novo.pk.level * 4, alvo)); }
  pintar();
 }
 // níveis da tabela: hoje, o desejado e marcas redondas entre os dois e um pouco depois
 function niveis(hoje, fim) {
  const lo = Math.min(hoje, fim), hi = Math.max(hoje, fim), bruto = Math.max(1, (hi - lo) / 3), p = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max(1, [1, 2, 5, 10].map(m => m * p).reduce((a, b) => Math.abs(b - bruto) < Math.abs(a - bruto) ? b : a));
  const s = new Set([hoje, fim]);
  for (let n = Math.ceil(lo / passo) * passo; n <= Math.min(NIVEL_MAX, hi + 2 * passo); n += passo) if ([hoje, fim].every(x => Math.abs(x - n) >= passo * .3)) s.add(n);
  return [...s].sort((a, b) => a - b);
 }
 function placa(id, agora, depois) {
  $(id).textContent = curto(depois); $(id).title = inteiro.format(depois);
  $(id + '-hoje').textContent = depois === agora ? 'É o de hoje' : `Hoje ${curto(agora)}, vai a ${vezes(depois, agora)}`; $(id + '-hoje').title = inteiro.format(agora);
 }
 // as duas curvas, cada uma em relação ao valor de hoje
 function grafico(usado, e, hoje, fim) {
  const ate = Math.max(+$('poder-faixa').max, fim), N = 24, pts = Array.from({ length: N + 1 }, (_, i) => Math.round(hoje + (ate - hoje) * i / N)), v = pts.map(n => poder(usado, e, n)), top = v.at(-1).pve / v[0].pve || 1;
  const d = (k) => v.map((r, i) => `${i ? 'L' : 'M'}${(i / N * 600).toFixed(1)} ${(154 - (r[k] / v[0][k]) / top * 146).toFixed(1)}`).join(''), x = ate > hoje ? (fim - hoje) / (ate - hoje) * 600 : 0;
  $('poder-c-pve').setAttribute('d', d('pve')); $('poder-c-pvp').setAttribute('d', d('pvp')); $('poder-c-alvo').setAttribute('d', `M${x.toFixed(1)} 0V160`);
 }
 function pintar() {
  const ok = !!atual && Number.isInteger(alvo) && alvo >= 1 && alvo <= NIVEL_MAX;
  for (const [id, v] of [['poder-z', comZmove], ['poder-aoe', comAoe]]) document.querySelectorAll(`#${id} button`).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === '1') === v)));
  $('poder-nada').hidden = !!atual; $('poder-nivel').hidden = !atual; $('poder-resultado').hidden = !ok;
  $('poder-alvo-erro').textContent = atual && !ok ? `Digite um nível de 1 a ${inteiro.format(NIVEL_MAX)}.` : '';
  if (!ok) return;
  const { pk, e } = atual, a = poder(pk, e, pk.level), usado = comZ(pk, e, comZmove), d = poder(usado, e, alvo), outro = poder(comZ(pk, e, !comZmove), e, alvo);
  const mudou = comZmove !== !!pk.zmove, contra = comZmove ? 'Sem Z-Move' : 'Com Z-Move', temArea = comAoe || comZmove, alvosOk = Number.isInteger(alvos) && alvos >= 1 && alvos <= 100;
  if (+$('poder-faixa').value !== alvo) $('poder-faixa').value = alvo;
  $('poder-titulo').textContent = `${pk.shiny ? '✦ ' : ''}${e.n} no nível ${inteiro.format(alvo)}`;
  placa('poder-pve', a.pve, d.pve); placa('poder-pvp', a.pvp, d.pvp); $('poder-pvp-sub').textContent = `Conta como nível ${inteiro.format(d.conta)}. AoE não entra no PvP`;
  $('poder-pve-outro').textContent = `${contra}: ${curto(outro.pve)}`; $('poder-pve-outro').title = inteiro.format(outro.pve);
  $('poder-pvp-outro').textContent = `${contra}: ${curto(outro.pvp)}`; $('poder-pvp-outro').title = inteiro.format(outro.pvp);
  $('poder-area').textContent = !temArea ? 'Acerta um selvagem por golpe' : !alvosOk ? 'Selvagens por golpe: de 1 a 100' : `Em área, com ${alvos} ${alvos === 1 ? 'selvagem' : 'selvagens'}: ${curto(emArea(d, comAoe, alvos))} (estimativa${comAoe ? '' : ', só o Z-Move acerta em área'}${comZmove && alvos > 9 ? ', o Z-Move pega até 9' : ''})`;
  grafico(usado, e, pk.level, alvo);
  const corpo = $('poder-tabela'); corpo.replaceChildren();
  for (const n of niveis(pk.level, alvo)) {
   const r = poder(usado, e, n), tr = el('tr', n === alvo ? 'alvo' : n === pk.level ? 'hoje' : '');
   const nv = el('td', null, inteiro.format(n)); if (n === pk.level || n === alvo) nv.append(el('span', 'marca', n !== pk.level ? 'desejado' : mudou ? 'nível atual' : 'hoje'));
   const pve = el('td', null, curto(r.pve)), pvp = el('td', null, curto(r.pvp)); pve.title = inteiro.format(r.pve); pvp.title = inteiro.format(r.pvp);
   tr.append(nv, pve, pvp, el('td', 'muted', 'nível ' + inteiro.format(r.conta))); corpo.append(tr);
  }
 }
 $('poder-alvo').oninput = (ev) => { const t = ev.target.value.replace(/\D/g, ''); alvo = t ? Number(t) : null; pintar(); };
 $('poder-alvo').onblur = () => { if (alvo) $('poder-alvo').value = inteiro.format(alvo); };
 $('poder-faixa').oninput = (ev) => { alvo = Number(ev.target.value); $('poder-alvo').value = inteiro.format(alvo); pintar(); };
 document.querySelectorAll('[data-mais]').forEach(b => b.onclick = () => { alvo = Math.min(NIVEL_MAX, (alvo || atual?.pk.level || 0) + Number(b.dataset.mais)); const r = $('poder-faixa'); if (alvo > +r.max) r.max = alvo; $('poder-alvo').value = inteiro.format(alvo); pintar(); });
 document.querySelectorAll('#poder-z button').forEach(b => b.onclick = () => { comZmove = b.dataset.v === '1'; pintar(); });
 document.querySelectorAll('#poder-aoe button').forEach(b => b.onclick = () => { comAoe = b.dataset.v === '1'; pintar(); });
 $('poder-alvos').oninput = (ev) => { alvos = /^\d+$/.test(ev.target.value.trim()) ? Number(ev.target.value) : null; pintar(); };
 pintar();
 window.Escolher.grade($('poder-escolher'), usar, { primeiro: true });
})();
