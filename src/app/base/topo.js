// Barra de cima: busca (Ctrl K), Novidades e Apoiar. Também a tela Ferramentas e a primeira abertura.

// a página de apoio; o endereço que abre no navegador está em SITES, no processo principal
const APOIO = 'livepix.gg/zeeqtae';

// ---------- novidades ----------
const NOVIDADES = [
  ['2.2.0', 'Dezembro de 2026', ['O Z Deck segue as novas regras do PokeIdle sobre automação: a troca de hunt e os resgates da Twitch e da Kick continuam', 'Saíram as compras na loja, os ovos e a extensão de compras do Mercado, com tudo o que elas tinham guardado no PC', 'Simulador de PvP sem perguntar nada ao jogo: usa as suas partidas gravadas, e dá para colar a ficha do adversário e guardar o seu time', 'O menu da conta voltou a funcionar com o mouse: Tirar do hub, Fechar conta e Tornar principal', 'O Precificador só consulta o Mercado quando você clica', 'Guias no menu: abre os guias da comunidade no navegador', 'Botão Apoiar, para quem quiser ajudar o projeto', 'Conferir os bônus não abre mais janelas dentro do jogo']],
  ['2.1.1', 'Dezembro de 2026', ['O Precificador avalia qualquer Pokémon, não só os seus: use Colar ficha', 'Fichas coladas de Pokémon de Outland são lidas como a espécie certa']],
  ['2.1.0', 'Dezembro de 2026', ['Precificador novo: mostra sozinho por quanto anunciar cada Pokémon', 'O resgate automático usa o preço de cada canal e renova o XP mais cedo', 'Atividade mais limpa: esperar por pontos ocupa uma linha só, e dá para limpar a lista', 'Contas no modo leve não são mais levadas para a hunt errada', 'O medidor de memória abre a lista do que está gastando', 'Lista de lives mais simples', 'A janela abre onde você deixou']],
  ['2.0.1', 'Dezembro de 2026', ['A tela do baú da Kick agora fecha sozinha e não impede mais o resgate', 'Ao sair do modo leve, as contas não ficam mais presas no Ultra economia', 'Simulador de PvP mais certeiro: usa a posição real de quem você já enfrentou']],
  ['2.0.0', 'Dezembro de 2026', ['Visual novo', 'Simulador de PvP novo, que também sugere mudanças para o seu time', 'Lives oficiais do jogo, sem cadastrar canais', 'Avisos na sua DM do Discord: é só autorizar, sem token', 'Relatório com os dias anteriores', 'Lives gastam menos memória com o app aberto por muito tempo', 'Menos avisos repetidos quando uma live trava', 'Ferramentas dentro do app e um Comparar novo', 'Ctrl K para achar qualquer coisa']],
];
let versao = { atual: NOVIDADES[0][0], versao: null };
const maisNova = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const temNova = () => !!versao.versao && maisNova(versao.versao, versao.atual);
const pontoNovo = () => { $('novd').hidden = cfg.settings.novVisto === NOVIDADES[0][0] && !(temNova() && cfg.settings.novAviso !== versao.versao); };
function abrirNovidades(on = $('nov').hidden) {
  $('nov').hidden = !on; $('bnov').setAttribute('aria-expanded', on);
  if (!on) return;
  $('nov').innerHTML = `<div class="fx"><h2 class="gr">Novidades</h2>${temNova() ? '' : versao.versao ? '<span class="tag ok">Você está na mais nova</span>' : ''}</div>${temNova() ? `<div class="nota mt"><span class="gr">Saiu a versão ${escHub(versao.versao)}. Você está na ${escHub(versao.atual)}.</span><button class="bt a" data-site="baixar">Baixar</button></div>` : ''}` +
    NOVIDADES.map(([v, q, l], i) => `<details ${i ? '' : 'open'}><summary><b>Versão ${v.replace(/\.0$/, '')}</b><span class="mu sm">${q}</span></summary><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></details>`).join('') + '<button class="bt mt" data-site="novidades">Ver todas no GitHub</button>';
  cfg.settings.novVisto = NOVIDADES[0][0]; cfg.settings.novAviso = versao.versao; save(); pontoNovo();
}

const abrirGuias = () => window.api.abrirSite('guias'); // site da comunidade, no navegador
// ---------- apoiar ----------
async function abrirApoio() {
  const qr = await window.api.qrCode('https://' + APOIO); // sem o QR, o botão continua servindo
  const j = abrirJanela(`<div class="apo">${qr ? `<div class="qr"><img src="${qr}" alt="QR Code de ${APOIO}"></div>` : ''}<div><h1>Apoie o Z Deck</h1><p class="mu" style="margin:8px 0 14px">Aponte a câmera do celular e escolha o valor. O Z Deck é gratuito e continua completo para todo mundo.</p><button class="bt a g" id="apc" style="width:100%">Abrir no navegador</button><p class="mu sm" style="margin-top:12px">Vai para ${APOIO}. O pagamento é feito lá, por Pix.</p><button class="bt mt" id="apf">Fechar</button></div></div>`, { nome: 'Apoie o Z Deck' });
  $('apc').onclick = () => window.api.abrirSite('apoio');
  $('apf').onclick = fecharJanela; j.querySelector('#apc').focus();
}

// ---------- créditos ----------
function verLicencas() {
  abrirJanela(`<h1>Créditos e licenças</h1><p class="mu mt">As espécies, os golpes e os desenhos dos Pokémon vêm dos arquivos públicos do PokeIdle e são dos donos deles. A fonte é a Inter, sob a licença OFL, que está abaixo.</p><p class="mu mt">O Z Deck também é software livre, sob a licença MIT. É um projeto da comunidade, sem ligação com o PokeIdle, a Nintendo, a Twitch ou a Kick. Automatizar pode ir contra as regras desses sites e do jogo: use por sua conta e risco.</p><pre class="lic" id="licTxt">Carregando…</pre><div class="fx mt"><span class="gr"></span><button class="bt" id="licF">Fechar</button></div>`, { nome: 'Créditos e licenças' });
  $('licF').onclick = fecharJanela;
  fetch('../fontes/LICENSE-Inter.txt').then(r => r.text()).then(t => { $('licTxt').textContent = t; }).catch(() => { $('licTxt').textContent = 'O texto da licença está no arquivo LICENSE-Inter.txt, na pasta das fontes.'; });
}

// ---------- ferramentas: uma página só, criada na primeira visita ----------
const FERRAMENTAS = { simulador: ['swords', 'Simulador de PvP', 'pvp'], poder: ['gauge', 'Calculadora de poder', 'poder'], precificador: ['coin', 'Precificador', 'precos'], comparar: ['cards', 'Comparar', 'comparar'] };
const FERR_DORME = 10 * 60e3; // fora da tela esse tempo todo, a página fecha e devolve a memória
let ferrWv = null, ferrTimer = null, ferrPaths = null;
async function ferrVista(on) {
  clearTimeout(ferrTimer);
  if (!on) { if (ferrWv) ferrTimer = setTimeout(() => { ferrWv?.remove(); ferrWv = null; }, FERR_DORME); return; }
  const qual = FERRAMENTAS[cfg.settings.ferramenta] ? cfg.settings.ferramenta : 'simulador', url = `ferramentas://app/${FERRAMENTAS[qual][2]}/`;
  document.querySelectorAll('#ferrAbas button').forEach(b => { b.classList.toggle('on', b.dataset.f === qual); b.setAttribute('aria-pressed', b.dataset.f === qual); });
  ferrPaths ||= await window.api.paths();
  if (!ferrWv) {
    ferrWv = document.createElement('webview');
    ferrWv.setAttribute('partition', 'persist:ferramentas'); ferrWv.setAttribute('preload', ferrPaths.ferrPreload); ferrWv.setAttribute('allowpopups', '');
    ferrWv.src = url; ferrWv.dataset.url = url; $('fvista').append(ferrWv);
  } else if (ferrWv.dataset.url !== url) { ferrWv.dataset.url = url; try { ferrWv.loadURL(url).catch(() => {}); } catch { ferrWv.src = url; } }
}
async function abrirFerramenta(qual, anuncio) {
  const mesma = ferrWv && ferrWv.dataset.url === `ferramentas://app/${FERRAMENTAS[qual][2]}/`;
  if (anuncio && !mesma) await window.api.guardarAnuncio(anuncio);
  cfg.settings.ferramenta = qual; save();
  if (document.body.dataset.tela === 'ferramentas') ferrVista(true); else mostrarTela('ferramentas');
  if (anuncio && mesma) try { ferrWv.send('ferramentas:anuncio', anuncio); } catch { /* ainda abrindo */ }
}

// ---------- busca e comandos ----------
function comandos() {
  const s = cfg.settings, nomes = { inicio: ['home', 'Início'], contas: ['cols', 'Contas'], lives: ['play', 'Lives'], relatorio: ['chart', 'Relatório'], atividade: ['bell', 'Atividade'], ajustes: ['settings', 'Configurações'] };
  return [...Object.entries(nomes).map(([t, [i, n]]) => [i, `Ir para ${n}`, 'tela', () => mostrarTela(t)]),
    ...Object.entries(FERRAMENTAS).map(([k, [i, n]]) => [i, n, 'ferramenta', () => abrirFerramenta(k)]),
    ...s.pokeAccounts.map(a => ['user', a.fechada ? `Abrir a conta ${a.name}` : a.name, 'conta', () => abrirConta(a.id)]),
    ...s.pokeAccounts.filter(a => !a.fechada).map(a => ['refresh', `Recarregar ${a.name}`, 'ação', () => recarregarConta(a.id)]),
    ['refresh', 'Conferir as lives agora', 'ação', () => checkAll()], ['gift', 'Resgatar pontos num canal', 'ação', () => $('openRedeem').click()], ['eye', 'Ver as lives', 'ação', () => mostrarTela('videos')],
    ['external', 'Abrir a janelinha do relatório', 'ação', () => window.api.relatorio()], ['sparkles', 'Ver novidades', 'ação', () => setTimeout(() => abrirNovidades(true))], ['book', 'Guias e wiki da comunidade', 'site', abrirGuias], ['heart', 'Apoiar o projeto', 'ação', abrirApoio],
    ...Object.entries(SECOES).map(([k, [n]]) => ['settings', `Configurações: ${n}`, 'configuração', () => mostrarTela('ajustes', k)]), ...ajOpcoes().map(o => ['settings', o.nome, SECOES[o.sec][0], () => irOpcao(o)])];
}
let cmdLista = [], cmdSel = 0, cmdFoco = null;
function pintarComandos() {
  const ps = semAcento($('pq').value).split(/\s+/).filter(Boolean);
  cmdLista = comandos().filter(c => ps.every(p => semAcento(c[1] + ' ' + c[2]).includes(p))).slice(0, ps.length ? 12 : 9); cmdSel = Math.max(0, Math.min(cmdSel, cmdLista.length - 1));
  $('pl').innerHTML = cmdLista.map(([i, n, t], k) => `<button data-cmd="${k}" class="${k === cmdSel ? 's' : ''}">${ic(i)}<span class="gr">${escHub(n)}</span><span class="mu sm">${escHub(t)}</span></button>`).join('') || '<p class="mu" style="padding:12px">Nada com esse nome.</p>';
  $('pl').querySelector('.s')?.scrollIntoView({ block: 'nearest' });
}
function abrirBusca(on) {
  if (on && $('vjan').classList.contains('on')) return; // uma janela por vez
  if (on) cmdFoco = document.activeElement;
  $('vp').classList.toggle('on', on); travarFundo();
  if (on) { $('pq').value = ''; cmdSel = 0; pintarComandos(); $('pq').focus(); } else cmdFoco?.focus?.();
}
function rodarComando(k) { const c = cmdLista[k]; if (!c) return; abrirBusca(false); c[3](); }

// ---------- primeira abertura ----------
function boasVindas() {
  const s = cfg.settings, a = s.pokeAccounts[0]; let et = 0;
  const op = (id, t, d, v) => `<div class="op"><div><b>${t}</b><p class="mu sm">${d}</p></div><label class="sw"><input type="checkbox" id="${id}" aria-label="${t}" ${v ? 'checked' : ''}><i></i></label></div>`;
  const li = (p) => `<div class="li">${marca(p)}<span class="gr"><b>${platName(p)}</b><span class="mu sm" style="display:block">${p === 'twitch' ? 'Rende pontos e baús.' : 'Rende pontos.'}</span></span><button class="bt" data-login="${p}">Entrar</button></div>`;
  const PASSOS = [
    () => `<h1>Bem-vindo ao Z Deck</h1><p class="mu" style="margin:8px 0 20px">Suas contas, lives e ferramentas do PokeIdle num lugar só. Comece dando um nome à sua primeira conta.</p><input id="bvNome" type="text" maxlength="24" style="width:100%" value="${escHub(a.name)}" aria-label="Nome da conta"><p class="sm mu" style="margin-top:12px">O login é feito na página do próprio jogo, na tela Contas. O Z Deck não vê nem guarda a sua senha.</p>`,
    () => `<h1>Entre na Twitch e na Kick</h1><p class="mu" style="margin:8px 0 12px">O Z Deck usa sempre as lives oficiais do PokeIdle, então não há canal para cadastrar. Dá para fazer isso depois.</p>${li('twitch')}${li('kick')}<p class="sm mu" style="margin-top:12px">Automatizar pode ir contra as regras desses sites e do jogo. Use por sua conta e risco.</p>`,
    () => `<h1>Quer adicionar a extensão /hunt?</h1><p class="mu" style="margin:8px 0 12px">O Z Deck baixa da loja oficial do Chrome e coloca nas suas contas. Só faz falta para trocar de hunt sozinho. Dá para fazer isso depois.</p><div id="bvExt">${extPasso()}</div>`,
    () => `<h1>O que ele pode fazer sozinho?</h1><p class="mu" style="margin:8px 0 12px">Tudo começa desligado. Você muda quando quiser.</p>${op('bvLives', 'Farmar pontos nas lives oficiais', 'Toca as lives em qualidade baixa, sem som.', s.farmar?.twitch || s.farmar?.kick)}${op('bvHunt', 'Trocar de hunt', 'Vai para a hunt com mais XP para o nível da conta.', a.focus && a.focus !== 'off')}${op('bvBonus', 'Resgatar bônus das lives', 'Gasta seus pontos de canal para renovar o XP.', PLATFORMS.some(autoDe))}`,
  ];
  const guarda = () => {
    if (et === 0) { const n = $('bvNome').value.trim(); if (n) { a.name = n; buildPokeHub(); } }
    if (et === 3) {
      const lv = $('bvLives').checked; s.farmar = { twitch: lv, kick: lv }; ajustarVagas();
      if ($('bvHunt').checked !== !!(a.focus && a.focus !== 'off')) window.mudarHunt(a.id, $('bvHunt').checked ? 'xp' : 'off');
      const b = $('bvBonus').checked; if (PLATFORMS.some(autoDe) !== b) { s.boost.auto = b; s.boost.plat = { twitch: b, kick: b }; if (b) boostCycle(); }
    }
    save();
  };
  const pinta = () => {
    const j = abrirJanela(`<div class="pas">${PASSOS.map((_, i) => `<i class="${i < et ? 'f' : ''}"></i>`).join('')}</div><div class="et">${PASSOS[et]()}</div><div class="fx" style="margin-top:26px">${et ? '<button class="bt" id="bvV">Voltar</button>' : ''}<span class="gr"></span><button class="bt a" id="bvA">${et < 3 ? 'Continuar' : 'Abrir o Z Deck'}</button></div>`, { nome: 'Primeira abertura', fixa: true });
    requestAnimationFrame(() => requestAnimationFrame(() => j.querySelectorAll('.pas i')[et]?.classList.add('f')));
    j.querySelectorAll('[data-login]').forEach(b => { b.onclick = () => window.api.login(b.dataset.login, partition()); });
    if (et === 2) lerExtensoes();
    if ($('bvV')) $('bvV').onclick = () => { guarda(); et--; pinta(); };
    $('bvA').onclick = () => { guarda(); if (et < 3) { et++; return pinta(); } delete s.novo; save(); fecharJanela(); mostrarTela('inicio'); };
    (j.querySelector('input[type=text]') || $('bvA')).focus(); $('bvNome')?.select();
  };
  pinta();
}

(async function topoInit() {
  while (typeof cfg === 'undefined' || !cfg?.settings?.pokeAccounts || !cfg.settings.boost || typeof mostrarTela === 'undefined') await new Promise(r => setTimeout(r, 200));
  $('busca').onclick = () => abrirBusca(true);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); return abrirBusca(!$('vp').classList.contains('on')); }
    if (e.key === 'Escape' && !$('nov').hidden) { abrirNovidades(false); $('bnov').focus(); }
    if (!$('vp').classList.contains('on')) return;
    if (e.key === 'Escape') { e.preventDefault(); abrirBusca(false); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cmdSel = (cmdSel + (e.key === 'ArrowDown' ? 1 : -1) + cmdLista.length) % Math.max(1, cmdLista.length); pintarComandos(); }
    if (e.key === 'Enter') { e.preventDefault(); rodarComando(cmdSel); }
  });
  $('pq').oninput = () => { cmdSel = 0; pintarComandos(); };
  $('pl').onclick = (e) => { const b = e.target.closest('[data-cmd]'); if (b) rodarComando(+b.dataset.cmd); };
  $('vp').onmousedown = (e) => { if (e.target.id === 'vp') abrirBusca(false); };
  $('bnov').onclick = (e) => { e.stopPropagation(); abrirNovidades(); };
  $('nov').onclick = (e) => { e.stopPropagation(); const b = e.target.closest('[data-site]'); if (b) window.api.abrirSite(b.dataset.site); };
  document.addEventListener('click', () => { if (!$('nov').hidden) abrirNovidades(false); });
  $('bapo').onclick = abrirApoio; $('guias').onclick = abrirGuias;
  $('ferrAbas').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) abrirFerramenta(b.dataset.f); };
  const ver = async () => { versao = await window.api.versaoNova().catch(() => versao); pontoNovo(); };
  pontoNovo(); setTimeout(ver, 10e3); setInterval(ver, 6 * 3600e3);
  if (cfg.settings.novo) boasVindas();
})();
