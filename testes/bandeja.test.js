// Onde o menu perto do relógio abre (docs/testes/bandeja.md): nunca sai da tela
const assert = require('assert'), { lugar, comPonto } = require('../src/principal/bandeja.js'), T = { width: 286, height: 420 };
const dentro = (r, a) => assert(r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height, JSON.stringify(r)), HD = { x: 0, y: 0, width: 1920, height: 1040 };
let ruim = 0; const t = (n, f) => { try { f(); console.log('ok   ', n); } catch (e) { ruim++; console.log('FALHOU', n, '\n', e.message); } };
t('barra embaixo: acima do ícone', () => { const r = lugar({ x: 1800, y: 1060 }, T, HD); dentro(r, HD); assert(r.y + r.height <= 1040 && r.y + r.height > 1030 && r.x < 1800); });
t('barra em cima, na esquerda e na direita', () => { for (const [p, a] of [[{ x: 1800, y: 15 }, { x: 0, y: 40, width: 1920, height: 1040 }], [{ x: 20, y: 1000 }, { x: 60, y: 0, width: 1860, height: 1080 }], [{ x: 1900, y: 1000 }, { x: 0, y: 0, width: 1860, height: 1080 }]]) dentro(lugar(p, T, a), a); });
t('segundo monitor à esquerda e acima', () => { const a = { x: -1280, y: -300, width: 1280, height: 680 }; dentro(lugar({ x: -30, y: 390 }, T, a), a); });
t('tela baixa ou ícone no canto', () => { const a = { x: 0, y: 0, width: 800, height: 430 }; for (const p of [{ x: 0, y: 0 }, { x: 800, y: 470 }, { x: 5, y: 425 }]) dentro(lugar(p, T, a), a); });
t('escala do Windows com fração: medidas inteiras', () => { const r = lugar({ x: 1234.6, y: 1050.4 }, T, { x: 0, y: 0, width: 1536.2, height: 824.6 }); assert(Number.isInteger(r.x) && Number.isInteger(r.y)); });
t('ponto vermelho em cada escala do Windows: vermelho no canto, vão transparente em volta, resto igual', () => {
  for (const n of [16, 20, 24, 28, 32, 48, 64]) {
    const b = Buffer.alloc(n * n * 4); for (let i = 0; i < b.length; i += 4) b.set([200, 100, 50, 255], i);
    const antes = Buffer.from(b), o = comPonto(b, n), p = (x, y) => [...o.subarray((y * n + x) * 4, (y * n + x) * 4 + 4)].join(), r = n / 4; assert(b.equals(antes), 'mexeu no original');
    assert.equal(p(Math.floor(n - r), Math.floor(r)), '97,77,255,255', `centro ${n}`); assert.equal(p(2, n - 2), '200,100,50,255', `resto ${n}`);
    let vao = 255; for (let x = 0; x < n - 2 * r; x++) vao = Math.min(vao, o[(Math.floor(r) * n + x) * 4 + 3]); assert(vao < 200, `sem vão em ${n}: ${vao}`);
    for (let i = 0; i < o.length; i += 4) assert(o[i] <= o[i + 3] && o[i + 1] <= o[i + 3] && o[i + 2] <= o[i + 3], `cor maior que a transparência em ${n}`);
  }
});
process.exit(ruim ? 1 : 0);
