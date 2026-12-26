// Precificador (docs/testes/precificador.md). Rodar: node testes/precos.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), D = path.join(__dirname, '..'), le = (f) => fs.readFileSync(path.join(D, f), 'utf8').replace(/\r\n/g, '\n');
const C = require('../src/ferramentas/precos/conta.js'), DIA = 864e5, HOJE = 1.8e12;
const T = {}, sorte = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const eu = { nv: 3000, pot: 5, nota: 7.8, sh: false, z: true, aoe: true }, v = (p, o = {}) => ({ ...eu, em: HOJE - DIA, p, ...o });
const muitas = (n, centro, s = 3) => { const r = sorte(s); return Array.from({ length: n }, () => v(Math.round(centro * (1 + (r() - .5) * .4)), { nv: 2700 + r() * 600, nota: 7.5 + r() * .6, em: HOJE - r() * 30 * DIA })); };
const P = (l, a = []) => C.precificar(eu, l, a, HOJE);
T['34 vendas perto de 18.500 dão um preço perto disso'] = () => { const r = P(muitas(34, 18500)); return !r.poucas && Math.abs(r.preco / 18500 - 1) < .08 && r.de <= r.preco && r.preco <= r.ate; };
T['rápido < bom < sem pressa'] = () => { const o = P(muitas(34, 18500)).opcoes; return o.length === 3 && o[0][1] < o[1][1] && o[1][1] < o[2][1]; };
T['uma venda absurda (1 ou 1 bilhão) quase não mexe no preço'] = () => { const l = muitas(20, 1000), a = P(l).preco; return [1, 1e9].every((x) => Math.abs(P([...l, v(x)]).preco / a - 1) < .06); };
T['Pokémon bem diferentes não puxam o preço'] = () => { const l = muitas(12, 1000), a = P(l).preco; return P([...l, ...Array.from({ length: 200 }, () => v(9e4, { nv: 200, nota: 4, pot: 2 }))]).preco === a; };
T['Shiny e comum nunca se misturam'] = () => P(muitas(20, 1000).map((x) => ({ ...x, sh: true }))).preco === null;
T['venda nova pesa mais que a de um mês'] = () => P([...Array(6).fill(v(1000, { em: HOJE })), ...Array(6).fill(v(2000, { em: HOJE - 29 * DIA }))]).preco < 1500;
T['parecido mais barato à venda: o seu fica logo abaixo dele'] = () => { const l = muitas(34, 18500), r = P(l), q = P(l, [v(r.preco - 300)]); return q.preco < r.preco - 299 && q.preco >= q.de && q.cede; };
T['anúncio barato demais não derruba o preço além do comum'] = () => { const q = P(muitas(34, 18500), [v(500)]); return q.preco === q.de; };
T['anúncio de um bem diferente é ignorado'] = () => P(muitas(34, 18500), [v(500, { nv: 100, nota: 4 })]).barato === null;
T['menos de 5 parecidas: avisa e dá um preço só'] = () => { const r = P([v(2050), v(1950)]); return r.poucas && r.preco >= 1950 && r.preco <= 2050 && r.opcoes.length === 0; };
T['uma venda só'] = () => { const r = P([v(777)]); return r.preco === 777 && r.poucas; };
T['nenhuma venda, ou só de outro tipo: sem preço e sem erro'] = () => [P([]), P([v(9, { nv: 5, nota: 1 })]), P([v(0), v(-5), v(NaN)])].every((r) => r.preco === null && !r.opcoes.length);
T['preços de 1 a 3 Gemas não repetem opção nem chegam a 0'] = () => { const r = P([1, 1, 1, 2, 2, 3].map((p) => v(p)), [v(1)]), o = r.opcoes.map((x) => x[1]); return r.preco >= 1 && new Set(o).size === o.length && o.every((x) => x >= 1); };
T['todas iguais: uma opção só'] = () => P(Array(8).fill(v(500))).opcoes.length === 1;
T['sem nota, Z-Move ou AoE nos dados: ainda calcula'] = () => { const l = muitas(10, 800).map(({ em, p, nv, pot, sh }) => ({ em, p, nv, pot, sh })); return P(l).preco > 600; };
T['logo abaixo: sempre menor, sempre inteiro'] = () => [2, 10, 100, 1000, 18850, 10000, 100000].every((x) => { const y = C.abaixoDe(x); return y < x && y >= x * .5 && Number.isInteger(y); }) && C.abaixoDe(1) === 1;
T['diferença em palavras'] = () => C.diferenca(eu, v(1)) === 'Igual ao seu' && C.diferenca(eu, v(1, { nota: 7.6, nv: 3060, z: false })) === 'Nota 0,2 menor, nível 60 acima, sem Z-Move';

// ---- leitura do Mercado, com o código de verdade e um jogo de mentira
const ESP = { id: 151, n: 'Mew' }, venda = (i, o = {}, f = {}) => ({ em: HOJE - i * 1e6, tipo: 'pokemon', descricao: 'Mew', moeda: 'orb', bruto: 100 + i, comprador: 'x' + i, pokemonId: i, ficha: { speciesId: 151, level: 100, potencia: 3, quality: 1, ivs: {}, shiny: false, ...f }, ...o });
function abrir(responde) {
  const enviados = [], pausas = [], c = { console, Promise, Object, Array, Number, String, Date, Set, Map, Math, JSON, setTimeout, clearTimeout, window: {}, PVP_PEDIDOS: {}, pokeViews: { a: {} }, sleep: async (ms) => { pausas.push(ms); }, runIn: async (_w, _f, { fichas }) => fichas.map(() => [6, null]) };
  vm.createContext(c); vm.runInContext(le('src/app/dados/precos.js'), c);
  c.window.pedirPvp = async (_id, q, arg) => { const p = c.PVP_PEDIDOS[q](arg); enviados.push(p.msg); return responde(p.msg, enviados.length); };
  return { ler: (sh = false) => c.window.lerVendas('a', ESP, sh), ads: (pk) => c.window.lerAnuncios('a', ESP, pk), enviados, pausas, c };
}
const paginas = (total, tam) => (m) => { const l = Array.from({ length: total }, (_, i) => venda(i)).slice(m.pagina * tam, (m.pagina + 1) * tam); return { linhas: l, temMais: (m.pagina + 1) * tam < total }; };
T['lê todas as páginas, qualquer que seja o tamanho, com pausa entre elas'] = async () => { for (const [n, t] of [[95, 30], [60, 20], [7, 50]]) { const j = abrir(paginas(n, t)), r = await j.ler(); if (r.linhas.length !== n || r.corte || j.enviados.length !== Math.ceil(n / t) || j.pausas.length !== j.enviados.length - 1 || j.pausas.some((p) => p < 400)) return false; } return true; };
T['jogo que não diz se tem mais: para na página vazia'] = async () => { const f = paginas(40, 20), j = abrir((m) => ({ linhas: f(m).linhas })), r = await j.ler(); return r.linhas.length === 40 && j.enviados.length === 3; };
T['jogo que repete a mesma página: para e não conta em dobro'] = async () => { const j = abrir(() => ({ linhas: Array.from({ length: 20 }, (_, i) => venda(i)), temMais: true })), r = await j.ler(); return r.linhas.length === 20 && j.enviados.length === 2; };
T['muitas vendas: para no limite e avisa'] = async () => { const j = abrir(paginas(5000, 20)), r = await j.ler(); return r.corte && j.enviados.length <= 15; };
T['espécie muito vendida: completa com os de maior nível e nota, nunca pela ordem de preço'] = async () => { const f = paginas(5000, 30), j = abrir((m) => ({ ...f(m), linhas: f(m).linhas.map((x) => ({ ...x, em: x.em - (m.ordem === 'nivel' ? 1 : m.ordem === 'nota' ? 2 : 0) })) })), r = await j.ler(), o = j.enviados.map((m) => m.ordem); return r.corte && r.linhas.length === 450 && ['recentes', 'nivel', 'nota'].map((x) => o.filter((y) => y === x).length).join() === '9,3,3'; };
T['espécie pouco vendida: só lê as recentes'] = async () => { const j = abrir(paginas(95, 30)); await j.ler(); return j.enviados.every((m) => m.ordem === 'recentes'); };
T['leilão, conta banida, ouro, outra espécie e Shiny ficam de fora'] = async () => { const j = abrir(() => ({ temMais: false, linhas: [venda(1), venda(2, { leilao: true }), venda(3, {}, { leilao: true }), venda(4, { contaBanida: true }), venda(5, { moeda: 'gold' }), venda(6, { descricao: 'Mewtwo' }, { speciesId: 150 }), venda(7, {}, { shiny: true }), venda(8, { bruto: null }), { tipo: 'deposito' }] })); return (await j.ler()).linhas.length === 1; };
T['sem a espécie na ficha, vale o nome exato'] = async () => { const j = abrir(() => ({ temMais: false, linhas: [venda(1, {}, { speciesId: undefined }), venda(2, { descricao: 'Mewtwo' }, { speciesId: undefined })] })); return (await j.ler()).linhas.length === 1; };
T['conta desconectada: devolve o motivo'] = async () => (await abrir(() => ({ error: 'a conta está desconectada' })).ler()).error === 'a conta está desconectada';
T['caiu no meio: usa o que já veio e marca'] = async () => { const f = paginas(95, 30), r = await abrir((m, n) => n > 2 ? { error: 'o jogo não respondeu' } : f(m)).ler(); return r.linhas.length === 60 && r.corte; };
T['a mesma conta nunca faz dois pedidos ao mesmo tempo'] = async () => { let agora = 0, max = 0; const j = abrir(async () => { max = Math.max(max, ++agora); await new Promise((r) => setTimeout(r, 5)); agora--; return { linhas: [], temMais: false }; }); await Promise.all([j.ler(), j.ler(true), j.ads({ level: 100 })]); return max === 1 && j.enviados.length === 3; };
T['anúncios: só parecidos, em Gemas, sem o seu próprio'] = async () => { const an = (id, o = {}, f = {}) => ({ id, tipo: 'pokemon', moeda: 'orb', preco: 50, vendedor: 'n', ficha: { id: id * 10, speciesId: 151, level: 100 }, ...o, ...f }); const j = abrir(() => ({ linhas: [an(1), an(2, { moeda: 'gold' }), an(3, { ficha: { id: 30, speciesId: 150 } }), an(4)] })), r = await j.ads({ id: 40, level: 100, potencia: 3 }), m = j.enviados[0]; return r.anuncios.length === 1 && r.anuncios[0].id === 1 && m.nivelMin === 70 && m.nivelMax === 142 && m.notaMin === '5.2' && m.ordem === 'baratos'; };
T['anúncios fora do ar: ainda dá o preço pelas vendas'] = async () => { const r = await abrir(() => ({ error: 'x' })).ads({ level: 100 }); return r.anuncios === null && r.alvo.nv === 100; };
T['só saem pedidos de leitura'] = async () => { const j = abrir(paginas(10, 5)); await j.ler(); await j.ads({ level: 9 }); return new Set(j.enviados.map((m) => m.t)).size === 2 && j.enviados.every((m) => ['market.historicoGlobal', 'market.listar'].includes(m.t)); };
// ---- a resposta certa para o pedido certo (gancho dentro da página do jogo)
T['resposta de outro pedido do Mercado vai para o jogo, não para o Precificador'] = () => {
  const t = le('src/pontes/poke-preload.js'), i = t.indexOf('const pedidos = (ev) => {'), corpo = t.slice(i, t.indexOf('\n    };', i) + 7), c = { window: {}, JSON, Object }; vm.createContext(c); vm.runInContext(corpo + ';window.f = pedidos', c);
  let recebi = null, paradas = 0; const pede = () => { recebi = null; c.window.__plEspera = [{ t: 'market', tem: ['linhas'], so: { aba: 'historicoGlobal', seq: 9 }, ok: (m) => { recebi = m; } }]; }, chega = (m) => c.window.f({ data: JSON.stringify(m), stopImmediatePropagation: () => { paradas++; } });
  pede(); chega({ t: 'market', aba: 'vitrine', linhas: [] }); chega({ t: 'market', aba: 'historicoGlobal', seq: 3, linhas: [] }); chega({ t: 'market', aba: 'medias' }); if (recebi || paradas) return false;
  chega({ t: 'market', aba: 'historicoGlobal', seq: 9, linhas: [1] }); return recebi?.linhas.length === 1 && paradas === 1 && !c.window.__plEspera.length;
};
(async () => { let ruim = 0; for (const [n, f] of Object.entries(T)) { let ok = false, e = ''; try { ok = await f(); } catch (x) { e = ' ' + (x.stack || x).toString().slice(0, 300); } if (!ok) ruim++; console.log(`${ok ? 'ok   ' : 'FALHA'} ${n}${e}`); } console.log(`${Object.keys(T).length - ruim} de ${Object.keys(T).length}`); process.exit(ruim ? 1 : 0); })();
