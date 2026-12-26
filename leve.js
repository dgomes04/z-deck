// Modo leve: a conta troca a página do jogo por uma página mínima do próprio pokeidle.io, que só mantém a conexão com o
// servidor (poke-preload.js, leveMotor). Sem mapa, sem cena, sem a interface do jogo. A caça é feita no servidor.
// Quando uma automação precisa da tela (a /hunt), o jogo abre só naquela conta e depois volta ao modo leve.
const URL_JOGO = 'https://pokeidle.io/app', URL_LEVE = 'https://pokeidle.io/robots.txt';
const leveTemp = new Set(); // contas em modo leve com o jogo aberto por um instante
const leveDe = (a) => !!(a && a.leve);
const contaDe = (wv) => cfg.settings.pokeAccounts.find(a => pokeViews[a.id] === wv);
const urlDaConta = (a) => leveDe(a) && !leveTemp.has(a.id) ? URL_LEVE : URL_JOGO;
// o jogo está fechado nesta conta agora? (as automações que usam a tela perguntam aqui)
function leveLigado(wv) { const a = contaDe(wv); return leveDe(a) && !leveTemp.has(a.id); }

const carregadaEm = {}; // id -> quando a página carregou (recarga programada)
async function irPara(wv, url) {
  for (let i = 0; i < 4; i++) { // trocar de página no meio de um carregamento aborta: confere e tenta de novo
    if (contaDe(wv) === undefined) return; // a página foi trocada por outra enquanto esperava
    try { await wv.loadURL(url); return; } catch { await sleep(1200); }
    try { if (wv.getURL().startsWith(url) && !wv.isLoading()) return; } catch { /* ainda nascendo */ }
  }
}
let janela = 'frente'; // onde está a janela do Z Deck: na frente, atrás de outra ou escondida
const FPS_ATRAS = 10;
const fpsAgora = () => { const f = Number(cfg.settings.fps) || 0; return janela === 'frente' ? f : Math.min(f || FPS_ATRAS, FPS_ATRAS); };
window.api.aoMudarJanela((j) => { janela = j; if (!cfg?.settings?.pokeAccounts) return; esconderContas(); cfg.settings.pokeAccounts.forEach(leveAjustes); });
// Trocar só o endereço deixaria a memória do jogo (uns 100 MB por conta) presa no processo: fecha a página, espera o
// processo sair e abre a mínima em um processo novo. São uns 2 s sem conexão, como em qualquer troca de página.
async function recriarPagina(a) {
  const wv = pokeViews[a.id], tile = pokeTiles[a.id];
  if (!wv || !tile) return;
  const pid = await window.api.processoDe(wv.getWebContentsId()).catch(() => 0);
  if (pokeViews[a.id] !== wv) return;
  delete pokeViews[a.id]; delete tileInfo[a.id];
  if (pokeWv === wv) pokeWv = null;
  wv.remove();
  await window.api.processoFechou(pid, 500, 4000).catch(() => {});
  if (a.fechada || pokeViews[a.id] || !pokeTiles[a.id]) return; // fechada ou reaberta enquanto esperava
  criarJogo(a, tile);
  if (cfg.settings.pokeMain === a.id) pokeWv = pokeViews[a.id];
  applyPokeLayout();
}
// depois de uma automação que abriu o jogo: quando a conta estiver livre, devolve a memória
function enxugar(a, wv) {
  setTimeout(() => { if (pokeViews[a.id] === wv && leveLigado(wv)) withLock(wv, async () => { if (pokeViews[a.id] === wv && leveLigado(wv)) await recriarPagina(a); }); }, 20e3);
}
function contaNaTela(a) {
  return janela !== 'escondida' && document.body.dataset.tela === 'contas' && (cfg.settings.pokeLayout !== 'focus' || cfg.settings.pokeSel === a.id);
}
// conta fora da tela: o jogo segue conectado e caçando, mas não gasta processador para desenhar o que ninguém vê
function esconderContas() { for (const a of cfg.settings.pokeAccounts || []) pokeTiles[a.id]?.classList.toggle('fora', !contaNaTela(a)); }
function leveAjustes(a) { // limite de quadros e "estou fora da tela", sem recarregar a página
  const wv = pokeViews[a.id];
  if (!wv) return;
  try { wv.executeJavaScript(`window.__plFps = ${fpsAgora()}; window.__plEscondido = ${!contaNaTela(a)}; window.__plLay = ${JSON.stringify(cfg.settings.pokeLayout)}; window.__plBlocos = ${JSON.stringify(cfg.settings.blocosFora || [])}; window.__plPintar && !window.__plEscondido && window.__plPintar(); 1`).catch(() => {}); } catch { /* ainda carregando: o dom-ready chama de novo */ }
}
let fonteLeve = null;
async function leveAoCarregar(a, wv) {
  carregadaEm[a.id] = Date.now(); leveAjustes(a); pintarLeve(a);
  if (!leveLigado(wv)) return;
  fonteLeve ||= window.api.fonte(); // o painel do modo leve roda na página do jogo: a fonte do app vai por aqui
  const f = await fonteLeve;
  if (f) try { await wv.executeJavaScript(`(() => { const f = new FontFace('Inter', 'url(data:font/woff2;base64,${f})', { weight: '100 900' }); return f.load().then(x => { document.fonts.add(x); return 1; }); })()`); } catch { /* sem a fonte, vale a do Windows */ }
}
function pintarLeve(a) {
  const tile = pokeTiles[a.id], b = tile?.querySelector('[data-a=leve]');
  if (!b) return;
  tile.classList.toggle('leve', leveDe(a));
  b.innerHTML = ic('moon'); b.classList.toggle('on', leveDe(a));
  b.title = leveDe(a) ? 'Modo leve ligado: só a conexão com o servidor. Clique pra abrir o jogo.' : 'Modo leve: fecha a página do jogo e mantém só a conexão (gasta muito menos)';
}

// Cada conta segue a escolha mais recente: quem começou antes e ainda está na fila desiste dela.
const escolhaDe = {}; let nEscolha = 0, ultimaTodas = 0, leveIndo = null; // leveIndo: para onde a troca de todas está indo (null = nenhuma em andamento)
const trocando = new Set(); // contas com a página sendo trocada agora
function escolherLeve(a, ligar) { escolhaDe[a.id] = ++nEscolha; a.leveVolta = false; return definirLeve(a.id, ligar); } // o botão da lua
// "volta ao leve sozinha depois": não vale se você acabou de mandar abrir todas
const voltarDepois = (a) => { if (leveIndo !== false) a.leveVolta = true; };
async function definirLeve(id, ligar, sozinho = false) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id), wv = pokeViews[id], auto = !!(sozinho && ligar);
  if (a && !!a.leveAuto !== auto) { a.leveAuto = auto; save(); } // ligado pelo "fora da tela": volta ao jogo quando a conta aparecer
  if (!a || leveDe(a) === !!ligar) return;
  if (!wv) { a.leve = !!ligar; save(); pintarLeve(a); return; } // conta fechada: vale quando abrir
  a.leve = !!ligar; save(); pintarLeve(a);
  delete tileInfo[id]; // os números voltam na próxima leitura
  blog(`${a.name}: ${ligar ? 'modo leve ligado (só a conexão com o servidor)' : 'jogo aberto'}.`, '', 'conta');
  if (!leveTemp.has(id)) { trocando.add(id); try { await (ligar ? recriarPagina(a) : irPara(wv, urlDaConta(a))); } finally { trocando.delete(id); } }
  if (window.hubAtualizar) hubAtualizar();
  setTimeout(refreshTileInfo, 5e3);
}
async function leveEmTodas(ligar) {
  const n = ++nEscolha, s = cfg.settings, vale = (a) => escolhaDe[a.id] === n && s.pokeAccounts.includes(a);
  ultimaTodas = n; leveIndo = ligar; s.leveAlvo = ligar; // se o app fechar no meio, termina ao abrir
  for (const a of s.pokeAccounts) { escolhaDe[a.id] = n; a.leveVolta = false; }
  save();
  for (const a of [...s.pokeAccounts]) {
    if (ultimaTodas !== n) return; // outra troca de todas começou
    if (!vale(a)) continue;
    if (leveDe(a) === ligar) { if (a.leveAuto) { a.leveAuto = false; save(); } continue; }
    const wv = pokeViews[a.id], trocar = () => vale(a) ? definirLeve(a.id, ligar) : null;
    // espera a automação da conta terminar. Se ela mesma abriu o jogo por um instante, abrir é só não fechar depois
    await (!wv || (!ligar && leveTemp.has(a.id)) ? trocar() : withLock(wv, trocar)).catch(() => {});
    if (vale(a)) await sleep(1500); // uma conexão de cada vez
  }
  if (ultimaTodas !== n) return;
  leveIndo = null; delete s.leveAlvo; save();
}
// o app fechou no meio de uma troca de todas: abre já do jeito escolhido
function leveRetomar() {
  const s = cfg.settings;
  if (typeof s.leveAlvo !== 'boolean') return;
  for (const a of s.pokeAccounts) { a.leve = s.leveAlvo; a.leveAuto = false; a.leveVolta = false; }
  delete s.leveAlvo; save();
}
// a página que está aberta é a que deveria estar? (o jogo pode não ter aberto na hora da troca)
function leveConferir() {
  for (const a of cfg?.settings?.pokeAccounts || []) {
    const wv = pokeViews[a.id];
    const errada = () => { try { return pokeViews[a.id] === wv && !trocando.has(a.id) && !leveTemp.has(a.id) && !wv.isLoading() && wv.getURL().startsWith(leveDe(a) ? URL_JOGO : URL_LEVE); } catch { return false; } };
    if (wv && errada()) withLock(wv, async () => { if (errada()) { trocando.add(a.id); try { await (leveDe(a) ? recriarPagina(a) : irPara(wv, URL_JOGO)); } finally { trocando.delete(a.id); } } }).catch(() => {});
  }
}
setInterval(leveConferir, 20e3);

// abre o jogo só pra uma automação e volta. Roda dentro da trava da conta (withLock), então nada mais mexe nela.
async function comJogoAberto(wv, fn) {
  const a = contaDe(wv);
  if (!a || leveTemp.has(a.id)) return fn();
  leveTemp.add(a.id);
  try {
    await irPara(wv, URL_JOGO);
    let ok = false;
    for (let i = 0; i < 45 && !ok; i++) {
      await sleep(2000);
      const t = await runIn(wv, pageTileInfo, null, 8e3).catch(() => null);
      if (t?.login || t?.outra) throw new Error('conta deslogada ou aberta em outro lugar');
      ok = !!(t && !t.leve && t.pk);
    }
    if (!ok) throw new Error('o jogo não abriu a tempo');
    await sleep(2500); // a /hunt termina de se montar
    return await fn();
  } finally {
    leveTemp.delete(a.id);
    if (leveDe(a)) { await irPara(wv, URL_LEVE); enxugar(a, wv); }
  }
}

// o jogo pediu o desafio humano: abre o jogo de verdade pra você resolver (o app não responde nada por você)
function leveDesafio(a) {
  blog(`${a.name}: o jogo pediu uma verificação humana. Abri o jogo pra você resolver.`, 'err', 'conta');
  voltarDepois(a);
  avisar('conta', 'Conta pede verificação', 'abra a conta e confirme no jogo.', { conta: a.name });
  definirLeve(a.id, false);
}

// abriu o jogo só pra entrar na conta ou resolver a verificação: quando ela estiver jogando há 1 min, volta ao modo leve
function leveAbrirPedido(a) { const i = tileInfo[a.id]; if (i?.login || i?.desafio) voltarDepois(a); definirLeve(a.id, false); }
setInterval(async () => {
  for (const a of cfg?.settings?.pokeAccounts || []) {
    const i = tileInfo[a.id];
    if (!a.leveVolta || leveDe(a) || !i || i.login || i.outra || i.reconn || !i.pk || Date.now() - (carregadaEm[a.id] || Date.now()) < 60e3) continue;
    const desafio = await runIn(pokeViews[a.id], () => !!document.getElementById('desafio-humano'), null, 5e3).catch(() => true);
    if (!desafio && a.leveVolta) { a.leveVolta = false; definirLeve(a.id, true); }
  }
}, 20e3);

// recarga programada: só contas com o jogo aberto, fora da tela e sem automação usando
setInterval(() => {
  const h = Number(cfg?.settings?.recarregarH) || 0;
  if (!h) return;
  const a = cfg.settings.pokeAccounts.find(x => !leveDe(x) && !contaNaTela(x) && carregadaEm[x.id] && Date.now() - carregadaEm[x.id] > h * 3600e3);
  if (!a) return; // uma por minuto, pra nunca parar todas juntas
  carregadaEm[a.id] = Date.now();
  const wv = pokeViews[a.id];
  if (wv) withLock(wv, async () => {
    if (cfg.settings.limparNaRecarga !== false) await window.api.limparCache('persist:' + a.id).catch(() => {}); // só arquivos: o login fica
    if (pokeViews[a.id] === wv) { wv.reload(); await sleep(15e3); }
  });
}, 60e3);

// modo leve fora da tela: 5 min sem aparecer (ou com o app na bandeja) fecha a página do jogo; ao abrir a conta, ela volta
const LEVE_FORA_MS = 5 * 60e3, foraDesde = {};
const aVista = (a) => !document.hidden && contaNaTela(a);
function leveForaDaTela(agora = Date.now()) {
  for (const a of cfg?.settings?.pokeAccounts || []) {
    const wv = pokeViews[a.id];
    if (!wv) { delete foraDesde[a.id]; continue; }
    if (aVista(a)) {
      delete foraDesde[a.id];
      if (a.leveAuto && !leveTemp.has(a.id)) definirLeve(a.id, false);
      continue;
    }
    const i = tileInfo[a.id];
    if (!cfg.settings.leveFora || leveDe(a) || a.leveVolta || leveTemp.has(a.id) || !i || i.login || i.outra || i.reconn || !i.pk) { delete foraDesde[a.id]; continue; }
    foraDesde[a.id] ||= agora;
    if (agora - foraDesde[a.id] < LEVE_FORA_MS) continue;
    delete foraDesde[a.id];
    withLock(wv, async () => { // espera a automação da conta terminar
      const desafio = await runIn(wv, () => !!document.getElementById('desafio-humano'), null, 5e3).catch(() => true);
      if (!desafio && cfg.settings.leveFora && !aVista(a) && !leveDe(a) && pokeViews[a.id] === wv) await definirLeve(a.id, true, true);
    });
  }
}
setInterval(leveForaDaTela, 2e3);
