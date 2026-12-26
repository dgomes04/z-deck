const { app, BrowserWindow, ipcMain, net, session, webContents, shell, Tray, Menu, nativeImage, Notification, powerSaveBlocker, protocol } = require('electron');
const path = require('path');
const fs = require('fs');

const RAIZ = path.join(__dirname, '..', '..'), SRC = path.join(RAIZ, 'src'); // raiz do projeto (ou do app instalado) e o código

// mantém a mesma pasta de dados (logins, config) tanto rodando pelo atalho quanto instalado
const { lerAnterior, pastaDeDados, iniciosAntigos } = require('./anterior.js'), ANTERIOR = lerAnterior(RAIZ);
app.setPath('userData', process.env.PL_USERDATA || pastaDeDados(app.getPath('appData'), 'z-deck', ANTERIOR.pasta)); // PL_USERDATA: pasta separada pros testes
const APP_ID = 'com.zdeck.app', TESTING = !!(process.env.PL_DEBUG_PORT || process.env.PL_SHOT);
// lives do mesmo site dividem um processo só (cada uma no seu repetia o site inteiro na memória). Contas do jogo têm partição própria e seguem separadas
app.commandLine.appendSwitch('process-per-site');
// o JavaScript das páginas prefere gastar menos memória a guardar código pronto: 4 lives da Twitch caem de uns 840 para 570 MB (cálculo pesado fica uns 25% mais lento)
// e a limpeza da memória usa um núcleo auxiliar por vez: com sete juntos, o processador saltava a cada limpeza
// vídeo em 160p é leve para o processador, e o decodificador da placa segura uns 70 MB
app.commandLine.appendSwitch('disable-accelerated-video-decode');
if (!process.env.PL_SEM_ECONOMIA) app.commandLine.appendSwitch('js-flags', '--optimize-for-size --concurrent-marking-max-worker-num=1 --no-parallel-scavenge');
// uma janela só: abrir de novo traz a que já está aberta (fora dos testes)
if (!TESTING && !app.requestSingleInstanceLock()) app.quit();

// endereço interno das ferramentas (Simulador, Calculadora de poder, Precificador e Comparar): precisa valer como site seguro
protocol.registerSchemesAsPrivileged([{ scheme: 'ferramentas', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const CONFIG = () => path.join(app.getPath('userData'), 'config.json');

// primeira vez no app: nada é automático até a pessoa ligar. A lista de canais vem do próprio jogo
function defaultConfig() {
  return {
    channels: [],
    settings: { novo: true, secondary: false, mutePc: true, interval: 30, perPlatform: 2, vagas: { twitch: 2, kick: 1 }, farmar: { twitch: false, kick: false }, autoBonus: false,
      autoUltra: false, autoOvos: false, votoAuto: false, varrer: true, boost: { xp: true, capture: false, lure: false, auto: false, confirm: true } },
  };
}

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG(), 'utf8')); } catch { return defaultConfig(); }
}

async function getText(url) {
  const r = await net.fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json,text/html,*/*' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

async function checkTwitch(name) {
  const login = name.toLowerCase();
  try {
    const t = (await getText('https://decapi.me/twitch/viewercount/' + login)).trim();
    if (/offline/i.test(t)) return { live: false };
    const n = parseInt(t.replace(/\D/g, ''), 10);
    if (!isNaN(n) && /^\d[\d.,]*$/.test(t)) return { live: true, viewers: n };
  } catch { /* cai pro plano B */ }
  const h = await getText('https://www.twitch.tv/' + login);
  return { live: /"isLiveBroadcast":true/.test(h) };
}

async function checkKick(name) {
  const j = JSON.parse(await getText('https://kick.com/api/v2/channels/' + name.toLowerCase()));
  const ls = j.livestream;
  return ls && ls.is_live !== false ? { live: true, viewers: ls.viewer_count, title: ls.session_title } : { live: false };
}

ipcMain.handle('config:load', () => loadConfig());
// histórico de avisos (tela Atividade): arquivo próprio, gravado inteiro e trocado de uma vez
const HISTORICO = () => path.join(app.getPath('userData'), 'historico.json');
ipcMain.handle('historico:ler', () => { try { const v = JSON.parse(fs.readFileSync(HISTORICO(), 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } });
ipcMain.handle('historico:gravar', (_e, lista) => {
  if (!Array.isArray(lista)) return false;
  fs.writeFileSync(HISTORICO() + '.tmp', JSON.stringify(lista.slice(-3000))); fs.renameSync(HISTORICO() + '.tmp', HISTORICO());
  return true;
});
ipcMain.handle('config:save', (_e, cfg) => { fs.writeFileSync(CONFIG(), JSON.stringify(cfg, null, 2)); return true; });

ipcMain.handle('check', async (_e, list) => {
  const out = {};
  const queue = [...list];
  async function worker() {
    while (queue.length) {
      const c = queue.shift();
      const key = c.platform + ':' + c.name.toLowerCase();
      try { out[key] = await (c.platform === 'twitch' ? checkTwitch(c.name) : checkKick(c.name)); }
      catch (err) { out[key] = { error: String(err.message || err) }; }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
});

ipcMain.handle('login', (_e, { platform, partition }) => {
  const w = new BrowserWindow({ width: 1000, height: 800, title: 'Login', webPreferences: { partition } });
  const urls = { twitch: 'https://www.twitch.tv/login', kick: 'https://kick.com/', pokeidle: 'https://pokeidle.io/app' };
  w.loadURL(urls[platform] || urls.kick);
  w.setMenuBarVisibility(false);
  return true;
});

// ---------- extensão /hunt (extensoes.js diz onde ela está) ----------
const extensoes = require('./extensoes');
let huntExt; // cache: { version, dir, main, isolated, css } ou { error }

function loadHuntExt() {
  if (huntExt) return huntExt;
  const f = extensoes.achar('hunt');
  if (!f) return (huntExt = { error: 'adicione a extensão /hunt em Configurações, Extensões' });
  try {
    const man = JSON.parse(fs.readFileSync(path.join(f.dir, 'manifest.json'), 'utf8'));
    const read = (list) => (list || []).map(p => fs.readFileSync(path.join(f.dir, p), 'utf8')).join('\n;\n');
    const cs = man.content_scripts || [];
    huntExt = {
      version: man.version, dir: f.dir,
      main: cs.filter(c => c.world === 'MAIN').map(c => read(c.js)).join('\n;\n'),
      isolated: cs.filter(c => c.world !== 'MAIN' && c.js).map(c => read(c.js)).join('\n;\n'),
      css: cs.map(c => read(c.css)).join('\n'),
    };
  } catch (e) { huntExt = { error: 'não consegui ler a extensão /hunt: ' + e.message }; }
  return huntExt;
}

ipcMain.on('hunt:ext-code', (e) => {
  const conta = path.basename(e.sender.session.getStoragePath() || ''); // Partitions/poke-2
  e.returnValue = extensoes.estado().sem.includes(conta) ? null : loadHuntExt();
});
ipcMain.handle('ext:lista', () => extensoes.lista());
ipcMain.handle('ext:adicionar', async (_e, k) => { const r = await extensoes.adicionar(k); huntExt = undefined; return r; });
ipcMain.handle('ext:remover', (_e, k) => { const r = extensoes.remover(k); huntExt = undefined; return r; });
ipcMain.handle('ext:hunt-conta', (_e, conta, on) => extensoes.huntNaConta(String(conta), !!on));
ipcMain.handle('hunt:ext-info', () => { const x = loadHuntExt(); return { version: x.version, error: x.error, css: x.css }; });
// ---------- Rotom Sniper ----------
// Extensão de snipe do Mercado. É carregada de verdade (com o Cockpit dela) só nas contas em que
// o usuário ligou o snipe: cada conta tem a própria sessão, então regras e logs ficam por conta.
const SNIPE_EXT_ID = extensoes.IDS.rotom;
async function enableSnipe(partition) {
  const ses = session.fromPartition(partition);
  const have = ses.getExtension(SNIPE_EXT_ID);
  if (have) return { ok: true, version: have.version, loadedNow: false };
  const f = extensoes.achar('rotom');
  if (!f) return { error: 'adicione o Rotom Sniper em Configurações, Extensões', falta: true };
  try {
    const ext = await ses.loadExtension(f.dir, { allowFileAccess: false });
    return { ok: true, version: ext.version, loadedNow: true };
  } catch (e) { return { error: 'não consegui carregar o Rotom Sniper: ' + e.message }; }
}
ipcMain.handle('fonte', () => { try { return fs.readFileSync(path.join(SRC, 'fontes', 'inter.woff2')).toString('base64'); } catch { return null; } });
// ícone da própria extensão, lido da instalação do navegador (não vem no app)
ipcMain.handle('rotom:icone', () => extensoes.icone('rotom'));
// conta fechada: limpa só o cache de arquivos. Cookies e armazenamento (login, contadores) não são tocados.
ipcMain.handle('cache:limpar', async (_e, partition) => {
  if (!/^persist:poke(-\d)?$/.test(String(partition))) return false;
  const ses = session.fromPartition(partition);
  await ses.clearCache(); await ses.clearCodeCaches({}).catch(() => {});
  return true;
});
const cockpits = new Map(); // partition -> janela do Cockpit
ipcMain.handle('snipe:enable', (_e, partition) => enableSnipe(partition));
ipcMain.handle('snipe:disable', (_e, partition) => {
  const ses = session.fromPartition(partition);
  cockpits.get(partition)?.close();
  if (ses.getExtension(SNIPE_EXT_ID)) ses.removeExtension(SNIPE_EXT_ID);
  return true;
});
ipcMain.handle('snipe:open', async (_e, { partition, name }) => {
  const r = await enableSnipe(partition);
  if (r.error) return r;
  let w = cockpits.get(partition);
  if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); return r; }
  w = new BrowserWindow({
    width: 1160, height: 760, title: 'Rotom Sniper · ' + name, autoHideMenuBar: true,
    icon: path.join(RAIZ, 'build', 'icon.png'), backgroundColor: '#0e1322',
    webPreferences: { partition },
  });
  w.on('page-title-updated', (ev) => ev.preventDefault()); // mantém o nome da conta no título
  w.on('closed', () => cockpits.delete(partition));
  cockpits.set(partition, w);
  w.loadURL(`chrome-extension://${SNIPE_EXT_ID}/cockpit.html`);
  return r;
});

const urlDe = (arq) => 'file:///' + path.join(SRC, 'pontes', arq).replace(/\\/g, '/');
ipcMain.handle('paths', () => ({ pokePreload: urlDe('poke-preload.js'), ferrPreload: urlDe('ferramentas-preload.js') }));

app.whenReady().then(async () => {
  servirFerramentas();
  app.setAppUserModelId(APP_ID); // necessário pros avisos do Windows aparecerem
  for (const p of ['persist:main', 'persist:alt']) session.fromPartition(p).setUserAgent(UA);
  extensoes.arrumar();
  setTimeout(() => extensoes.atualizar(), 90e3); setInterval(() => extensoes.atualizar(), 24 * 3600e3);
  // contas com o snipe ligado: a extensão tem que estar carregada antes do jogo abrir
  for (const a of loadConfig().settings?.pokeAccounts || []) if (a.snipe) await enableSnipe('persist:' + a.id);
  const iconPath = path.join(RAIZ, 'build', 'icon.png');
  const startHidden = process.argv.includes('--hidden'); // aberto junto com o Windows: começa na bandeja
  const J = require('./janela.js'), JANELA_ARQ = path.join(app.getPath('userData'), 'janela.json'), { screen } = require('electron');
  let guardada = null; try { guardada = JSON.parse(fs.readFileSync(JANELA_ARQ, 'utf8')); } catch { /* primeira vez */ }
  const principal = screen.getPrimaryDisplay(), { max: abreMax, ...lugar } = J.onde(guardada, [principal, ...screen.getAllDisplays().filter((d) => d.id !== principal.id)].map((d) => d.workArea));
  const win = new BrowserWindow({
    ...lugar, minWidth: J.MIN.width, minHeight: J.MIN.height, backgroundColor: '#0e1322', title: 'Z Deck', icon: iconPath, show: !startHidden,
    webPreferences: {
      preload: path.join(SRC, 'pontes', 'preload.js'),
      webviewTag: true, backgroundThrottling: false, contextIsolation: true,
    },
  });
  win.setMenuBarVisibility(false);
  if (abreMax) { if (startHidden) win.once('show', () => win.maximize()); else win.maximize(); }
  let janelaTimer = null;
  const guardaJanela = () => { clearTimeout(janelaTimer); janelaTimer = setTimeout(() => {
    if (win.isDestroyed() || win.isMinimized() || !win.isVisible()) return;
    try { fs.writeFileSync(JANELA_ARQ, JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch { /* na próxima */ }
  }, 600); };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, guardaJanela);
  // aberto pela pasta, a identificação é outra: senão o Windows misturaria com o Z Deck instalado na barra de tarefas
  if (!app.isPackaged) win.setAppDetails({ appId: 'com.zdeck.pasta', appIconPath: path.join(RAIZ, 'build', 'icon.ico'), appIconIndex: 0,
    relaunchCommand: `wscript.exe "${path.join(RAIZ, 'scripts', 'Abrir Z Deck.vbs')}"`, relaunchDisplayName: 'Z Deck' });
  setupTray(win, iconPath);
  mainWin = win;
  if (!app.isPackaged && process.env.PL_MEDIR) require(process.env.PL_MEDIR); // medição de desempenho, só rodando pela pasta
  // "frente", "atras" (você está em outra janela) ou "escondida" (minimizada ou na bandeja): o jogo é desenhado menos vezes
  let janela = '';
  const avisaJanela = () => {
    if (win.isDestroyed()) return;
    const j = !win.isVisible() || win.isMinimized() ? 'escondida' : win.isFocused() ? 'frente' : 'atras';
    if (j !== janela) { janela = j; win.webContents.send('janela', j); }
  };
  for (const ev of ['focus', 'blur', 'minimize', 'restore', 'show', 'hide']) win.on(ev, () => setTimeout(avisaJanela, 150));
  win.webContents.on('did-finish-load', () => { janela = ''; avisaJanela(); });
  // o PC não entra em suspensão com o app aberto (a tela pode apagar): o farm segue funcionando
  if (!TESTING) powerSaveBlocker.start('prevent-app-suspension');
  // nos testes: "test" = não grava a configuração; "nopoke" = não abre o PokeIdle
  const query = {};
  if (TESTING) query.test = '1';
  if (process.env.PL_NOPOKE) query.nopoke = '1';
  win.loadFile(path.join(SRC, 'app', 'index.html'), Object.keys(query).length ? { query } : undefined);
  // modo de teste: só com PL_DEBUG_PORT definido, e só aceita conexões do próprio PC
  if (process.env.PL_DEBUG_PORT) {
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
  }
  if (process.env.PL_TESTJS)setTimeout(() => win.webContents.executeJavaScript(process.env.PL_TESTJS), 8000);
  if (process.env.PL_SHOT) setTimeout(async () => { // print de teste
    fs.writeFileSync(process.env.PL_SHOT, (await win.webContents.capturePage()).toPNG());
    app.quit();
  }, 20000);
});

// roda nas lives sem esperar a página terminar de carregar (um arquivo pendurado travaria a leitura pra sempre)
ipcMain.handle('pagina:rodar', (_e, { id, js }) => {
  const wc = webContents.fromId(Number(id));
  if (!wc || wc.isDestroyed() || wc.getType() !== 'webview') throw new Error('a página fechou');
  return wc.mainFrame.executeJavaScript(String(js), true);
});

// ---------- votos do IdleHub ----------
// O app só ABRE a página de voto; o clique em "Votar agora" (checagem da Cloudflare) é feito por você.
// janela de voto de cada conta: sessão própria (persist:voto-<conta>), o login do IdleHub fica salvo nela
const votoJanelas = new Map();
ipcMain.handle('voto:janela', (_e, { conta, url, nome }) => {
  let u;
  try { u = new URL(url); } catch { return { erro: 'link inválido' }; }
  if (u.protocol !== 'https:' || !/(^|\.)(idlehub|topidle)\./i.test(u.hostname)) return { erro: 'o link não é do site de votos (IdleHub)' };
  if (!/^[\w-]{1,40}$/.test(conta || '')) return { erro: 'conta inválida' };
  let w = votoJanelas.get(conta);
  if (w && !w.isDestroyed()) { w.loadURL(u.href); if (w.isMinimized()) w.restore(); w.show(); w.focus(); return { ok: true }; }
  w = new BrowserWindow({
    width: 1100, height: 860, title: `Votar · ${String(nome || conta).slice(0, 30)}`, autoHideMenuBar: true,
    icon: path.join(RAIZ, 'build', 'icon.png'), backgroundColor: '#0e1322',
    webPreferences: { partition: `persist:voto-${conta}` },
  });
  w.on('page-title-updated', (ev) => ev.preventDefault()); // o título diz de qual conta é a janela
  w.on('closed', () => votoJanelas.delete(conta));
  votoJanelas.set(conta, w);
  w.loadURL(u.href);
  return { ok: true };
});

// Catálogo de espécies (o das ferramentas), lido uma vez.
let especiesCache = null;
function especies() {
  if (especiesCache) return especiesCache;
  especiesCache = new Map();
  try {
    const w = {};
    require('vm').runInNewContext(fs.readFileSync(path.join(SRC, 'ferramentas', 'catalogo', 'especies.js'), 'utf8'), Object.assign(w, { window: w }), { timeout: 5000 });
    for (const e of w.PI_ESPECIES) especiesCache.set(e.id, e);
  } catch (e) { console.error('[catálogo]', e.message); }
  return especiesCache;
}
// ---------- ferramentas: Simulador de PvP, Calculadora de poder, Precificador e Comparar ----------
// As páginas ficam em src/ferramentas/ e abrem na tela Ferramentas pelo endereço interno ferramentas://app/.
const TIPOS_ARQ = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
function servirFerramentas() {
  const raiz = path.join(SRC, 'ferramentas');
  session.fromPartition('persist:ferramentas').protocol.handle('ferramentas', async (req) => {
    try {
      let rel = decodeURIComponent(new URL(req.url).pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const fonte = rel === '/fontes/inter.woff2', arq = fonte ? path.join(SRC, 'fontes', 'inter.woff2') : path.normalize(path.join(raiz, rel));
      if (!fonte && !arq.startsWith(raiz + path.sep)) return new Response('', { status: 403 });
      return new Response(await fs.promises.readFile(arq), { headers: { 'content-type': TIPOS_ARQ[path.extname(arq)] || 'application/octet-stream', 'cache-control': 'no-cache' } });
    } catch { return new Response('', { status: 404 }); }
  });
}
let anuncioPendente = null; // anúncio do Mercado esperando o Precificador abrir
ipcMain.handle('ferramentas:guardar', (_e, a) => { anuncioPendente = a || null; });
ipcMain.handle('ferramentas:pendente', () => { const a = anuncioPendente; anuncioPendente = null; return a; });
// só a espécie "de verdade" serve pras páginas (o apelido da Name Tag não)
const comEspecie = (p) => { const e = especies().get(Number(p?.speciesId)); return e ? { ...p, especie: e.n } : null; };
// ficha colada: o nome manda, porque nos de Outland o jogo escreve o número da espécie comum
ipcMain.handle('ferramentas:ficha', (_e, f) => {
  const n = String(f?.especieNome || '').trim().toLowerCase(), e = n && [...especies().values()].find((x) => x.n.toLowerCase() === n);
  return comEspecie(e ? { ...f, speciesId: e.id } : f);
});
ipcMain.handle('ferramentas:pokemons', async () => {
  try { return (await naTela('window.listarPokemons ? window.listarPokemons() : []')).map(c => ({ ...c, pokemons: c.pokemons.map(comEspecie).filter(Boolean) })); } catch { return []; }
});


// Precificador: as vendas de cada espécie ficam guardadas no PC e valem 2 horas
const VENDAS_ARQ = () => path.join(app.getPath('userData'), 'precos-vendas.json'), VENDAS_VALE = 2 * 3600e3;
let vendasGuardadas = null;
const lerGuardadas = () => { if (!vendasGuardadas) { try { const g = JSON.parse(fs.readFileSync(VENDAS_ARQ(), 'utf8')); vendasGuardadas = g.v === 1 && g.esp ? g : null; } catch { /* primeira vez */ } vendasGuardadas ||= { v: 1, esp: {} }; } return vendasGuardadas; };
// a espécie no formato que a conta de nota do jogo pede: status base e os das evoluções anteriores
let antesDe = null;
function espDaNota(id) {
  const m = especies(), e = m.get(Number(id)); if (!e) return null;
  if (!antesDe) { antesDe = new Map(); for (const x of m.values()) for (const y of x.evo || []) if (!antesDe.has(y)) antesDe.set(y, x.id); }
  const b = ([hp, atk, def, spAtk, spDef, speed]) => ({ hp, atk, def, spAtk, spDef, speed }), anc = [];
  for (let a = antesDe.get(e.id), passos = 1; a && passos < 5; a = antesDe.get(a), passos++) anc.push({ bases: b(m.get(a).b), passos });
  const [baseHp, baseAtk, baseDef, baseSpAtk, baseSpDef, baseSpeed] = e.b;
  return { id: e.id, n: e.n, baseHp, baseAtk, baseDef, baseSpAtk, baseSpDef, baseSpeed, notaAncestrais: anc.length ? anc : null };
}
const contaValida = (id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id);
ipcMain.handle('precos:vendas', async (_e, id, especie, shiny, denovo) => {
  const esp = espDaNota(especie); if (!contaValida(id) || !esp) return { error: 'não conheço essa espécie' };
  const g = lerGuardadas(), k = `${esp.id}${shiny ? 's' : ''}`, tem = g.esp[k];
  if (tem && !denovo && Date.now() - tem.em < VENDAS_VALE) return tem;
  let r; try { r = await naTela(`window.lerVendas(${JSON.stringify(id)}, ${JSON.stringify(esp)}, ${!!shiny})`); } catch { r = { error: 'não deu para ler agora' }; }
  if (!Array.isArray(r?.linhas)) return tem ? { ...tem, velho: true } : r?.error ? r : { error: 'não deu para ler agora' };
  g.esp[k] = r;
  for (const x of Object.keys(g.esp).sort((a, b) => g.esp[b].em - g.esp[a].em).slice(80)) delete g.esp[x];
  try { fs.writeFileSync(VENDAS_ARQ() + '.tmp', JSON.stringify(g)); fs.renameSync(VENDAS_ARQ() + '.tmp', VENDAS_ARQ()); } catch (e) { console.error('[precos]', e.message); }
  return r;
});
ipcMain.handle('precos:anuncios', async (_e, id, pk) => {
  const esp = espDaNota(pk?.speciesId); if (!contaValida(id) || !esp) return { error: 'não conheço essa espécie' };
  try { return await naTela(`window.lerAnuncios(${JSON.stringify(id)}, ${JSON.stringify(esp)}, ${JSON.stringify(pk)})`); } catch { return { error: 'não deu para ler agora' }; }
});

// Simulador de PvP: as regras públicas do jogo ficam guardadas no PC e se renovam uma vez por dia
let regrasVindo = null;
ipcMain.handle('pvp:regras', async () => {
  const arq = path.join(app.getPath('userData'), 'pvp-regras.json');
  let g = null; try { g = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { /* primeira vez */ }
  if (g && g.v === 1 && g.tipos && Date.now() - g.em < 24 * 3600e3) return g;
  regrasVindo ||= naTela('window.regrasPvp ? window.regrasPvp() : null').catch(() => null).finally(() => { regrasVindo = null; });
  const n = await regrasVindo;
  if (!n) return g;
  n.tipos ||= g?.tipos || null;
  try { fs.writeFileSync(arq + '.tmp', JSON.stringify(n)); fs.renameSync(arq + '.tmp', arq); } catch (e) { console.error('[pvp]', e.message); }
  return n;
});
// partidas ranqueadas com a posição real dos dois times (as últimas 800) e a gravação inteira das últimas 60, para conferir o cálculo
const PARTIDAS = () => path.join(app.getPath('userData'), 'pvp-partidas.json');
const lerPartidas = () => { try { const v = JSON.parse(fs.readFileSync(PARTIDAS(), 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };
const ladoValido = (l) => Array.isArray(l) && l.length > 0 && l.length <= 5 && l.every((x) => Number.isInteger(x?.e) && Number.isInteger(x.casa) && x.casa >= 0 && x.casa < 30);
ipcMain.handle('pvp:partidas', () => lerPartidas());
ipcMain.on('pvp:partida', (e, conta, p, gravacao) => {
  if (!mainWin || e.sender !== mainWin.webContents || !/^[\w-]{1,40}$/.test(String(conta)) || !Number.isInteger(p?.id) || !ladoValido(p.eu) || !ladoValido(p.ele)) return;
  try {
    const l = lerPartidas(); if (l.some((x) => x.id === p.id && x.conta === conta)) return;
    l.push({ ...p, conta }); fs.writeFileSync(PARTIDAS() + '.tmp', JSON.stringify(l.slice(-800))); fs.renameSync(PARTIDAS() + '.tmp', PARTIDAS());
    if (typeof gravacao !== 'string' || gravacao.length > 600e3) return;
    const dir = path.join(app.getPath('userData'), 'pvp-gravacoes'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${p.id}-${conta}.json`), gravacao);
    fs.readdirSync(dir).filter((x) => /^\d+-[\w-]+\.json$/.test(x)).sort((a, b) => parseInt(a) - parseInt(b)).slice(0, -60).forEach((x) => fs.unlinkSync(path.join(dir, x)));
  } catch (err) { console.error('[pvp] partida', err.message); }
});
ipcMain.handle('pvp:pedir', async (_e, id, qual, arg) => {
  if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id) || typeof qual !== 'string') return { error: 'conta inválida' };
  try { return await naTela(`window.pedirPvp(${JSON.stringify(id)}, ${JSON.stringify(qual)}, ${JSON.stringify(arg ?? null)})`); } catch { return { error: 'não deu para ler agora' }; }
});

// pergunta algo à tela principal
let mainWin = null;
async function naTela(js) {
  if (!mainWin || mainWin.isDestroyed()) throw new Error('app fechando');
  return mainWin.webContents.executeJavaScript(js);
}

// ---------- novidades e apoio ----------
// Pergunta ao GitHub qual é a versão publicada mais nova. Não manda nada sobre você nem baixa nada sozinho.
let ultima = null;
ipcMain.handle('versao:nova', async () => {
  if (ultima && Date.now() - ultima.em < 3 * 3600e3) return ultima;
  try {
    const r = await net.fetch('https://api.github.com/repos/dgomes04/z-deck/releases/latest', { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15e3) });
    const versao = r.ok ? String((await r.json()).tag_name || '').replace(/^v/, '') : '';
    ultima = { em: Date.now(), atual: app.getVersion(), versao: /^\d+(\.\d+){1,3}$/.test(versao) ? versao : null };
  } catch { return { atual: app.getVersion(), versao: null }; }
  return ultima;
});
ipcMain.handle('pix:qr', async (_e, codigo) => { try { return await require('qrcode').toDataURL(String(codigo), { margin: 1, width: 440 }); } catch { return null; } });

// processo de uma página, e a espera até ele fechar: reabrir antes reaproveitaria o processo cheio. Às vezes o Chromium
// segura o processo vazio por muito tempo: depois de 4 s, se nenhuma página nem quadro o usa, o app encerra a sobra
ipcMain.handle('processo:de', (_e, id) => { const wc = webContents.fromId(Number(id)); return wc && !wc.isDestroyed() && wc.getType() === 'webview' ? wc.getOSProcessId() : 0; });
ipcMain.handle('processo:fechou', async (_e, pid, espera = 4000, max = 15e3) => {
  const vivo = () => app.getAppMetrics().some(m => m.pid === pid && m.type === 'Tab');
  const usado = () => webContents.getAllWebContents().some(wc => { try { return !wc.isDestroyed() && (wc.getOSProcessId() === pid || wc.mainFrame.framesInSubtree.some(f => f.osProcessId === pid)); } catch { return true; } });
  const t0 = Date.now(); let encerrei = false;
  while (pid && vivo() && Date.now() - t0 < max) {
    if (!encerrei && Date.now() - t0 > espera && !usado()) { encerrei = true; try { process.kill(pid); } catch { /* fechou sozinho */ } }
    await new Promise(r => setTimeout(r, 250));
  }
  return !vivo();
});

// ---------- economia de memória ----------
// anúncios e rastreadores de terceiros: não fazem falta pros pontos nem pro jogo
const BLOCK = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'amazon-adsystem.com',
  'scorecardresearch.com', 'google-analytics.com', 'googletagmanager.com', 'facebook.net', 'connect.facebook.net',
  'sharethrough.com', 'adsrvr.org', 'adnxs.com', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com',
  'pubmatic.com', 'rubiconproject.com', 'casalemedia.com', 'openx.net', 'moatads.com', 'quantserve.com',
  'hotjar.com', 'clarity.ms', 'branch.io', 'segment.io', 'mixpanel.com', 'amplitude.com', 'sentry.io'];
// nas lives de segundo plano também saem o pagamento, as extensões e o módulo de anúncios do Google (108 MB na Kick): são processos inteiros que ninguém usa ali
const BLOCK_FUNDO = ['stripe.com', 'stripe.network', 'ext-twitch.tv', 'imasdk.googleapis.com'];
const emFundo = new Set();
// a página pode começar a carregar antes do aviso "fundo" chegar: o endereço dela resolve. Só Twitch e Kick, para não mexer em pagamento do jogo
const deLive = (d) => { try { return /^https:\/\/(www\.)?(twitch\.tv|kick\.com)\//.test(d.webContents?.getURL() || ''); } catch { return false; } };
// a página escondida que lê o saldo não precisa do vídeo, que deixaria uns 40 MB presos por canal lido
const VIDEO = ['ttvnw.net', 'live-video.net'], semVideo = new Set();
ipcMain.on('sem-video', (_e, id) => { const wc = webContents.fromId(Number(id)); if (wc && wc.getType() === 'webview') { const n = wc.id; semVideo.add(n); wc.once('destroyed', () => semVideo.delete(n)); } });
ipcMain.on('fundo', (_e, id) => { const wc = webContents.fromId(Number(id)); if (wc && !emFundo.has(wc.id)) { emFundo.add(wc.id); const n = wc.id; wc.once('destroyed', () => emFundo.delete(n)); } });
const blockedSessions = new WeakSet();
function blockAds(ses) {
  if (!ses || blockedSessions.has(ses)) return;
  blockedSessions.add(ses);
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (d, cb) => {
    let host = '';
    try { host = new URL(d.url).hostname; } catch { /* url estranha */ }
    const bate = (b) => host === b || host.endsWith('.' + b);
    cb({ cancel: BLOCK.some(bate) || ((emFundo.has(d.webContentsId) || deLive(d)) && BLOCK_FUNDO.some(bate)) || (semVideo.has(d.webContentsId) && VIDEO.some(bate)) });
  });
}

// quem está logado nas lives (lê os cookies da sessão, sem abrir nada)
ipcMain.handle('logins', async (_e, partition) => {
  const ses = session.fromPartition(partition || 'persist:main');
  const tw = await ses.cookies.get({ domain: 'twitch.tv' }).catch(() => []);
  const kk = await ses.cookies.get({ domain: 'kick.com' }).catch(() => []);
  const twLogin = tw.find(c => c.name === 'login')?.value || (tw.some(c => c.name === 'auth-token') ? '?' : null);
  const kkSess = kk.find(c => /session_token|kick_session|XSRF/i.test(c.name) && /session_token/i.test(c.name));
  // a Kick dá esse cookie até pra visitante: só ela sabe dizer se tem conta por trás
  let kick = kkSess ? '?' : null, visitante = false;
  if (kkSess) {
    const r = await ses.fetch('https://kick.com/api/v1/user', { headers: { accept: 'application/json', authorization: 'Bearer ' + decodeURIComponent(kkSess.value) }, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (r?.ok) kick = (await r.json().catch(() => null))?.username || '?';
    else if (r?.status === 401) visitante = true;
  }
  return { twitch: twLogin ? decodeURIComponent(twLogin) : null, kick, visitante };
});

// foto dos canais, guardada no PC por 7 dias
const avatarEm = (p, n) => path.join(app.getPath('userData'), 'avatares', `${p}-${n}.txt`);
ipcMain.handle('avatar', async (_e, { plat, nome }) => {
  const n = String(nome || '').toLowerCase();
  if (!['twitch', 'kick'].includes(plat) || !/^[a-z0-9_-]{1,40}$/.test(n)) return null;
  const arq = avatarEm(plat, n);
  try { if (Date.now() - fs.statSync(arq).mtimeMs < 7 * 864e5) return fs.readFileSync(arq, 'utf8'); } catch { /* ainda não tem */ }
  try {
    const url = plat === 'twitch' ? (await getText('https://decapi.me/twitch/avatar/' + n)).trim().replace('300x300', '70x70') : JSON.parse(await getText('https://kick.com/api/v2/channels/' + n)).user?.profile_pic;
    if (!/^https:\/\//.test(url || '')) return null;
    const r = await net.fetch(url), tipo = r.headers.get('content-type') || '';
    if (!r.ok || !tipo.startsWith('image/')) return null;
    const buf = Buffer.from(await r.arrayBuffer()), img = nativeImage.createFromBuffer(buf);
    // as da Kick são WebP, que o nativeImage não lê: vão como vieram
    const dados = !img.isEmpty() ? img.resize({ width: 64 }).toDataURL() : buf.length < 600e3 ? `data:${tipo.split(';')[0]};base64,${buf.toString('base64')}` : null;
    if (!dados) return null;
    fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, dados);
    return dados;
  } catch { return null; }
});

// desenho dos Pokémon (o mapa espécie → arquivo é o do Simulador)
let mapaSprites = null;
const lerSprites = () => {
  try { const w = {}; if (!mapaSprites) { require('vm').runInNewContext(fs.readFileSync(path.join(SRC, 'ferramentas', 'catalogo', 'sprites.js'), 'utf8'), Object.assign(w, { window: w }), { timeout: 3000 }); mapaSprites = JSON.parse(JSON.stringify(w.PI_SPRITES)); } return mapaSprites; } catch { return {}; }
};
ipcMain.handle('sprites', lerSprites);

// um desenho só, para o painel do modo leve (a página é do jogo e não alcança os arquivos do app)
ipcMain.handle('sprite:dado', (_e, id, shiny) => {
  const s = lerSprites()[id], n = s && ((shiny && s[1]) || s[0]);
  try { return Number.isInteger(n) ? 'data:image/webp;base64,' + fs.readFileSync(path.join(SRC, 'ferramentas', 'sprites', n + '.webp')).toString('base64') : null; } catch { return null; }
});

// relatório flutuante: janelinha por cima das outras, com os números de todas as contas
let relWin = null;
ipcMain.handle('relatorio:abrir', () => {
  if (relWin && !relWin.isDestroyed()) { relWin.close(); return false; }
  relWin = new BrowserWindow({ width: 380, height: 420, minWidth: 260, minHeight: 120, title: 'Relatório · Z Deck', alwaysOnTop: true, autoHideMenuBar: true, maximizable: false, fullscreenable: false,
    icon: path.join(RAIZ, 'build', 'icon.png'), backgroundColor: '#0e1322', webPreferences: { preload: path.join(SRC, 'pontes', 'relatorio-preload.js'), contextIsolation: true } });
  relWin.setAlwaysOnTop(true, 'floating');
  relWin.on('closed', () => { relWin = null; });
  relWin.loadFile(path.join(SRC, 'relatorio', 'relatorio.html'));
  return true;
});
ipcMain.handle('relatorio:dados', async () => { try { return await naTela('window.relatorioDados ? window.relatorioDados() : null'); } catch { return null; } });

ipcMain.handle('fullscreen', (e, on) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) w.setFullScreen(!!on);
  return true;
});

// uso do processador entre uma medição e outra, pela soma de cada processo: não depende de quem mais mediu no meio
let cpuAntes = null;
const NUCLEOS = require('os').cpus().length;
function usoCpu(todos) {
  const t = Date.now();
  if (cpuAntes && t - cpuAntes.t < 2000) return cpuAntes.uso; // pedidos colados usam a mesma medição
  const seg = new Map(todos.map(m => [m.pid, m.cpu.cumulativeCPUUsage ?? 0])), uso = new Map();
  if (cpuAntes) for (const [pid, s] of seg) uso.set(pid, Math.max(0, s - (cpuAntes.seg.get(pid) ?? s)) / ((t - cpuAntes.t) / 1000) / NUCLEOS * 100);
  cpuAntes = { t, seg, uso };
  return uso;
}
ipcMain.handle('metrics', () => {
  const todos = app.getAppMetrics(), usos = usoCpu(todos), cpuDe = (m) => usos.get(m.pid) || 0, mem = new Map(todos.map(m => [m.pid, m]));
  // só o que é do processo: os arquivos do Chromium que todos compartilham (uns 90 MB) não contam de novo em cada um
  const mb = (m) => m ? Math.round(Math.min(m.memory.workingSetSize, m.memory.privateBytes ?? Infinity) / 1024) : 0;
  const l = webContents.getAllWebContents().filter(wc => !wc.isDestroyed()).map(wc => {
    // a página e os quadros (iframes) dela, que rodam em processos próprios. A janela também lista os das contas e lives: esses não são dela
    const pids = new Set([wc.getOSProcessId()]);
    try { for (const f of wc.mainFrame.framesInSubtree) if (webContents.fromFrame(f) === wc) pids.add(f.osProcessId); } catch { /* carregando */ }
    let url = '';
    try { const u = new URL(wc.getURL()); url = u.hostname + u.pathname; } catch { /* */ }
    return { id: wc.id, type: wc.getType(), url, pids };
  });
  const parte = require('./medidor').repartir(l, pid => mb(mem.get(pid)), pid => usos.get(pid) || 0);
  const pages = l.map(({ id, type, url }, i) => ({ id, type, url, mb: parte[i].mb, cpu: parte[i].cpu, juntas: parte[i].juntas }));
  return { total: todos.reduce((s, m) => s + mb(m), 0), cpu: Math.round(todos.reduce((s, m) => s + cpuDe(m), 0) * 10) / 10,
    ram: Math.round(require('os').totalmem() / 1048576), nucleos: require('os').cpus().length, versao: app.getVersion(), pages,
    other: todos.filter(m => m.type !== 'Tab' && m.type !== 'Renderer').map(m => ({ type: m.type, mb: mb(m) })) };
});

// login com Google/Discord às vezes abre em janelinha e precisa dela pra devolver o login
const POPUP_AUTH = ['accounts.google.com', 'discord.com', 'id.twitch.tv'];
function openLinkOutside(url) {
  let u;
  try { u = new URL(url); } catch { return; }
  if (!/^https?:$/.test(u.protocol)) return;
  if (BLOCK.some(b => u.hostname === b || u.hostname.endsWith('.' + b))) return;
  shell.openExternal(url);
}

app.on('web-contents-created', (_e, wc) => {
  blockAds(wc.session);
  // vale pra TODA página do app (lives, PokeIdle, janelas de login e janelinhas):
  // link que abriria janela nova vai pro navegador padrão do PC (ex.: Brave)
  wc.setWindowOpenHandler(({ url }) => {
    let host = '';
    try { host = new URL(url).hostname; } catch { /* */ }
    if (POPUP_AUTH.some(a => host === a || host.endsWith('.' + a))) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true } };
    }
    if (url && url !== 'about:blank') openLinkOutside(url);
    return { action: 'deny' };
  });
  if (wc.getType() === 'webview') {
    wc.setBackgroundThrottling(false);
    const external = openLinkOutside;
    // link que sairia do site (da live ou do PokeIdle) também abre fora, pra aba não sair do lugar
    wc.on('will-navigate', (ev, url) => {
      let from, to;
      try { from = new URL(wc.getURL()).hostname.replace(/^www\./, ''); to = new URL(url).hostname.replace(/^www\./, ''); } catch { return; }
      // logins (Discord/Google/Twitch) vão e voltam dentro da própria aba
      const AUTH = ['discord.com', 'accounts.google.com', 'id.twitch.tv', 'twitch.tv', 'kick.com', 'pokeidle.io', 'challenges.cloudflare.com'];
      const isAuth = (h) => AUTH.some(a => h === a || h.endsWith('.' + a));
      if (isAuth(from) && isAuth(to) && (/discord|google|id\.twitch/.test(from + to))) return;
      if (from && to && from !== to && !to.endsWith('.' + from)) { ev.preventDefault(); external(url); }
    });
  }
});

// ---------- bandeja (perto do relógio) e iniciar com o Windows ----------
let tray = null, quitting = false, menuBandeja = () => {};
require('./discord.js');
const iniciaJunto = () => app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin;
ipcMain.handle('inicio:ler', () => iniciaJunto());
ipcMain.handle('inicio:definir', (_e, on) => { if (!TESTING) { app.setLoginItemSettings({ openAtLogin: !!on, args: ['--hidden'] }); menuBandeja(); } return iniciaJunto(); });
const SITES = { novidades: 'https://github.com/dgomes04/z-deck/releases', baixar: 'https://github.com/dgomes04/z-deck/releases/latest',
  hunt: 'https://chromewebstore.google.com/detail/' + extensoes.IDS.hunt, rotom: 'https://chromewebstore.google.com/detail/' + extensoes.IDS.rotom };
ipcMain.handle('abrir:site', (_e, qual) => { if (Object.hasOwn(SITES, qual)) shell.openExternal(SITES[qual]); });
// quem já abria junto com o Windows continua abrindo, agora com a identificação atual
function reatarInicio() {
  if (!app.isPackaged) return;
  const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', reg = (a, f) => require('child_process').execFile('reg', a, f);
  reg(['query', RUN], (e, txt) => {
    const l = e ? [] : iniciosAntigos(txt, process.execPath, ANTERIOR.exe, APP_ID); if (!l.length) return;
    app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] }); menuBandeja();
    for (const n of l) reg(['delete', RUN, '/v', n, '/f'], () => {}); // duas entradas abririam o app duas vezes
  });
}
function setupTray(win, iconPath) {
  if (TESTING) return;
  const show = () => { if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
  app.on('second-instance', show);
  const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  reatarInicio();
  tray.setToolTip('Z Deck');
  const menu = () => Menu.buildFromTemplate([
    { label: 'Abrir Z Deck', click: show },
    { label: 'Iniciar com o Windows', type: 'checkbox', checked: app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin,
      click: (it) => { app.setLoginItemSettings({ openAtLogin: it.checked, args: ['--hidden'] }); tray.setContextMenu(menu()); } },
    { type: 'separator' },
    { label: 'Sair', click: () => { quitting = true; app.quit(); } },
  ]);
  menuBandeja = () => tray.setContextMenu(menu());
  menuBandeja();
  tray.on('click', show);
  // fechar a janela = continua rodando na bandeja (as lives e o jogo seguem)
  let avisou = false;
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!avisou && Notification.isSupported()) {
      avisou = true;
      new Notification({ title: 'Z Deck continua rodando', body: 'Está perto do relógio. Clique com o botão direito no ícone pra sair.' }).show();
    }
  });
}
app.on('before-quit', () => { quitting = true; });

app.on('window-all-closed', () => app.quit());
