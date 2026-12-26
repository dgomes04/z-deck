// Troca automática de hunt (docs/testes/hunt.md). Rodar: node testes/hunt.test.js
// O código do app é o de verdade; o jogo é de mentira e o relógio anda sob comando. PL_CODIGO=<pasta> testa outra versão.
const fs = require('fs'), path = require('path'), vm = require('vm');
const COD = process.env.PL_CODIGO || path.join(__dirname, '..'), MIN = 60e3;
const TYR = { id: 1, nome: 'Mega Tyranitar', level: 3067 }, SUB = { id: 2, nome: 'Gengar', level: 1200 };

function abrir({ contas, leve = {} }) {
  let agora = 1e12; const logs = [], idas = [], jogo = {}, timers = [];
  const cfg = { settings: { pokeAccounts: contas } };
  const c = {
    console, Promise, Object, JSON, Math, String, Number, Set, Map, parseFloat, isNaN, cfg, save() {}, sleep: async () => {},
    Date: class extends Date { static now() { return agora; } constructor(...a) { super(...(a.length ? a : [agora])); } },
    setInterval: (f, ms) => { timers.push({ f, ms }); }, setTimeout: (f) => { f(); }, pokeViews: {}, tileInfo: {}, avisar() {}, blog: (t) => logs.push(t),
    withLock: async (_w, f) => f(), withDesktop: async (w, f) => { const j = jogo[w.id]; j.abriu = (j.abriu || 0) + 1; await j.aoAbrir?.(); return f(); }, comTelaDoJogo: async (_w, f) => f(), leveLigado: (w) => !!leve[w.id],
  };
  c.window = c;
  // a melhor hunt depende do Pokémon em campo, como na /hunt de verdade
  const melhor = (p) => (p.id === TYR.id ? 'Vespiquen' : p.id === SUB.id ? 'Monferno' : 'Buizel');
  c.runIn = async (w, fn, arg) => {
    const j = jogo[w.id], n = fn.name, P = j.campo;
    if (n === 'pageHuntLevel') return P ? P.level : null;
    if (n === 'pageCampo') return P ? { ...P } : null;
    if (n === 'pageReadBestHunt') { if (!P) return { error: 'botão /hunt não apareceu' }; const m = melhor(P); return { rows: [{ name: m, region: 'Sinnoh', val: '3,3 bi', ok: true }, { name: j.hunt, region: 'Sinnoh', val: '1 bi', ok: true }], current: j.hunt, pk: { ...P } }; }
    if (n === 'pageGoHunt' || n === 'pageGoHuntLeve') { if (j.combate) return { busy: true, msg: 'pokémon em combate?' }; idas.push(`${w.id}:${j.hunt}>${arg.name}`); j.hunt = arg.name; return { ok: true }; }
    if (n === 'pageCombatState') return { found: true, locked: !!j.combate };
    throw new Error('página sem ' + n);
  };
  for (const a of contas) { c.pokeViews[a.id] = { id: a.id }; jogo[a.id] = { campo: { ...TYR }, hunt: 'Vespiquen' }; }
  const src = fs.readFileSync(path.join(COD, 'src/app/contas/hunt.js'), 'utf8').replace(/\(async function huntInit[\s\S]*$/, '') + '\nwindow.T = { huntTick, huntState, huntCheckAccount };';
  vm.runInNewContext(src, c);
  return { jogo, idas, logs, cfg, c, st: c.T.huntState, andar: async (ms, passo = 10e3) => { for (let t = 0; t < ms; t += passo) { agora += passo; await c.T.huntTick(); } }, conferir: (id) => c.T.huntCheckAccount(id, true) };
}
let ok = 0, ruim = 0;
const teste = async (nome, f) => { try { await f(); ok++; } catch (e) { ruim++; console.log('FALHOU', nome, '\n   ', e.message); } };
const igual = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} esperava ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const uma = (o = {}) => abrir({ contas: [{ id: 'poke', name: 'C1', focus: 'xp', ...o }], leve: o.leve ? { poke: 1 } : {} });

(async () => {
  await teste('1 outro Pokémon entra por 3 min: a hunt não muda', async () => { const x = uma(); await x.andar(20 * MIN); x.jogo.poke.campo = { ...SUB }; await x.andar(3 * MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(60 * MIN); igual(x.idas, []); });
  await teste('2 o mesmo no modo leve', async () => { const x = uma({ leve: true }); await x.andar(20 * MIN); x.jogo.poke.campo = { ...SUB }; await x.andar(3 * MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(180 * MIN); igual(x.idas, []); });
  await teste('3 modo leve: o substituto está em campo bem na hora da conferência', async () => { const x = uma({ leve: true }); await x.andar(5 * MIN); x.st.poke.next = 0; x.jogo.poke.campo = { ...SUB }; await x.andar(2 * MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(180 * MIN); igual(x.idas, []); });
  await teste('4 o substituto entra enquanto o jogo abre para ler', async () => { const x = uma({ leve: true }); await x.andar(5 * MIN); x.jogo.poke.aoAbrir = () => { x.jogo.poke.campo = { ...SUB }; }; x.st.poke.next = 0; await x.andar(10e3); x.jogo.poke.aoAbrir = null; await x.andar(MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(180 * MIN); igual(x.idas, []); });
  await teste('5 troca de verdade: depois de 10 min vai para a hunt do novo', async () => { const x = uma(); await x.andar(20 * MIN); x.jogo.poke.campo = { ...SUB }; await x.andar(9 * MIN); igual(x.idas, [], 'antes'); await x.andar(3 * MIN); igual(x.idas, ['poke:Vespiquen>Monferno']); });
  await teste('6 troca de verdade no modo leve', async () => { const x = uma({ leve: true }); await x.andar(20 * MIN); x.jogo.poke.campo = { ...SUB }; await x.andar(13 * MIN); igual(x.idas, ['poke:Vespiquen>Monferno']); });
  await teste('7 conferir na mão vale na hora', async () => { const x = uma(); await x.andar(20 * MIN); x.jogo.poke.campo = { ...SUB }; await x.conferir('poke'); igual(x.idas, ['poke:Vespiquen>Monferno']); });
  await teste('8 subiu de nível: confere na hora', async () => { const x = uma(); await x.andar(20 * MIN); const n = x.jogo.poke.abriu; x.jogo.poke.campo.level++; x.st.poke.next = 1e13; await x.andar(2 * MIN); igual(x.jogo.poke.abriu, n + 1); });
  await teste('9 troca na fila e o Pokémon muda antes de sair: não vai', async () => {
    const x = uma(); x.jogo.poke.hunt = 'Squirtle'; x.jogo.poke.combate = true; await x.andar(3 * MIN); igual(!!x.st.poke.pending, true, 'na fila');
    x.jogo.poke.campo = { ...SUB }; x.jogo.poke.combate = false; await x.andar(5 * MIN); igual(x.idas, [], 'com o substituto'); x.jogo.poke.campo = { ...TYR }; await x.andar(2 * MIN); igual(x.idas, ['poke:Squirtle>Vespiquen']);
  });
  await teste('10 decisão feita na mão para um, e ele sai: não leva o outro', async () => {
    const x = uma(); await x.andar(20 * MIN); x.jogo.poke.campo = { ...SUB }; x.jogo.poke.combate = true; await x.conferir('poke'); x.jogo.poke.campo = { ...TYR }; x.jogo.poke.combate = false; await x.andar(60 * MIN); igual(x.idas, []); igual(x.jogo.poke.hunt, 'Vespiquen');
  });
  await teste('11 app abre com o substituto em campo: lembra do de sempre', async () => { const x = uma({ huntPk: 1 }); x.jogo.poke.campo = { ...SUB }; await x.andar(5 * MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(60 * MIN); igual(x.idas, []); });
  await teste('12 entra e sai várias vezes: o tempo recomeça', async () => { const x = uma(); await x.andar(20 * MIN); for (let i = 0; i < 6; i++) { x.jogo.poke.campo = { ...SUB }; await x.andar(6 * MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(2 * MIN); } igual(x.idas, []); });
  await teste('13 ninguém em campo: não decide nada', async () => { const x = uma(); await x.andar(20 * MIN); x.jogo.poke.campo = null; await x.andar(30 * MIN); x.jogo.poke.campo = { ...TYR }; await x.andar(30 * MIN); igual(x.idas, []); });
  await teste('14 quatro contas, trocas embaralhadas: cada uma só com a sua', async () => {
    const contas = [1, 2, 3, 4].map((n) => ({ id: n === 1 ? 'poke' : 'poke-' + n, name: 'C' + n, focus: 'xp' })), x = abrir({ contas, leve: { 'poke-2': 1, 'poke-3': 1 } });
    x.jogo['poke-2'].campo = { id: 2, nome: 'Blastoise', level: 2023 }; x.jogo['poke-2'].hunt = 'Chimchar'; x.jogo['poke-4'].campo = { id: 9, nome: 'Charizard', level: 2125 }; x.jogo['poke-4'].hunt = 'Wormadam';
    await x.andar(90 * MIN); igual(x.idas.sort(), ['poke-2:Chimchar>Monferno', 'poke-4:Wormadam>Buizel']); igual(x.jogo.poke.hunt, 'Vespiquen'); igual(x.jogo['poke-3'].hunt, 'Vespiquen');
  });
  await teste('15 o registro diz para qual Pokémon foi a conta', async () => { const x = uma(); x.jogo.poke.hunt = 'Squirtle'; await x.andar(3 * MIN); igual(x.logs.some((l) => /Mega Tyranitar/.test(l)), true, x.logs.join(' | ')); });
  await teste('16 hunt manual: nunca troca', async () => { const x = uma({ focus: 'off' }); x.jogo.poke.campo = { ...SUB }; await x.andar(60 * MIN); igual(x.idas, []); });
  console.log(`${ok} de ${ok + ruim} passaram`); process.exit(ruim ? 1 : 0);
})();
