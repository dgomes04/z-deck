// Modo leve, Ultra Economia e ajustes prontos (docs/testes/leve-ultra.md). Rodar: node testes/leve-ultra.test.js
// O código do app é o de verdade; só as páginas são de mentira, com o tempo 20 vezes mais rápido.
// PL_CODIGO=<pasta> testa outra versão do código. REPETIR=n roda tudo n vezes.
const fs = require('fs'), path = require('path'), vm = require('vm');
const COD = process.env.PL_CODIGO || path.join(__dirname, '..'), V = 20, sleep = (ms) => new Promise((r) => setTimeout(r, ms / V));
const ler = (f) => fs.readFileSync(path.join(COD, f), 'utf8').replace(/\r\n/g, '\n');
const pedaco = (f, de, ate) => { const t = ler(f), i = t.indexOf(de); return t.slice(i, t.indexOf(ate, i) + ate.length); };
const mexe = () => 0.6 + Math.random() * 0.8; // nenhuma página demora sempre o mesmo

function abrirApp({ settings = {}, contas = {}, jogo = {}, retomar = false } = {}) {
  const logs = [], el = {}, x = { logs, jogo, cliques: 0, criadas: 0, erros: [] };
  const estado = {}; // o que cada conta tem no servidor: login, outra, desafio, reconn, falha (quantas vezes a página não abre)
  const classes = () => { const s = new Set(); return { toggle: (k, v) => (v ? s.add(k) : s.delete(k)), add: (k) => s.add(k), remove: (k) => s.delete(k), contains: (k) => s.has(k) }; };
  const elem = (k) => (el[k] ||= { checked: false, classList: classes(), dataset: {} });
  const accs = ['poke', 'poke-2', 'poke-3', 'poke-4'].map((id, i) => ({ id, name: 'C' + (i + 1), ...contas[id] }));
  const cfg = { settings: { pokeAccounts: accs, pokeLayout: 'grade', pokeSel: 'poke', pokeMain: 'poke', ...settings } };
  const timers = [], c = {
    console, sleep, Set, Map, Promise, Object, JSON, Number, String, Math, Error, cfg,
    setTimeout: (f, m) => setTimeout(f, m / V), clearTimeout, setInterval: (f, m) => { const t = setInterval(f, m / V); timers.push(t); return t; }, Date: { now: () => Date.now() * V },
    pokeViews: {}, pokeTiles: {}, tileInfo: {}, pokeWv: null, save() { x.salvo = JSON.stringify(cfg.settings); }, blog: (t) => logs.push(t), avisar() {}, ic: () => '', applyPokeLayout() {}, refreshTileInfo() {}, pageTileInfo() {},
    pintarPeso() {}, hubAtualizar() {}, $: elem, wvLocks: new Map(),
    document: { hidden: false, body: { dataset: { tela: 'contas' } }, getElementById: elem, querySelectorAll: () => [], documentElement: { classList: classes() } },
  };
  c.window = c; c.api = { aoMudarJanela() {}, processoDe: async () => 1, processoFechou: () => sleep(800), fonte: async () => '', limparCache: async () => {} };
  const info = (w) => { const id = w.a.id, e = estado[id] ||= {}, app = w.url.includes('/app'); return { leve: !app, ultra: w.naTela(), login: !!e.login, outra: !!e.outra, desafio: !!e.desafio, reconn: !!e.reconn, pk: e.login || e.outra ? null : 'Pikachu' }; };
  class Pagina {
    constructor(a) { this.a = a; this.url = ''; this.n = 0; x.criadas++; this.ir(c.urlDaConta(a)).catch(() => {}); }
    pronta() { const e = estado[this.a.id] || {}; return this.url.includes('/app') && !this.car && Date.now() > this.pintou && !e.login && !e.outra && !e.reconn; }
    naTela() { return this.pronta() && !!jogo[this.a.id]; } // o jogo só mostra a caixa do Ultra com a conta dentro
    async ir(u) {
      const n = ++this.n, e = estado[this.a.id] ||= {}; this.car = true; await sleep((u.includes('/app') ? 3000 : 600) * mexe());
      if (this.n !== n || this.morta) throw new Error('ERR_ABORTED');
      this.car = false; if (u.includes('/app') && e.falha > 0) { e.falha--; throw new Error('ERR_FAILED'); }
      this.url = u; this.pintou = Date.now() + 1500 / V; c.leveAoCarregar(this.a, this);
    }
    loadURL(u) { return this.ir(u); } reload() { this.ir(this.url || c.urlDaConta(this.a)).catch(() => {}); }
    isLoading() { return !!this.car; } getURL() { return this.url; } getWebContentsId() { return 1; } executeJavaScript() { return Promise.resolve(1); } remove() { this.morta = true; }
    // a página do jogo, só com o que a função do Ultra usa
    dentro() {
      const w = this, id = this.a.id, e = estado[id] || {};
      const botao = (f) => ({ offsetParent: 1, innerText: '', click: () => { x.cliques++; if (e.desafio) x.erros.push('clicou com a verificação na tela'); f(); } });
      return { setTimeout: c.setTimeout, Promise, localStorage: { getItem: (k) => (k === 'cfg-ultra' && jogo[id] ? '1' : null) }, getComputedStyle: () => ({ display: 'block' }),
        document: { documentElement: { classList: { contains: () => w.naTela() } }, querySelectorAll: () => [], getElementById: (k) => (k === 'desafio-humano' ? (e.desafio ? {} : null) : k === 'ultra-sair' ? (w.naTela() ? botao(() => { jogo[id] = false; }) : null)
          : k === 'btn-config' ? (w.pronta() ? botao(() => { w.config = true; }) : null) : k === 'cfg-ultra' ? (w.config ? botao(() => { jogo[id] = !jogo[id]; }) : null) : null) } };
    }
  }
  c.criarJogo = (a) => { c.pokeViews[a.id] = new Pagina(a); };
  c.withLock = (wv, fn) => { const p = c.wvLocks.get(wv) || Promise.resolve(), n = p.then(fn, fn); c.wvLocks.set(wv, n.catch(() => {})); return n; };
  c.runIn = async (wv, fn, arg) => {
    await sleep(120 * mexe()); if (wv.morta) throw new Error('página fechada');
    if (fn.name === 'pageTileInfo') return info(wv);
    return vm.runInNewContext(`(${fn.toString()})(${JSON.stringify(arg ?? null)})`, wv.dentro());
  };
  vm.createContext(c);
  const antigo = !ler('src/app/contas/leve.js').includes('escolherLeve');
  vm.runInContext(`${ler('src/app/contas/leve.js')}\n;${ler('src/app/contas/ultra.js')}\n;${pedaco('src/app/ajustes/ajustes.js', 'const PESOS = {', '\n};')}\n${pedaco('src/app/ajustes/ajustes.js', 'const PESO_IDS', ';\n')}\n${pedaco('src/app/ajustes/ajustes.js', 'function aplicarPeso', '\n}')}
    Object.assign(globalThis, { definirLeve, leveEmTodas, urlDaConta, leveDe, leveAoCarregar, comTelaDoJogo, comJogoAberto, leveAbrirPedido, leveDesafio, aplicarPeso, leveTemp, lua: ${antigo ? '(a) => { a.leveVolta = false; return definirLeve(a.id, !leveDe(a)); }' : '(a) => escolherLeve(a, !leveDe(a))'}, retomar: ${antigo ? '() => {}' : 'leveRetomar'}, indo: () => ${antigo ? 'null' : 'leveIndo'} });`, c);
  // as chaves da tela, como no app
  const s = cfg.settings, sincroniza = () => { elem('leveTodas').checked = c.indo() ?? accs.every((a) => a.leve && !a.leveAuto); elem('leveFora').checked = !!s.leveFora; elem('ultraBtn').checked = !!s.ultra; elem('limparNaRecarga').checked = s.limparNaRecarga !== false; };
  c.hubAtualizar = sincroniza; elem('leveTodas').onchange = () => c.leveEmTodas(elem('leveTodas').checked).then(sincroniza);
  elem('leveFora').onchange = () => { s.leveFora = elem('leveFora').checked; }; elem('limparNaRecarga').onchange = () => { s.limparNaRecarga = elem('limparNaRecarga').checked; };
  if (retomar) c.retomar();
  for (const a of accs) { c.pokeTiles[a.id] = { classList: classes(), querySelector: () => null }; if (!a.fechada) c.criarJogo(a); }
  sincroniza();
  timers.push(setInterval(() => { for (const [id, w] of Object.entries(c.pokeViews)) if (!w.car) c.tileInfo[id] = info(w); else delete c.tileInfo[id]; sincroniza(); }, 1000 / V));
  Object.assign(x, { c, accs, s, estado, peso: (n) => { sincroniza(); c.aplicarPeso(n); }, chave: (id, v) => { elem(id).checked = v; elem(id).onchange(); }, lua: (i) => c.lua(accs[i]),
    fechar: (i) => { const a = accs[i]; a.fechada = true; a.leveVolta = false; c.pokeViews[a.id]?.remove(); delete c.pokeViews[a.id]; delete c.tileInfo[a.id]; }, reabrir: (i) => { accs[i].fechada = false; c.criarJogo(accs[i]); }, pag: (i) => c.pokeViews[accs[i].id],
    ver: () => accs.map((a) => { const w = c.pokeViews[a.id]; return !w ? 'fechada' : w.car ? 'carregando' : w.url.includes('/app') ? (w.naTela() ? 'ULTRA' : jogo[a.id] ? 'jogo(ultra guardado)' : 'jogo') : 'leve'; }).join(' '), parar: () => timers.forEach(clearInterval) });
  return x;
}

const J = 'jogo jogo jogo jogo', L = 'leve leve leve leve', U = 'ULTRA ULTRA ULTRA ULTRA', seg = (n) => sleep(n * 1e3);
const TUDO = { poke: true, 'poke-2': true, 'poke-3': true, 'poke-4': true }, LEVES = { poke: { leve: true }, 'poke-2': { leve: true }, 'poke-3': { leve: true }, 'poke-4': { leve: true } };
const leves = { contas: LEVES, jogo: { ...TUDO }, settings: { ultra: true, leveFora: true } }; // o pior caso: todas em leve com o Ultra guardado
const ultras = { jogo: { ...TUDO }, settings: { ultra: true } };
// [nome, como começa, o que fazer, quanto esperar, o que tem que dar]. O que dar pode ser função: devolve o erro ou nada
const T = [
  ['1.1 Leve, esperar, Bonito', {}, async (x) => { x.peso('Leve'); await seg(45); if (x.ver() !== L) return 'não entrou no leve: ' + x.ver(); x.peso('Bonito'); }, 90, J],
  ['1.1b Bonito com tudo em leve e o Ultra guardado', leves, async (x) => x.peso('Bonito'), 90, J],
  ['1.2 Leve, Equilibrado no Foco', { ...leves, settings: { ...leves.settings, pokeLayout: 'focus' } }, async (x) => x.peso('Equilibrado'), 90, J],
  ['1.3 Equilibrado, 5 min no Foco, Bonito', { settings: { pokeLayout: 'focus' } }, async (x) => { x.peso('Equilibrado'); await seg(345); if (x.ver() !== 'jogo leve leve leve') return 'fora da tela não foi ao leve: ' + x.ver(); x.peso('Bonito'); }, 60, J],
  ['1.4 Leve e logo Bonito', {}, async (x) => { x.peso('Leve'); await sleep(Math.random() * 12e3); x.peso('Bonito'); }, 90, J],
  ['1.5 Bonito e logo Leve', leves, async (x) => { x.peso('Bonito'); await sleep(Math.random() * 12e3); x.peso('Leve'); }, 90, L],
  ['1.6 Leve, Bonito, Leve, Bonito', {}, async (x) => { for (const p of ['Leve', 'Bonito', 'Leve', 'Bonito']) { x.peso(p); await sleep(Math.random() * 3e3); } }, 90, J],
  ['1.7 Bonito já marcado, conta presa no Ultra', { jogo: { 'poke-3': true } }, async (x) => { await seg(8); x.peso('Bonito'); }, 30, J],
  ['1.8 Bonito para Leve', {}, async (x) => { x.peso('Bonito'); await seg(10); x.peso('Leve'); }, 60, L],
  ['2.1a Ligar só o Ultra', {}, async (x) => { await seg(8); x.chave('ultraBtn', true); }, 80, U],
  ['2.1b Desligar só o Ultra', ultras, async (x) => { await seg(8); x.chave('ultraBtn', false); }, 30, J],
  ['2.2 Uma conta em leve, Bonito', { contas: { 'poke-3': { leve: true } } }, async (x) => { await seg(5); x.peso('Bonito'); }, 40, J],
  ['2.3 Ultra desligado com conta em leve, lua', { ...ultras, contas: { 'poke-2': { leve: true } } }, async (x) => { await seg(8); x.chave('ultraBtn', false); await seg(10); x.lua(1); }, 40, J],
  ['2.4 Ultra ligado, abrir conta leve pela lua', { settings: { ultra: true }, jogo: { ...TUDO, 'poke-2': false }, contas: { 'poke-2': { leve: true } } }, async (x) => { await seg(8); x.lua(1); }, 90, U],
  ['2.5 Todas em leve, liga e desliga rápido', {}, async (x) => { x.chave('leveTodas', true); await sleep(Math.random() * 8e3); x.chave('leveTodas', false); }, 60, J],
  ['2.6 Desligar "fora da tela" e olhar cada conta', { settings: { pokeLayout: 'focus', leveFora: true }, contas: { 'poke-2': { leve: true, leveAuto: true }, 'poke-3': { leve: true, leveAuto: true } } }, async (x) => { await seg(5); x.chave('leveFora', false); await seg(5); x.s.pokeSel = 'poke-2'; await seg(15); x.s.pokeSel = 'poke-3'; }, 30, J],
  ['2.8 Lua no meio da troca vale mais que a troca', {}, async (x) => { x.peso('Leve'); await seg(1); x.lua(3); x.lua(3); }, 60, 'leve leve leve ULTRA'], // o ajuste Leve liga o Ultra: a conta aberta entra nele
  ['3.1 Conta fechada na hora, reabre depois', leves, async (x) => { x.fechar(1); x.peso('Bonito'); await seg(40); x.reabrir(1); }, 40, J],
  ['3.1b Conta fechada no meio da troca', leves, async (x) => { x.peso('Bonito'); await seg(4); x.fechar(2); await seg(30); x.reabrir(2); }, 40, J],
  ['3.2 Conta carregando', ultras, async (x) => { await seg(8); x.pag(3).reload(); x.peso('Bonito'); }, 40, J],
  ['3.3 Conta deslogada, entra depois', leves, async (x) => { x.estado['poke-2'] = { login: true }; x.peso('Bonito'); await seg(60); x.estado['poke-2'].login = false; }, 30, J],
  ['3.4 Aberta em outro lugar, volta depois', ultras, async (x) => { await seg(6); x.estado.poke = { outra: true }; x.peso('Bonito'); await seg(60); x.estado.poke.outra = false; }, 30, J],
  ['3.5 Aberta só para login não volta ao leve', leves, async (x) => { x.estado.poke = { login: true }; await seg(4); x.c.leveAbrirPedido(x.accs[0]); await seg(6); x.peso('Bonito'); await seg(10); x.estado.poke.login = false; }, 180, J],
  ['3.5b Login durante a troca não volta ao leve', leves, async (x) => { x.estado['poke-4'] = { login: true }; await seg(4); x.peso('Bonito'); await seg(1); x.c.leveAbrirPedido(x.accs[3]); await seg(20); x.estado['poke-4'].login = false; }, 160, J],
  ['3.5c Sem Bonito, o login volta ao leve como antes', { contas: { poke: { leve: true } } }, async (x) => { x.estado.poke = { login: true }; await seg(4); x.c.leveAbrirPedido(x.accs[0]); await seg(15); x.estado.poke.login = false; }, 130, 'leve jogo jogo jogo'],
  ['3.6 Verificação humana na tela', ultras, async (x) => { await seg(8); x.estado['poke-2'] = { desafio: true }; x.peso('Bonito'); await seg(40); if (!x.jogo['poke-2']) return 'mexeu com a verificação aberta'; x.estado['poke-2'].desafio = false; }, 30, J],
  ['3.7 Sem conexão, volta depois', ultras, async (x) => { await seg(8); x.estado['poke-3'] = { reconn: true }; x.peso('Bonito'); await seg(50); x.estado['poke-3'].reconn = false; }, 30, J],
  ['3.7b O jogo não abre nas 4 tentativas', leves, async (x) => { x.estado['poke-2'] = { falha: 5 }; x.peso('Bonito'); }, 140, J],
  ['3.8 Página caída', ultras, async (x) => { await seg(8); x.peso('Bonito'); const a = x.accs[1]; x.pag(1).remove(); delete x.c.pokeViews[a.id]; await seg(3); x.c.criarJogo(a); }, 40, J],
  ['4.1 Bonito com a automação usando uma conta leve', leves, async (x) => { await seg(3); const w = x.pag(1); x.c.withLock(w, () => x.c.comTelaDoJogo(w, async () => { await seg(15); x.fez = true; })).catch((e) => x.erros.push('automação: ' + e.message)); await seg(6); x.peso('Bonito'); }, 90, (x) => (!x.fez ? 'a automação não terminou' : x.ver() !== J ? x.ver() : null)],
  ['4.2 Bonito com a automação fora do Ultra por um instante', ultras, async (x) => { await seg(8); const w = x.pag(1); x.c.withLock(w, () => x.c.comTelaDoJogo(w, async () => { await seg(12); x.fez = true; })); await seg(5); x.peso('Bonito'); }, 50, (x) => (!x.fez ? 'a automação não terminou' : x.ver() !== J ? x.ver() : null)],
  ['4.3 Leve com automação em andamento', {}, async (x) => { await seg(8); const w = x.pag(0); x.c.withLock(w, async () => { await seg(15); x.vivaNoFim = !w.morta; }); await seg(1); x.peso('Leve'); }, 80, (x) => (!x.vivaNoFim ? 'fechou a página no meio da automação' : x.ver() !== L ? x.ver() : null)],
  ['4.4 Recarga da página durante a troca', ultras, async (x) => { await seg(8); x.peso('Bonito'); await sleep(Math.random() * 500); x.pag(0).reload(); x.pag(2).reload(); }, 40, J],
  ['5.1 Fechar o app no meio e abrir de novo', leves, async (x) => { x.peso('Bonito'); await sleep(Math.random() * 15e3); x.parar(); const s = JSON.parse(x.salvo), contas = Object.fromEntries(s.pokeAccounts.map((a) => [a.id, a])); delete s.pokeAccounts; const y = abrirApp({ settings: s, contas, jogo: x.jogo, retomar: true }); x.ver = y.ver; x.outro = y; }, 70, J],
  ['5.2 App já aberto em Leve, depois Bonito', { ...leves, retomar: true }, async (x) => { await seg(5); x.peso('Bonito'); }, 60, J],
  ['5.3 Vindo da versão antiga, presas no Ultra', { jogo: { 'poke-2': true, 'poke-3': true, 'poke-4': true } }, async (x) => { await seg(8); if (!/ULTRA/.test(x.ver())) return 'a preparação falhou'; x.peso('Bonito'); }, 30, J],
  ['5.4 Bonito e minimizar', leves, async (x) => { x.peso('Bonito'); x.c.document.hidden = true; }, 90, J],
  ['6.1 Ultra ligado por você no jogo continua', {}, async (x) => { await seg(5); x.peso('Bonito'); await seg(20); x.jogo['poke-2'] = true; }, 90, 'jogo ULTRA jogo jogo'],
  ['6.1b Automação respeita o Ultra que você ligou no jogo', { jogo: { poke: true } }, async (x) => { await seg(8); const w = x.pag(0); await x.c.withLock(w, () => x.c.comTelaDoJogo(w, () => seg(3))); }, 30, 'ULTRA jogo jogo jogo'],
  ['6.2 "Voltar ao jogo" com a chave ligada volta ao Ultra', ultras, async (x) => { await seg(8); x.jogo.poke = false; }, 90, U],
  ['6.5 Não repete aviso', ultras, async (x) => { x.estado['poke-2'] = { reconn: true }; await seg(6); x.peso('Bonito'); }, 200, (x) => { const n = x.logs.filter((l) => /não deu|Não deu/i.test(l)).length; return n > 1 ? n + ' avisos' : null; }],
  ['6.7 Parado: não fica clicando nem recriando páginas', {}, async (x) => { x.peso('Bonito'); await seg(20); x.base = [x.cliques, x.criadas]; }, 150, (x) => (x.cliques !== x.base[0] || x.criadas !== x.base[1] ? 'mexeu sem motivo' : x.ver() !== J ? x.ver() : null)],
];

(async () => {
  const falhas = {}, vezes = Number(process.env.REPETIR) || 1, so = process.argv[2];
  const lista = T.filter(([n]) => !so || n.startsWith(so));
  process.on('unhandledRejection', (e) => { falhas['erro solto: ' + (e?.stack || e)] = 1; });
  for (let v = 0; v < vezes; v++) await Promise.all(lista.map(async ([nome, ini, f, espera, quer]) => {
    const x = abrirApp(JSON.parse(JSON.stringify(ini))); let e = await f(x);
    if (!e) { await seg(espera); e = typeof quer === 'function' ? quer(x) : x.ver() === quer ? null : x.ver(); }
    e ||= x.erros[0]; x.parar(); x.outro?.parar();
    if (e) (falhas[nome] ||= []).push(e);
  }));
  for (const [n] of lista) console.log(falhas[n] ? `FALHOU ${n}: ${falhas[n].length}/${vezes}, ${falhas[n][0]}` : `ok     ${n}`);
  for (const k of Object.keys(falhas)) if (k.startsWith('erro solto')) console.log(k);
  const n = Object.keys(falhas).length; console.log(n ? `${n} de ${lista.length} falharam` : `${lista.length} testes passaram${vezes > 1 ? ` ${vezes} vezes` : ''}`); process.exit(n ? 1 : 0);
})();
