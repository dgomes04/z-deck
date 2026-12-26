// Troca automática de hunt: em cada conta do hub, lê a melhor hunt na extensão /hunt
// (XP/h, Ouro/h, Shiny/h ou só a Outland) e, se valer a pena, vai pra ela pelo Mapa → LISTA.
// No Top Catch, segue a lista do próprio jogo do que ainda não foi pego na semana.

const HUNT_EVERY = 15 * 60e3;   // conferir a cada 15 min
const HUNT_EVERY_LEVE = 60 * 60e3; // no modo leve a /hunt pede a página do jogo: abre só de hora em hora
const HUNT_TICK = 20e3;         // relógio interno (e intervalo das retentativas)
const HUNT_LEVEL_EVERY = 60e3;  // olha o nível do pokémon a cada 1 min
const HUNT_RETRY_FOR = 30 * 60e3; // tenta trocar por até 30 min (pokémon em batalha)
const HUNT_EVERY_TOP = 10e3;     // Top Catch: olha se já capturou a cada 10 s (leitura leve, sem abrir tela)
const HUNT_CAMPO_ESPERA = 10 * 60e3; // outro Pokémon em campo: só vale para a hunt depois de 10 min seguidos
const HUNT_MIN_GAIN = 1.05;     // só troca se for 5% melhor
const MODE_LABEL = { xp: 'XP/h', ouro: 'Ouro/h', shiny: 'Shiny/h', pokemon: 'Pokémon', outland: 'XP/h na Outland', topcatch: 'Top Catch' };

const huntState = {}; // id -> { next, lvl, campo: { id, desde }, pending: { pk, name, region, until, nextTry, gain } }

// ---------- dentro do jogo ----------

async function pageCampo() { // quem está em campo agora (serve com o jogo aberto e no modo leve)
  const eu = (window.__plLeve ? window.__plLeve.L.eu : window.__plEu) || null;
  const p = (eu?.pokemons || []).find(x => x.id === eu.activeId);
  return p ? { id: p.id, nome: p.nome, level: p.level } : null;
}

async function pageReadBestHunt({ mode, regiao = '' }) {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const vis = (e) => e && e.offsetParent;
  const campo = () => { const e = window.__plEu, p = (e?.pokemons || []).find(x => x.id === e.activeId); return p ? { id: p.id, nome: p.nome, level: p.level } : null; };
  const pk = campo();
  let btn = null;
  for (let i = 0; i < 40 && (!(btn = document.querySelector('.pih-btn')) || btn.hidden); i++) await wait(200); // saindo do Ultra, o botão demora a voltar
  if (!btn || btn.hidden) return { error: 'botão /hunt não apareceu (tem pokémon em campo?)' };
  const ctrl = () => [...document.querySelectorAll('.pih-ctrl')].find(vis);
  if (!ctrl()) btn.click();
  for (let i = 0; i < 40 && !ctrl(); i++) await wait(200);
  if (!ctrl()) return { error: 'painel /hunt não abriu' };
  const ready = () => !document.querySelector('.pih-carga') && document.querySelector('.pih-tab tbody tr');
  const settle = async () => { await wait(300); for (let i = 0; i < 50 && !ready(); i++) await wait(200); };
  // espera o painel terminar de calcular antes de clicar: enquanto carrega, os botões de região
  // nem existem e o painel é redesenhado (o clique se perderia)
  await settle();
  // sempre clica no tipo da hunt e depois na região ("Todas", ou a Outland), nessa ordem, mesmo que já pareçam marcados:
  // sem isso o ranking pode ficar só no mapa que estava aberto
  const ord = document.querySelector(`[data-ordem="${mode}"]`);
  if (!ord) return { error: `modo ${mode} não existe na /hunt` };
  ord.click(); await settle();
  const lib = document.querySelector('input[data-pref="soLiberadas"]');
  if (lib && !lib.checked) { lib.click(); await settle(); }
  const nomeReg = regiao ? 'Outland' : 'Todas', botaoReg = () => document.querySelector(`[data-regiao="${regiao}"]`);
  if (!botaoReg()) return { error: regiao && document.querySelector('[data-regiao=""]') ? 'a /hunt não tem hunt da Outland liberada pra esta conta' : `botão "${nomeReg}" da /hunt não apareceu` };
  botaoReg().click(); await settle();
  if (!document.querySelector(`[data-ordem="${mode}"]`)?.classList.contains('on') || !botaoReg()?.classList.contains('on'))
    return { error: `a /hunt não ficou no tipo certo com "${nomeReg}" marcada` };
  const rows = [...document.querySelectorAll('.pih-tab tbody tr')].map(tr => {
    const b = tr.querySelector('.pih-hunt b');
    const small = tr.querySelector('.pih-hunt small');
    return {
      name: b ? b.textContent.trim() : '',
      region: small ? small.textContent.split('·')[0].trim() : '',
      val: tr.children[2] ? tr.children[2].innerText.trim() : '',
      ok: !tr.querySelector('[colspan]') && !tr.classList.contains('pih-bloq'),
    };
  }).filter(r => r.name);
  // hunt atual: o jogo mostra "Pinsir · nível 100", ou "Enraged Typhlosion · Outland 7 · nível 150"
  const leaf = [...document.querySelectorAll('body *')].find(e => e.children.length === 0 && vis(e) && /^.+ · nível \d+$/.test(e.textContent.trim()));
  const current = leaf ? leaf.textContent.trim().replace(/( · Outland \d+)? · nível \d+$/, '') : (window.__plEu && !window.__plEu.noCentro && (window.__plHuntLista || []).find(h => h.slug === window.__plEu.huntSlug)?.nome) || null;
  // fecha o painel
  const fechar = document.querySelector('.pih-ctrl')?.closest('[class]')?.parentElement?.querySelector('[data-acao="fechar"]') || document.querySelector('[data-acao="fechar"]');
  if (fechar) fechar.click(); else btn.click();
  if (campo()?.id !== pk?.id) return { error: 'o Pokémon em campo mudou durante a leitura' };
  return { rows: rows.slice(0, 25), current, pk };
}

// Outland: escolhe a de maior nível liberada (Outland 1, 2, 3…). Os Pokémon e o XP são os mesmos em todas; o que
// sobe é a chance dos drops raros. É a mesma mensagem do seletor "Outland" do mapa.
async function pageMaiorOutland() {
  const P = window.__plLeve, eu = () => (P ? P.L.eu : window.__plEu) || null;
  if (!Number(eu()?.level)) return { cedo: true };
  const { OUTLAND_TIERS, tierOutlandValido, rotuloOutlandTier } = await import('/shared/outland-tiers.mjs');
  const lv = Number(eu().level), melhor = OUTLAND_TIERS.filter(x => x.nivel <= lv).sort((a, b) => b.nivel - a.nivel)[0];
  if (!melhor) return { cedo: true };
  const atual = () => tierOutlandValido(eu().outlandTier ?? OUTLAND_TIERS[0].tier, lv), de = atual();
  if (de === melhor.tier) return { ok: true, igual: true };
  const m = { t: 'outland.tier', tier: melhor.tier }, antes = Date.now();
  if (P ? !P.enviar(m) : window.__plWs?.readyState !== 1) return { cedo: true };
  if (!P) window.__plWs.send(JSON.stringify(m));
  for (let i = 0; i < 24; i++) { await new Promise(r => setTimeout(r, 250)); if (atual() === melhor.tier) return { ok: true, de: rotuloOutlandTier(de), para: melhor.rotulo, mult: melhor.mult }; }
  const e = P?.L.ultimoErro;
  return { para: melhor.rotulo, msg: e && e.t >= antes && e.msg ? String(e.msg).slice(0, 80) : 'o jogo não trocou' };
}

// farm de um Pokémon: acha as hunts onde ele aparece (lista que o jogo manda ao conectar) e escolhe,
// entre as liberadas, a que tem a maior parte dos aparecimentos dele
async function pageFindSpecies({ alvo, nivel }) {
  const hs = window.__plHuntLista;
  if (!Array.isArray(hs) || !hs.length) return { error: 'a lista de hunts do jogo ainda não chegou', cedo: true };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const q = norm(alvo);
  if (!q) return { error: 'digite o nome do Pokémon' };
  const nomes = [...new Set(hs.flatMap(h => h.especies.map(e => e.nome)).filter(Boolean))];
  const nome = nomes.find(n => norm(n) === q) || nomes.filter(n => norm(n).startsWith(q)).sort((a, b) => a.length - b.length)[0];
  if (!nome) {
    const parecidos = nomes.filter(n => norm(n).includes(q)).slice(0, 4);
    return { error: `"${alvo}" não aparece em nenhuma hunt${parecidos.length ? ` (você quis dizer ${parecidos.join(', ')}?)` : ''}` };
  }
  const com = hs.filter(h => h.especies.some(e => e.nome === nome)).map(h => {
    const tot = h.especies.reduce((t, e) => t + e.pontos, 0) || 1;
    const p = h.especies.filter(e => e.nome === nome).reduce((t, e) => t + e.pontos, 0);
    return { slug: h.slug, nome: h.nome, nivel: h.nivel, area: h.area, pct: p / tot };
  });
  const lib = nivel ? com.filter(h => h.nivel <= nivel) : com;
  if (!lib.length) {
    const min = Math.min(...com.map(h => h.nivel));
    return { error: `${nome} só aparece em hunt de nível ${min} ou mais (a conta está no ${nivel})`, nome };
  }
  lib.sort((a, b) => b.pct - a.pct || b.nivel - a.nivel);
  const vis = (e) => e && e.offsetParent;
  const leaf = [...document.querySelectorAll('body *')].find(e => e.children.length === 0 && vis(e) && /^.+ · nível \d+$/.test(e.textContent.trim()));
  const L = window.__plLeve;
  const current = L ? (L.L.eu?.noCentro ? null : L.huntAtual()?.nome || null) : leaf ? leaf.textContent.trim().replace(/( · Outland \d+)? · nível \d+$/, '') : (window.__plEu && !window.__plEu.noCentro && (window.__plHuntLista || []).find(h => h.slug === window.__plEu.huntSlug)?.nome) || null;
  return { nome, best: lib[0], total: com.length, liberadas: lib.length, current };
}

// Top Catch: a próxima espécie que ainda não foi pega com bola nesta semana. Usa a mesma lista do filtro
// "Top Catch: não capturados na semana" do mapa, na ordem das abas dele (Kanto primeiro) e, em cada mapa, do menor nível.
async function pageNextTopCatch({ nivel, pular }) {
  const L = window.__plLeve, eu = (L ? L.L.eu : window.__plEu) || null, hs = window.__plHuntLista;
  if (!Array.isArray(hs) || !hs.length || !eu) return { error: 'a lista de hunts do jogo ainda não chegou', cedo: true };
  // lista da semana: o jogo avisa a cada captura nova; aqui ela é pedida inteira de 3 em 3 min, por garantia
  const boa = () => window.__plTop && Date.now() - window.__plTop.em < 180e3;
  if (!boa()) {
    const pedir = { t: 'topcatch.pedir' };
    if (L) L.enviar(pedir); else if (window.__plWs?.readyState === 1) window.__plWs.send(JSON.stringify(pedir));
    for (let i = 0; i < 32 && !boa(); i++) await new Promise(r => setTimeout(r, 250));
    if (!boa()) return { error: 'o jogo não mandou a lista do Top Catch da semana', cedo: true };
  }
  const { chavePokedex } = await import('/shared/pokedex.mjs');
  const T = window.__plTop, tem = new Set(T.chaves), lv = Number(eu.level) || nivel || 0;
  const REG = [['kanto', 'Kanto'], ['outland', 'Outland'], ['johto', 'Johto'], ['hoenn', 'Hoenn'], ['sinnoh', 'Sinnoh'], ['unova', 'Unova'], ['kalos', 'Kalos'], ['alola', 'Alola'], ['galar', 'Galar'], ['paldea', 'Paldea']];
  const FIM = [[151, 'kanto'], [251, 'johto'], [386, 'hoenn'], [493, 'sinnoh'], [649, 'unova'], [721, 'kalos'], [809, 'alola'], [905, 'galar'], [1025, 'paldea']];
  const regiao = (h) => { // a mesma conta do mapa do jogo
    if (h.regiao) return h.regiao;
    if (h.area === 'outland') return 'outland';
    const peso = {};
    for (const e of h.especies) { const d = e.pokeId <= 1025 ? e.pokeId : e.pokeId % 1000, g = FIM.find(([f]) => d <= f)?.[1]; if (g) peso[g] = (peso[g] || 0) + e.pontos; }
    return Object.keys(peso).sort((a, b) => peso[b] - peso[a])[0] || '';
  };
  // cada espécie que falta fica com o primeiro mapa onde aparece e, nele, com a hunt em que ela aparece mais
  const alvos = new Map(); let travadas = null;
  for (const h of hs) {
    const r = REG.findIndex(([k]) => k === regiao(h));
    if (r < 0) continue;
    const tot = h.especies.reduce((t, e) => t + e.pontos, 0) || 1;
    for (const e of h.especies) {
      const k = e.pokeId == null ? null : String(chavePokedex(e.pokeId));
      if (!k || k === 'null' || tem.has(k)) continue;
      if (h.nivel > lv) { if (travadas == null || h.nivel < travadas) travadas = h.nivel; continue; }
      if (pular.includes(h.slug)) continue;
      const pct = h.especies.filter(x => String(chavePokedex(x.pokeId)) === k).reduce((t, x) => t + x.pontos, 0) / tot, c = alvos.get(k);
      if (!c || r < c.r || (r === c.r && (pct > c.pct || (pct === c.pct && h.nivel < c.nivel)))) alvos.set(k, { k, r, pct, nivel: h.nivel, slug: h.slug, hunt: h.nome, especie: e.nome });
    }
  }
  const lista = [...alvos.values()].sort((a, b) => a.r - b.r || a.nivel - b.nivel || b.pct - a.pct || Number(a.k) - Number(b.k));
  const au = eu.automation, x = lista[0];
  return {
    n: tem.size, faltam: lista.length, travadas, pegas: T.chaves,
    best: x ? { ...x, regiao: REG[x.r][1], noMapa: lista.filter(y => y.r === x.r).length } : null,
    slug: eu.noCentro ? null : eu.huntSlug || null, atual: hs.find(h => h.slug === eu.huntSlug)?.nome || null,
    semBola: au ? !(au.autoBallSemParar || au.autoBallAteCapturar || au.autoBall) : false,
  };
}

// lê o botão "Centro Pokemon": com contagem ("3s") = pokémon em combate, não dá pra trocar de mapa
async function pageCombatState() {
  const els = [...document.querySelectorAll('button, [role=button], a, div, span')]
    .filter(x => /centro\s*pok[eé]mon/i.test(x.textContent || '') && (x.textContent || '').length < 60);
  if (!els.length) return { found: false, locked: false };
  const inner = (l) => l.find(x => !l.some(y => y !== x && x.contains(y)));
  const comConta = els.filter(x => /\d+\s*s(?![a-z])/i.test(x.textContent || ''));
  const b = els.find(x => x.matches('button, [role=button]')) || inner(comConta) || inner(els) || els[0];
  const box = b.closest('button, [role=button]') || b;
  const txt = (box.textContent || '').replace(/\s+/g, ' ');
  const m = txt.match(/(\d+)\s*s(?![a-z])/i);
  const st = getComputedStyle(box);
  const locked = !!m || box.disabled || box.getAttribute('aria-disabled') === 'true' || st.pointerEvents === 'none' || /disabled|travad|bloq|locked/i.test(box.className || '');
  return { found: true, locked, secs: m ? +m[1] : null, txt: txt.trim().slice(0, 40) };
}

// modo leve: troca de hunt pela conexão, com a mesma mensagem que o botão "Caçar aqui" manda
async function pageGoHuntLeve({ name, slug }) {
  const P = window.__plLeve, igual = (x) => String(x || '').toLowerCase() === name.toLowerCase();
  if (!P?.L.eu) return { busy: true, msg: 'a conta ainda está conectando' };
  const h = (slug && P.L.hunts.find(x => x.slug === slug)) || P.L.hunts.find(x => igual(x.nome));
  if (!h) return { error: `não achei "${name}" na lista de hunts` };
  const la = () => P.L.eu.huntSlug === h.slug && !P.L.eu.noCentro;
  if (la()) return { ok: true, already: true };
  if (P.L.eu.level < h.nivel) return { error: `${h.nome} pede treinador nível ${h.nivel}` };
  if (P.L.eu.safari?.dentro || P.L.eu.torre || P.L.eu.boss?.arena || P.L.eu.mistico) return { error: 'a conta está no Safari, na Torre ou numa arena: trocar agora perderia a entrada' };
  const antes = Date.now();
  if (!P.enviar({ t: 'hunt.select', slug: h.slug })) return { busy: true, msg: 'sem conexão com o jogo' };
  for (let i = 0; i < 32; i++) { await new Promise(r => setTimeout(r, 250)); if (la()) return { ok: true }; }
  const e = P.L.ultimoErro;
  return { busy: true, msg: e && e.t >= antes && e.msg ? String(e.msg).slice(0, 80) : 'o jogo não trocou (pokémon em combate?)' };
}

async function pageGoHunt({ name, region }) {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const vis = (e) => e && e.offsetParent;
  const esc = () => { for (const t of [document, window]) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); };
  const busca = () => vis(document.getElementById('f-mapa')) ? document.getElementById('f-mapa') : null;
  const btnTxt = (re) => [...document.querySelectorAll('button, [role=button]')].find(b => vis(b) && re.test((b.innerText || '').trim()));
  const atual = () => [...document.querySelectorAll('body *')].find(e => e.children.length === 0 && vis(e) && /^.+ · nível \d+$/.test(e.textContent.trim()))?.textContent.trim().replace(/( · Outland \d+)? · nível \d+$/, '') || (window.__plEu && !window.__plEu.noCentro && (window.__plHuntLista || []).find(h => h.slug === window.__plEu.huntSlug)?.nome) || '';
  if ((atual() || '').toLowerCase() === name.toLowerCase()) return { ok: true, already: true };
  // combate: o botão "Centro Pokemon" mostra uma contagem ("3s") e fica bloqueado enquanto o pokémon luta.
  // Só dá pra trocar de mapa quando ele libera.
  // (mesma lógica de pageCombatState; repetida aqui porque a função roda sozinha dentro da página)
  const combate = () => {
    const els = [...document.querySelectorAll('button, [role=button], a, div, span')]
      .filter(x => /centro\s*pok[eé]mon/i.test(x.textContent || '') && (x.textContent || '').length < 60);
    if (!els.length) return { found: false, locked: false };
    const inner = (l) => l.find(x => !l.some(y => y !== x && x.contains(y)));
    const comConta = els.filter(x => /\d+\s*s(?![a-z])/i.test(x.textContent || ''));
    const b = els.find(x => x.matches('button, [role=button]')) || inner(comConta) || inner(els) || els[0];
    const box = b.closest('button, [role=button]') || b;
    const txt = (box.textContent || '').replace(/\s+/g, ' ');
    const m = txt.match(/(\d+)\s*s(?![a-z])/i);
    const st = getComputedStyle(box);
    const locked = !!m || box.disabled || box.getAttribute('aria-disabled') === 'true' || st.pointerEvents === 'none' || /disabled|travad|bloq|locked/i.test(box.className || '');
    return { found: true, locked, secs: m ? +m[1] : null, txt: txt.trim().slice(0, 40) };
  };
  // time desmaiado: sem curar, o jogo não deixa caçar
  let curou = false;
  const curar = btnTxt(/^curar (a )?equipe$/i);
  if (curar && !curar.disabled) { curar.click(); curou = true; await wait(1500); }
  if (!busca()) {
    // layout menor: o Mapa fica dentro do Menu, então abre o Menu primeiro
    let mapaBtn = null;
    const menu = btnTxt(/^Menu$/i);
    if (menu) { menu.click(); for (let i = 0; i < 10 && !(mapaBtn = btnTxt(/^Mapa$/i)); i++) await wait(200); }
    if (!mapaBtn) mapaBtn = btnTxt(/^Mapa$/i); // layout de computador: Mapa na barra de cima
    if (!mapaBtn) return { error: 'botão Mapa não encontrado' };
    mapaBtn.click();
  }
  for (let i = 0; i < 25 && !busca(); i++) await wait(200);
  if (!busca()) return { error: 'o mapa não abriu' };
  // modo LISTA (no layout pequeno o botão é só um ícone: é o segundo dos dois)
  const modos = [...document.querySelectorAll('button.mapa-modo-bt')].filter(vis);
  const lista = modos.find(b => /LISTA/i.test(b.innerText)) || modos[modos.length - 1];
  if (lista && !lista.classList.contains('on')) { lista.click(); await wait(500); }
  const findRow = () => [...document.querySelectorAll('.ml-linha')].find(r => (r.querySelector('.ml-nome')?.textContent || '').trim().toLowerCase() === name.toLowerCase());
  const procurar = async () => {
    const inp = busca();
    if (!inp) return;
    inp.value = name;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(900);
  };
  const abas = [...document.querySelectorAll('button.mapa-reg-bt')];
  const tab = region ? abas.find(b => b.innerText.trim().toLowerCase().startsWith(region.toLowerCase())) : null;
  if (tab) {
    if (tab.classList.contains('mapa-area-travada')) { esc(); return { error: `região ${region} ainda travada` }; }
    if (!tab.classList.contains('on')) { tab.click(); await wait(700); }
    await procurar();
  } else {
    // região desconhecida (farm de um Pokémon): procura na aba aberta e depois em cada região liberada
    await procurar();
    for (const b of abas.filter(x => !x.classList.contains('mapa-area-travada') && !x.classList.contains('on'))) {
      if (findRow()) break;
      b.click(); await wait(700);
      await procurar();
    }
  }
  // fecha o que estiver aberto (Hunt Analyser e Mapa): botão ✕ do topo de cada janela visível
  const fecharTudo = async () => {
    for (let k = 0; k < 3; k++) {
      const abertos = [...document.querySelectorAll('.modal:not(.hidden)')].filter(m => getComputedStyle(m).display !== 'none');
      if (!abertos.length) return;
      for (const m of abertos.reverse()) {
        const x = m.querySelector('.modal-topo button, .modal-acoes button');
        if (x) x.click();
      }
      esc();
      await wait(300);
    }
  };
  const row = findRow();
  if (!row) { await fecharTudo(); return { error: `não achei "${name}" no mapa${region ? ` (${region})` : ''}` }; }
  // (o selo "Caçando" da lista NÃO indica a hunt atual; quem diz é o "Nome · nível N" do jogo)
  // tela estreita: abre o "Hunt Analyser" da área, com o botão "Caçar aqui". Tela larga: o clique na linha já troca, e em combate o jogo ignora
  row.click();
  let go = null;
  const chegou = () => (atual() || '').toLowerCase() === name.toLowerCase();
  for (let i = 0; i < 20 && !go; i++) {
    await wait(200);
    if (chegou()) { await fecharTudo(); return { ok: true, curou }; }
    go = document.querySelector('button.ha-cacar') ||
      [...document.querySelectorAll('button')].find(b => b !== row && /^ca[çc]ar aqui$/i.test((b.innerText || '').trim()));
  }
  if (!go) {
    // conta o motivo que o Hunt Analyser mostra no lugar do botão (time desmaiado, requisito…)
    const ana = [...document.querySelectorAll('.modal:not(.hidden)')].find(m => /hunt analyser/i.test(m.innerText || ''));
    const motivo = ana && (ana.innerText.split('\n').map(x => x.trim()).find(x => /desmai|curar|revive|requer|bloque|precisa|n[ãa]o pode/i.test(x)));
    if (!motivo) { // tela larga em combate: clica de novo assim que o jogo liberar
      for (let i = 0; i < 240 && combate().locked; i++) await wait(250);
      if (!chegou()) findRow()?.click();
      for (let i = 0; i < 16 && !chegou(); i++) await wait(250);
      if (chegou()) { await fecharTudo(); return { ok: true, curou }; }
    }
    const cb = combate();
    await fecharTudo();
    return { busy: true, combat: cb.locked, secs: cb.secs, msg: motivo || (cb.locked ? 'pokémon em combate o tempo todo' : 'o jogo não trocou de hunt') };
  }
  // acompanha a contagem do combate e clica no instante em que libera (espera até 60 s com o Analyser aberto)
  let c = combate();
  if (c.locked) {
    const ate = Date.now() + 60e3;
    while (c.locked && Date.now() < ate) { await wait(250); c = combate(); }
    if (c.locked) { await fecharTudo(); return { busy: true, combat: true, secs: c.secs, msg: 'pokémon em combate o tempo todo' }; }
    go = document.querySelector('button.ha-cacar') || go; // o Analyser pode ter sido redesenhado
  }
  if (go.disabled) {
    const t = go.title || go.getAttribute('aria-label') || '';
    await fecharTudo();
    return { busy: true, msg: t || 'botão "Caçar aqui" desativado' };
  }
  go.scrollIntoView({ block: 'center' });
  go.click();
  // espera o jogo mostrar a hunt nova ("Magikarp · nível 1")
  let ok = false;
  for (let i = 0; i < 20 && !ok; i++) { await wait(250); ok = (atual() || '').toLowerCase() === name.toLowerCase(); }
  const aviso = [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && vis(e))
    .map(e => e.textContent.trim()).find(t => t.length < 140 && /combate|batalha|lutando|n[ãa]o (é|e) poss[ií]vel|aguarde|espere/i.test(t));
  await fecharTudo();
  if (ok) return { ok: true, curou };
  const c2 = combate();
  return { busy: true, combat: c2.locked, secs: c2.secs, msg: aviso || (c2.locked ? 'pokémon entrou em combate' : 'o jogo não trocou (pokémon em combate?)') };
}

// ---------- lógica ----------

function parseHuntVal(t) {
  if (!t) return NaN;
  const s = t.replace(/[≈~]/g, '').trim().toLowerCase();
  const n = parseFloat(s.replace(/\./g, '').replace(',', '.'));
  if (isNaN(n)) return NaN;
  // shiny pode vir como tempo até o próximo ("37 h", "67 d", "12 min"): menos é melhor
  if (/\bmin\b/.test(s)) return 1 / (n * 60);
  if (/\bd\b/.test(s)) return 1 / (n * 86400);
  if (/\bh\b/.test(s)) return 1 / (n * 3600);
  if (/\bbi\b/.test(s)) return n * 1e9;
  if (/\bmi\b/.test(s)) return n * 1e6;
  if (/\bmil\b|k\b/.test(s)) return n * 1e3;
  return n;
}

function accName(id) { return cfg.settings.pokeAccounts.find(a => a.id === id)?.name || id; }

// última conferência de cada conta (aparece no card): quando foi e o que deu
function huntStatus(id, txt, erro = false) { const st = (huntState[id] ||= {}); st.ultima = { t: Date.now(), txt, erro }; }
window.huntStatusTxt = function (id) {
  const st = huntState[id] || {};
  const h = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (st.pending) return `Indo pra ${st.pending.name}…`;
  const prox = st.next && !st.tc ? ` · próxima ${h(st.next)}` : ''; // o Top Catch confere sem parar
  if (!st.ultima) return `Primeira conferência ${st.next ? 'às ' + h(st.next) : 'em instantes'}`;
  return `<span class="${st.ultima.erro ? 'pc-warn' : ''}">${h(st.ultima.t)}: ${st.ultima.txt}</span>${prox}`;
};
// A melhor hunt depende de quem está em campo. Quando um Pokémon desmaia, o jogo põe outro da equipe no lugar por um tempo:
// a.huntPk é o de sempre, e outro só assume depois de HUNT_CAMPO_ESPERA seguidos (ou na hora, se você mandar conferir).
async function huntCampo(a, st) {
  const wv = pokeViews[a.id];
  st.campoEm = Date.now();
  const c = await withLock(wv, () => runIn(wv, pageCampo)).catch(() => null);
  if (!c) return null;
  if (st.campo?.id !== c.id) st.campo = { id: c.id, desde: Date.now() };
  if (a.huntPk == null) { a.huntPk = c.id; save(); }
  return c;
}
function huntEsperarCampo(a, st, c) {
  st.next = Date.now() + 60e3;
  huntStatus(a.id, `${c.nome} está em campo há pouco; a hunt só muda se ele ficar 10 min`);
}
async function huntCheckAccount(id, manual = false) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id);
  const wv = pokeViews[id];
  if (!a || !wv || !a.focus || a.focus === 'off') return;
  const st = (huntState[id] ||= {});
  st.next = Date.now() + (leveLigado(wv) && a.focus !== 'pokemon' ? HUNT_EVERY_LEVE : HUNT_EVERY);
  if (a.focus === 'pokemon') return huntCheckSpecies(a, st, manual);
  if (a.focus === 'topcatch') return huntCheckTopCatch(a, st, manual);
  if (!manual) { const c = await huntCampo(a, st); if (c && c.id !== a.huntPk) return huntEsperarCampo(a, st, c); }
  if (a.focus === 'outland') await huntSubirOutland(a, st);
  let r;
  try { r = await withLock(wv, () => withDesktop(wv, () => runIn(wv, pageReadBestHunt, a.focus === 'outland' ? { mode: 'xp', regiao: 'outland' } : { mode: a.focus }))); }
  catch { r = { error: 'o jogo não respondeu' }; }
  if (r.error) {
    // logo depois de abrir o app o jogo ainda está carregando: tenta de novo em 2 min (até 5 vezes) antes de avisar
    st.falhas = (st.falhas || 0) + 1;
    if (st.falhas <= 5) { st.next = Date.now() + 2 * 60e3; huntStatus(id, `${r.error} (tento de novo em 2 min)`, true); return; }
    huntStatus(id, r.error, true); blog(`${a.name}: ${r.error}.`, 'err'); st.falhas = 0; return;
  }
  st.falhas = 0;
  if (r.pk) {
    if (!manual && a.huntPk != null && r.pk.id !== a.huntPk) return huntEsperarCampo(a, st, r.pk); // trocou enquanto o jogo abria
    if (a.huntPk !== r.pk.id) { a.huntPk = r.pk.id; save(); }
    st.lvl = r.pk.level;
  }
  const best = r.rows.find(x => x.ok);
  if (!best) { huntStatus(id, 'a /hunt não mostrou hunt liberada', true); blog(`${a.name}: a /hunt não mostrou nenhuma hunt liberada.`, 'err'); return; }
  if (r.current && r.current.toLowerCase() === best.name.toLowerCase()) {
    huntStatus(id, `já na melhor (${best.name})`);
    if (manual) blog(`${a.name}: já está na melhor hunt de ${MODE_LABEL[a.focus]} (${best.name}, ${best.val}).`, 'ok');
    st.pending = null;
    return;
  }
  const cur = r.current && r.rows.find(x => x.name.toLowerCase() === r.current.toLowerCase());
  let gain = null;
  if (cur) {
    const vb = parseHuntVal(best.val), vc = parseHuntVal(cur.val);
    if (vb > 0 && vc > 0) {
      gain = vb / vc;
      if (gain < HUNT_MIN_GAIN) {
        huntStatus(id, `${best.name} só ${Math.round((gain - 1) * 100)}% melhor; ficou`);
        if (manual) blog(`${a.name}: ${best.name} é só ${Math.round((gain - 1) * 100)}% melhor que ${cur.name}; fica onde está.`);
        return;
      }
    }
  }
  st.pending = { pk: r.pk || null, name: best.name, region: best.region, from: r.current, val: best.val, gain, until: Date.now() + HUNT_RETRY_FOR, nextTry: 0, tries: 0 };
  blog(`${a.name}: melhor hunt de ${MODE_LABEL[a.focus]}${r.pk ? ` para ${r.pk.nome} nível ${r.pk.level}` : ''} é ${best.name} (${best.region}, ${best.val})${r.current ? `; agora em ${r.current}` : ''}. Indo…`);
  await huntTrySwitch(id);
}

async function huntCheckSpecies(a, st, manual) {
  const id = a.id, wv = pokeViews[id];
  if (!a.alvo) { huntStatus(id, 'escolha o Pokémon que quer farmar', true); return; }
  let r;
  try { r = await runIn(wv, pageFindSpecies, { alvo: a.alvo, nivel: tileInfo[id]?.tlvl ?? null }); }
  catch { r = { error: 'o jogo não respondeu', cedo: true }; }
  if (r.error) {
    if (r.cedo) {
      st.falhas = (st.falhas || 0) + 1;
      if (st.falhas <= 5) { st.next = Date.now() + 2 * 60e3; huntStatus(id, `${r.error} (tento de novo em 2 min)`, true); return; }
    }
    st.falhas = 0;
    huntStatus(id, r.error, true);
    if (manual || st.erroAlvo !== r.error) blog(`${a.name}: ${r.error}.`, 'err', 'hunt');
    st.erroAlvo = r.error;
    return;
  }
  st.falhas = 0; st.erroAlvo = null;
  if (r.nome !== a.alvo) { // guarda o nome certinho (larvi → Larvitar)
    a.alvo = r.nome; save();
    const inp = wv.closest('.ptile')?.querySelector('[data-a=alvo]');
    if (inp && document.activeElement !== inp) inp.value = r.nome;
  }
  const b = r.best, pct = `${Math.round(b.pct * 100)}% dos aparecimentos`;
  const onde = `${r.liberadas} de ${r.total} hunt${r.total === 1 ? '' : 's'} com ${r.nome} liberada${r.liberadas === 1 ? '' : 's'}`;
  if (r.current && r.current.toLowerCase() === b.nome.toLowerCase()) {
    huntStatus(id, `farmando ${r.nome} em ${b.nome} (${pct})`);
    if (manual) blog(`${a.name}: já está farmando ${r.nome} em ${b.nome} (${pct}; ${onde}).`, 'ok', 'hunt');
    st.pending = null;
    return;
  }
  st.pending = { name: b.nome, region: b.area === 'outland' ? 'Outland' : '', from: r.current, val: pct, gain: null, until: Date.now() + HUNT_RETRY_FOR, nextTry: 0, tries: 0 };
  blog(`${a.name}: ${r.nome} aparece mais em ${b.nome} (${pct}; ${onde})${r.current ? `; agora em ${r.current}` : ''}. Indo…`);
  await huntTrySwitch(id);
}

// modo Outland: mantém a conta na Outland de maior nível (olha a cada 1 min; só manda algo quando abre uma melhor)
async function huntSubirOutland(a, st) {
  const wv = pokeViews[a.id];
  st.outEm = Date.now() + HUNT_LEVEL_EVERY;
  const r = await withLock(wv, () => a.focus === 'outland' ? runIn(wv, pageMaiorOutland) : null).catch(() => null);
  if (!r || r.cedo || r.igual) return;
  if (r.ok) { blog(`${a.name}: ${r.de} → ${r.para}, a maior liberada (drops raros ×${String(r.mult).replace('.', ',')}).`, 'ok', 'hunt'); st.outErro = null; return; }
  if (st.outErro !== r.para) blog(`${a.name}: ainda não consegui ir pra ${r.para} (${r.msg}). Continuo tentando.`, 'err', 'hunt');
  st.outErro = r.para;
}

// Top Catch: fica na hunt até a espécie entrar na lista da semana e então vai pra próxima
async function huntCheckTopCatch(a, st, manual) {
  const id = a.id, wv = pokeViews[id], tc = (st.tc ||= { alvo: null, pular: {} });
  st.next = Date.now() + HUNT_EVERY_TOP;
  for (const k of Object.keys(tc.pular)) if (tc.pular[k] < Date.now()) delete tc.pular[k];
  let r;
  try { r = await runIn(wv, pageNextTopCatch, { nivel: tileInfo[id]?.tlvl ?? null, pular: Object.keys(tc.pular) }); }
  catch { r = { error: 'o jogo não respondeu' }; }
  if (a.focus !== 'topcatch' || pokeViews[id] !== wv) return; // mudou enquanto lia
  if (r.error) {
    st.falhas = (st.falhas || 0) + 1;
    st.next = Date.now() + (st.falhas <= 5 ? 20e3 : 2 * 60e3);
    huntStatus(id, r.error, true);
    if (manual || st.falhas === 6) blog(`${a.name}: ${r.error}. Continuo tentando.`, 'err', 'hunt');
    return;
  }
  st.falhas = 0;
  if (tc.alvo && r.pegas.includes(tc.alvo.k)) { blog(`${a.name}: ${tc.alvo.especie} capturado (${r.n} no Top Catch da semana).`, 'ok', 'hunt'); tc.alvo = null; }
  const b = r.best;
  if (!b) {
    const txt = `Top Catch completo até o seu nível (${r.n} na semana)${r.travadas ? `; a próxima hunt abre no nível ${r.travadas}` : ''}`;
    huntStatus(id, txt);
    if (manual || !tc.fim) blog(`${a.name}: ${txt}.`, 'ok', 'hunt');
    if (!tc.fim) avisar('hunt', 'Top Catch completo', `${r.n} espécies na semana. A conta fica na hunt atual.`, { conta: a.name, everyMin: 0 });
    tc.fim = true; tc.alvo = null;
    return;
  }
  tc.fim = false;
  // enquanto a espécie da vez não for pega, continua nela (a ordem pode mudar se a conta subir de nível)
  const mesmo = tc.alvo && !tc.pular[tc.alvo.slug] && !r.pegas.includes(tc.alvo.k) ? tc.alvo : null;
  const x = mesmo || b, falta = `faltam ${r.faltam}, ${b.noMapa} em ${b.regiao}`;
  tc.alvo = x;
  if (r.semBola) {
    if (!tc.avisouBola) blog(`${a.name}: a captura automática está desligada no jogo. Sem ela o Top Catch não sai do lugar.`, 'err', 'hunt');
    tc.avisouBola = true;
  } else tc.avisouBola = false;
  if (r.slug === x.slug) {
    huntStatus(id, r.semBola ? 'ligue a captura automática no jogo: sem ela nada é capturado' : `caçando ${x.especie} em ${x.hunt}, ${x.regiao} (${falta})`, r.semBola);
    if (manual) blog(`${a.name}: caçando ${x.especie} em ${x.hunt}, ${x.regiao} (${falta}).`, 'ok', 'hunt');
    st.pending = null;
    return;
  }
  st.pending = { name: x.hunt, slug: x.slug, region: x.regiao, from: r.atual, val: '', gain: null, top: true, until: Date.now() + HUNT_RETRY_FOR, nextTry: 0, tries: 0 };
  blog(`${a.name}: próximo do Top Catch é ${x.especie}, em ${x.hunt} (${x.regiao}; ${falta}). Indo…`, '', 'hunt');
  await huntTrySwitch(id);
}

async function huntTrySwitch(id) {
  const st = huntState[id], p = st && st.pending, wv = pokeViews[id];
  if (!p || !wv) return;
  if (Date.now() > p.until) {
    blog(`${accName(id)}: desisti de ir pra ${p.name} depois de ${p.tries} tentativas (${p.lastMsg || 'sem resposta'}). Tento de novo na próxima conferência.`, 'err');
    huntStatus(id, `desisti de ir pra ${p.name} (${p.lastMsg || 'sem resposta'})`, true);
    st.pending = null;
    return;
  }
  p.tries++;
  let r;
  try { r = await withLock(wv, async () => {
    const c = p.pk && st.pending === p ? await runIn(wv, pageCampo).catch(() => null) : null;
    if (c && c.id !== p.pk.id) return { outro: c.nome }; // a conta foi feita para outro Pokémon: espera ele voltar
    return st.pending !== p ? null : leveLigado(wv) ? runIn(wv, pageGoHuntLeve, { name: p.name, slug: p.slug }) : (window.comTelaDoJogo ? comTelaDoJogo(wv, () => runIn(wv, pageGoHunt, { name: p.name, region: p.region })) : runIn(wv, pageGoHunt, { name: p.name, region: p.region }));
  }); }
  catch { r = { busy: true, msg: 'o jogo não respondeu' }; }
  if (st.pending !== p || !r) return; // a escolha mudou enquanto esperava a vez ou trocava
  if (r.outro) { p.tries--; p.sawLock = false; p.lastMsg = `${r.outro} em campo`; p.nextTry = Date.now() + HUNT_TICK; return; }
  if (r.curou) blog(`${accName(id)}: o time estava desmaiado; curei a equipe antes de trocar de hunt.`, 'err', 'conta');
  if (r.ok) {
    const g = p.gain ? ` (+${Math.round((p.gain - 1) * 100)}%)` : '';
    blog(`${accName(id)}: ${p.from || '?'} → ${p.name}${g}${r.already ? ' (já estava lá)' : ''}.`, 'ok');
    huntStatus(id, `trocou pra ${p.name}${g}`);
    if (!r.already && !p.top) { // no Top Catch troca o tempo todo: fica só no histórico, sem notificação
      avisar('hunt', 'Hunt trocada', `${p.from || '?'} → ${p.name}${g}.`, { conta: accName(id), everyMin: 0 });
      if (window.statsHunt) statsHunt(accName(id), p.from, p.name, g);
    }
    st.pending = null;
  } else if (r.error) {
    blog(`${accName(id)}: ${r.error}.`, 'err');
    huntStatus(id, `não fui pra ${p.name}: ${r.error}`, true);
    if (p.top && /não achei|travad|pede treinador/.test(r.error) && st.tc) st.tc.pular[p.slug] = Date.now() + 60 * 60e3; // esta não dá: pula por 1 h
    else if (p.top) st.next = Date.now() + 2 * 60e3;
    st.pending = null;
  } else {
    p.lastMsg = r.msg;
    // a partir daqui acompanha o botão "Centro Pokemon" a cada 2 s e tenta de novo no instante em que a
    // contagem some; os 20 s ficam só como reserva se o jogo não mostrar contagem nenhuma
    p.watch = true;
    p.sawLock = !!r.combat;
    p.nextTry = Date.now() + (r.combat ? 2e3 : p.top && leveLigado(wv) ? 5e3 : HUNT_TICK);
    if (p.tries === 1) blog(r.combat
      ? `${accName(id)}: pokémon em combate. Vou trocar pra ${p.name} assim que o "Centro Pokemon" liberar.`
      : `${accName(id)}: não deu pra trocar agora (${r.msg}). Vou acompanhar o "Centro Pokemon" e tentar quando liberar.`);
  }
}

async function huntTick() {
  if (window.__plPause) return; // pausado pelo modo de teste
  for (const a of cfg.settings.pokeAccounts) {
    if (!a.focus || a.focus === 'off' || !pokeViews[a.id]) continue;
    const st = (huntState[a.id] ||= { next: Date.now() + 60e3 + Math.random() * 60e3 }); // espera o jogo carregar
    if (!['pokemon', 'topcatch'].includes(a.focus) && Date.now() - (st.campoEm || 0) >= HUNT_LEVEL_EVERY) {
      const c = await huntCampo(a, st);
      if (c && c.id !== a.huntPk) {
        if (Date.now() - st.campo.desde >= HUNT_CAMPO_ESPERA) {
          a.huntPk = c.id; st.lvl = c.level; st.pending = null; save();
          blog(`${a.name}: ${c.nome} está em campo há 10 min. Vou conferir a melhor hunt para ele.`, '', 'hunt');
          await huntCheckAccount(a.id); continue;
        }
      } else if (c) {
        // subiu de nível: confere a hunt em silêncio (só aparece no histórico se trocar). No modo leve não: abriria o jogo a cada nível
        const subiu = st.lvl && c.level !== st.lvl && !st.pending && !leveLigado(pokeViews[a.id]);
        st.lvl = c.level;
        if (subiu) { await huntCheckAccount(a.id); continue; }
      }
    }
    if (st.pending) {
      const p = st.pending;
      if (p.watch && !leveLigado(pokeViews[a.id]) && Date.now() < p.nextTry) {
        // acompanha a contagem: travado → espera; acabou de liberar → tenta já
        const c = await withLock(pokeViews[a.id], () => runIn(pokeViews[a.id], pageCombatState)).catch(() => null);
        if (c && c.locked) { p.sawLock = true; p.nextTry = Math.max(p.nextTry, Date.now() + 2e3); }
        else if (c && c.found && p.sawLock) p.nextTry = 0;
      }
      if (Date.now() >= p.nextTry) await huntTrySwitch(a.id);
      continue;
    }
    if (Date.now() >= st.next) { await huntCheckAccount(a.id); continue; }
    if (a.focus === 'outland' && Date.now() >= (st.outEm || 0)) await huntSubirOutland(a, st);
  }
}

window.huntCheckAccount = huntCheckAccount;
(async function huntInit() {
  while (!cfg || !cfg.settings.pokeAccounts) await sleep(200);
  let running = 0; // quando começou a rodada (0 = livre)
  setInterval(async () => {
    if (running && Date.now() - running < 6 * 60e3) return; // rodada presa há mais de 6 min: segue em frente
    const eu = running = Date.now();
    try { await huntTick(); } catch (e) { console.warn('[hunt]', e); } finally { if (running === eu) running = 0; }
  }, 2000); // relógio curto: as tentativas de troca saem no segundo certo (o resto tem horário próprio)
})();
