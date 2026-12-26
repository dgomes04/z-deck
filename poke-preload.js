// Preload das abas do PokeIdle: roda antes do jogo e injeta a extensão /hunt,
// do mesmo jeito que o navegador faria (scripts "MAIN" no mundo da página).
const { ipcRenderer, webFrame } = require('electron');

const LEVE = location.hostname === 'pokeidle.io' && location.pathname === '/robots.txt'; // página mínima do modo leve
if (location.hostname === 'pokeidle.io') {
  window.addEventListener('message', (ev) => { // botões e avisos do painel do modo leve
    if (ev.source !== window || !ev.data) return;
    if (ev.data.__plJogo) ipcRenderer.sendToHost('jogo-aviso', ev.data.__plJogo);
    if (ev.data.__plLevePedido === 'abrir') ipcRenderer.sendToHost('leve-abrir');
    if (LEVE && ev.data.__plLevePedido === 'sprite') { const { id, shiny, k } = ev.data; ipcRenderer.invoke('sprite:dado', Number(id), !!shiny).then(src => { if (src) window.postMessage({ __plSprite: { k, src } }, '*'); }).catch(() => {}); }
    if (ev.data.__plLeveAviso === 'desafio') ipcRenderer.sendToHost('leve-desafio');
  });
  // guarda o socket do jogo (só a referência)
  webFrame.executeJavaScript(`(() => {
    if (window.__plWsHook) return; window.__plWsHook = true;
    const Orig = window.WebSocket;
    // respostas que o Z Deck pediu (ferramentas): vão direto para ele, sem o jogo abrir janela
    window.__plEspera = [];
    const pedidos = (ev) => {
      const E = window.__plEspera; if (!E.length || typeof ev.data !== 'string') return;
      const e = E.find(x => ev.data.includes('"t":"' + x.t + '"')); if (!e) return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t !== e.t || !e.tem.some(k => m[k] !== undefined)) return;
      if (e.so && Object.keys(e.so).some(k => m[k] != null && m[k] !== e.so[k])) return; // é resposta de outro pedido
      E.splice(E.indexOf(e), 1); if (!e.deixa) ev.stopImmediatePropagation(); e.ok(m);
    };
    // lista de hunts (com os Pokémon de cada uma): vem na mensagem "welcome" do jogo; o farm de um Pokémon usa
    const guardarHunts = (ev) => {
      if (typeof ev.data !== 'string' || ev.data.length < 2000 || !ev.data.includes('"welcome"') || !ev.data.includes('"hunts"')) return;
      try {
        const m = JSON.parse(ev.data);
        if (m.t === 'welcome' && m.tabelaTipos) window.__plTipos = m.tabelaTipos;
        // o que a loja do NPC vende, com preço em ouro (a compra automática usa)
        if (m.t === 'welcome') window.__plLoja = {
          bolas: (m.catalogoBolas || []).filter(b => b.compravel !== false).map(b => ({ id: b.id, nome: String(b.nome || ''), preco: Number(b.priceGold) || 0 })),
          itens: (m.itensNossos || []).filter(x => Number(x.npcPrice) > 0 && (x.category === 'heal' || x.category === 'revive')).map(x => ({ id: x.id, nome: String(x.name || ''), tipo: x.category, preco: Number(x.npcPrice) })),
        };
        if (m.t === 'welcome' && Array.isArray(m.hunts)) window.__plHuntLista = m.hunts.map(h => ({ slug: h.slug, nome: h.nome, nivel: Number(h.nivel) || 0, area: h.area || '', regiao: h.regiao || '',
          especies: (h.especies || []).map(e => ({ nome: e.nome, pokeId: e.pokeId, pontos: Number(e.pontos) || 1 })) }));
      } catch {}
    };
    const erros = (ev) => {
      if (typeof ev.data !== 'string' || ev.data.length > 2000 || !ev.data.includes('"t":"erro"')) return;
      try { const m = JSON.parse(ev.data); if (m.t === 'erro') window.__plErro = { t: Date.now(), msg: String(m.msg || m.chave || '').slice(0, 80) }; } catch {}
    };
    // Top Catch: espécies já pegas com bola nesta semana (a mesma lista do filtro do mapa); a hunt "Top Catch" usa
    const topCatch = (ev) => {
      const d = ev.data;
      if (typeof d !== 'string' || !(d.includes('topCatchNova') || (d.includes('"topCatch"') && d.includes('"e":[')))) return;
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m.t === 'topCatch') { window.__plTop = { s: String(m.s || ''), n: Number(m.n) || 0, chaves: (m.e || []).map(x => String(x[0])), em: Date.now() }; return; }
      for (const e of m.t === 'batalha' ? m.ev || [] : [m]) {
        const T = window.__plTop;
        if ((e.k || e.t) !== 'topCatchNova' || !T) continue;
        if (String(e.s || T.s) !== T.s) { T.em = 0; continue; } // virou a semana: a lista é pedida de novo
        if (e.chave != null && !T.chaves.includes(String(e.chave))) { T.chaves.push(String(e.chave)); T.n = Number(e.n) || T.n; }
      }
    };
    // vendas, drops raros e mensagens privadas, pra tela Atividade (só leitura)
    const RAROS = new Set([70000, 70011, 70012, 70013, 70014, 70015, 70017, 70018, 70090, 70095, 59194, 40530]);
    const mandar = (o) => window.postMessage({ __plJogo: o }, '*');
    // fim de uma partida ranqueada: o jogo manda a gravação, com a casa de cada um. O simulador de PvP guarda (só leitura)
    const partidas = (ev) => {
      const d = ev.data; if (typeof d !== 'string' || !d.includes('"t":"pvp"') || !d.includes('"replay"')) return;
      let p; try { const m = JSON.parse(d); p = m.t === 'pvp' && m.partida; } catch { return; }
      const l = p?.replay?.atores; if (!Array.isArray(l) || p.id == null) return;
      const nick = String(p.oponente?.nick || ''), tr = l.find((a) => a.tr && a.n === nick), dele = tr ? tr.g : p.meuLado === 'A' || p.meuLado === 0 ? 1 : p.meuLado === 'B' || p.meuLado === 1 ? 0 : null;
      if (dele == null || !nick) return;
      const lado = (g) => l.filter((a) => !a.tr && a.g === g).map((a) => ({ e: a.e, casa: a.cs, nv: a.nv, hp: a.mhp }));
      mandar({ k: 'pvp', p: { id: Number(p.id), em: Date.now(), nick, pontos: Number(p.oponente?.pontos) || 0, venci: !!p.venci, dur: Number(p.duracaoMs) || 0, eu: lado(1 - dele), ele: lado(dele) }, gravacao: JSON.stringify(p) });
    };
    const avisos = (ev) => {
      const d = ev.data;
      if (typeof d !== 'string' || !(d.includes('marketVendido') || d.includes('"dm"') || d.includes('"drops":[{'))) return;
      let m; try { m = JSON.parse(d); } catch { return; }
      for (const e of m.t === 'batalha' ? m.ev || [] : [m]) {
        if (e.k === 'marketVendido') mandar({ k: 'venda', descricao: String(e.descricao || 'Item'), valor: Number(e.valor) || 0, moeda: e.moeda });
        if ((e.k === 'morte' && e.quem === 'selvagem') || e.k === 'bossMorto') for (const x of e.drops || []) if (RAROS.has(Number(x.itemId))) mandar({ k: 'drop', id: Number(x.itemId), nome: String(x.nome || ''), qtd: Number(x.qtd) || 1 });
      }
      if (m.t === 'amigos' && m.dm && m.dm.tipo !== 1) {
        let eu = ''; try { eu = JSON.parse(localStorage.getItem('sessao') || '{}').nick || ''; } catch {}
        if (m.dm.de && m.dm.de.toLowerCase() !== eu.toLowerCase()) mandar({ k: 'dm', de: String(m.dm.de).slice(0, 30), texto: String(m.dm.texto || '').slice(0, 160) });
      }
    };
    function WS(...a) { const ws = new Orig(...a); try { if (new URL(String(a[0]), location.href).host === location.host) { window.__plWs = ws; ws.addEventListener('message', pedidos); ws.addEventListener('message', guardarHunts); ws.addEventListener('message', avisos); ws.addEventListener('message', partidas); ws.addEventListener('message', erros); ws.addEventListener('message', topCatch); } } catch {} return ws; }
    WS.prototype = Orig.prototype;
    for (const k of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) WS[k] = Orig[k];
    window.WebSocket = WS;
    window.__plOuvirTop = topCatch;
  })()`).catch(() => {});
  // limite de quadros por segundo: o app liga/desliga por window.__plFps (0 = sem limite). Só o desenho fica mais
  // espaçado; a caça é contada no servidor.
  if (!LEVE) webFrame.executeJavaScript(`(() => {
    const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
    // as animações do jogo (brilhos, barras de vida, listas deslizando) rodam a 60 quadros sozinhas, e cada quadro recalcula
    // a página toda. Aqui elas ficam pausadas e andam junto com os quadros do jogo: o mesmo desenho, no ritmo escolhido.
    // No fim, finish() dispara os mesmos avisos de "acabou" que o jogo espera.
    const presas = new Map();
    const enfeites = () => {
      const fps = Number(window.__plFps) || 0, agora = performance.now();
      if (window.__plEscondido) { // sem ninguém vendo: as que têm fim acabam já, as outras esperam
        for (const a of document.getAnimations()) try { if (a.playState !== 'finished' && a.effect?.getComputedTiming().endTime !== Infinity) a.finish(); } catch {}
        for (const a of presas.keys()) a.playState === 'paused' ? presas.set(a, agora) : presas.delete(a);
        return;
      }
      if (!fps || fps >= 60) { for (const a of presas.keys()) { try { if (a.playState === 'paused') a.play(); } catch {} } presas.clear(); return; }
      for (const a of document.getAnimations()) {
        if (a.playState !== 'running' || presas.has(a)) continue;
        a.pause(); presas.set(a, agora);
      }
      for (const [a, em] of presas) {
        try {
          if (a.playState !== 'paused') { presas.delete(a); continue; }
          const t = (a.currentTime || 0) + (agora - em), fim = a.effect?.getComputedTiming().endTime ?? 0;
          if (t >= fim) { presas.delete(a); a.finish(); } else { a.currentTime = t; presas.set(a, agora); }
        } catch { presas.delete(a); }
      }
    };
    setInterval(() => { if (performance.now() - ultimo > 400) enfeites(); }, 250); // tela sem nenhum quadro do jogo pedindo
    let fila = new Map(), seq = 1e9, rodando = false, ultimo = 0, lento = 0;
    const passo = (t) => {
      const fps = Number(window.__plFps) || 0;
      if (window.__plEscondido) { if (!lento) lento = setTimeout(() => { lento = 0; solta(performance.now()); }, 250); return; } // fora da tela: 4 vezes por segundo, só para o jogo não parar
      const falta = fps ? 1000 / fps - 2 - (t - ultimo) : 0;
      if (falta > 20) return void setTimeout(() => raf(passo), falta - 12); // espera parado, em vez de perguntar a cada quadro
      if (falta > 0) return void raf(passo);
      solta(t);
    };
    const solta = (t) => {
      ultimo = t; rodando = false; enfeites();
      const f = fila; fila = new Map();
      for (const cb of f.values()) { try { cb(t); } catch (e) { setTimeout(() => { throw e; }); } }
    };
    window.requestAnimationFrame = (cb) => { const id = ++seq; fila.set(id, cb); if (!rodando) { rodando = true; window.__plEscondido ? passo(performance.now()) : raf(passo); } return id; };
    window.cancelAnimationFrame = (id) => { if (!fila.delete(id)) caf(id); };
    setInterval(() => { if (window.__plEscondido && rodando && !lento) passo(0); }, 1000); // escondida no meio de um quadro: o quadro de verdade não vem mais, este vem
  })()`).catch(() => {});
  // janelinha flutuante do jogo: o PiP de documento só é permitido na janela principal do navegador.
  // Dentro da aba do app o Chromium mata a página (e às vezes o app inteiro). Sem ele, o jogo usa
  // a janelinha dentro da página, ou o PiP de vídeo no modo economia, que funcionam.
  webFrame.executeJavaScript(`(() => {
    try { delete Window.prototype.documentPictureInPicture; } catch {}
    try { delete window.documentPictureInPicture; } catch {}
  })()`).catch(() => {});
  // Avaliador: guarda os anúncios de Pokémon que chegam pelo socket e põe um botão "Avaliar" nos cards
  webFrame.executeJavaScript(`(${mercadoAvaliar.toString()})()`).catch(() => {});
  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.__plAvaliar) ipcRenderer.sendToHost('avaliar', ev.data.__plAvaliar);
  });
  if (LEVE) {
    webFrame.executeJavaScript(`(${leveMotor.toString()})()`).catch((e) => console.error('[z-deck] modo leve', e));
    window.addEventListener('DOMContentLoaded', () => webFrame.executeJavaScript(`(${levePainel.toString()})()`).catch((e) => console.error('[z-deck] painel leve', e)));
  }
  const ext = LEVE ? null : ipcRenderer.sendSync('hunt:ext-code'); // no modo leve a /hunt não entra (ela precisa da tela)
  if (ext && !ext.error) {
    // mundo da página, antes do jogo abrir o WebSocket (a extensão escuta ele)
    webFrame.executeJavaScript(ext.main).catch((e) => console.error('[z-deck] /hunt', e));
    // scripts do "mundo isolado" (ex.: a ponte da Shiny WishList) rodam aqui mesmo
    if (ext.isolated) {
      window.addEventListener('DOMContentLoaded', () => {
        try { new Function(ext.isolated)(); } catch (e) { console.error('[z-deck] /hunt ponte', e); }
      });
    }
  }
}

// roda no mundo da página (texto injetado acima)
// Mercado: cada anúncio de Pokémon ganha um botão "Avaliar", que abre o Precificador com aquele anúncio. Só leitura.
function mercadoAvaliar() {
  if (window.__plMercado) return; window.__plMercado = true;
  const anuncios = new Map(); // id -> anúncio de Pokémon visto agora
  const guardar = (o, d = 0) => {
    if (!o || typeof o !== 'object' || d > 5) return;
    if (Array.isArray(o)) { for (const x of o) guardar(x, d + 1); return; }
    if (o.tipo === 'pokemon' && o.ficha && o.preco != null && o.id != null) { anuncios.set(String(o.id), o); return; }
    for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') guardar(o[k], d + 1);
  };
  const ouvir = (ws) => ws.addEventListener('message', (ev) => {
    if (typeof ev.data !== 'string' || !ev.data.includes('"market"') || !ev.data.includes('"ficha"')) return;
    try { const m = JSON.parse(ev.data); if (m.t === 'market' && m.aba !== 'historicoGlobal') guardar(m); } catch { /* */ }
  });
  const esperarWs = setInterval(() => { if (window.__plWs) { ouvir(window.__plWs); clearInterval(esperarWs); } }, 500);

  // ---- botão "Avaliar" no card: só calcula quando você clica (abre o Precificador) ----
  const normal = (s) => String(s || '').toLowerCase().trim();
  const acharAnuncio = (card) => {
    const vend = normal(card.querySelector('.cm-vend b')?.textContent);
    const nome = normal(card.querySelector('.cm-nome-txt')?.textContent);
    const txt = card.innerText || '';
    const lista = [...anuncios.values()].filter(a => normal(a.vendedor) === vend);
    const porNome = lista.filter(a => [a.ficha.apelido, a.ficha.nome, a.ficha.name].some(x => normal(x) === nome));
    const cand = porNome.length ? porNome : lista;
    return cand.find(a => txt.includes('Nv ' + a.ficha.level) || txt.includes('Nv' + a.ficha.level)) || cand[0] || null;
  };
  const botao = (card) => {
    if (card.querySelector('.pl-avaliar') || !card.querySelector('.cm-vend')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pl-avaliar'; b.textContent = 'Avaliar';
    b.title = 'Z Deck: compara o preço com as vendas parecidas (Precificador)';
    b.style.cssText = 'position:absolute;top:6px;left:6px;z-index:5;font:600 11px system-ui;padding:3px 8px;border-radius:7px;border:1px solid #7c3aed;background:#7c3aedd9;color:#fff;cursor:pointer';
    b.onclick = (e) => {
      e.stopPropagation(); e.preventDefault();
      const a = acharAnuncio(card);
      if (!a) { b.textContent = 'Recarregue a lista'; setTimeout(() => { b.textContent = 'Avaliar'; }, 2500); return; }
      window.postMessage({ __plAvaliar: { id: a.id, ficha: a.ficha, preco: a.preco, moeda: a.moeda, vendedor: a.vendedor, nome: card.querySelector('.cm-nome-txt')?.textContent || '' } }, '*');
    };
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    card.appendChild(b);
  };
  // observa o documento (que não é trocado), e não o <html> do início, que o carregamento da página substitui
  let agendado = false;
  new MutationObserver(() => {
    if (agendado) return; agendado = true;
    setTimeout(() => { agendado = false; for (const c of document.querySelectorAll('.cm-card.poke')) botao(c); }, 150);
  }).observe(document, { childList: true, subtree: true });
}

// ================= modo leve: só a conexão com o servidor do jogo =================
// Roda no mundo da página, numa página mínima do próprio pokeidle.io (sem mapa, sem cena, sem interface do jogo).
// Faz o que o app.js do jogo faz na conexão: mesma sessão salva, mesmo "hello", mesmo ping e as mesmas regras de
// reconexão; os módulos (estado, sessão, antifraude) são os do próprio jogo, sem alteração. Se o jogo pedir o
// desafio humano, o app abre o jogo de verdade pra você resolver: aqui nada é respondido no seu lugar.
function leveMotor() {
  if (window.__plLeve) return;
  const L = { fase: 'abrindo', eu: null, hunts: [], bolas: [], itens: new Map(), icones: {}, mobs: new Map(), alvo: null, sessao: null, desde: Date.now(), erro: null, desafio: false, outra: false, login: false };
  let ws = null, M = null, mesclar = null, tentativas = 0, timer = null, ultimaJogo = 0, vivoEm = 0, vivo = false, welcome = false, salvaEm = 0, desvio = 0;
  const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const sessaoSalva = () => { try { return JSON.parse(ler('sessao') || 'null'); } catch { return null; } };
  const enviar = (o) => { if (ws?.readyState !== 1) return false; try { ws.send(JSON.stringify(o)); return true; } catch { return false; } };
  const dispositivo = () => {
    let id = ler('id-dispositivo');
    if (!id || !/^[a-zA-Z0-9-]{8,64}$/.test(id)) { id = crypto.randomUUID(); try { localStorage.setItem('id-dispositivo', id); } catch { /* */ } }
    return id;
  };
  // a sessão (XP, gold, abates…) é a mesma do jogo: continua de onde parou nos dois sentidos
  const chaveSessao = () => L.eu?.nick ? 'sessao-hunt:' + L.eu.nick.toLowerCase() : null;
  const salvarSessao = (forcar) => {
    const k = chaveSessao(), agora = Date.now();
    if (!k || !L.sessao || (!forcar && agora - salvaEm < 5000)) return;
    salvaEm = agora;
    const { inicio, ...c } = L.sessao;
    try { localStorage.setItem(k, JSON.stringify({ ...c, ms: Math.max(0, agora - inicio) })); } catch { /* */ }
  };
  const aplicar = (e) => { if (!e) return; L.eu = e; window.__plEu = e; if (e.servidorAgora) window.__plDesvio = desvio = Date.now() - e.servidorAgora; };

  async function carregarModulos() {
    const [a, b, c, d, e] = await Promise.all([import('/shared/estado-delta.mjs'), import('/sessao-hunt.mjs'), import('/shared/reconexao.mjs'), import('/antifraude.mjs'), import('/shared/vigia-do-sim.mjs')]);
    M = { ...a, ...b, ...c, ...d, ...e };
    mesclar = M.criarMescladorDeEstado();
  }
  async function carregarItens() {
    const [it, ic] = await Promise.all([fetch('/assets/items.json').then(r => r.json()), fetch('/assets/items-icons.json').then(r => r.json())]).catch(() => [null, null]);
    for (const i of it?.items || []) if (!L.itens.has(i.id)) L.itens.set(i.id, { id: i.id, name: i.name, npcPrice: i.npcPrice });
    L.icones = { ...(ic || {}), ...L.icones };
  }
  function conectar() {
    clearTimeout(timer); timer = null;
    if (L.outra || L.desafio || (ws && ws.readyState <= 1)) return;
    const s = sessaoSalva();
    if (!s?.token) { L.login = true; L.fase = 'login'; return; }
    L.login = false; L.fase = 'conectando'; welcome = false; vivo = false; vivoEm = ultimaJogo = Date.now();
    const meu = ws = new WebSocket(`wss://${location.host}`);
    meu.onopen = () => { vivoEm = ultimaJogo = Date.now(); enviar({ t: 'hello', nick: s.nick, token: s.token, delta: 2, dispositivo: dispositivo() }); };
    meu.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } receber(m); };
    meu.onclose = (ev) => {
      if (ws !== meu) return;
      salvarSessao(true); ws = null;
      if (ev.code === 4001) { L.outra = true; L.fase = 'outra'; return; }       // conta aberta em outro lugar: não toma de volta
      if (ev.code === 4003) { L.erro = 'o jogo recusou a conexão desta rede'; L.fase = 'parado'; return; }
      if (L.desafio) return;
      L.fase = 'reconectando'; tentativas++;
      timer = setTimeout(conectar, M.atrasoDeReconexao({ tentativa: tentativas, codigo: ev.code }));
    };
    meu.onerror = () => {};
  }
  function receber(m) {
    if (m.t === 'pong') return;
    if (m.t === 'sessao.renovada') { const s = sessaoSalva(); if (s && m.token) { s.token = m.token; try { localStorage.setItem('sessao', JSON.stringify(s)); } catch { /* */ } } return; }
    if (M.renovaOVigia(m.t)) ultimaJogo = Date.now();
    if (m.t === 'vivo') { vivoEm = Date.now(); vivo = true; return; }
    if (m.t === 'captcha.pedir') { L.desafio = true; L.fase = 'desafio'; window.postMessage({ __plLeveAviso: 'desafio' }, '*'); return; }
    if (m.t === 'welcome') {
      welcome = true; tentativas = 0; L.fase = 'jogando'; L.erro = null;
      L.hunts = m.hunts || []; L.bolas = m.catalogoBolas || [];
      for (const i of m.itensNossos || []) { L.itens.set(i.id, i); if (i.icon) L.icones[i.id] = i.icon.startsWith('/') ? i.icon : 'site/assets/items/' + i.icon; }
      window.__plAreas = Object.fromEntries(L.hunts.map(h => [h.slug, h.area]));
      window.__plHunts = Object.fromEntries(L.hunts.map(h => [h.slug, { nome: h.nome, nivel: h.nivel }]));
      window.__plHuntLista = L.hunts.map(h => ({ slug: h.slug, nome: h.nome, nivel: Number(h.nivel) || 0, area: h.area || '', regiao: h.regiao || '', especies: (h.especies || []).map(x => ({ nome: x.nome, pokeId: x.pokeId, pontos: Number(x.pontos) || 1 })) }));
      window.__plBolas = L.bolas.map(b => ({ id: b.id, nome: b.nome || ('Bola ' + b.id) }));
      aplicar(mesclar(m.estado));
      try { L.sessao = M.sanearSessao(JSON.parse(ler(chaveSessao()) ?? 'null')) || M.sessaoNova(); } catch { L.sessao = M.sessaoNova(); }
      M.iniciarAntifraude({ token: sessaoSalva()?.token, enviar });
      enviar({ t: 'cliente.economia', ativo: true }); // o mesmo aviso do Modo Economia do jogo: o servidor para de mandar a cena
      return;
    }
    if (m.t === 'estado') return aplicar(mesclar(m.estado));
    if (m.t === 'batalha') {
      for (const e of m.ev || []) {
        if (L.sessao && M.contarNaSessao(L.sessao, e)) salvarSessao();
        if (e.k === 'capturado' && e.pokemon?.shiny) window.postMessage({ __plLeveAviso: 'shiny' }, '*');
      }
      return;
    }
    if (m.t === 'campo.init') { L.mobs.clear(); L.alvo = null; }
    if (m.t === 'campo' || m.t === 'campo.init') {
      for (const x of m.mobs || []) if (x && x.s != null) L.mobs.set(x.s, { ...(L.mobs.get(x.s) || {}), ...x });
      for (const s of m.fora || []) L.mobs.delete(s);
      if (m.alvo !== undefined) L.alvo = m.alvo;
      return;
    }
    if (m.t === 'erro') L.ultimoErro = { t: Date.now(), msg: m.msg || m.chave || '' };
  }
  setInterval(() => enviar({ t: 'ping' }), 25000);
  setInterval(() => { // as mesmas folgas do jogo: 40 s/120 s no login, 30 s jogando
    if (ws?.readyState !== 1) return;
    const agora = Date.now();
    if (!welcome ? agora - vivoEm > (vivo ? 40000 : 120000) : agora - ultimaJogo > 30000) { try { ws.close(); } catch { /* */ } }
  }, 10000);
  addEventListener('online', conectar);
  addEventListener('pagehide', () => salvarSessao(true));

  const BONUS = { vip: 'VIP', boostXp: 'XP Boost', boostPokexp: 'XP Boost Pokémon', guildBoost: 'Boost da Guild', twitch: 'Twitch', kick: 'Kick', atrasados: 'Atrasados', guild: 'Guild no ranking', evento: 'Evento', raid: 'Raid Gigantamax', sacrificio: 'Sacrifício', sacrificioShiny: 'Sacrifício shiny', outros: 'Outro bônus' };
  const agoraServidor = () => Date.now() - desvio;
  const huntAtual = () => L.hunts.find(h => h.slug === L.eu?.huntSlug) || null;
  const precoItem = (id) => Number(L.itens.get(id)?.npcPrice) || 0;
  const precoBola = (id) => Number(L.bolas.find(b => b.id === id)?.priceGold) || 0;
  window.__plLeve = {
    L, enviar, agoraServidor, huntAtual,
    porHora: (v) => L.sessao ? M.porHora(v, L.sessao) : 0,
    custos: () => L.sessao ? M.custosDaSessao(L.sessao, { precoBola, precoItem }) : null,
    bonus: () => {
      const b = L.eu?.bonusXp; if (!b || !Array.isArray(b.partes)) return null;
      const p = b.partes.filter(x => !(Number(x.ate) > 0) || x.ate > agoraServidor());
      return { total: p.reduce((m, x) => m * (Number(x.tr) || 1), 1), partes: p.map(x => ({ nome: BONUS[x.id] || x.id, f: Number(x.tr) || Number(x.pk) || 1, ate: Number(x.ate) || 0 })).filter(x => x.f !== 1) };
    },
    alvo: () => { const x = L.alvo != null ? L.mobs.get(typeof L.alvo === 'object' ? L.alvo.s : L.alvo) : null; return x && x.nome ? x : null; },
    drops: () => M ? M.DROPS_SESSAO : [],
    zerar: () => { if (M) { L.sessao = M.sessaoNova(); salvarSessao(true); } },
    voltarAqui: () => { L.outra = false; tentativas = 0; conectar(); },
    salvar: () => salvarSessao(true),
    // o que o resto do app lê de cada conta
    resumo: () => {
      const s = L.sessao, n = (v) => Math.round(v || 0).toLocaleString('pt-BR'), h = (v) => n(M.porHora(v, s)) + '/h', hu = huntAtual();
      const gasto = s ? window.__plLeve.custos().total : 0;
      const seg = s ? Math.floor((Date.now() - s.inicio) / 1000) : 0, dois = (x) => String(x).padStart(2, '0');
      return { leve: true, ultra: false, login: L.login, outra: L.outra, desafio: L.desafio, reconn: ['reconectando', 'parado'].includes(L.fase), trainer: L.eu?.nick || null,
        hunt: hu && !L.eu?.noCentro ? `${hu.nome} (${hu.nivel})` : null,
        session: s ? `${Math.floor(seg / 3600)}:${dois(Math.floor(seg / 60) % 60)}:${dois(seg % 60)}` : null,
        shinySeen: s ? s.shiniesVistos : null, shinyCaught: s ? s.shinies : null,
        kpis: s ? [['XP TREINADOR', n(s.xpTreinador), h(s.xpTreinador)], ['XP POKEMON', n(s.xpPokemon), h(s.xpPokemon)], ['LUCRO LÍQUIDO', n(s.gold - gasto), h(s.gold - gasto)], ['ABATES', n(s.abates), h(s.abates)], ['CAPTURAS', n(s.capturas), h(s.capturas)]] : [] };
    },
  };
  carregarModulos().then(() => { conectar(); carregarItens(); }).catch((e) => { L.fase = 'parado'; L.erro = 'não consegui carregar os módulos do jogo (' + e.message + ')'; });
}

// ---------- painel do modo leve (desenhado na própria página mínima) ----------
// Três arranjos, conforme a tela Contas: foco (blocos em 3 colunas), colunas (blocos empilhados) e grade (compacto).
function levePainel() {
  const P = window.__plLeve, L = P.L;
  document.documentElement.lang = 'pt-BR';
  document.title = 'Modo leve';
  document.head.innerHTML = `<meta name="viewport" content="width=device-width"><style>
    :root{color-scheme:dark;--bg:#0e1322;--card:#1b233b;--line:#28324f;--text:#f2efe8;--mu:#a0a9c4;--am:#ffc24b;--ok:#4fd6a2;--ruim:#ff6b7d}*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:var(--bg);color:var(--text);font:14px/1.5 Inter,"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
    b{font-weight:650}.m{color:var(--mu)}.s{font-size:12.5px}p{margin:0}::-webkit-scrollbar{width:8px}::-webkit-scrollbar-thumb{background:#2f3c62;border-radius:9px}::-webkit-scrollbar-button{display:none}
    button{font:inherit;font-weight:600;border:0;background:none;color:var(--mu);cursor:pointer;padding:4px 0}button:hover{color:var(--text)}button:focus-visible{outline:2px solid var(--am);outline-offset:2px;border-radius:6px}button.p{background:var(--am);color:#1c1503;border-radius:10px;padding:8px 16px}button.p:hover{background:#ffd27a;color:#1c1503}
    #aviso:empty,.dir>div:empty,.duas>div:empty{display:none}.av{background:#3b2c12;padding:13px 18px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}.av p{flex:1;min-width:180px}.so{padding:28px 20px;color:var(--mu);text-align:center}
    #corpo{display:grid;grid-template-columns:minmax(250px,31%) minmax(0,1fr);min-height:100vh}#corpo[hidden]{display:none}
    .palco{display:flex;flex-direction:column;padding:20px;background:linear-gradient(180deg,var(--a) 0,var(--b) 45%,var(--c) 72%,var(--d) 72.3%,var(--e) 100%)}.palco h1{font-size:19px;line-height:1.25;font-weight:500;letter-spacing:-.01em;margin:0}.palco .sub{color:#e2dced;font-size:13px}
    .poke{flex:1;display:grid;place-items:center;min-height:190px}.poke img{image-rendering:pixelated;height:150px;max-width:100%;object-fit:contain;filter:drop-shadow(0 10px 0 #0004)}.lin{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;margin-bottom:5px}.vida{height:9px;border-radius:9px;background:#0006;overflow:hidden}.vida i{display:block;height:100%;border-radius:9px;background:var(--ok)}
    .sh{display:flex;gap:18px;margin-top:16px;padding-top:12px;border-top:1px solid #fff2}.sh b{font-size:18px;display:block;line-height:1.2}
    .dir{padding:22px 24px;display:flex;flex-direction:column;gap:22px;min-width:0}.her{display:flex;align-items:flex-end;gap:24px}.n{font-size:42px;line-height:1;font-weight:750;letter-spacing:-.035em;white-space:nowrap}.n small{font-size:15px;font-weight:600;color:var(--mu);letter-spacing:0;margin-left:6px}.her svg{flex:1;min-width:0;height:64px;color:var(--am);fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}
    .nvs{display:grid;grid-template-columns:auto 1fr auto;gap:8px 12px;align-items:center}.nvs .tr{height:12px;border-radius:12px;background:var(--card);overflow:hidden}.nvs .tr i{display:block;height:100%;border-radius:12px;background:var(--am)}.nvs .tr.pk{height:6px}.nvs .tr.pk i{background:#6f86c9}
    h2{font-size:14px;font-weight:650;margin:0 0 10px;display:flex;justify-content:space-between;gap:8px}h2 span{font-weight:400;color:var(--mu)}.fx{display:flex;height:34px;border-radius:10px;overflow:hidden;gap:3px}.fx i{font-style:normal;display:flex;align-items:center;padding:0 12px;font-weight:650;font-size:13px;white-space:nowrap;overflow:hidden;min-width:0}.lu{background:#1d5a4c;color:#c9f7e5}.fx .ga{background:#6b2c3c;color:#ffd5da;min-width:max-content}
    .duas{display:grid;grid-template-columns:1.15fr 1fr;gap:28px}.est{display:grid;gap:9px}.el{display:grid;grid-template-columns:24px 112px 1fr auto;gap:10px;align-items:center}.el img{height:22px;max-width:24px;object-fit:contain;image-rendering:pixelated;justify-self:center}.el .tr{height:6px;border-radius:6px;background:var(--card);overflow:hidden}.el .tr i{display:block;height:100%;border-radius:6px;background:#6f86c9}.el.z .tr i{background:#35426a}.el.baixo .tr i{background:var(--ruim)}.el.baixo .q *{color:var(--ruim)}
    .bo{display:grid;gap:7px}.bo div{display:flex;justify-content:space-between;gap:10px}.bo button{padding:0;font-weight:400}.dr{display:flex;flex-wrap:wrap;gap:8px 20px}.dr span{display:inline-flex;align-items:center;gap:7px}.dr img{width:22px;height:22px;object-fit:contain;image-rendering:pixelated}
    .pe{margin-top:auto;display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap;color:var(--mu);font-size:13px;border-top:1px solid var(--line);padding-top:14px}.pe b{color:var(--text)}.pe .p{margin-left:auto}
    @media(max-width:820px){#corpo{display:block;min-height:0}.palco{display:grid;grid-template-columns:92px 1fr;gap:2px 14px;padding:12px 16px;background-size:100% 128%}.poke{grid-row:1/3;min-height:0}.poke img{height:74px;max-width:92px;filter:drop-shadow(0 5px 0 #0004)}.palco h1{font-size:16px}.sh{display:none}.dir{padding:14px 16px;gap:14px}.n{font-size:28px}.her svg{height:40px}.duas{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}.fx{height:28px}.pe{padding-top:10px}.pe .op{display:none}}
    @media(min-width:560px) and (max-width:820px){.dir{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto auto auto 1fr;gap:12px 22px}.duas{grid-column:2;grid-row:1/5;align-content:start}#drops,.pe{grid-column:1/-1}.el{grid-template-columns:24px 1fr auto}.el .tr{display:none}.nvs{gap:4px 10px;font-size:13px}.her{gap:14px}h2{margin-bottom:7px}.est{gap:5px}}
    @media(max-width:420px){.her{display:block}.her svg{width:100%;margin-top:8px}.el{grid-template-columns:22px 1fr auto}.el .tr{display:none}.pe .p{margin:0;width:100%}.palco{grid-template-columns:70px 1fr}.poke img{height:58px;max-width:70px}}</style>`;
  document.body.innerHTML = '<div id="aviso"></div><div id="corpo" hidden><section class="palco" id="palco"><div id="quem"></div><div class="poke" id="poke"></div><div id="hp"></div></section><section class="dir"><div id="xp"></div><div id="nv"></div><div id="ouro"></div><div class="duas"><div id="est"></div><div id="bon"></div></div><div id="drops"></div><div class="pe" id="pe"></div></section></div>';
  const $ = (i) => document.getElementById(i), n = (v) => Math.round(Number(v) || 0).toLocaleString('pt-BR');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // número curto: 5,01 bi, 812 mi, 34,1 mil
  const curto = (v) => { const x = Number(v) || 0, a = Math.abs(x), [d, u] = a >= 1e12 ? [1e12, ' tri'] : a >= 1e9 ? [1e9, ' bi'] : a >= 1e6 ? [1e6, ' mi'] : a >= 1e4 ? [1e3, ' mil'] : [1, '']; return (d === 1 ? n(x) : (x / d).toLocaleString('pt-BR', { maximumFractionDigits: a / d >= 100 ? 0 : a / d >= 10 ? 1 : 2 })) + u; };
  const pedir = (q, mais) => window.postMessage({ __plLevePedido: q, ...mais }, '*');
  const BOLA = { 1: '/assets/site/assets/ui/ball-poke.png', 2: '/assets/site/assets/ui/ball-great.png', 3: '/img/ball-super.png', 4: '/assets/site/assets/ui/ball-ultra.png', 5: '/img/ball-beast.png' };
  const FIXO = { 70000: '/img/itens/boss-token.png', 70070: '/img/itens/golden-potion.png' };
  const icone = (id) => { const r = FIXO[id] || L.icones[id]; return r ? (r.startsWith('/') ? r : '/assets/' + r) : null; };
  const img = (src) => src ? `<img src="${esc(src)}" alt="">` : '<span></span>';
  const MOCHILA = [[200, 'Small Potion'], [201, 'Great Potion'], [202, 'Ultra Potion'], [203, 'Hyper Potion'], [204, 'Ultimate Potion'], [70070, 'Golden Potion'], [205, 'Revive'], [206, 'Max Revive']];
  const NOME_DROP = { bossTokens: 'Boss Token', fragChave: 'Chave', fragShiny: 'Shiny Stone', fragBicicleta: 'Bicicleta', ossoSacrificio: 'Osso', fragMega: 'Mega', fragMegaShiny: 'Mega Shiny', tmPeca: 'Z-Move', tmPecaAoe: 'TM AoE', ticketMistico: 'Mystic Ticket', ticketSafari: 'Safari Ticket', fragOvoShiny: 'Ovo Shiny' };
  const FASES = { abrindo: 'Abrindo…', conectando: 'Conectando ao servidor do jogo…', reconectando: 'A conexão caiu. Reconectando…', login: 'Esta conta está deslogada.', outra: 'Conta aberta em outro lugar.', desafio: 'O jogo pediu uma verificação.', parado: 'Parado.', jogando: 'Esperando os números da conta…' };
  // o cenário muda com o Pokémon em campo
  const CENARIOS = [['#2b2347', '#3d2c4d', '#6b4a3f', '#2a2233', '#1a1a2b'], ['#14324a', '#1f5161', '#4b8a72', '#1d3438', '#131f2c'], ['#241a40', '#3a2560', '#6a3f86', '#271d3c', '#171428'], ['#163056', '#25518a', '#6f9ac4', '#1c2f4d', '#131d33']];
  // regiões do Mapa pelo nível da hunt (as de "orre" são as de Hoenn em diante)
  const regiao = (h, e) => h.area === 'outland' ? `Outland ${e.outlandTier > 100 ? e.outlandTier - 100 : e.outlandTier || 1}` : h.area === 'kanto' ? (h.nivel >= 200 ? 'Johto' : 'Kanto') : [[75000, 'Paldea'], [40000, 'Galar'], [25000, 'Alola'], [10000, 'Kalos'], [5000, 'Unova'], [1000, 'Sinnoh'], [0, 'Hoenn']].find(x => h.nivel >= x[0])[1];
  // ritmo da última meia hora: o gráfico e quando sai o próximo nível
  const amostras = [];
  const amostra = () => { const s = L.sessao; if (L.fase !== 'jogando' || !L.eu || !s) return; const u = amostras[amostras.length - 1]; if (u && Date.now() - u.t < 29e3) return; if (u && s.xpTreinador < u.tr) amostras.length = 0; amostras.push({ t: Date.now(), tr: s.xpTreinador, pk: s.xpPokemon }); if (amostras.length > 61) amostras.shift(); };
  const falta = (resta, campo) => {
    const a = amostras[0], z = amostras[amostras.length - 1];
    if (!a || z.t - a.t < 180e3 || !(z[campo] > a[campo])) return 'medindo…';
    const min = resta / ((z[campo] - a[campo]) / (z.t - a.t)) / 60e3;
    return 'sobe em ' + (min < 60 ? `${Math.max(1, Math.round(min))} min` : min < 2880 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.floor(min / 1440)} dias`);
  };
  const grafico = () => {
    const r = amostras.slice(1).map((x, i) => (x.tr - amostras[i].tr) / (x.t - amostras[i].t)), max = Math.max(...r);
    if (r.length < 4 || !(max > 0)) return '';
    const d = 'M' + r.map((v, i) => `${(i / (r.length - 1) * 398).toFixed(0)} ${(60 - v / max * 52).toFixed(1)}`).join('L');
    return `<svg viewBox="0 0 398 64" preserveAspectRatio="none" role="img" aria-label="Ritmo de XP nos últimos ${Math.round((amostras[amostras.length - 1].t - amostras[0].t) / 60e3)} minutos"><path d="${d}L398 64L0 64Z" fill="#ffc24b" fill-opacity=".12" stroke="none"/><path d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
  };
  // desenho do Pokémon: vem do app (o preload pede e devolve por mensagem)
  const sprites = {};
  const sprite = (id, shiny) => { const k = id + (shiny ? 's' : ''); if (id && sprites[k] === undefined) { sprites[k] = ''; pedir('sprite', { id, shiny: !!shiny, k }); } return sprites[k]; };
  window.addEventListener('message', (ev) => { const r = ev.source === window && ev.data?.__plSprite; if (r && /^data:image\/webp;base64,/.test(r.src)) { sprites[r.k] = r.src; pintar(); } });
  let confirma = 0, todosBonus = false, html = {};
  const por = (id, h) => { if (html[id] !== h) { html[id] = h; $(id).innerHTML = h; } };
  function pintar() {
    const e = L.eu, s = L.sessao, fora = window.__plBlocos || [], tem = (b) => !fora.includes(b), hu = P.huntAtual();
    const av = L.fase === 'login' ? ['Entre na conta pela página do jogo. Depois ela volta ao modo leve.', 'abrir', 'Entrar no jogo']
      : L.fase === 'desafio' ? ['O jogo quer confirmar que tem alguém aí. Abra o jogo e resolva por lá.', 'abrir', 'Abrir o jogo']
      : L.fase === 'outra' ? ['Esta conta está aberta em outro lugar (celular, navegador ou outro programa).', 'aqui', 'Voltar a jogar aqui']
      : L.erro ? [L.erro[0].toUpperCase() + L.erro.slice(1) + '.', 'abrir', 'Abrir o jogo']
      : L.fase === 'reconectando' ? [FASES.reconectando]
      : e?.noCentro && hu ? [`A conta está no Centro Pokémon. A última hunt foi ${hu.nome}.`, 'hunt', 'Voltar à hunt']
      : e && !e.huntSlug ? ['Nenhuma hunt escolhida ainda.', 'abrir', 'Escolher no jogo'] : null;
    por('aviso', av ? `<div class="av"><p>${esc(av[0])}</p>${av[1] ? `<button class="p" data-q="${av[1]}">${esc(av[2])}</button>` : ''}</div>` : !e || !s ? `<p class="so">${FASES[L.fase] || ''}</p>` : '');
    $('corpo').hidden = !e || !s;
    if (!e || !s) return;
    amostra();
    const at = (e.pokemons || []).find(p => p.id === e.activeId), hp = at?.maxHp ? Math.max(0, Math.min(100, at.hp / at.maxHp * 100)) : null, seg = (Date.now() - s.inicio) / 1000, c = P.custos(), lucro = s.gold - c.total;
    const cen = CENARIOS[(Number(at?.speciesId) || 0) % 4].map((x, i) => `--${'abcde'[i]}:${x}`).join(';'); if ($('palco').dataset.c !== cen) { $('palco').dataset.c = cen; $('palco').style.cssText = cen; }
    por('quem', `<h1>${at ? `<b>${esc(at.nome)}</b> nível ${n(at.level)}` : 'Nenhum Pokémon em campo'}</h1><div class="sub">${hu && !e.noCentro ? `Caçando ${esc(hu.nome)}<br>${regiao(hu, e)}, nível ${n(hu.nivel)}` : 'Sem caçar agora'}</div>`);
    const src = at ? sprite(at.speciesId, at.shiny) : ''; por('poke', src ? `<img src="${src}" alt="">` : '');
    por('hp', (hp != null ? `<div class="lin"><span>HP</span><b>${Math.round(hp)}%</b></div><div class="vida"><i style="width:${hp.toFixed(0)}%;${hp < 20 ? 'background:var(--ruim)' : hp < 45 ? 'background:var(--am)' : ''}"></i></div>` : '') +
      (tem('shiny') && hu?.area !== 'outland' ? `<div class="sh"><div><b>${n(s.shiniesVistos)}</b><span class="s">${s.shiniesVistos === 1 ? 'shiny visto' : 'shinies vistos'}</span></div><div><b>${n(s.shinies)}</b><span class="s">${s.shinies === 1 ? 'capturado' : 'capturados'}</span></div></div>` : ''));
    por('xp', tem('sessao') ? `<div class="her"><div><div class="n">${curto(P.porHora(s.xpTreinador))}<small>XP/h</small></div><div class="m s" style="margin-top:8px">${curto(s.xpTreinador)} nesta sessão</div></div>${grafico()}</div>` : '');
    const barra = (nome, x, campo, cls) => { const a = Number(x.xpNivel) || 0, z = Number(x.xpProximo) || 0, xp = Number(x.xp) || 0; return z > a ? `<b>${nome}</b><div class="tr ${cls}"><i style="width:${Math.max(0, Math.min(100, (xp - a) / (z - a) * 100)).toFixed(1)}%"></i></div><span class="m">${falta(z - xp, campo)}</span>` : ''; };
    por('nv', tem('conta') ? `<div class="nvs">${barra(`Treinador ${n(e.level)}`, e, 'tr', '')}${at ? barra(`${esc(at.nome)} ${n(at.level)}`, at, 'pk', 'pk') : ''}</div>` : '');
    const gastos = [...c.bolas.map(x => [L.bolas.find(y => y.id === x.id)?.nome || 'Bola', x.qtd]), ...[...c.revives, ...c.pocoes].map(x => [L.itens.get(x.id)?.name || 'Item', x.qtd])].map(([a, q]) => `${n(q)} ${a}`).join(', ');
    // a faixa inteira é o ouro que entrou; se gastou mais do que ganhou, só a parte gasta aparece
    por('ouro', tem('custos') ? `<h2>Ouro da sessão <span>${curto(P.porHora(lucro))} por hora</span></h2><div class="fx" title="${esc(gastos ? 'Gastou ' + gastos : '')}">${lucro >= 0 ? `<i class="lu" style="flex:${Math.max(1, lucro)}">Lucro ${curto(lucro)}</i>` : `<i class="ga" style="flex:1">Prejuízo ${curto(-lucro)}</i>`}${c.total > 0 ? `<i class="ga" style="flex:${lucro >= 0 ? c.total : 0}">Gasto ${curto(c.total)}</i>` : ''}</div>` : '');
    // estoque: quanto dura no ritmo desta sessão
    const usou = (l, id) => Number(l.find(x => x.id === id)?.qtd) || 0;
    const itens = [...L.bolas.map(x => [BOLA[x.id], x.nome, Number(e.balls?.[x.id] || 0), usou(c.bolas, x.id)]), ...MOCHILA.map(([id, nome]) => [icone(id), nome, Number(e.items?.[id] || 0), usou(c.pocoes, id) + usou(c.revives, id)])].filter(x => x[2] > 0 || x[3] > 0).sort((a, b) => (b[3] > 0) - (a[3] > 0));
    const dura = ([src, nome, q, g]) => {
      const h = g > 0 && seg > 300 ? q / (g / seg * 3600) : null, baixo = q === 0 || (h != null && h < 2);
      const txt = q === 0 ? 'acabou' : g <= 0 ? 'sem uso' : h == null ? 'medindo…' : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.floor(h)} h` : h < 24 * 60 ? `${Math.floor(h / 24)} dias` : 'meses';
      return `<div class="el ${baixo ? 'baixo' : g > 0 ? '' : 'z'}">${img(src)}<span>${esc(nome)}</span><div class="tr"><i style="width:${h == null ? (q ? 100 : 0) : Math.max(3, Math.min(100, h / 48 * 100)).toFixed(0)}%"></i></div><span class="q"><b>${n(q)}</b> <span class="m s">${txt}</span></span></div>`;
    };
    por('est', tem('mochila') ? `<h2>Estoque <span>quanto dura neste ritmo</span></h2>${itens.length ? `<div class="est">${itens.map(dura).join('')}</div>` : '<p class="m">Sem bolas, poções nem revives.</p>'}` : '');
    // bônus: primeiro o que acaba antes
    const b = tem('bonus') ? P.bonus() : null, desvio = Date.now() - P.agoraServidor(), NB = (id) => /loot/i.test(id) ? 'Loot Boost' : /captur/i.test(id) ? 'Capture Boost' : 'Shiny Secret Lure';
    const quando = (t) => { const d = new Date(t + desvio), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `acaba ${h}` : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${h}`; };
    const lista = !tem('bonus') ? [] : [...(b?.partes || []).map(x => [`${x.nome} +${Math.round((x.f - 1) * 100)}%`, x.ate]), ...Object.entries(e.loja?.boosts || {}).map(([id, v]) => [NB(id), Number(v?.ate ?? v), id]).filter(([, ate, id]) => ate > P.agoraServidor() && /loot|captur|shiny|lure/i.test(id))].sort((x, y) => (x[1] || Infinity) - (y[1] || Infinity) || 0);
    const vis = todosBonus || lista.length <= 4 ? lista : lista.slice(0, 3);
    por('bon', lista.length ? `<h2>Bônus de XP ${b ? `<b style="color:var(--am)">+${((b.total - 1) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</b>` : ''}</h2><div class="bo">${vis.map(([a, t]) => `<div><span>${esc(a)}</span><span class="m">${t ? quando(t) : 'sem prazo'}</span></div>`).join('')}${lista.length > 4 ? `<div><button data-q="bonus">${todosBonus ? 'Mostrar menos' : `Ver mais ${lista.length - 3}`}</button></div>` : ''}</div>` : '');
    const caiu = P.drops().filter(d => s[d.campo] > 0);
    por('drops', tem('drops') && caiu.length ? `<h2>Drops raros</h2><div class="dr">${caiu.map(d => `<span>${img(icone(d.id))}<b>${n(s[d.campo])}</b> ${esc(NOME_DROP[d.campo] || d.nome)}</span>`).join('')}</div>` : '');
    por('pe', `${tem('sessao') ? `<span><b>${n(s.abates)}</b> derrotados</span><span><b>${n(s.capturas)}</b> capturados</span>` : ''}${tem('conta') ? `<span title="${n(e.gold)}"><b>${curto(e.gold)}</b> de ouro</span><span><b>${n(e.diamonds)}</b> ${e.diamonds === 1 ? 'diamante' : 'diamantes'}</span><span><b>${n(e.orbs)}</b> ${e.orbs === 1 ? 'gema' : 'gemas'}</span>` : ''}<button class="op" data-q="zerar">${Date.now() - confirma < 3000 ? 'Zerar mesmo?' : 'Zerar sessão'}</button><button class="p" data-q="abrir">Abrir o jogo</button>`);
  }
  document.addEventListener('click', (ev) => {
    const q = ev.target.closest?.('[data-q]')?.dataset.q;
    if (q === 'abrir') pedir(q);
    if (q === 'aqui') P.voltarAqui();
    if (q === 'bonus') { todosBonus = !todosBonus; pintar(); }
    if (q === 'hunt' && L.eu?.huntSlug) P.enviar({ t: 'hunt.select', slug: L.eu.huntSlug });
    if (q === 'zerar') { if (Date.now() - confirma < 3000) { confirma = 0; P.zerar(); amostras.length = 0; } else confirma = Date.now(); pintar(); }
  });
  pintar();
  setInterval(() => { if (!window.__plEscondido) pintar(); else amostra(); }, 1000); // conta fora da tela nem desenha o painel
  window.__plPintar = pintar;
}
