// roda todos os testes ao mesmo tempo: npm test
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const l = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js'));
Promise.all(l.map((f) => new Promise((ok) => { let s = ''; const p = spawn(process.execPath, [path.join(__dirname, f)]); p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; }); p.on('close', (c) => { console.log(`\n== ${f}\n${s.trim()}`); ok(c); }); }))).then((cs) => { const r = cs.filter(Boolean).length; console.log(r ? `\n${r} conjunto(s) com falha` : `\ntudo certo: ${l.length} conjuntos`); process.exit(r ? 1 : 0); });
