// Barra de cima: busca (Ctrl K), Novidades e Apoiar. Também a tela Ferramentas e a primeira abertura.

// a página de apoio; o endereço que abre no navegador está em SITES, no processo principal
const APOIO = 'livepix.gg/zeeqtae';

// ---------- novidades ----------
const NOVIDADES = [
  ['2.4.0', 'Dezembro de 2026', ['Quem troca de hunt agora é o próprio jogo, em Automações, Melhor hunt (VIP). As regras novas do PokeIdle não aceitam mais a troca feita por fora, então ela saiu do Z Deck', 'Cada conta mostra se a Melhor hunt está ligada, pausada ou manual, também no modo leve', 'Nível, bolas, bônus e a lista de lives aparecem mesmo sem a extensão /hunt, que agora é só para consulta']],
  ['2.3.0', 'Dezembro de 2026', ['Atualizar pelo próprio Z Deck: quando sair uma versão, clique em Atualizar, lá em cima, sem baixar o instalador de novo', 'Aviso no computador quando sai uma versão, para quem deixa o Z Deck sempre aberto', 'Escolha quando procurar versão nova em Configurações, O app: todo dia, toda semana ou só quando você clicar', 'Menu novo no ícone perto do relógio: situação das contas, atalhos, atualização e pausa dos avisos por 1 hora', 'O ícone perto do relógio ganha um ponto vermelho quando uma conta precisa de você']],
  ['2.2.0', 'Dezembro de 2026', ['O Z Deck segue as novas regras do PokeIdle sobre automação: a troca de hunt e os resgates da Twitch e da Kick continuam', 'Saíram as compras na loja, os ovos e a extensão de compras do Mercado, com tudo o que elas tinham guardado no PC', 'Simulador de PvP sem perguntar nada ao jogo: usa as suas partidas gravadas, e dá para colar a ficha do adversário e guardar o seu time', 'O menu da conta voltou a funcionar com o mouse: Tirar do hub, Fechar conta e Tornar principal', 'O Precificador só consulta o Mercado quando você clica', 'Guias no menu: abre os guias da comunidade no navegador', 'Botão Apoiar, para quem quiser ajudar o projeto', 'Conferir os bônus não abre mais janelas dentro do jogo']],
  ['2.1.1', 'Dezembro de 2026', ['O Precificador avalia qualquer Pokémon, não só os seus: use Colar ficha', 'Fichas coladas de Pokémon de Outland são lidas como a espécie certa']],
  ['2.1.0', 'Dezembro de 2026', ['Precificador novo: mostra sozinho por quanto anunciar cada Pokémon', 'O resgate automático usa o preço de cada canal e renova o XP mais cedo', 'Atividade mais limpa: esperar por pontos ocupa uma linha só, e dá para limpar a lista', 'Contas no modo leve não são mais levadas para a hunt errada', 'O medidor de memória abre a lista do que está gastando', 'Lista de lives mais simples', 'A janela abre onde você deixou']],
  ['2.0.1', 'Dezembro de 2026', ['A tela do baú da Kick agora fecha sozinha e não impede mais o resgate', 'Ao sair do modo leve, as contas não ficam mais presas no Ultra economia', 'Simulador de PvP mais certeiro: usa a posição real de quem você já enfrentou']],
  ['2.0.0', 'Dezembro de 2026', ['Visual novo', 'Simulador de PvP novo, que também sugere mudanças para o seu time', 'Lives oficiais do jogo, sem cadastrar canais', 'Avisos na sua DM do Discord: é só autorizar, sem token', 'Relatório com os dias anteriores', 'Lives gastam menos memória com o app aberto por muito tempo', 'Menos avisos repetidos quando uma live trava', 'Ferramentas dentro do app e um Comparar novo', 'Ctrl K para achar qualquer coisa']],
];
let versao = { atual: NOVIDADES[0][0], versao: null };
const maisNova = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const temNova = () => !!versao.versao && maisNova(versao.versao, versao.atual);
const pontoNovo = () => { $('novd').hidden = $('bnov').classList.contains('sai') || cfg.settings.novVisto === NOVIDADES[0][0]; };

// ---------- atualizar pelo app ----------
let atl = { etapa: 'parado', pode: false }, atlDepois = 0, atlSaindo = false; // atlDepois: até quando não lembrar
const adiada = () => Date.now() < atlDepois;
// quem deixa o app sempre aberto, ou escondido perto do relógio, fica sabendo por um aviso do Windows: um só por versão
function avisarVersao() {
  if (!temNova() || cfg.settings.versaoAvisada === versao.versao || avisosPausados()) return; // com os avisos pausados, fica para depois
  cfg.settings.versaoAvisada = versao.versao; save();
  avisar('versao', `Saiu o Z Deck ${curta(versao.versao)}`, 'Abra o Z Deck e clique em Atualizar, lá em cima. Leva um minuto.', { everyMin: 0 });
}
const curta = (v) => String(v || '').replace(/\.0$/, '');
const atlVersao = () => escHub(curta(atl.versao || versao.versao));
// o que o cartão diz em cada etapa; vazio = não há nada a atualizar
function atlCartao() {
  const v = atlVersao(), site = '<button class="bt" data-site="baixar">Baixar pelo site</button>', c = (t, p, b, meio = '') => `<b>${t}</b><p>${p}</p>${meio}<div class="fx wrap">${b}</div>`;
  if (atl.etapa === 'baixando') return c(`Baixando a versão ${v}`, '<span id="atlP"></span>', '<button class="bt" data-atl="cancelar">Cancelar</button>', '<div class="atlB" role="progressbar" aria-label="Download" aria-valuemin="0" aria-valuemax="100"><i></i></div>');
  if (atl.etapa === 'pronta' && atlSaindo) return c(`Instalando a versão ${v}`, 'O Z Deck vai fechar e abrir de novo sozinho.', '');
  if (atl.etapa === 'pronta' && adiada()) return c(`A ${v} entra quando você fechar o app`, 'Feche em Sair, no ícone perto do relógio, ou reinicie por aqui. Se ficar aberto, o botão volta amanhã.', '<button class="bt" data-atl="reiniciar">Reiniciar agora</button>');
  if (atl.etapa === 'pronta') return c(`Versão ${v} pronta`, 'O Z Deck fecha, instala e abre de novo. As lives e as contas param enquanto isso.', '<button class="bt a" data-atl="reiniciar">Reiniciar agora</button><button class="bt" data-atl="depois">Depois</button>');
  if (!temNova()) return '';
  if (atl.etapa === 'erro') return c(`Não deu para baixar a versão ${v}`, `${escHub(atl.motivo)} Você continua na ${escHub(curta(versao.atual))}.`, `<button class="bt a" data-atl="baixar">Tentar de novo</button>${site}`);
  return c(`Versão ${v} disponível`, `Você está na ${escHub(curta(versao.atual))}. As contas e as configurações continuam como estão.`, (atl.pode ? '<button class="bt a" data-atl="baixar">Atualizar</button>' : site.replace('"bt"', '"bt a"')) + '<button class="bt" data-site="novidades">Ver o que mudou</button>');
}
// ---------- quando procurar versão nova (Configurações, O app) ----------
const PROCURA = { dia: 864e5, semana: 7 * 864e5, nunca: Infinity }, PROCURA_ERRO = 3600e3; // se não der, tenta de novo em uma hora
const procuraTipo = () => Object.hasOwn(PROCURA, cfg.settings.procurar) ? cfg.settings.procurar : 'dia';
let procurando = null, procuraFalha = 0, procuraFalhou = false; // procuraFalhou: o último clique não deu certo
function procuraDevida(agora = Date.now()) {
  const p = PROCURA[procuraTipo()], em = Number(cfg.settings.versaoEm) || 0;
  if (p === Infinity || (procuraFalha <= agora && agora - procuraFalha < PROCURA_ERRO)) return false;
  return em > agora || agora - em >= p; // em no futuro: o relógio do PC foi corrigido
}
function procurar(clique = false) {
  if (clique) procuraFalhou = false;
  procurando ||= (async () => {
    const r = await window.api.versaoNova().catch(() => null);
    if (r?.versao) { versao = r; procuraFalha = 0; procuraFalhou = false; cfg.settings.versaoEm = Date.now(); cfg.settings.versaoVista = r.versao; save(); return true; }
    procuraFalha = Date.now(); return false;
  })();
  const esta = procurando; pintarProcura();
  return esta.then((ok) => {
    if (procurando === esta) procurando = null;
    if (clique && !ok) procuraFalhou = true;
    if (clique && ok && temNova()) { cfg.settings.versaoAvisada = versao.versao; save(); } // a resposta já está na tela
    pintarAtualizar(); avisarVersao(); return ok;
  });
}
const procuraQuando = (t) => { const d = new Date(t), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), dia = (x) => new Date(x).toDateString(); return `${dia(t) === dia(Date.now()) ? 'hoje' : dia(t) === dia(Date.now() - 864e5) ? 'ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${h}`; };
function pintarProcura() {
  if (!$('prSeg')) return;
  const tipo = procuraTipo(), v = curta(atl.versao || versao.versao), em = Number(cfg.settings.versaoEm) || 0;
  $('prSeg').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.p === tipo); b.setAttribute('aria-pressed', b.dataset.p === tipo); });
  $('prTxt').textContent = tipo === 'nunca' ? 'O Z Deck só procura quando você clicar em Procurar agora.' : 'Quando sair uma, o botão Atualizar aparece no alto. Nada é baixado sem você clicar.';
  const [txt, bt, faz, destaque] = atl.etapa === 'baixando' ? [`Baixando a versão ${v}.`, 'Cancelar', 'cancelar']
    : atl.etapa === 'pronta' ? [`A versão ${v} está pronta para instalar.`, 'Reiniciar agora', 'reiniciar', true]
    : procurando ? ['Procurando…', 'Procurar agora', 'procurar']
    : procuraFalhou ? ['Não deu para procurar. Confira a internet e tente de novo.', 'Procurar agora', 'procurar']
    : temNova() && atl.etapa === 'erro' ? [`Não deu para baixar a versão ${v}. ${atl.motivo}`, 'Tentar de novo', 'baixar', true]
    : temNova() ? [`Saiu a versão ${v}. Você está na ${curta(versao.atual)}.`, atl.pode ? 'Atualizar' : 'Baixar pelo site', atl.pode ? 'baixar' : 'site', true]
    : em ? [`Você está na mais nova. Última procura: ${procuraQuando(em)}.`, 'Procurar agora', 'procurar'] : ['Ainda não procurou.', 'Procurar agora', 'procurar'];
  if ($('prRes').textContent !== txt) $('prRes').textContent = txt;
  const b = $('prBt'), html = (faz === 'procurar' ? ic('refresh') : '') + bt; b.dataset.faz = faz; b.classList.toggle('a', !!destaque); b.setAttribute('aria-disabled', !!procurando || atlSaindo);
  if (b.dataset.h !== html) { b.dataset.h = html; b.innerHTML = html; }
}
function ligarProcura() {
  $('prSeg').onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; cfg.settings.procurar = b.dataset.p; save(); pintarProcura(); if (procuraDevida()) procurar(); };
  $('prBt').onclick = () => { const f = $('prBt').dataset.faz; if (procurando || atlSaindo) return; if (f === 'procurar') procurar(true); else if (f === 'site') window.api.abrirSite('baixar'); else atlClique(f); };
}
function pintarAtualizar() {
  pintarProcura();
  const b = $('bnov'), nome = atl.etapa === 'baixando' ? `Baixando ${atl.pct || 0}%` : atl.etapa === 'pronta' ? (adiada() ? '' : 'Reiniciar') : temNova() ? 'Atualizar' : '';
  b.classList.toggle('sai', !!nome); b.classList.toggle('desce', atl.etapa === 'baixando');
  const icone = nome ? 'baixar' : 'sparkles'; if (b.dataset.ic !== icone) { b.dataset.ic = icone; b.querySelector('svg')?.remove(); b.insertAdjacentHTML('afterbegin', ic(icone)); }
  b.querySelector('span').textContent = nome || 'Novidades'; b.title = nome ? `${nome}: versão ${curta(atl.versao || versao.versao)}` : ''; b.setAttribute('aria-label', b.title || 'Novidades');
  pontoNovo();
  const q = $('novAt'); if (!q) return;
  const html = atlCartao(); // no progresso o cartão é o mesmo: só a barra anda, e o foco fica onde está
  if (q.dataset.h !== html) { const foco = q.contains(document.activeElement); q.dataset.h = html; q.innerHTML = html; q.hidden = !html; $('novOk').hidden = !!html || !versao.versao; if (foco) (q.querySelector('button') || b).focus(); }
  if (atl.etapa === 'baixando') { $('atlP').textContent = `${atl.total ? `${atl.feito} de ${atl.total} MB. ` : ''}Pode continuar usando o Z Deck.`; const p = q.querySelector('.atlB'); p.setAttribute('aria-valuenow', atl.pct || 0); p.firstChild.style.width = `${atl.pct || 0}%`; }
}
// ---------- menu perto do relógio ----------
function bandejaDados() {
  const accs = cfg.settings.pokeAccounts, abertas = accs.filter(a => !a.fechada), n = (x, um, varios) => `${x} ${x === 1 ? um : varios}`;
  const mal = abertas.filter(a => tileInfo[a.id] && problema(tileInfo[a.id])).length, bem = abertas.filter(contaBoa).length, lives = PLATFORMS.flatMap(p => slots[p]).filter(s => s.channel).length, l = lives ? `, ${n(lives, 'live', 'lives')}` : '';
  const estado = mal ? n(mal, 'conta precisa de você', 'contas precisam de você') : !abertas.length ? `Contas fechadas${l}` : bem ? n(bem, 'conta jogando', 'contas jogando') + l : `Conectando as contas${l}`;
  const v = curta(atl.versao || versao.versao), atualizar = atl.etapa === 'baixando' ? { nome: `Baixando a ${v}: ${atl.pct || 0}%`, parado: true } : atl.etapa === 'pronta' ? { nome: `Reiniciar e instalar a ${v}` } : temNova() ? { nome: `Atualizar para a ${v}` } : null;
  const p = avisosPausados();
  return { estado, alerta: !!mal, atualizar, pausa: p ? new Date(p).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '' };
}
// ponto vermelho no ícone: só depois de 1 minuto seguido de problema, para não piscar em queda rápida.
// Conta voltas, e não horas: o PC acordar ou mudar de hora não acende o ponto à toa. Conta ainda sem leitura (recarregando) fica como estava.
const ALERTA_VOLTAS = 12, malHa = {};
let alertaDito = null;
function alertaIcone() {
  const accs = cfg.settings.pokeAccounts.filter(a => !a.fechada), ids = new Set(accs.map(a => a.id));
  for (const id of Object.keys(malHa)) if (!ids.has(id)) delete malHa[id];
  for (const a of accs) { const i = tileInfo[a.id]; if (!i) continue; if (problema(i)) malHa[a.id] = { n: (malHa[a.id]?.n || 0) + 1, i }; else delete malHa[a.id]; }
  const l = accs.filter(a => malHa[a.id]?.n >= ALERTA_VOLTAS).map(a => { const { i } = malHa[a.id]; return `${a.name.slice(0, 24)} ${i.login ? 'deslogada' : i.outra ? 'aberta em outro lugar' : i.desafio ? 'pede verificação' : 'com a farm parada'}`; });
  if (l.length < 2) return l.length ? `Z Deck: ${l[0]}` : '';
  // o Windows corta em 127 letras: entram as contas que couberem inteiras
  return l.reduce((t, x) => (t + '\n' + x).length <= 120 ? t + '\n' + x : t, `Z Deck: ${l.length} contas precisam de você`);
}
function vigiarIcone() { const t = alertaIcone(); if (t !== alertaDito) { alertaDito = t; window.api.iconeAlerta(t); } }
function bandejaFaz(o) {
  if (['contas', 'lives', 'relatorio'].includes(o)) mostrarTela(o);
  if (o !== 'atualizar') return true;
  if (atl.etapa === 'pronta') atlClique('reiniciar');
  else if (!atl.pode) window.api.abrirSite('baixar');
  else { abrirNovidades(true); atlClique('baixar'); } // a pessoa vê o andamento
  return true;
}
async function atlClique(o) {
  if (o === 'baixar') atl = await window.api.atualizarBaixar();
  if (o === 'cancelar') await window.api.atualizarCancelar();
  if (o === 'depois') { atlDepois = Date.now() + 24 * 3600e3; pintarAtualizar(); abrirNovidades(false); $('bnov').focus(); return; }
  if (o === 'reiniciar') { atlSaindo = true; pintarAtualizar(); if (!await window.api.atualizarReiniciar()) atlSaindo = false; }
  pintarAtualizar();
}
function abrirNovidades(on = $('nov').hidden) {
  $('nov').hidden = !on; $('bnov').setAttribute('aria-expanded', on);
  if (!on) return;
  $('nov').innerHTML = `<div class="fx"><h2 class="gr">Novidades</h2><span class="tag ok" id="novOk" hidden>Você está na mais nova</span></div><div id="novAt" hidden></div>` +
    NOVIDADES.map(([v, q, l], i) => `<details ${i ? '' : 'open'}><summary><b>Versão ${v.replace(/\.0$/, '')}</b><span class="mu sm">${q}</span></summary><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></details>`).join('') + '<button class="bt mt" data-site="novidades">Ver todas no GitHub</button>';
  $('novOk').hidden = !versao.versao || !!atlCartao();
  cfg.settings.novVisto = NOVIDADES[0][0]; delete cfg.settings.novAviso; save(); pintarAtualizar();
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
    () => `<h1>Quer adicionar a extensão /hunt?</h1><p class="mu" style="margin:8px 0 12px">O Z Deck baixa da loja oficial do Chrome e coloca nas suas contas. É só para consulta: nada depende dela. Dá para fazer isso depois.</p><div id="bvExt">${extPasso()}</div>`,
    () => `<h1>O que ele pode fazer sozinho?</h1><p class="mu" style="margin:8px 0 12px">Tudo começa desligado. Você muda quando quiser.</p>${op('bvLives', 'Farmar pontos nas lives oficiais', 'Toca as lives em qualidade baixa, sem som.', s.farmar?.twitch || s.farmar?.kick)}${op('bvBonus', 'Resgatar bônus das lives', 'Gasta seus pontos de canal para renovar o XP.', PLATFORMS.some(autoDe))}`,
  ];
  const guarda = () => {
    if (et === 0) { const n = $('bvNome').value.trim(); if (n) { a.name = n; buildPokeHub(); } }
    if (et === 3) {
      const lv = $('bvLives').checked; s.farmar = { twitch: lv, kick: lv }; ajustarVagas();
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

// ---------- a troca de hunt passou para o jogo: aparece uma vez, para quem usava a do Z Deck ----------
const HUNT_ERA = { xp: ['Escolha XP', 'Estava em Mais XP no Z Deck'], ouro: ['Escolha Coins', 'Estava em Mais ouro'], shiny: ['Escolha a hunt no Mapa', 'Estava em Shiny, que o jogo não faz sozinho'], outland: ['Escolha a hunt no Mapa', 'Estava em Outland, que o jogo não faz sozinho'], topcatch: ['Escolha a hunt no Mapa', 'Estava em Top Catch, que o jogo não faz sozinho'] };
function avisoHunt() {
  const s = cfg.settings, l = (Array.isArray(s.huntAviso) ? s.huntAviso : []).map(x => [s.pokeAccounts.find(a => a.id === x.id), HUNT_ERA[x.modo] || ['Escolha a hunt no Mapa', `Estava farmando ${x.alvo || 'um Pokémon'}, que o jogo não faz sozinho`]]).filter(([a]) => a);
  if (!l.length || s.novo) return;
  abrirJanela(`<h1>Agora quem troca de hunt é o jogo</h1><p class="mu" style="margin:8px 0 14px">As regras novas do PokeIdle só aceitam a automação do próprio jogo, então o Z Deck parou de trocar. Em cada conta, abra Automações, Melhor hunt. Ela faz parte do VIP.</p><div class="hav">${l.map(([a, [faz, era]]) => `<div class="li"><b class="linha" title="${escHub(a.name)}">${escHub(a.name)}</b><span class="gr">${faz}<span class="mu sm" style="display:block">${escHub(era)}</span></span></div>`).join('')}</div><button class="bt a mt" id="havOk">Entendi</button>`, { nome: 'Agora quem troca de hunt é o jogo', fixa: true });
  $('havOk').onclick = () => { delete s.huntAviso; save(); fecharJanela(); };
  $('havOk').focus();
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
  $('nov').onclick = (e) => { e.stopPropagation(); const b = e.target.closest('[data-site],[data-atl]'); if (b?.dataset.atl) atlClique(b.dataset.atl); else if (b) window.api.abrirSite(b.dataset.site); };
  window.api.aoAtualizar((e) => { atl = e; pintarAtualizar(); }); window.api.atualizarEstado().then((e) => { atl = e; pintarAtualizar(); }).catch(() => {});
  document.addEventListener('click', () => { if (!$('nov').hidden) abrirNovidades(false); });
  $('bapo').onclick = abrirApoio; $('guias').onclick = abrirGuias;
  $('ferrAbas').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) abrirFerramenta(b.dataset.f); };
  ligarProcura(); pontoNovo();
  // o que já se sabia continua valendo ao reabrir; daí em diante, olha a cada 10 min se está na hora de procurar
  window.api.metrics().then((m) => { if (!versao.versao) versao = { atual: m.versao, versao: cfg.settings.versaoVista || null }; pintarAtualizar(); }).catch(() => {});
  const hora = () => { if (procuraDevida()) procurar(); else avisarVersao(); };
  setTimeout(hora, 10e3); setInterval(hora, 10 * 60e3); setInterval(vigiarIcone, 5e3);
  if (cfg.settings.novo) boasVindas(); else avisoHunt();
})();
