// Precificador do Z Deck: por quanto anunciar um Pokémon, pelas vendas dos últimos 30 dias que mais se parecem com ele
// e pelos anúncios parecidos de agora. Só faz conta: não lê nem envia nada.
// venda e anúncio: { em, p: preço, nv, pot, nota, sh, z, aoe } (z e aoe podem faltar: aí não contam)
(function (raiz) {
  'use strict';
  const K = { nv: .5, nota: .4, pot: .25, z: .5, aoe: .6, queda: 2.5 }; // acertados em 2.516 vendas reais (26/12/2026), tirando uma de cada vez
  const PERTO = 1, LONGE = 2.5, MINIMO = 5, DIA = 864e5;
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  // 0 = igual. Até 1 é parecido: uns 35% de nível, ou 0,8 de nota, ou um pouco de cada
  function distancia(a, b) {
    if (!!a.sh !== !!b.sh) return Infinity; // shiny e comum são mercados diferentes
    let d = 0;
    if (a.nv > 0 && b.nv > 0) d += Math.abs(Math.log(a.nv / b.nv)) / K.nv;
    if (num(a.nota) && num(b.nota)) d += Math.abs(a.nota - b.nota) / K.nota;
    if (num(a.pot) && num(b.pot)) d += Math.abs(a.pot - b.pot) * K.pot;
    if (a.z !== undefined && b.z !== undefined && !!a.z !== !!b.z) d += K.z;
    if (a.aoe !== undefined && b.aoe !== undefined && !!a.aoe !== !!b.aoe) d += K.aoe;
    return d;
  }
  // l: [[valor, peso]]; ponto do meio de cada peso, com ligação reta entre eles
  function quantil(l, q) {
    const s = l.filter(([, w]) => w > 0).sort((a, b) => a[0] - b[0]), t = s.reduce((x, [, w]) => x + w, 0);
    if (!s.length) return null;
    let ac = 0, antes = null;
    for (const [v, w] of s) { const pos = (ac + w / 2) / t; if (pos >= q) return antes ? antes[0] + (v - antes[0]) * (q - antes[1]) / (pos - antes[1]) : v; antes = [v, pos]; ac += w; }
    return s.at(-1)[0];
  }
  const passo = (v) => Math.max(1, 10 ** (Math.floor(Math.log10(Math.max(1, v))) - 2));
  const redondo = (v) => Math.max(1, Math.round(v / passo(v)) * passo(v));
  const abaixoDe = (v) => { const p = passo(v - 1), x = Math.floor(v / p) * p; return Math.max(1, x < v ? x : x - p); };

  function precificar(alvo, vendas, anuncios = [], agora = Date.now()) {
    const l = vendas.filter((v) => v.p > 0).map((v) => ({ ...v, d: distancia(alvo, v) })).sort((a, b) => a.d - b.d || b.em - a.em);
    const perto = l.filter((v) => v.d <= PERTO), poucas = perto.length < MINIMO, usa = poucas ? l.filter((v) => v.d <= LONGE).slice(0, MINIMO) : perto;
    const ads = anuncios.filter((a) => a.p > 0).map((a) => ({ ...a, d: distancia(alvo, a) })).filter((a) => a.d <= PERTO).sort((a, b) => a.p - b.p), barato = ads[0]?.p ?? null;
    if (!usa.length) return { preco: null, usa, todas: l, ads, barato, poucas: true, opcoes: [] };
    const pesos = usa.map((v) => [v.p, Math.exp(-K.queda * v.d) * .5 ** (Math.max(0, agora - v.em) / DIA / 20)]);
    const [p10, de, meio, ate] = [.1, .25, .5, .75].map((q) => quantil(pesos, q));
    // tem um parecido mais barato à venda: fica logo abaixo dele, mas nunca abaixo do que é comum pagar
    let bom = redondo(meio); const cede = barato != null && barato <= bom;
    if (cede) bom = Math.min(bom, Math.max(redondo(de), abaixoDe(barato)));
    let rapido = redondo(de + (meio - de) * .25); if (barato != null && barato <= rapido) rapido = Math.max(redondo(p10), abaixoDe(barato));
    const pressa = redondo(ate - (ate - meio) * .2), opcoes = [];
    if (!poucas) { if (rapido < bom) opcoes.push(['rapido', rapido]); opcoes.push(['bom', bom]); if (pressa > bom) opcoes.push(['pressa', pressa]); }
    return { preco: bom, de: redondo(de), ate: redondo(ate), usa, todas: l, ads, barato, poucas, cede, opcoes };
  }
  // ficha copiada do jogo, já lida por lerFicha → { p } pronto para avaliar, ou { erro }. Anúncio antigo vem sem os IVs: vale a nota escrita.
  // A linha do TM AoE é a última com dados: sem ela, o texto veio cortado
  const STATS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'], entre = (v, a, b) => num(v) && v >= a && v <= b;
  function daFicha(f, texto) {
    if (!f?.nome && !f?.id) return { erro: 'Não achei o Pokémon nesse texto. Copie a ficha inteira pelo botão "Copiar p/ ChatGPT" do jogo.' };
    const ivs = f.ivs || {}, tem = STATS.filter((k) => entre(ivs[k], 1, 32)).length;
    if (!/^\s*[-*]?\s*(TM AoE|AoE TM)\s*:/mi.test(texto) || !entre(f.level, 1, 2e5) || !entre(f.potencia, 1, 5) || (Object.keys(ivs).length && tem < 6)) return { erro: 'A ficha parece cortada. Copie de novo e cole inteira.' };
    const q = entre(f.quality, .8, 1.8) ? f.quality : null;
    return { p: { speciesId: f.id, especieNome: f.nome, level: f.level, potencia: f.potencia, quality: q, shiny: !!f.shiny, ivs: tem === 6 && q ? ivs : null, refino: f.refino || {}, nota: entre(f.nota, 0, 10) ? f.nota : null, tmElemental: f.zmove || null, tmAoe: !!f.aoe } };
  }
  // em que a venda é diferente do seu, em palavras
  function diferenca(alvo, v) {
    const f = (n, c = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: c }), s = [];
    if (num(alvo.nota) && num(v.nota)) { const d = Math.round((v.nota - alvo.nota) * 10) / 10; if (d) s.push(`nota ${f(Math.abs(d), 1)} ${d > 0 ? 'maior' : 'menor'}`); }
    if (alvo.nv && v.nv && v.nv !== alvo.nv) s.push(`nível ${f(Math.abs(v.nv - alvo.nv))} ${v.nv > alvo.nv ? 'acima' : 'abaixo'}`);
    if (num(alvo.pot) && num(v.pot) && v.pot !== alvo.pot) s.push(`P${v.pot}`);
    for (const [k, n] of [['z', 'Z-Move'], ['aoe', 'AoE']]) if (alvo[k] !== undefined && v[k] !== undefined && !!alvo[k] !== !!v[k]) s.push(`${v[k] ? 'com' : 'sem'} ${n}`);
    const t = s.join(', ') || 'igual ao seu'; return t[0].toUpperCase() + t.slice(1);
  }
  const API = { K, precificar, distancia, quantil, redondo, abaixoDe, daFicha, diferenca, PERTO, MINIMO };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.Precos = API;
})(typeof window !== 'undefined' ? window : globalThis);
