// Lugar e tamanho da janela (docs/testes/usabilidade.md). Rodar: node testes/janela.test.js
const { onde } = require('../src/principal/janela.js'), HD = { x: 0, y: 0, width: 1920, height: 1040 }, NOTE = { x: 0, y: 0, width: 1366, height: 728 }, LADO = { x: 1920, y: -200, width: 1280, height: 984 };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), T = {};
T['primeira vez: tamanho padrão, no meio'] = () => eq(onde(null, [HD]), { width: 1600, height: 950, max: false });
T['primeira vez num notebook: cabe na tela'] = () => eq(onde(null, [NOTE]), { width: 1366, height: 728, max: false });
T['volta para onde estava'] = () => eq(onde({ x: 50, y: 60, width: 1000, height: 700 }, [HD]), { width: 1000, height: 700, max: false, x: 50, y: 60 });
T['segundo monitor ligado: volta nele'] = () => eq(onde({ x: 2000, y: -150, width: 1000, height: 700 }, [HD, LADO]), { width: 1000, height: 700, max: false, x: 2000, y: -150 });
T['segundo monitor desligado: abre na tela principal'] = () => { const r = onde({ x: 2000, y: 100, width: 1000, height: 700 }, [HD]); return r.x === undefined && r.width === 1000; };
T['resolução diminuiu: encolhe e entra na tela'] = () => eq(onde({ x: 300, y: 80, width: 1600, height: 950 }, [NOTE]), { width: 1366, height: 728, max: false, x: 0, y: 0 });
T['meio para fora: volta inteira'] = () => { const r = onde({ x: 1700, y: 900, width: 1000, height: 700 }, [HD]); return r.x === 920 && r.y === 340; };
T['maximizada continua maximizada e lembra o tamanho de antes'] = () => { const r = onde({ x: 10, y: 10, width: 900, height: 600, max: true }, [HD]); return r.max && r.width === 900; };
T['guardado estragado: não quebra'] = () => [{}, { width: 'a' }, { x: NaN, y: 1, width: 900, height: 600 }, { x: 0, y: 0, width: 5, height: -3 }].every((g) => { const r = onde(g, [HD]); return r.width >= 720 && r.height >= 520 && (r.x === undefined || Number.isFinite(r.x)); });
T['minimizada no Windows (x = -32000) não abre fora da tela'] = () => onde({ x: -32000, y: -32000, width: 900, height: 600 }, [HD]).x === undefined;
let ruim = 0; for (const [n, f] of Object.entries(T)) { let ok = false; try { ok = f(); } catch (e) { console.log(e.message); } if (!ok) { ruim++; console.log('FALHOU', n); } }
console.log(`${Object.keys(T).length - ruim} de ${Object.keys(T).length}`); process.exit(ruim ? 1 : 0);
