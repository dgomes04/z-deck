// Extensões na tela: a página em Configurações e o passo na primeira abertura
const EXTS = {
  hunt: { sigla: '/hunt', cor: 'lh', nome: '/hunt for PokeIdle', faz: 'Mostra as melhores hunts por XP e ouro.', para: 'A troca automática de hunt precisa dela.' },
  rotom: { sigla: 'RS', cor: 'lr', nome: 'Rotom Sniper', faz: 'Vigia o mercado e avisa quando aparece um bom Pokémon.', para: 'Só para quem usa o Snipe.' },
};
let extInfo = null;                    // { hunt: { versao, icone, sem }, rotom: ... } (null = não adicionada)
const extFaz = {}, extErro = {};       // em andamento e o último erro de cada uma
const extLigada = (k, a) => k === 'hunt' ? !extInfo?.hunt?.sem.includes(a.id) : !!a.snipe;
const extLogo = (k) => extInfo?.[k]?.icone ? `<img class="exl" src="${extInfo[k].icone}" alt="">` : `<span class="exl ${EXTS[k].cor}">${EXTS[k].sigla}</span>`;
const extBotao = (k) => extInfo?.[k] ? `<span class="exok">${ic('check')}Pronta</span>` : `<button class="bt ${k === 'hunt' ? 'a' : ''}" data-ext="add" data-k="${k}" ${extFaz[k] || !extInfo ? 'disabled' : ''}>${extFaz[k] ? 'Adicionando…' : 'Adicionar'}</button>`;
const extErroHtml = (k) => extErro[k] ? `<p class="bad sm" role="alert">Não deu: ${escHub(extErro[k])}. Tente de novo.</p>` : '';

const extPasso = () => Object.entries(EXTS).map(([k, e]) => `<div class="li" data-e="${k}">${extLogo(k)}<span class="gr"><b>${e.nome}</b><span class="mu sm" style="display:block">${e.faz} ${e.para}</span>${extErroHtml(k)}</span>${extBotao(k)}</div>`).join('');
const extPagina = () => Object.entries(EXTS).map(([k, e]) => {
  const x = extInfo?.[k];
  return `<section class="cx exc" data-e="${k}"><div class="fx">${extLogo(k)}<div class="gr"><h2>${e.nome}</h2><span class="mu sm num">${x ? `Versão ${escHub(x.versao)}${x.nossa ? ', atualiza sozinha' : ', a do seu navegador'}` : extInfo ? 'Ainda não adicionada' : 'Conferindo…'}</span></div></div><p>${e.faz}</p><p class="exg sm">${e.para}</p>
    ${x ? `<div><p class="mu sm">Ligada em</p><div class="exk">${cfg.settings.pokeAccounts.map(a => `<button data-ext="conta" data-k="${k}" data-id="${a.id}" aria-pressed="${extLigada(k, a)}" ${extFaz[k + a.id] ? 'disabled' : ''}>${escHub(a.name)}</button>`).join('')}</div></div>` : ''}${extErroHtml(k)}
    <div class="exp">${x ? `<button class="bt" data-ext="tirar" data-k="${k}">Remover</button>` : extBotao(k)}<button class="lk" data-ext="loja" data-k="${k}">Ver na loja</button></div></section>`;
}).join('');
function pintarExtensoes() { if ($('extLista')) pintar($('extLista'), extPagina()); if ($('bvExt')) pintar($('bvExt'), extPasso()); }
async function lerExtensoes() { extInfo = await window.api.extLista().catch(() => extInfo); pintarExtensoes(); }

// a extensão entra e sai junto com a página: recarrega o jogo, uma conta por vez e sem cortar uma automação no meio.
// No modo leve não há página aberta; ela vale quando o jogo abrir.
function extRecarregar(contas) {
  for (const a of contas) { const wv = pokeViews[a.id]; if (wv && !leveDe(a)) withLock(wv, async () => { if (pokeViews[a.id] === wv) { reloadPoke(a.id); await sleep(8e3); } }).catch(() => {}); }
}
async function extSnipe(a, on) {
  if (on) { const r = await window.api.snipeLigar('persist:' + a.id); if (r.error) return r.error; } else await window.api.snipeDisable('persist:' + a.id);
  a.snipe = on; save(); return null;
}
async function depoisDaExtensao() { // o que o resto do app usa delas
  huntExtInfo = await window.api.huntExtInfo().catch(() => null); rotomIcone = await window.api.rotomIcone().catch(() => null);
  document.querySelectorAll('.ptile [data-a=snipe]').forEach(b => { b.innerHTML = rotomIcone ? `<img src="${rotomIcone}" alt="">` : ic('target'); });
  buildPokeHub(); await lerExtensoes();
}
async function extAdicionar(k) {
  if (extFaz[k]) return;
  extFaz[k] = true; extErro[k] = null; pintarExtensoes();
  const r = await window.api.extAdicionar(k).catch(() => ({ error: 'erro no app' }));
  extFaz[k] = false;
  if (r.error) { extErro[k] = r.error; blog(`${EXTS[k].nome} não foi adicionada: ${r.error}.`, 'err', 'sistema'); return pintarExtensoes(); }
  const contas = cfg.settings.pokeAccounts, principal = contas.find(a => a.id === cfg.settings.pokeMain) || contas[0];
  if (k === 'rotom' && !contas.some(a => a.snipe)) await extSnipe(principal, true); // o Rotom começa só na conta principal
  await depoisDaExtensao();
  blog(`${EXTS[k].nome} ${extInfo?.[k]?.versao || ''} adicionada.`, 'ok', 'sistema');
  extRecarregar(contas.filter(a => extLigada(k, a)));
}
async function extTirar(k) {
  if (!await perguntar(`Remover ${EXTS[k].nome}?`, k === 'hunt' ? 'A troca automática de hunt para de funcionar. A extensão do seu navegador não é mexida.' : 'O Snipe para em todas as contas. A extensão do seu navegador não é mexida.', 'Remover')) return;
  const usavam = cfg.settings.pokeAccounts.filter(a => extLigada(k, a));
  if (k === 'rotom') for (const a of usavam) await extSnipe(a, false);
  await window.api.extRemover(k); await depoisDaExtensao();
  blog(`${EXTS[k].nome} removida.`, '', 'sistema'); extRecarregar(usavam);
}
async function extConta(k, id) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id), on = a && !extLigada(k, a);
  if (!a || extFaz[k + id]) return;
  extFaz[k + id] = true; extErro[k] = null; pintarExtensoes();
  if (k === 'hunt') await window.api.extHuntConta(id, on); else extErro[k] = await extSnipe(a, on);
  extFaz[k + id] = false; buildPokeHub(); await lerExtensoes();
  if (!extErro[k]) extRecarregar([a]);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-ext]'); if (!b) return;
  const { ext, k, id } = b.dataset;
  if (ext === 'add') extAdicionar(k); else if (ext === 'tirar') extTirar(k); else if (ext === 'conta') extConta(k, id); else if (ext === 'loja') window.api.abrirSite(k);
});
