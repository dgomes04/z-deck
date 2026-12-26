// Seletor de Pokémon das ferramentas (Z Deck): os das contas abertas no app, com desenho e filtro por conta, ou a ficha
// colada do jogo. Usado pela Calculadora de poder e pelo Comparar.
(() => {
 'use strict';
 const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
 const inteiro = new Intl.NumberFormat('pt-BR');
 const sprite = (e, shiny) => { const i = el('img'), a = window.PI_SPRITES?.[e.id], x = a && ((shiny && a[1]) || a[0]); i.alt = ''; if (x) i.src = `../sprites/${x}.webp`; return i; };
 let lendo = null; // uma leitura para a página toda
 const contas = (denovo) => (lendo = !denovo && lendo || (async () => {
  if (!window.ZDeckContas) return [];
  return (await window.ZDeckContas.listar()).map(c => ({ id: c.id, nome: c.nome, lista: c.pokemons.map(p => ({ ...window.PokeIdlePoder.daFicha(p.ficha), ficha: p.ficha, conta: c.nome })).filter(x => !x.erro) }));
 })().catch(() => []));
 const nomeDe = ({ pk, e }) => `${pk.shiny ? '✦ ' : ''}${e.n}`;

 // caixa grande, com a grade de desenhos. aoEscolher({pk, e, ficha, conta}) ou null
 function grade(raiz, aoEscolher, { colar = true, primeiro = false } = {}) {
  let conta = null, escolhido = null, todas = [], busca = '';
  const chips = el('div', 'pkcontas'), inp = el('input', 'pkbusca'), lista = el('div', 'pk'), info = el('p', 'muted small'), ler = el('button', null, 'Ler de novo');
  inp.type = 'search'; inp.placeholder = 'Buscar Pokémon'; inp.setAttribute('aria-label', 'Buscar Pokémon'); ler.type = 'button'; info.setAttribute('role', 'status');
  raiz.append(chips, inp, lista, info, ler);
  const marca = (x) => { escolhido = x; pintar(); aoEscolher(x); };
  function pintar() {
   chips.replaceChildren(...[[null, 'Todas'], ...todas.map(c => [c.id, c.nome])].map(([id, n]) => { const b = el('button', null, n); b.type = 'button'; b.setAttribute('aria-pressed', String(id === conta)); b.onclick = () => { conta = id; pintar(); }; return b; }));
   const l = todas.filter(c => !conta || c.id === conta).flatMap(c => c.lista).filter(x => x.e.n.toLowerCase().includes(busca)), corte = l.slice(0, 120);
   lista.replaceChildren(...corte.map(x => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(x === escolhido)); b.title = `${x.conta} · P${x.pk.potencia} · qualidade ${x.pk.quality.toLocaleString('pt-BR', { minimumFractionDigits: 3 })}`; b.append(sprite(x.e, x.pk.shiny), el('b', null, nomeDe(x)), el('span', 'muted', 'Nv ' + inteiro.format(x.pk.level))); b.onclick = () => marca(x); return b; }));
   const tem = todas.some(c => c.lista.length); chips.hidden = inp.hidden = lista.hidden = !tem;
   info.textContent = !tem ? 'Nenhuma conta aberta com Pokémon lidos. Entre no jogo na tela Contas ou cole a ficha.' : !l.length ? 'Nenhum Pokémon com esse nome.' : l.length > corte.length ? `Mostrando ${corte.length} de ${inteiro.format(l.length)}. Use a busca.` : '';
  }
  async function carregar(denovo) { info.textContent = 'Lendo os Pokémon das contas…'; ler.disabled = true; todas = await contas(denovo); ler.disabled = false; escolhido = null; pintar(); const p = todas.flatMap(c => c.lista)[0]; if (primeiro && p) marca(p); }
  inp.oninput = () => { busca = inp.value.trim().toLowerCase(); pintar(); }; ler.onclick = () => carregar(true);
  if (colar) raiz.append(caixaFicha((x) => { escolhido = null; pintar(); aoEscolher(x); }));
  carregar();
 }
 function caixaFicha(aoLer) {
  const d = el('details', 'pkcolar'), t = el('textarea'), er = el('p', 'podererro small');
  d.append(el('summary', null, 'Colar ficha do jogo'), t, er); t.rows = 6; t.spellcheck = false; t.setAttribute('aria-label', 'Ficha do Pokémon'); t.placeholder = 'No jogo, abra a ficha e use Copiar p/ ChatGPT'; er.setAttribute('role', 'status');
  t.oninput = () => { const v = t.value.trim(); if (!v) { er.textContent = ''; return; } const r = window.PokeIdlePoder.daFicha(v); er.textContent = r.erro || ''; if (!r.erro) aoLer({ ...r, ficha: v, conta: 'ficha colada' }); };
  return d;
 }
 window.Escolher = { grade, caixaFicha, contas, sprite, nomeDe };
})();
