// Onde o menu perto do relógio abre (docs/testes/bandeja.md): nunca sai da tela
const assert = require('assert'), { lugar } = require('../src/principal/bandeja.js'), T = { width: 286, height: 420 };
const dentro = (r, a) => assert(r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height, JSON.stringify(r)), HD = { x: 0, y: 0, width: 1920, height: 1040 };
let ruim = 0; const t = (n, f) => { try { f(); console.log('ok   ', n); } catch (e) { ruim++; console.log('FALHOU', n, '\n', e.message); } };
t('barra embaixo: acima do ícone', () => { const r = lugar({ x: 1800, y: 1060 }, T, HD); dentro(r, HD); assert(r.y + r.height <= 1040 && r.y + r.height > 1030 && r.x < 1800); });
t('barra em cima, na esquerda e na direita', () => { for (const [p, a] of [[{ x: 1800, y: 15 }, { x: 0, y: 40, width: 1920, height: 1040 }], [{ x: 20, y: 1000 }, { x: 60, y: 0, width: 1860, height: 1080 }], [{ x: 1900, y: 1000 }, { x: 0, y: 0, width: 1860, height: 1080 }]]) dentro(lugar(p, T, a), a); });
t('segundo monitor à esquerda e acima', () => { const a = { x: -1280, y: -300, width: 1280, height: 680 }; dentro(lugar({ x: -30, y: 390 }, T, a), a); });
t('tela baixa ou ícone no canto', () => { const a = { x: 0, y: 0, width: 800, height: 430 }; for (const p of [{ x: 0, y: 0 }, { x: 800, y: 470 }, { x: 5, y: 425 }]) dentro(lugar(p, T, a), a); });
t('escala do Windows com fração: medidas inteiras', () => { const r = lugar({ x: 1234.6, y: 1050.4 }, T, { x: 0, y: 0, width: 1536.2, height: 824.6 }); assert(Number.isInteger(r.x) && Number.isInteger(r.y)); });
process.exit(ruim ? 1 : 0);
