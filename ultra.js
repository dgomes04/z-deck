// Otimizar: liga o Modo ULTRA Economia do próprio jogo em todas as contas (a caça continua no servidor;
// a tela do jogo vira só uma caixa com os números). Quando uma automação precisa da tela (Mapa, Market,
// bônus de live), sai do Ultra só naquela conta por alguns segundos e volta.

// ---------- dentro do jogo ----------
async function pageUltra(ligar) {
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const naTela = () => document.documentElement.classList.contains('modo-ultra');
  const salvo = () => { try { return localStorage.getItem('cfg-ultra') === '1'; } catch { return false; } };
  if (ligar ? (salvo() && naTela()) : (!salvo() && !naTela())) return { ok: true, ja: true };
  if (document.getElementById('desafio-humano')) return { espera: true }; // verificação humana na tela: não clica em nada
  // guardado, mas ainda fora da tela (carregando, deslogado): o botão de sair só existe quando a caixa aparece
  if (!ligar && !naTela()) return { espera: true };
  // desligar com a caixa na tela: o próprio botão "Voltar ao jogo"
  if (!ligar && naTela() && document.getElementById('ultra-sair')) {
    document.getElementById('ultra-sair').click();
    for (let i = 0; i < 20 && naTela(); i++) await espera(150);
    return { ok: !naTela() && !salvo() };
  }
  // pelo interruptor das Configurações → Desempenho (o mesmo que você clicaria)
  const vis = (e) => e && e.offsetParent;
  const cfgBtn = document.getElementById('btn-config');
  if (!cfgBtn) return { erro: 'botão de configurações não encontrado' };
  cfgBtn.click();
  let tog = null;
  for (let i = 0; i < 20 && !vis(tog = document.getElementById('cfg-ultra')); i++) {
    const aba = [...document.querySelectorAll('button, [role=tab], [data-aba]')].find(b => vis(b) && /desempenho/i.test(b.innerText || ''));
    if (aba) aba.click();
    await espera(200);
  }
  if (!vis(tog)) return { erro: 'interruptor do Ultra não apareceu' };
  if (salvo() !== ligar) tog.click();
  await espera(400);
  // fecha as Configurações se ficaram abertas (ao ligar o jogo já fecha sozinho)
  for (const m of [...document.querySelectorAll('.modal:not(.hidden)')].filter(m => getComputedStyle(m).display !== 'none')) m.querySelector('.modal-topo button')?.click();
  return { ok: salvo() === ligar, naTela: naTela() };
}

// ---------- no app ----------
const ultraLigadoApp = () => !!cfg.settings.ultra;

async function aplicarUltra(id, ligar) {
  const wv = pokeViews[id];
  if (!wv || leveLigado(wv)) return; // no modo leve não há tela pra economizar
  try { return await runIn(wv, pageUltra, ligar, 20e3); } catch { return { erro: 'o jogo não respondeu' }; }
}

// sai do Ultra só nesta conta enquanto a automação usa a tela, e volta depois. Vale o que está ligado no jogo: dá pra ligar
// o Ultra por lá, sem passar pelo Z Deck
const pageEmUltra = () => document.documentElement.classList.contains('modo-ultra');
async function comTelaDoJogo(wv, fn) {
  if (leveLigado(wv)) return comJogoAberto(wv, () => comTelaAberta(wv, fn));
  return comTelaAberta(wv, fn);
}
async function comTelaAberta(wv, fn) {
  const estava = await runIn(wv, pageEmUltra, null, 8e3).catch(() => false);
  if (!estava) return fn();
  try { await runIn(wv, pageUltra, false, 20e3); await sleep(800); } catch { /* segue mesmo assim */ }
  try { return await fn(); }
  finally { if (!contaDe(wv)?.ultraTirar) await runIn(wv, pageUltra, true, 20e3).catch(() => {}); } // você pode ter desligado o Ultra enquanto isso
}

// O jogo guarda o Ultra em cada conta, mesmo fechado. Então desligar vale por conta (a.ultraTirar) até ser confirmado na
// página: conta em modo leve, fechada, deslogada ou carregando sai do Ultra assim que der, mesmo depois de reabrir o app.
// É uma vez por escolha: se depois você ligar o Ultra por dentro do jogo, ele fica.
async function definirUltra(ligar) {
  cfg.settings.ultra = ligar;
  for (const a of cfg.settings.pokeAccounts) { if (ligar) delete a.ultraTirar; else a.ultraTirar = true; }
  ultraAvisado.clear(); save(); applyPokeLayout(); pintarOtimizar();
  blog(ligar ? 'Modo ULTRA Economia ligado.' : 'Modo ULTRA Economia desligado. Cada conta sai dele assim que o jogo dela estiver aberto.', 'ok', 'sistema');
  await (ligar ? manterUltra() : tirarUltra());
}
const alternarOtimizar = () => definirUltra(!!document.getElementById('ultraBtn').checked);

const ultraAvisado = new Set(), ultraNaFila = new Set();
function ultraFalhou(a, r) { // avisa uma vez por conta, e só se ela respondeu que não deu
  if (!r || r.ok || r.ja || r.espera || ultraAvisado.has(a.id)) return;
  ultraAvisado.add(a.id);
  blog(`${a.name}: não deu para ${ultraLigadoApp() ? 'ligar' : 'desligar'} o ULTRA (${r.erro || 'o jogo não respondeu'}). Tento de novo em instantes.`, 'err', 'sistema');
}
// uma fila por conta: a tentativa seguinte só entra depois que a anterior terminou
async function tentarUltra(a, ligar, vale) {
  const wv = pokeViews[a.id];
  if (!wv || leveLigado(wv) || ultraNaFila.has(a.id) || !vale()) return;
  ultraNaFila.add(a.id);
  try {
    const r = await withLock(wv, () => vale() && pokeViews[a.id] === wv && naPaginaDoJogo(wv) ? aplicarUltra(a.id, ligar) : { espera: true });
    if (!vale()) return;
    if (r?.ok) { if (!ligar) { delete a.ultraTirar; save(); } if (tileInfo[a.id]) tileInfo[a.id].ultra = ligar; pintarOtimizar(); }
    ultraFalhou(a, r);
  } catch { /* tenta de novo na próxima volta */ } finally { ultraNaFila.delete(a.id); }
}
const naPaginaDoJogo = (wv) => { try { return !wv.isLoading() && wv.getURL().startsWith(URL_JOGO); } catch { return false; } };
const tirarUltra = () => Promise.all((cfg?.settings?.pokeAccounts || []).filter(a => a.ultraTirar).map(a => tentarUltra(a, false, () => !!a.ultraTirar && !ultraLigadoApp())));

// o selo mostra o que está na tela de cada conta, não a chave do app
function pintarOtimizar() {
  const b = document.getElementById('ultraBtn');
  if (b) b.checked = ultraLigadoApp();
  for (const [id, t] of Object.entries(pokeTiles)) t.classList.toggle('ultra', !!tileInfo[id]?.ultra && !t.classList.contains('leve'));
}

// conta que carregou/recarregou com o app otimizado: entra no Ultra sozinha
async function manterUltra() {
  if (!ultraLigadoApp() || leveIndo) return; // indo para o modo leve: as páginas vão fechar
  for (const a of cfg.settings.pokeAccounts) {
    const i = tileInfo[a.id];
    if (!i || i.login || i.outra || i.ultra || i.leve) continue;
    await tentarUltra(a, true, ultraLigadoApp);
  }
}

(function iniciarUltra() {
  if (typeof cfg === 'undefined' || !cfg?.settings || !document.getElementById('ultraBtn')) return setTimeout(iniciarUltra, 500);
  document.getElementById('ultraBtn').onchange = alternarOtimizar;
  // quadros criados ou refeitos também ganham o selo ULTRA
  const aplicarLayout = window.applyPokeLayout;
  if (aplicarLayout) window.applyPokeLayout = function (...a) { const r = aplicarLayout.apply(this, a); pintarOtimizar(); return r; };
  pintarOtimizar();
  setInterval(manterUltra, 60e3);
  setInterval(() => { pintarOtimizar(); tirarUltra(); }, 5e3);
})();
