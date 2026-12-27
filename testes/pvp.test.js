// Simulador de PvP (docs/testes/pvp.md). Rodar: node testes/pvp.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), D = path.join(__dirname, '..'), le = (f) => fs.readFileSync(path.join(D, f), 'utf8').replace(/\r\n/g, '\n');
const M = require('../src/ferramentas/pvp/motor.js'), G = require('../src/ferramentas/pvp/geral.js'), F = JSON.parse(le('testes/dados/pvp-partidas.json'));
const op = { efeito: (a, t) => F.efeito[a + t.join()] ?? 1, passivas: F.passivas };
const time = (l) => l.map((u) => ({ ...u, golpes: u.golpes.map(([t, pw, s, cd, z, area]) => ({ t, pw, cat: s ? 'SPECIAL' : 'PHYSICAL', cd, z: !!z, area })) }));
const P = F.partidas.map((x) => ({ ...x, eu: time(x.eu), ele: time(x.ele) })), sorte = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const certo = (c) => c.every((x) => Number.isInteger(x) && x >= 0 && x < 30) && new Set(c).size === c.length;
const trecho = (t, de, ate) => { const i = t.indexOf(de); if (i < 0) throw Error('não achei: ' + de); return t.slice(i, t.indexOf(ate, i) + ate.length); };
const T = {};
T['acerta as 32 partidas gravadas dentro do que a sorte explica'] = () => {
  let ok = 0, erro = 0, esp = 0, tempo = 0; const s = sorte(1);
  for (const x of P) { const r = M.simular(x.eu, x.ele, 300, op, s); ok += (r.chance >= 0.5) === !!x.v; erro += (r.chance - x.v) ** 2; esp += r.chance * (1 - r.chance); tempo += Math.abs(r.tempo - x.dur) / x.dur; }
  console.log(`       ${ok} de ${P.length}, erro ${(erro / P.length).toFixed(3)} (a sorte explica ${(esp / P.length).toFixed(3)}), tempo difere ${(tempo / P.length * 100).toFixed(0)}%`);
  return ok >= 22 && erro / P.length < 0.16 && tempo / P.length < 0.2;
};
T['mesma semente, mesma resposta'] = () => { const r = () => JSON.stringify(M.simular(P[1].eu, P[1].ele, 40, op, sorte(7))); return r() === r(); };
T['trocar os lados inverte a chance'] = () => [1, 3, 17].every((i) => Math.abs(M.simular(P[i].eu, P[i].ele, 1500, op, sorte(3)).chance + M.simular(P[i].ele, P[i].eu, 1500, op, sorte(4)).chance - 1) < 0.07);
T['time de 1 contra 1 e luta que ninguém vence terminam'] = () => { const u = { ...P[0].eu[0], golpes: [], casa: 3 }, r = M.simular([u], [{ ...u, hp: 5e6 }], 3, { ...op, efeito: () => 0.001 }, sorte(1)); return r.tempo <= M.LIMITE + 500; };
T['formações prováveis: 8, válidas e sempre as mesmas'] = () => P.every((x, i) => { const a = G.provaveis(x.ele, 'n' + i), b = G.provaveis(x.ele, 'n' + i); return a.length === 8 && a.every((c) => c.length === x.ele.length && certo(c)) && JSON.stringify(a) === JSON.stringify(b); });
T['adversário conhecido usa a formação que ele já usou'] = () => { const c = [1, 2, 3, 4, 5]; return G.provaveis(P[1].ele, 'x', { dele: [c] }).every((v) => v.join() === c.join()); };
T['com 40 ou mais gravadas, valem só as gravadas'] = () => { const v = [9, 8, 7, 6, 5]; return G.provaveis(P[1].ele, 'x', { vistas: Array(40).fill(v) }).every((c) => [...c].sort().join() === [...v].sort().join()); };
const busca = async (op2 = {}) => { const ps = P.filter((x) => x.ele.length > 2).slice(0, 12), eu = P.find((x) => x.eu.length === 5).eu, g = M.grupo({ times: [eu], advs: ps.map((x, i) => ({ l: x.ele, casas: G.provaveis(x.ele, 'a' + i) })) }, op); return { eu: eu.map((u) => u.casa), nicks: ps.map((_, i) => 'a' + i), rodar: async (fs, q, v, n) => g(fs.map((casas) => ({ casas })), q, v, n), ...op2 }; };
let achada = null;
T['posição geral: válida, sem piorar e com progresso até o fim'] = async () => { const b = await busca(), av = []; achada = await G.procurar({ atual: b.eu, ...b, avisa: (x) => av.push(x) }); return certo(achada.casas) && achada.chance >= achada.antes && av.at(-1) === 1 && av.every((x, i) => x <= 1 && (!i || x >= av[i - 1])); };
T['posição geral: repetir não troca'] = async () => { const b = await busca(), r = await G.procurar({ atual: b.eu, guardada: achada.casas, rapida: true, ...b }); return r.casas.join() === achada.casas.join() || r.trocou; };
T['posição geral: dá para parar no meio'] = async () => { let n = 0; const b = await busca(); return (await G.procurar({ atual: b.eu, ...b, parar: () => ++n > 3 })) === null; };
// ---- gravação das partidas
const gravador = () => {
  const m = le('src/principal/main.js'), arq = {}, h = {}, wc = {}, c = { console, JSON, Number, Array, app: { getPath: () => '/d' }, path: path.posix, mainWin: { webContents: wc }, ipcMain: { handle: (n, f) => { h[n] = f; }, on: (n, f) => { h[n] = f; } },
    fs: { readFileSync: (f) => { if (!(f in arq)) throw Error('não há'); return arq[f]; }, writeFileSync: (f, v) => { arq[f] = v; }, renameSync: (a, b) => { arq[b] = arq[a]; delete arq[a]; }, mkdirSync() {}, readdirSync: (d) => Object.keys(arq).filter((f) => f.startsWith(d + '/')).map((f) => f.slice(d.length + 1)), unlinkSync: (f) => { delete arq[f]; } } };
  vm.createContext(c); vm.runInContext(trecho(m, 'const PARTIDAS =', "[pvp] partida', err.message); }\n});"), c);
  return { arq, lista: () => h['pvp:partidas'](), manda: (p, conta = 'poke', g = '{}', de = wc) => h['pvp:partida']({ sender: de }, conta, p, g), gravs: () => Object.keys(arq).filter((f) => f.includes('pvp-gravacoes')) };
};
const pt = (id, x = {}) => ({ id, nick: 'Fulano', venci: true, eu: [{ e: 6, casa: 1 }], ele: [{ e: 9, casa: 2 }], ...x });
T['guarda cada partida uma vez por conta'] = () => { const g = gravador(); g.manda(pt(1)); g.manda(pt(1)); g.manda(pt(1), 'poke-2'); return g.lista().length === 2 && g.gravs().length === 2; };
T['recusa dado estranho ou de outra janela'] = () => { const g = gravador(); g.manda(pt(1), '../x'); g.manda(pt('1')); g.manda(null); g.manda(pt(2, { ele: [] })); g.manda(pt(3, { ele: [{ e: 9, casa: 30 }] })); g.manda(pt(4), 'poke', '{}', {}); return g.lista().length === 0; };
T['fica com as últimas 800 partidas e 60 gravações'] = () => { const g = gravador(); for (let i = 1; i <= 805; i++) g.manda(pt(i)); return g.lista().length === 800 && g.lista()[0].id === 6 && g.gravs().length === 60 && !g.gravs().some((f) => f.includes('/745-')); };
T['arquivo estragado não trava'] = () => { const g = gravador(); g.arq['/d/pvp-partidas.json'] = '{quebr'; g.manda(pt(9)); return g.lista().length === 1; };
// ---- leitura no jogo e uso na tela
const doJogo = (msg) => { const out = [], c = { mandar: (x) => out.push(x), Date, Number, String, JSON, Array }; vm.createContext(c); vm.runInContext(trecho(le('src/pontes/poke-preload.js'), 'const partidas = (ev) =>', '\n    };') + ';this.f = partidas;', c); c.f({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) }); return out; };
const at = (g, n, tr) => (tr ? { g, n, tr: 1 } : { g, n, e: 6, cs: g ? 5 : 8, nv: 1, mhp: 9 }), jogo = (atores, x = {}) => ({ t: 'pvp', partida: { id: 5, venci: false, oponente: { nick: 'Rival', pontos: 10 }, replay: { atores }, ...x } });
T['lê a partida e separa o meu lado do dele'] = () => [0, 1].every((dele) => { const [r] = doJogo(jogo([at(0, 'a'), at(1, 'b'), at(dele, 'Rival', 1), at(1 - dele, 'Eu', 1)])); return r.p.ele[0].casa === (dele ? 5 : 8) && r.p.eu[0].casa === (dele ? 8 : 5); });
T['ignora mensagem quebrada, sem gravação ou sem rival'] = () => !doJogo('{"t":"pvp","replay"').length && !doJogo({ t: 'pvp', partida: { id: 1 } }).length && !doJogo(jogo([at(0, 'a')])).length && !doJogo({ t: 'chat', x: '"t":"pvp" "replay"' }).length;
T['grava o Z-Move, o shiny e o número dos meus'] = () => {
  const at2 = (g, s, x) => ({ g, s, n: 'P', e: 6, cs: 1 + s, nv: 455, mhp: 17748, sh: 0, pid: 100 + s, ...x }), m = jogo([at2(0, 1), at2(1, 2, { sh: 1 }), at(0, 'Rival', 1), at(1, 'Eu', 1)]);
  m.partida.replay.golpes = [{ n: 'Ember', t: 'FIRE', pw: 40 }, { n: 'TM FIRE', t: 'FIRE', pw: 900 }]; m.partida.replay.quadros = [{ t: 1 }, { a: [1, 2, 0, 50, 0, 1, 1, 2, 1, 900, 0, 1] }, { a: [2, 1, 0] }];
  const [r] = doJogo(m), [d] = r.p.ele, [e] = r.p.eu; return d.z.join() === 'FIRE,900' && d.id === undefined && e.z === 0 && e.sh === 1 && e.id === 102;
};
T['estima o adversário pela vida, com o nível certo'] = () => {
  const C = require('../src/ferramentas/pvp/conta.js'), R = { especies: { 6: { n: 'X', b: [78, 84, 78, 109, 85], t: ['FIRE'], g: [], lend: 0, alc: 1, rec: .04 } }, mult: { 100: 1, 200: 1.05, 300: 1.1, 400: 1.25, 500: 2, 110: 3, 210: 3.15, 310: 3.3, 410: 3.75, 510: 6 }, expo: { hp: .95, atk: .8, def: .8, spAtk: .8, spDef: .8 }, vida: 1.5, z: [900, 1800], zCd: 6e4 };
  for (const [nv, hp, sh] of [[455, 17748, 0], [90, 3000, 0], [500, 60000, 1], [500, 90000, 0]]) { const p = C.estimar(R, { e: 6, nv, hp, sh, z: ['FIRE', 1800] }), l = C.lutador(R, M.nivelPvp, p, 0); if (l.nv !== nv || Math.abs(l.hp / hp - 1) > .01 || p.shiny !== !!sh || !p.zmoveInicial || l.golpes.length !== 1) return false; }
  return C.estimar(R, { e: 7, nv: 1, hp: 1 }) === null && C.estimar(R, { e: 6, nv: 0, hp: 1 }) === null;
};
T['só usa a formação gravada se o time for o mesmo'] = () => { const c = {}; vm.createContext(c); vm.runInContext(trecho(le('src/ferramentas/pvp/pvp.js'), 'function casasDe', 'return r; }') + ';this.f = casasDe;', c); const l = [{ e: 6, casa: 1 }, { e: 9, casa: 2 }, { e: 6, casa: 3 }], s = (...x) => x.map((speciesId) => ({ speciesId })); return c.f(l, s(6, 6, 9)).join() === '1,3,2' && c.f(l, s(6, 9)) === null && c.f(l, s(6, 9, 9)) === null; };
(async () => { let ruins = 0; for (const [n, f] of Object.entries(T)) { let ok; try { ok = await f(); } catch (e) { console.log(e.message); } if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', n); } console.log(ruins ? `${ruins} falharam` : `${Object.keys(T).length} testes passaram`); process.exit(ruins ? 1 : 0); })();
