// Comparar (Z Deck): dois Pokémon lado a lado no mesmo nível, com o poder no PvE e no PvP e os stats.
(() => {
 'use strict';
 const $ = (id) => document.getElementById(id), { poder } = window.PokeIdlePoder, { contas, caixaFicha, sprite, nomeDe } = window.Escolher;
 const inteiro = new Intl.NumberFormat('pt-BR'), dec = (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
 const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
 const curto = (v) => { if (v < 1e5) return inteiro.format(v); const [d, u] = v >= 1e15 ? [1e15, 'qua'] : v >= 1e12 ? [1e12, 'tri'] : v >= 1e9 ? [1e9, 'bi'] : v >= 1e6 ? [1e6, 'mi'] : [1e3, 'mil']; return `${(v / d).toLocaleString('pt-BR', { maximumFractionDigits: v / d >= 100 ? 1 : 2 })} ${u}`; };
 const STATS = [['hp', 'HP'], ['atk', 'Ataque'], ['def', 'Defesa'], ['spAtk', 'Atq. Esp.'], ['spDef', 'Def. Esp.'], ['speed', 'Velocid.']];
 const lados = { a: null, b: null }, caixas = {}; let todos = [], nivel = null, meu = false; // meu: nível digitado à mão
 function montar(l) {
  const raiz = $('cmp-' + l), sel = el('select'), arte = el('div', 'ladoarte'), nome = el('h2'), sub = el('p', 'muted small'), pve = el('b', 'num'), pvp = el('b', 'num'), nums = el('div', 'ladonums');
  sel.setAttribute('aria-label', l === 'a' ? 'Primeiro Pokémon' : 'Segundo Pokémon');
  const um = el('div'), dois = el('div'); um.append(pve, el('span', 'muted small', 'poder no PvE')); dois.append(pvp, el('span', 'muted small', 'poder no PvP')); nums.append(um, dois);
  raiz.append(sel, arte, nome, sub, nums, caixaFicha((x) => { todos.push(x); opcoes(); usar(l, x); }));
  sel.onchange = () => usar(l, todos[+sel.value] || null);
  caixas[l] = { raiz, sel, arte, nome, sub, pve, pvp };
 }
 function opcoes() {
  for (const l of ['a', 'b']) {
   const { sel } = caixas[l]; sel.replaceChildren(new Option(todos.length ? 'Escolher…' : 'Nenhuma conta aberta com Pokémon lidos', ''));
   for (const c of new Set(todos.map(x => x.conta))) { const g = el('optgroup'); g.label = c; todos.forEach((x, i) => { if (x.conta === c) g.append(new Option(`${nomeDe(x)}, Nv ${inteiro.format(x.pk.level)}, P${x.pk.potencia}, Q ${dec(x.pk.quality, 3)}`, String(i))); }); sel.append(g); }
   sel.value = lados[l] ? String(todos.indexOf(lados[l])) : '';
  }
 }
 function usar(l, x) { lados[l] = x; caixas[l].sel.value = x ? String(todos.indexOf(x)) : ''; pintar(); }
 function pintar() {
  const { a, b } = lados;
  if (!meu) { nivel = Math.max(a?.pk.level || 0, b?.pk.level || 0) || null; $('cmp-nivel').value = nivel ? inteiro.format(nivel) : ''; }
  const ok = Number.isInteger(nivel) && nivel >= 1 && nivel <= 200000, r = {}, st = {};
  for (const l of ['a', 'b']) {
   const x = lados[l], c = caixas[l]; r[l] = x && ok ? poder(x.pk, x.e, nivel) : null; st[l] = x && ok ? window.atributosDe({ ...x.pk, level: nivel }, x.e) : null;
   c.arte.replaceChildren(...(x ? [sprite(x.e, x.pk.shiny)] : [])); c.nome.textContent = x ? nomeDe(x) : 'Nenhum escolhido';
   c.sub.textContent = x ? `Hoje no nível ${inteiro.format(x.pk.level)}, P${x.pk.potencia}, qualidade ${dec(x.pk.quality, 3)}${x.pk.zmove ? ', com Z-Move' : ''}${x.pk.aoe ? ', com AoE' : ''}` : '';
   c.pve.textContent = r[l] ? curto(r[l].pve) : '–'; c.pvp.textContent = r[l] ? curto(r[l].pvp) : '–';
  }
  const dois = r.a && r.b, dif = dois ? (Math.max(r.a.pve, r.b.pve) / Math.min(r.a.pve, r.b.pve) - 1) * 100 : 0, ga = dois && r.a.pve >= r.b.pve;
  $('cmp-titulo').textContent = !a || !b ? 'Escolha dois Pokémon' : !ok ? 'Digite um nível de 1 a 200.000' : dif < 1 ? 'Praticamente iguais no PvE' : `${nomeDe(ga ? a : b)} é ${dif >= 100 ? inteiro.format(Math.round(dif)) : dec(dif, 1)}% mais forte no PvE`;
  caixas.a.raiz.classList.toggle('g', !!dois && dif >= 1 && ga); caixas.b.raiz.classList.toggle('g', !!dois && dif >= 1 && !ga);
  const linhas = [...STATS.map(([k, n]) => [n, st.a?.[k], st.b?.[k], curto]), ['Qualidade', a?.pk.quality, b?.pk.quality, (v) => dec(v, 3)], ['IV somado', ...[a, b].map(x => x && Object.values(x.pk.ivs).reduce((t, v) => t + v, 0)), (v) => String(v)]];
  const maxS = Math.max(1, ...STATS.flatMap(([k]) => [st.a?.[k] || 0, st.b?.[k] || 0])), cx = $('cmp-stats');
  if (!cx.children.length) linhas.forEach(([n]) => { const d = el('div', 'st'); for (let i = 0; i < 2; i++) { const s = el('div'); s.append(el('b', 'num'), el('i')); d.append(s); if (!i) d.append(el('span', null, n)); } cx.append(d); });
  linhas.forEach(([, va, vb, f], i) => { const d = cx.children[i], teto = i < 6 ? maxS : i === 6 ? 1.8 : 192; [[va, vb, d.children[0]], [vb, va, d.children[2]]].forEach(([v, o, s]) => { s.children[0].textContent = v != null ? f(v) : '–'; s.children[1].style.width = (v || 0) / teto * 62 + '%'; s.children[1].classList.toggle('w', v != null && o != null && v > o); }); });
 }
 montar('a'); montar('b'); pintar();
 $('cmp-troca').onclick = () => { [lados.a, lados.b] = [lados.b, lados.a]; opcoes(); pintar(); };
 $('cmp-nivel').oninput = (e) => { const t = e.target.value.replace(/\D/g, ''); meu = !!t; nivel = t ? Number(t) : null; if (t) pintar(); };
 $('cmp-nivel').onblur = () => { pintar(); if (nivel) $('cmp-nivel').value = inteiro.format(nivel); };
 contas().then(cs => { todos = [...cs.flatMap(c => c.lista), ...todos]; opcoes(); if (!lados.a && todos[0]) usar('a', todos[0]); if (!lados.b && todos[1]) usar('b', todos[1]); });
})();
