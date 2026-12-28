// Deixa os testes automáticos comandarem uma cópia do app aberta pelo código. Só dentro do próprio PC, e só com PL_DEBUG_PORT.
// Não vai no instalador (testes/instalador.test.js confere): no PC das pessoas, ninguém comanda o app por fora.
const { BrowserWindow } = require('electron'), fs = require('fs');
module.exports = (win) => {
  require('http').createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', async () => {
      try {
        let out;
        if (req.url.startsWith('/shot')) {
          const file = decodeURIComponent((req.url.split('file=')[1] || '').split('&')[0]);
          out = body ? await win.webContents.executeJavaScript(body) : null; // dataURL de um webview
          const titulo = decodeURIComponent((req.url.match(/[?&]janela=([^&]+)/) || [])[1] || '');
          const alvo = titulo ? (BrowserWindow.getAllWindows().find(w => w.getTitle().includes(titulo)) || win) : win;
          const png = out ? Buffer.from(String(out).split(',')[1], 'base64') : (await alvo.webContents.capturePage()).toPNG();
          fs.writeFileSync(file, png); out = file;
        }
        else if (req.url.startsWith('/fake')) { // teste: roda no processo principal
          out = await eval(body);
        }
        else if (req.url.startsWith('/input')) { // teste: clique/tecla de verdade na janela principal
          const evs = JSON.parse(body || '[]');
          win.focus(); win.webContents.focus();
          for (const ev of evs) { win.webContents.sendInputEvent(ev); await new Promise(r => setTimeout(r, ev.type === 'char' ? 40 : 120)); }
          out = evs.length;
        }
        else if (req.url.startsWith('/janela')) { // outra janela do app, pelo título (?t=...)
          const t = decodeURIComponent((req.url.match(/[?&]t=([^&]+)/) || [])[1] || '');
          out = await BrowserWindow.getAllWindows().find(w => w.getTitle().includes(t))?.webContents.executeJavaScript(body);
        }
        else out = await win.webContents.executeJavaScript(body);
        res.end(JSON.stringify(out, null, 1));
      } catch (e) { res.statusCode = 500; res.end(String(e && e.stack || e)); }
    });
  }).listen(+process.env.PL_DEBUG_PORT, '127.0.0.1');
};
