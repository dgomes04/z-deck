// O que o Z Deck pode e não pode fazer no jogo (docs/testes/regras-do-jogo.md). Rodar: node testes/regras-do-jogo.test.js
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), Module = require('module'), D = path.join(__dirname, '..');
const le = (f) => fs.readFileSync(path.join(D, f), 'utf8').replace(/\r\n/g, '\n');
const arquivos = (d) => fs.readdirSync(path.join(D, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(d + '/' + e.name) : /\.(js|html|css)$/.test(e.name) ? [d + '/' + e.name] : []));
const codigo = arquivos('src').filter((f) => !f.includes('/catalogo/')).map((f) => [f, le(f)]);
const trecho = (t, de, ate) => { const i = t.indexOf(de), j = t.indexOf(ate, i); if (i < 0 || j < 0) throw Error('não achei: ' + de); return t.slice(i, j + ate.length); };
// Mercado: leitura, com clique. hunt.select: só o botão "Voltar à hunt" do modo leve, que a pessoa clica.
// Economia: o modo Ultra economia do próprio jogo, ligado pela pessoa
const PODE = ['market.listar', 'market.historicoGlobal', 'hunt.select', 'cliente.economia'];
const T = {};
T['só manda ao jogo mensagens da lista conhecida'] = () => {
  const pode = new Set(PODE), achadas = codigo.flatMap(([f, t]) => [...t.matchAll(/\bt: ?'([a-z][A-Za-z]*(?:\.[A-Za-z.]+)+)'/g)].map((m) => [m[1], f])), fora = achadas.filter(([m]) => !pode.has(m));
  if (fora.length) console.log('       ', fora.map((x) => x.join(' em ')).join(', ')); return !fora.length && achadas.some(([m]) => m === 'market.listar');
};
T['nada do que saiu ficou no código'] = () => {
  const nao = /shop\.buy|chocadeira|treino\.lutar|pvp\.(info|tabela|partida)|ranking\.perfil|rotom|snipe|olccbpdjdkbfgondiiaicmlifhbcggmk|pageReadBoosts|autoRepor|reporLiga|__plLoja|pageChocar|outland\.tier|topcatch\.pedir|hunt\.(auto|melhores)|pageGoHunt|huntTrySwitch|mudarHunt/i;
  const ruins = codigo.map(([f, t]) => [f, f.endsWith('main.js') ? t.replace(trecho(t, 'const APOSENTADAS', 'return c;\n}'), '') : t]).filter(([, t]) => nao.test(t)).map(([f, t]) => `${f}: ${nao.exec(t)[0]}`); if (ruins.length) console.log('       ', ruins.join(', ')); return !ruins.length;
};
T['trocar de hunt só acontece num clique da pessoa'] = () => { const l = codigo.flatMap(([f, t]) => t.split('\n').filter((x) => x.includes("'hunt.select'")).map((x) => [f, x.trim()])); return l.length === 1 && l[0][0].endsWith('poke-preload.js') && l[0][1].startsWith("if (q === 'hunt'"); };
T['a página do Simulador não tem como perguntar ao jogo'] = () => { const p = trecho(le('src/pontes/ferramentas-preload.js'), "exposeInMainWorld('ZDeckPvp'", '});'); return !/pedir/.test(p) && !/pedir\(/.test(le('src/ferramentas/pvp/pvp.js')) && !le('src/principal/main.js').includes("'pvp:pedir'"); };
// ---- configuração de quem atualiza
const carregar = (c) => { const x = { fs: { readFileSync: () => (typeof c === 'string' ? c : JSON.stringify(c)) }, CONFIG: () => 'c', defaultConfig: () => ({ novo: true }), JSON, Array }; vm.createContext(x); vm.runInContext(trecho(le('src/principal/main.js'), 'const APOSENTADAS', 'return defaultConfig(); }\n}') + ';this.r = loadConfig();', x); return JSON.parse(JSON.stringify(x.r)); };
T['atualizar apaga o que era das funções que saíram, e só isso'] = () => {
  const r = carregar({ channels: [1], settings: { repor: { ligado: true }, autoOvos: true, autoUltra: true, snipe: {}, boost: { auto: true, reserva: 5 }, votoAuto: true, farmar: { twitch: true }, pokeMain: 'poke', pokeAccounts: [{ id: 'poke', name: 'A', snipe: true, leve: true, focus: 'off', alvo: 'Larvitar', huntPk: 3 }, null] } });
  return JSON.stringify(r) === JSON.stringify({ channels: [1], settings: { boost: { auto: true, reserva: 5 }, votoAuto: true, farmar: { twitch: true }, pokeMain: 'poke', pokeAccounts: [{ id: 'poke', name: 'A', leve: true }, null] } });
};
T['quem usava a troca de hunt: guarda só o que o aviso precisa, e uma vez'] = () => {
  const r = carregar({ settings: { avisos: { hunt: { pc: true }, shiny: { pc: false } }, pokeAccounts: [{ id: 'poke', focus: 'xp', huntPk: 1 }, { id: 'poke-2', focus: 'pokemon', alvo: 'Larvitar' }, { id: 'poke-3', focus: 'off', alvo: 'X' }, { id: 'poke-4' }] } });
  const certo = { avisos: { shiny: { pc: false } }, pokeAccounts: [{ id: 'poke' }, { id: 'poke-2' }, { id: 'poke-3' }, { id: 'poke-4' }], huntAviso: [{ id: 'poke', modo: 'xp' }, { id: 'poke-2', modo: 'pokemon', alvo: 'Larvitar' }] };
  const depois = carregar(r); delete r.settings.huntAviso; // clicou em Entendi
  return JSON.stringify(depois.settings) === JSON.stringify(certo) && !('huntAviso' in carregar(r).settings);
};
T['configuração vazia, sem contas ou quebrada não trava'] = () => JSON.stringify(carregar({})) === '{}' && JSON.stringify(carregar({ settings: {} })) === '{"settings":{}}' && carregar('{quebr').novo === true;
T['limpa a extensão que saiu e não toca no resto'] = () => {
  const u = fs.mkdtempSync(path.join(os.tmpdir(), 'zdeck-ext-')), velha = 'a'.repeat(32), hunt = 'mhnplloljgchpfpcpbhmcokmnefodjnh', por = (...p) => { const f = path.join(u, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '{}'); }, ha = (...p) => fs.existsSync(path.join(u, ...p));
  const sai = [['extensoes', velha, '1.0_0', 'manifest.json'], ['Partitions', 'poke', 'Local Extension Settings', velha, 'LOG'], ['Partitions', 'poke-2', 'IndexedDB', `chrome-extension_${velha}_0.indexeddb.leveldb`, 'LOG']];
  const fica = [['extensoes', hunt, '2.0_0', 'manifest.json'], ['Partitions', 'poke', 'Local Storage', 'leveldb', 'LOG'], ['Partitions', 'poke', 'Network', 'Cookies'], ['Partitions', 'poke', 'IndexedDB', 'https_pokeidle.io_0.indexeddb.leveldb', 'LOG'], ['Partitions', 'main', 'Local Extension Settings', velha, 'LOG']];
  for (const p of [...sai, ...fica]) por(...p); fs.writeFileSync(path.join(u, 'extensoes', 'estado.json'), JSON.stringify({ fora: { antiga: true }, sem: ['poke-2'] }));
  const antes = Module._load; Module._load = (n, ...r) => (n === 'electron' ? { app: { getPath: () => u }, net: {} } : antes(n, ...r));
  try { const X = require('../src/principal/extensoes.js'); X.arrumar(); X.arrumar(); return sai.every((p) => !ha(...p.slice(0, -1))) && fica.every((p) => ha(...p)) && JSON.stringify(X.estado()) === '{"fora":{},"sem":["poke-2"]}'; } finally { Module._load = antes; fs.rmSync(u, { recursive: true, force: true }); }
};
// ---- Precificador: quando ele lê o Mercado
const precificador = async (pendente) => {
  const lidas = [], els = {}, el = (id) => (els[id] ||= { id, dataset: {}, style: {}, children: [], hidden: false, value: '', textContent: '', innerHTML: '', classList: { add() {}, remove() {} }, setAttribute() {}, focus() {} }), pk = (id) => ({ id, speciesId: 6, especie: 'Charizard', nome: '', level: 100 + id, potencia: 1, quality: 1, ivs: {}, refino: {} });
  const seg = [{ dataset: { v: 'um' }, setAttribute() {} }, { dataset: { v: 'todos' }, setAttribute() {} }]; el('seg').children = seg;
  const w = { ZDeckPrecos: { contas: async () => ['poke', 'poke-2'].map((id) => ({ id, nome: id, pokemons: [1, 2, 3].map(pk) })), vendas: async (...a) => { lidas.push(a); return { linhas: [] }; }, anuncios: async () => ({ alvo: { nv: 100 }, anuncios: [] }), especie: async (p) => ({ ...p, speciesId: p.speciesId || 6, especie: 'Charizard' }), pendente: async () => pendente, aoAnuncio: (f) => { w.anuncio = f; } } };
  const c = { window: w, console, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: el }, navigator: {} }; vm.createContext(c);
  for (const f of ['src/ferramentas/js/ficha.js', 'src/ferramentas/precos/conta.js']) vm.runInContext(le(f).replace(/typeof self !== 'undefined' \? self : globalThis/, 'window'), c);
  vm.runInContext(le('src/ferramentas/precos/precos.js'), c); const calma = () => new Promise((r) => setTimeout(r, 15)); await calma();
  return { lidas, el, calma, clica: async (id, b) => { el(id).onclick({ target: { closest: () => b } }); await calma(); }, w };
};
T['Precificador: abrir, trocar de conta e de aba não lê o Mercado'] = async () => { const p = await precificador(); const a = !p.lidas.length && !p.el('esc').hidden; await p.clica('contas', { dataset: { id: 'poke-2' } }); await p.clica('seg', { dataset: { v: 'todos' } }); return a && !p.lidas.length && p.el('ler').textContent === 'Avaliar estes 3' && !p.el('ler').hidden; };
T['Precificador: lê só o Pokémon clicado, ou os da lista ao apertar o botão'] = async () => { const p = await precificador(); await p.clica('fila', { dataset: { i: '1' } }); if (p.lidas.length !== 1) return false; await p.clica('seg', { dataset: { v: 'todos' } }); if (p.lidas.length !== 1) return false; await p.clica('ler', {}); return p.lidas.length > 1 && p.lidas.length <= 4; };
T['Precificador: colar a ficha espera o botão'] = async () => { const p = await precificador(); p.el('ct').value = '- Espécie: Charizard (#6)\n- Nível: 100\n- Potência: P1\n- Qualidade: 1.1\n- TM AoE: não'; p.el('colar').hidden = false; p.el('ct').oninput(); await new Promise((r) => setTimeout(r, 400)); if (p.lidas.length) return false; await p.clica('cv', {}); return p.lidas.length === 1; };
T['Precificador: o Avaliar do Mercado continua valendo como clique'] = async () => { const p = await precificador({ id: 9, preco: 10, ficha: { speciesId: 6, level: 5 } }); return p.lidas.length === 1; };
(async () => { let ruins = 0; for (const [n, f] of Object.entries(T)) { let ok; try { ok = await f(); } catch (e) { console.log(e.stack.split('\n').slice(0, 3).join('\n')); } if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', n); } console.log(ruins ? `${ruins} falharam` : `${Object.keys(T).length} testes passaram`); process.exit(ruins ? 1 : 0); })();
