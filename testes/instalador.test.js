// O app instalado não pode ter como ser comandado por fora: a porta dos testes fica só no código.
const fs = require('fs'), path = require('path'), assert = require('assert'), R = path.join(__dirname, '..');
const anda = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? anda(path.join(d, e.name)) : /\.(js|html)$/.test(e.name) ? [path.join(d, e.name)] : []);
const arqs = anda(path.join(R, 'src')).map((f) => [path.relative(R, f).replace(/\\/g, '/'), fs.readFileSync(f, 'utf8')]), acha = (r) => arqs.filter(([, s]) => r.test(s)).map(([f]) => f);
let ruim = 0; const t = (n, f) => { try { f(); console.log('ok   ', n); } catch (e) { ruim++; console.log('FALHOU', n, '\n', e.message); } };
const b = require('../package.json').build;
t('a pasta de testes não vai no instalador', () => { assert(b.files.every((f) => !/testes|^\*\*|^\.\/?$/.test(f)), 'files: ' + b.files); assert(!b.extraFiles && !b.extraResources); });
t('nenhum eval no código do app', () => assert.deepEqual(acha(/\beval\s*\(/), []));
t('o único servidor local é o da volta do Discord', () => assert.deepEqual(acha(/createServer\s*\(/), ['src/principal/discord.js']));
t('modo de teste só com o app aberto pelo código', () => { for (const [f, s] of arqs) for (const l of s.split('\n')) if (/PL_(DEBUG_PORT|NOPOKE|DISCORD|MEDIR)/.test(l)) assert(/!app\.isPackaged|TESTING &&/.test(l), `${f}: ${l.trim()}`); assert.deepEqual(acha(/PL_(TESTJS|SHOT)/), []); });
t('atualização: o instalador publicado traz de onde baixar', () => { assert.deepEqual(b.publish, { provider: 'github', owner: 'dgomes04', repo: 'z-deck' }); assert.equal(b.nsis.artifactName, 'Z-Deck-Setup-${version}.${ext}'); });
process.exit(ruim ? 1 : 0);
