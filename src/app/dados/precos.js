// Dados do Precificador, pela conexão de uma conta aberta: as vendas dos últimos 30 dias (a tabela de preços do próprio
// Mercado) e os anúncios de agora. Só leitura: daqui não sai compra, venda nem anúncio.
// Espécie muito vendida enche as páginas recentes de Pokémon fracos e baratos: aí o resto vem dos de maior nível e de maior
// nota. Nunca pela ordem de preço, que puxaria a conta para um lado.
const PRECOS_LEITURAS = [['recentes', 9], ['nivel', 3], ['nota', 3]], PRECOS_LINHAS = 260, PRECOS_PAUSA = 450;
let precosSeq = 9e8; // bem longe da contagem do jogo, para a resposta nunca ser confundida com a dele
Object.assign(PVP_PEDIDOS, {
  vendas: ({ busca, pagina, sh, ordem }) => { const seq = ++precosSeq; return { msg: { t: 'market.historicoGlobal', pagina, seq, tipo: 'pokemon', moeda: 'orb', busca, ordem, ...(sh ? { soShiny: 1 } : {}) }, t: 'market', tem: ['linhas'], so: { aba: 'historicoGlobal', seq }, ms: 12e3 }; },
  anuncios: ({ especie, sh, faixas }) => ({ msg: { t: 'market.listar', tipo: 'pokemon', moeda: 'orb', busca: '', ordem: 'baratos', criterios: [], elementos: [], tiposUnidos: true, categoria: '', soShiny: !!sh, soP5: false, soMega: false, soLendario: false, soTmElemental: false, soTmAoe: false, semOutland: false,
    ...faixas, pagina: 0, especieId: especie }, t: 'market', tem: ['linhas'], so: { aba: 'vitrine' }, ms: 12e3 }),
});
// nota de cada ficha e se o Mercado a aceita, pela conta pública do próprio jogo
async function pageNotas({ fichas, esp }) {
  const N = await import('/shared/nota-pokemon.mjs'), mapa = new Map([[esp.id, esp]]);
  return fichas.map((f) => { try { const n = N.notaDePokemon(f, esp); return [Number.isFinite(n) ? n : null, N.motivoNaoAnunciavel({ ...f, speciesId: esp.id }, mapa)]; } catch { return [null, null]; } });
}
const fichaCurta = (f) => ({ level: f.level, potencia: f.potencia, quality: f.quality ?? f.qualidade, shiny: !!f.shiny, ivs: f.ivs, iv: f.iv ?? f.ivTotal, refino: f.refino });
const linhaCurta = (f, nota) => ({ nv: Number(f.level) || 0, pot: Number(f.potencia) || undefined, nota: nota ?? undefined, sh: !!f.shiny, ...('tmElemental' in f ? { z: !!f.tmElemental } : {}), ...('tmAoe' in f ? { aoe: !!f.tmAoe } : {}) });
const comNotas = async (id, fichas, esp) => { try { return await runIn(pokeViews[id], pageNotas, { fichas: fichas.map(fichaCurta), esp }, 15e3); } catch { return fichas.map(() => [null, null]); } };
// um pedido por vez em cada conta, com pausa: a leitura não pode parecer uma enxurrada para o jogo
const precosFila = {};
const naFila = (id, f) => { const p = (precosFila[id] || Promise.resolve()).catch(() => {}).then(f); precosFila[id] = p; return p; };

window.lerVendas = (id, esp, sh) => naFila(id, async () => {
  const vistas = new Set(), l = []; let porPagina = 0, paginas = 0, corte = false;
  // uma página; volta true quando não há mais o que ler nesta ordem
  const ler = async (ordem, pagina) => {
    if (paginas) await sleep(PRECOS_PAUSA);
    const r = await window.pedirPvp(id, 'vendas', { busca: esp.n, pagina, sh, ordem });
    if (r.error) return r;
    const linhas = Array.isArray(r.linhas) ? r.linhas : []; paginas++; porPagina = Math.max(porPagina, linhas.length);
    let novas = 0;
    for (const x of linhas) {
      const k = `${x.em}|${x.bruto}|${x.pokemonId ?? x.ficha?.id ?? ''}|${x.comprador ?? ''}`; if (vistas.has(k)) continue; vistas.add(k); novas++;
      const f = x.ficha; if (!f || x.leilao === true || f.leilao === true || x.contaBanida === true) continue; // leilão de conta banida não é preço de mercado
      if (x.moeda && x.moeda !== 'orb') continue;
      if (f.speciesId != null ? Number(f.speciesId) !== esp.id : String(x.descricao || '').trim().toLowerCase() !== esp.n.toLowerCase()) continue; // "Mew" também acha Mewtwo
      if (sh !== !!f.shiny || !(Number(x.bruto) > 0)) continue;
      l.push([f, Number(x.bruto), Number(new Date(x.em)) || Date.now()]);
    }
    return !linhas.length || r.temMais === false || (ordem === 'recentes' && !novas);
  };
  for (const [ordem, maximo] of PRECOS_LEITURAS) {
    let fim = false; const antes = l.length;
    for (let pagina = 0; pagina < maximo && l.length - antes < PRECOS_LINHAS && !fim; pagina++) {
      fim = await ler(ordem, pagina);
      if (fim.error) { if (!paginas) return fim; corte = true; break; } // o que já veio serve
    }
    if (fim) break; // leu tudo, ou o jogo parou de responder
    corte = true;
  }
  const notas = await comNotas(id, l.map((x) => x[0]), esp);
  return { em: Date.now(), corte, porPagina, paginas, linhas: l.map(([f, p, em], i) => ({ em, p, ...linhaCurta(f, notas[i][0]) })) };
});
window.lerAnuncios = (id, esp, pk) => naFila(id, async () => {
  const [[calc, m]] = await comNotas(id, [pk], esp), nota = calc ?? pk.nota ?? null, motivo = calc == null && m === 'nota' ? null : m, nv = Number(pk.level) || 1;
  // só a vizinhança dele: os mais baratos da espécie inteira quase nunca são parecidos
  const faixas = { nivelMin: Math.max(1, Math.floor(nv * .7)), nivelMax: Math.ceil(nv * 1.42), ...(nota != null ? { notaMin: Math.max(0, nota - .8).toFixed(1), notaMax: Math.min(10, nota + .9).toFixed(1) } : {}) };
  const alvo = linhaCurta(pk, nota), r = await window.pedirPvp(id, 'anuncios', { especie: esp.id, sh: !!pk.shiny, faixas });
  if (r.error) return { alvo, motivo, anuncios: null };
  const l = (r.linhas || []).filter((a) => a.tipo === 'pokemon' && a.ficha && Number(a.ficha.speciesId) === esp.id && a.moeda === 'orb' && a.preco > 0 && (pk.id == null || a.ficha.id !== pk.id)).slice(0, 40);
  const notas = await comNotas(id, l.map((a) => a.ficha), esp);
  return { alvo, motivo, anuncios: l.map((a, i) => ({ id: a.id, p: Number(a.preco), vend: String(a.vendedor ?? ''), ...linhaCurta(a.ficha, notas[i][0]) })) };
});
