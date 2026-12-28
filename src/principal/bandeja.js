// Menu do ícone perto do relógio, com a cara do app. A janela só existe enquanto o menu está aberto.
// Se ela não aparecer logo (app travado, por exemplo), entra o menu comum do Windows: dá para sair do app sempre.
const path = require('path');
const LARGURA = 286, FOLGA = 4;
// acima do ponteiro e para a esquerda, como num menu perto do relógio; vira de lado quando não cabe e nunca sai da tela
function lugar(p, { width, height }, area) {
  const prende = (v, a, b) => Math.round(Math.max(a, Math.min(v, b)));
  const x = p.x - width >= area.x ? p.x - width : p.x, y = p.y - height - FOLGA >= area.y ? p.y - height - FOLGA : p.y + FOLGA;
  return { x: prende(x, area.x, area.x + area.width - width), y: prende(y, area.y, area.y + area.height - height), width, height };
}
// ponto vermelho no canto de cima, com um vão transparente em volta para aparecer na barra clara e na escura. b: pontos BGRA já multiplicados pela transparência
function comPonto(b, n) {
  const o = Buffer.from(b), r = n * .25, cx = n - r, cy = r, cobre = (d, raio) => Math.max(0, Math.min(1, raio - d + .5));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + .5 - cx, y + .5 - cy), dentro = cobre(d, r), fica = 1 - cobre(d, r + n * .07), i = (y * n + x) * 4;
    [97, 77, 255, 255].forEach((cor, k) => { o[i + k] = Math.min(255, Math.round(b[i + k] * fica + cor * dentro)); });
  }
  return o;
}
// o desenho sai no tamanho exato da tela (16 pontos em 100%, 24 em 150%): esticado pelo Windows, ficaria borrado
function icone(origem, escala, alerta) {
  const { nativeImage } = require('electron'), n = Math.max(16, Math.min(64, Math.round(16 * (escala || 1)))), img = origem.resize({ width: n, height: n, quality: 'best' });
  return alerta ? nativeImage.createFromBitmap(comPonto(img.toBitmap(), n), { width: n, height: n }) : img;
}
// dados(): o que mostrar; faz(item): o que cada item faz; reserva(): abre o menu comum
function criar({ dados, faz, reserva, espera = 1500 }) {
  const { BrowserWindow, ipcMain, screen } = require('electron'), SRC = path.join(__dirname, '..');
  let w = null, prazo = null, vigia = null, ponto = null, fixo = false;
  const meu = (e) => !!w && !w.isDestroyed() && e.sender === w.webContents;
  function fechar() { clearTimeout(prazo); clearInterval(vigia); const v = w; w = null; if (v && !v.isDestroyed()) v.destroy(); }
  function abrir(p = screen.getCursorScreenPoint(), { fica = false } = {}) {
    fechar(); ponto = p; fixo = fica;
    // os cantos redondos e a sombra são do próprio Windows: transparente, no processo que divide com a janela principal, o fundo sairia branco
    const v = w = new BrowserWindow({ width: LARGURA, height: 400, show: false, frame: false, backgroundColor: '#1b233b', resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Menu · Z Deck',
      webPreferences: { preload: path.join(SRC, 'pontes', 'bandeja-preload.js'), contextIsolation: true } });
    v.setAlwaysOnTop(true, 'pop-up-menu');
    v.on('blur', () => { if (v === w && !fixo) fechar(); }); v.on('closed', () => { if (v === w) fechar(); });
    v.loadFile(path.join(SRC, 'bandeja', 'bandeja.html')).catch(() => {});
    prazo = setTimeout(() => { if (v === w && !v.isVisible()) { fechar(); reserva(); } }, espera);
  }
  ipcMain.handle('bandeja:dados', (e) => meu(e) ? dados() : null);
  ipcMain.on('bandeja:pronto', (e, altura) => {
    if (!meu(e)) return;
    const area = screen.getDisplayNearestPoint(ponto).workArea, height = Math.min(area.height, Math.max(80, Math.ceil(Number(altura) || 0)));
    clearTimeout(prazo); w.setBounds(lugar(ponto, { width: LARGURA, height }, area)); if (w.isVisible()) return;
    w.show(); w.focus();
    // sem o foco, clicar fora não avisa a janela: aí ela fecha quando o ponteiro sai de perto
    vigia = setInterval(() => { if (!w || w.isDestroyed() || fixo || w.isFocused()) return; const c = screen.getCursorScreenPoint(), b = w.getBounds(); if (c.x < b.x - 20 || c.y < b.y - 20 || c.x > b.x + b.width + 20 || c.y > b.y + b.height + 20) fechar(); }, 700);
  });
  ipcMain.on('bandeja:fechar', (e) => { if (meu(e)) fechar(); });
  // as chaves (pausar, iniciar com o Windows) deixam o menu aberto para mostrar como ficou; o resto fecha
  ipcMain.handle('bandeja:faz', async (e, item) => { if (!meu(e)) return null; const chave = item === 'pausar' || item === 'inicio'; if (!chave) fechar(); await faz(String(item)); return chave ? dados() : null; });
  return { abrir, fechar, aberto: () => !!w && !w.isDestroyed() && w.isVisible(), janela: () => w };
}
module.exports = { criar, lugar, comPonto, icone, LARGURA };
