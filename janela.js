// Onde a janela do Z Deck abre: no lugar e do tamanho em que ficou, sempre dentro de uma tela que ainda existe.
const MIN = { width: 720, height: 520 }, PADRAO = { width: 1600, height: 950 };
// g: o que foi guardado ({x, y, width, height, max}) ou null; telas: áreas úteis dos monitores, a principal primeiro
function onde(g, telas) {
  const n = (v) => Number.isFinite(v), t0 = telas[0], dentro = (v, a, b) => Math.max(a, Math.min(v, Math.max(a, b)));
  const boa = g && n(g.width) && n(g.height), comLugar = boa && n(g.x) && n(g.y);
  // a tela onde ela estava: a que mais cobre a barra do título (sem ela, não dá para arrastar)
  const cobre = (t) => Math.max(0, Math.min(g.x + g.width, t.x + t.width) - Math.max(g.x, t.x)) * (g.y >= t.y - 10 && g.y < t.y + t.height - 30 ? 1 : 0);
  const tela = comLugar ? telas.filter((t) => cobre(t) >= 100).sort((a, b) => cobre(b) - cobre(a))[0] : null, t = tela || t0;
  const width = Math.round(dentro(boa ? g.width : PADRAO.width, MIN.width, t.width)), height = Math.round(dentro(boa ? g.height : PADRAO.height, MIN.height, t.height));
  const r = { width, height, max: !!g?.max };
  if (tela) Object.assign(r, { x: Math.round(dentro(g.x, t.x, t.x + t.width - width)), y: Math.round(dentro(g.y, t.y, t.y + t.height - height)) });
  return r; // sem x e y, o Windows centraliza na tela principal
}
module.exports = { onde, MIN };
