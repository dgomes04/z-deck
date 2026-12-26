// Medidor de memória: node testes/medidor.test.js
const { repartir } = require('../src/principal/medidor.js'), assert = require('assert');
let n = 0, ruim = 0; const t = (nome, f) => { n++; try { f(); console.log('ok   ' + nome); } catch (e) { ruim++; console.log('FALHA ' + nome + '\n     ' + e.message); } };
const MB = { 1: 742, 2: 283, 3: 82, 4: 55, 5: 30 }, CPU = { 1: 1.5, 2: 1.1, 3: .5 };
const r = (l) => repartir(l.map(([id, ...pids]) => ({ id, pids: new Set(pids) })), (p) => MB[p], (p) => CPU[p]);
const soma = (l, k) => l.reduce((s, x) => s + x[k], 0), perto = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
t('quatro lives da Twitch dividem o processo por igual', () => { const x = r([['a', 1], ['b', 1], ['c', 1], ['d', 1]]); for (const p of x) { perto(p.mb, 185.5); perto(p.cpu, .375); assert.equal(p.juntas, 4); } });
t('o caso do print: ninguém fica com 0 e a soma é a dos processos', () => { const x = r([['g', 1], ['axt', 2], ['tela', 3], ['z', 4], ['pato', 2], ['den', 1], ['mou', 1], ['ken', 1]]); assert(x.every(p => p.mb > 0)); perto(soma(x, 'mb'), 742 + 283 + 82 + 55); perto(soma(x, 'cpu'), 3.1); perto(x[1].mb, 141.5); perto(x[4].mb, 141.5); });
t('página sozinha fica com o processo inteiro', () => { const [x] = r([['z', 4]]); perto(x.mb, 55); assert.equal(x.juntas, 1); });
t('quadro em processo próprio soma só para a dona dele', () => { const x = r([['a', 1, 5], ['b', 1]]); perto(x[0].mb, 401); perto(x[1].mb, 371); });
t('quadro compartilhado também é dividido', () => { const x = r([['a', 1, 5], ['b', 2, 5]]); perto(x[0].mb, 757); perto(x[1].mb, 298); });
t('processo que fechou no meio da medição conta 0, sem NaN', () => { const x = r([['a', 99], ['b', 0]]); for (const p of x) { assert.equal(p.mb, 0); assert.equal(p.cpu, 0); } });
t('página sem processo e lista vazia', () => { assert.equal(r([['a']])[0].mb, 0); assert.equal(r([['a']])[0].juntas, 1); assert.deepEqual(r([]), []); });
t('a ordem das páginas não muda o resultado', () => { const a = r([['a', 1], ['b', 1, 5], ['c', 2]]), b = r([['c', 2], ['b', 1, 5], ['a', 1]]); for (const p of a) perto(p.mb, b.find(q => q.id === p.id).mb); });
console.log(`${n - ruim} de ${n}`); process.exit(ruim ? 1 : 0);
