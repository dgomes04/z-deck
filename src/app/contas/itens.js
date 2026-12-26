// Itens do jogo que valem gemas ou ouro: nomes, preços de referência e o estoque de cada conta.

// preço de referência em gemas (menor anúncio no Mercado em 12/11/2026) e nome de cada item
const ITEM_INFO = {
  70000: { nome: 'Boss Token', gemas: 3 },
  70011: { nome: 'Frag. de Chave', gemas: 240 },
  70013: { nome: 'Frag. de Bicicleta', gemas: 153 },
  70012: { nome: 'Frag. de Shiny Stone', gemas: 99 },
  70014: { nome: 'Frag. de Mega', gemas: 119 },
  70015: { nome: 'Frag. de Mega Shiny', gemas: 650 },
  70017: { nome: 'Frag. de Ovo Shiny', gemas: 1749 },
  70095: { nome: 'Safari Ticket', gemas: 300 },
  70090: { nome: 'Mystic Ticket', gemas: null },
  40530: { nome: 'Peça de TM AoE', gemas: 315 },
  59194: { nome: 'Frag. de Z-Move', gemas: 163 },
};
const TAXA_ITEM = 0.15;

function valorGemas(itens) {
  let v = 0;
  for (const [k, n] of Object.entries(itens || {})) v += (ITEM_INFO[k]?.gemas || 0) * n;
  return Math.round(v * (1 - TAXA_ITEM)); // o que sobra vendendo, já sem a comissão
}
const listaItens = (itens) => Object.entries(itens || {})
  .filter(([k, n]) => n > 0 && ITEM_INFO[k])
  .map(([k, n]) => ({ nome: ITEM_INFO[k].nome, n, gemas: ITEM_INFO[k].gemas }));

// pedras de evolução: nome e menor anúncio em ouro (12/11/2026)
const PEDRAS = {
  2: ['Ancient Stone', 135000], 23: ['Cocoon Stone', 4998], 28: ['Crystal Stone', null], 31: ['Darkness Stone', 5000],
  40: ['Earth Stone', 20000], 45: ['Enigma Stone', 92069], 49: ['Feather Stone', 99998], 53: ['Fire Stone', 84998],
  66: ['Heart Stone', 108000], 71: ['Ice Stone', 79999], 76: ['Leaf Stone', 14500], 87: ['Metal Stone', 9700],
  106: ['Punch Stone', 100065], 109: ['Rock Stone', 69000], 133: ['Thunder Stone', 125000], 139: ['Venom Stone', 83928],
  142: ['Water Stone', 114999], 209: ['Sun Stone', 92898],
};

// ---------- itens de cada conta (telas Início e Contas) ----------
// farm: bolas, revives e poções (estado: 'zero' acabou · 'low' acabando · 'usa' a automação usa)
// vend: o que vende no Mercado, do mais valioso pro menos
function itensDaConta(id) {
  const i = tileInfo[id] || {};
  const farm = [];
  const horas = window.bolasPorHora && bolasPorHora(id) > 0 ? bolasTotalUsadas(i) / bolasPorHora(id) : null;
  for (const b of i.bolas || []) {
    if (!(b.qtd > 0 || (b.usa && i.autoBola))) continue;
    const est = b.usa && b.qtd === 0 ? 'zero' : b.usa && horas != null && horas < 3 ? 'low' : b.usa ? 'usa' : '';
    farm.push({ nome: b.nome.replace(/ Ball$/, ''), nomeLongo: b.nome, qtd: b.qtd, est, tipo: 'bola' });
  }
  for (const tipo of ['revive', 'pocao']) {
    const lista = (i.suprimentos || []).filter(x => x.tipo === tipo);
    const comEstoque = lista.filter(x => x.qtd > 0);
    if (!comEstoque.length && lista.some(x => x.usa)) {
      farm.push({ nome: tipo === 'revive' ? 'Revives' : 'Poções', nomeLongo: tipo === 'revive' ? 'Revives' : 'Poções', qtd: 0, est: 'zero', tipo });
      continue;
    }
    for (const x of comEstoque) {
      farm.push({ nome: x.nome.replace(/ Potion$/, ' Pot'), nomeLongo: x.nome, qtd: x.qtd, est: x.usa && x.qtd < 20 ? 'low' : x.usa ? 'usa' : '', tipo });
    }
  }
  const vend = [];
  for (const [k, inf] of Object.entries(ITEM_INFO)) {
    const n = Number((i.items || {})[k] || 0);
    if (n > 0) vend.push({ nome: inf.nome, n, gemas: inf.gemas ? Math.round(inf.gemas * n * (1 - TAXA_ITEM)) : 0 });
  }
  for (const [k, [nome, ouro]] of Object.entries(PEDRAS)) {
    const n = Number((i.pedras || {})[k] || 0);
    if (n > 0) vend.push({ nome, n, gemas: 0, ouro: ouro ? Math.round(ouro * n * (1 - TAXA_ITEM)) : 0 });
  }
  vend.sort((a, b) => (b.gemas - a.gemas) || ((b.ouro || 0) - (a.ouro || 0)));
  return {
    farm, vend, vendGemas: vend.reduce((t, x) => t + x.gemas, 0),
    ultraDura: horas, autoUltra: reporLiga('bola'),
    usaUltra: (i.bolas || []).some(b => b.usa && /^ultra/i.test(b.nome)),
  };
}
window.itensDaConta = itensDaConta;
