// Resgate dentro da linha do canal: mostra as recompensas sem abrir a live.
// Usa a live que já está aberta no canal; se não houver, carrega a página dele escondida e fecha junto.

// ---------- funções que rodam dentro das páginas ----------

// Twitch: as recompensas que a própria página já carregou
function pageTwitchRewards() {
  const raiz = document.getElementById('root');
  const k = raiz && Object.keys(raiz).find(x => /^__reactContainer/.test(x));
  if (!k) return null;
  const caches = new Set();
  const pilha = [raiz[k]];
  for (let n = 0; pilha.length && n < 60000; n++) {
    const f = pilha.pop();
    if (!f) continue;
    const p = f.memoizedProps, c = p && (p.client || p.value?.client);
    if (c?.cache?.extract) caches.add(c.cache);
    if (f.sibling) pilha.push(f.sibling);
    if (f.child) pilha.push(f.child);
  }
  const todos = [...caches].flatMap(c => Object.values(c.extract()));
  if (!todos.some(x => x?.__typename === 'Channel' && x.communityPointsSettings)) return null; // ainda carregando
  return todos.filter(x => x?.__typename === 'CommunityPointsCustomReward').map(x => ({
    title: x.title, cost: x.cost, ligada: x.isEnabled, pausada: x.isPaused, esgotada: x.isInStock === false,
    espera: x.cooldownExpiresAt ? Date.parse(x.cooldownExpiresAt) : 0, texto: x.isUserInputRequired, inscrito: x.isSubOnly, bits: x.pricingType === 'BITS',
  }));
}

// Kick: a mesma lista que o site consulta
async function pageKickRewards(nome) {
  const r = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(nome)}/rewards`, { headers: { accept: 'application/json' } });
  if (!r.ok) return null;
  const j = await r.json();
  return Array.isArray(j.data) ? j.data.map(x => ({ title: x.title, cost: x.cost, ligada: x.is_enabled, pausada: x.is_paused, texto: x.is_user_input_required })) : null;
}

// ---------- lógica ----------

let rg = null; // { c, wv, saldo, lista, sel, fase, msg }
const rgEsc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rgTitulo = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const rgCurto = (t) => rgTitulo(t).replace(/^Bônus (de )?(?=\+)/i, '');
const rgDoJogo = (t) => /pok[eé]\s?idle|capture boost|shiny boost|secret lure/i.test(t);

// por que não dá pra resgatar agora ('' = dá)
function rgMotivo(r, saldo) {
  if (!r.ligada || r.pausada) return 'indisponível agora';
  if (r.esgotada) return 'limite desta live atingido';
  if (r.espera > Date.now()) return `em espera por ${Math.ceil((r.espera - Date.now()) / 60e3)} min`;
  if (r.inscrito) return 'só para inscritos';
  if (r.texto) return 'pede um texto: resgate no site';
  if (saldo != null && saldo < r.cost) return `faltam ${fmt(r.cost - saldo)} pontos`;
  return '';
}

function openRedeem(channel) {
  if (rg?.fase === 'resgatando') return;
  closeRedeem();
  const c = channel && (cfg.channels.find(x => key(x) === key(channel)) || channel);
  rg = { c, fase: c ? 'lendo' : 'escolher', sel: null };
  if (c && rgNaLista(c)) cfg.settings.livesPlat = c.platform;
  if (document.body.dataset.tela !== 'lives') mostrarTela('lives');
  pintarResgate();
  const linha = c && rgNaLista(c) ? document.querySelector(`#farmLista [data-canal="${key(c)}"]`) : $('resgate');
  const dobra = linha?.closest('details'); if (dobra) dobra.open = true;
  linha?.scrollIntoView({ block: 'nearest', behavior: calmo() ? 'auto' : 'smooth' });
  if (c) lerResgates(rg); else { $('rgPlat').value = farmPlat(); $('rgCanal').focus(); }
}

function closeRedeem() {
  if (!rg || rg.fase === 'resgatando') return; // no meio do clique: espera terminar
  rg = null;
  document.getElementById('resgateHidden')?.remove(); // não deixa a página gastando memória
  pintarResgate();
}

async function paginaDoResgate(me) {
  const s = slotDe(me.c);
  if (s?.wv) return s.wv;
  if (me.wv?.isConnected) return me.wv;
  const wv = makeScanner('resgateHidden');
  me.wv = wv;
  await new Promise(r => { wv.addEventListener('dom-ready', r, { once: true }); wv.src = 'about:blank'; });
  wv.loadURL(urlOf(me.c)).catch(() => { /* redireciona mas carrega */ });
  return wv;
}

async function lerResgates(me) {
  try {
    const p = me.c.platform, wv = await paginaDoResgate(me);
    let lista = null, saldo = null;
    for (const fim = Date.now() + 90e3; Date.now() < fim && rg === me;) { // PC ou internet lentos demoram a montar a página
      if (!me.demora && Date.now() > fim - 78e3) { me.demora = true; pintarResgate(); }
      if (!lista) lista = await (p === 'twitch' ? runJa(wv, pageTwitchRewards, null, 8e3) : runJa(wv, pageKickRewards, me.c.name.toLowerCase(), 8e3)).catch(() => null);
      if (saldo == null) saldo = await runJa(wv, pageReadPoints, p, 8e3).catch(() => null);
      if (lista && saldo != null) break;
      await sleep(1000);
    }
    if (rg !== me) return;
    if (!lista) throw new Error(saldo != null ? 'O saldo apareceu, mas a lista de recompensas não.' : 'A página do canal não carregou em 90 segundos. Confira a internet ou feche algumas lives.');
    if (saldo != null) { setPoints(me.c, saldo); save(); }
    me.saldo = saldo; if (lista.length) guardarPrecos(me.c, lista);
    me.lista = lista.filter(r => r.title && !r.bits && (r.ligada || rgDoJogo(r.title)))
      .map(r => ({ ...r, title: rgTitulo(r.title) }))
      .sort((a, b) => !!rgMotivo(a) - !!rgMotivo(b) || a.cost - b.cost); // repetidas no canal: a que funciona vem primeiro
    me.fase = 'lista';
  } catch (e) {
    if (rg !== me) return;
    me.fase = 'erro'; me.msg = e.message;
  }
  pintarResgate();
}

async function resgatarEscolhido() {
  const me = rg, r = me?.lista?.[me.sel];
  if (!r || me.saldo == null || me.fase !== 'lista' || rgMotivo(r, me.saldo)) return;
  me.fase = 'resgatando'; pintarResgate();
  const p = me.c.platform, nome = rgCurto(r.title);
  let res, travou = false;
  try {
    for (let i = 0; boostBusy && i < 60; i++) await sleep(1000); // a conferência automática usa a mesma página
    if (boostBusy) throw new Error('O resgate automático está em andamento. Tente daqui a pouco.');
    boostBusy = travou = true;
    const wv = await paginaDoResgate(me);
    const a = await prepararResgate(wv, p, { title: r.title, cost: r.cost, opcoes: [{ h: 1, c: r.cost, t: r.title }] }, 75e3);
    if (a.error) throw new Error(`Não deu para resgatar: ${a.error}.`);
    const folga = r.cost >= 1000 && a.custo % 100 === 0 ? 99 : 0; // o site arredonda ("1,2 mil")
    if (a.custo != null && Math.abs(a.custo - r.cost) > folga) { // o canal mudou o preço depois da lista
      await runJa(wv, pageCommit, false, 15e3).catch(() => {});
      throw new Error(`O preço mudou para ${fmt(a.custo)} pontos. Atualize a lista e escolha de novo.`);
    }
    res = await runJa(wv, pageCommit, true, 20e3).catch(() => null);
    const tipo = rgDoJogo(r.title) && typeOf(r.title);
    if (tipo && (!res || res.clicked)) attempts[p + ':' + tipo] = { at: Date.now(), channelKey: null }; // o automático espera o jogo atualizar
    if (!res) throw new Error('A página não respondeu depois do clique. Confira o saldo antes de tentar de novo.');
    if (!res.clicked) throw new Error(`Não consegui confirmar${res.motivo ? ': ' + res.motivo : ''}. ${/o site respondeu/.test(res.motivo) ? 'Confira o saldo antes de tentar de novo.' : 'Nenhum ponto foi gasto.'}`);
    let novo = null;
    for (let i = 0; i < 6; i++) { // confirma pelo saldo
      novo = await runJa(wv, pageReadPoints, p, 8e3).catch(() => null);
      if (novo != null && novo < me.saldo) break;
      await sleep(1000);
    }
    me.saiu = novo != null && novo < me.saldo;
    me.saldo = novo ?? me.saldo;
    setPoints(me.c, me.saldo);
    me.feito = { i: me.sel, nome, custo: r.cost }; me.sel = null; me.fase = me.saiu ? 'lista' : 'duvida';
    if (me.saiu) {
      if (tipo) { esqueceDitos(p, tipo); bonusResgatado(p, tipo, { canal: me.c.name, horas: +(/\((\d+)h\)/.exec(r.title)?.[1] || 1), custo: r.cost, conferido: true }); }
      else blog(`Resgatei ${nome} em ${me.c.name} (${platName(p)}) por ${fmt(r.cost)} pontos.`, 'ok', 'boost');
      statsBoost(nome, me.c.name, p, r.cost, true);
    } else blog(`Cliquei em resgatar ${nome} em ${me.c.name} (${platName(p)}), mas o saldo ainda não mudou.`, '', 'boost');
    save(); renderList();
  } catch (e) {
    me.fase = 'erro'; me.msg = e.message;
    blog(`${me.c.name} (${platName(p)}): ${e.message}`, 'err', 'boost');
  } finally { if (travou) boostBusy = false; }
  if (document.body.dataset.tela !== 'lives') document.getElementById('resgateHidden')?.remove(); // saiu da tela no meio
  pintarResgate();
}

// ---------- tela: abre dentro da linha do canal (ou embaixo do botão, se o canal não está na lista) ----------

const rgNaLista = (c) => !!c && cfg.channels.some(x => key(x) === key(c));
function gavetaResgate(c) { return rg && rg.c && key(rg.c) === key(c) ? `<div class="gav"><div>${mesaResgate(rg)}</div></div>` : ''; }

function pintarResgate() {
  const fora = !!rg && !rgNaLista(rg.c);
  $('resgate').hidden = !fora;
  pintar($('resgate'), fora ? mesaResgate(rg) : '');
  renderFarm();
}

function mesaResgate(me) {
  const c = me.c, p = c?.platform;
  const aviso = (tit, txt, bt) => `<div class="rgA" role="status"><div><b>${rgEsc(tit)}</b>${txt ? `<p class="mu">${rgEsc(txt)}</p>` : ''}</div>${bt || ''}</div>`;
  const fechar = `<button class="ib" data-rg="fechar" aria-label="Fechar o resgate" ${me.fase === 'resgatando' ? 'disabled' : ''}>${ic('x')}</button>`;
  if (me.fase === 'escolher') return `<div class="mesa"><div class="rgC"><b>Resgatar em outro canal</b>${fechar}</div><form id="rgForm"><input id="rgCanal" list="rgCanais" placeholder="link ou nome do canal" autocomplete="off"><datalist id="rgCanais">${cfg.channels.map(c => `<option value="${c.platform === 'twitch' ? 'twitch.tv/' : 'kick.com/'}${rgEsc(c.name)}">`).join('')}</datalist><select id="rgPlat"><option value="twitch">Twitch</option><option value="kick">Kick</option></select><button type="submit" class="accent">Ver</button></form></div>`;
  if (me.fase === 'lista' && me.saldo != null) me.saldo = pointsOf(c)?.balance ?? me.saldo; // a live aberta continua rendendo
  const r = me.lista?.[me.sel], custo = r?.cost || 0, topo = `<div class="rgC num">${me.saldo != null ? `<b class="big">${fmt(me.saldo)}</b><span class="mu">pontos em ${rgEsc(c.name)}</span>${custo ? `<span class="rgS">Sobram <b>${fmt(me.saldo - custo)}</b></span>` : ''}` : `<b>${rgEsc(c.name)}</b><span class="mu">${platName(p)}</span>`}${fechar}</div>`;
  if (me.fase === 'lendo') return `<div class="mesa">${topo}<div class="tubo le"><i></i></div>${aviso('Lendo as recompensas', me.demora ? 'A página está demorando. Espero até 1 min e meio.' : 'Leva alguns segundos.')}</div>`;
  if (me.fase === 'erro') return `<div class="mesa">${topo}${aviso('Não deu certo', me.msg, '<button class="bt" data-rg="de-novo">Tentar de novo</button>')}</div>`;
  if (!me.lista.length) return `<div class="mesa">${topo}${aviso('Nenhuma recompensa', 'Este canal não tem recompensas de pontos.')}</div>`;

  const parado = me.fase !== 'lista' || me.saldo == null, base = Math.max(me.saldo || 0, 1), resto = me.saldo ? (me.saldo - custo) / base * 100 : 0;
  // bônus do jogo: tipo na linha, horas na coluna. O que não cabe na tabela fica em "Outras recompensas"
  const mapa = {}, outras = [], horas = new Set();
  me.lista.forEach((x, i) => {
    const t = rgDoJogo(x.title) && typeOf(x.title), h = +(/(\d+)\s*h/i.exec(x.title)?.[1] || 1);
    if (!t || mapa[t]?.[h] != null) return outras.push(i);
    (mapa[t] ||= {})[h] = i; horas.add(h);
  });
  const hs = [...horas].sort((a, b) => a - b), bs = boostState[p], nomes = { xp: 'XP', capture: 'Captura', lure: 'Shiny' };
  const vale = (t) => { const b = Array.isArray(bs) && bs.find(x => typeOf(x.name) === t); return b?.time && parseTime(b.time) > 0 ? b.time : ''; };
  const bt = (i, cls) => {
    const x = me.lista[i], m = rgMotivo(x, me.saldo), falta = me.saldo != null && me.saldo < x.cost && /^faltam/.test(m), ok = me.feito?.i === i, sel = me.sel === i;
    return `<button class="${cls} ${sel ? 'sel' : ''} ${ok ? 'feito' : ''}" data-rg="sel" data-i="${i}" ${m || parado ? 'disabled' : ''} aria-pressed="${sel}" aria-label="${rgEsc(rgCurto(x.title))}, ${fmt(x.cost)} pontos${m ? ', ' + m : ''}">${cls === 'fic'
      ? `${falta ? `<i class="enche" style="height:${me.saldo / x.cost * 100}%"></i>` : ''}<b>${ok ? 'Resgatado' : fmt(x.cost)}</b><small>${ok ? `${fmt(x.cost)} pontos` : falta ? `faltam ${fmt(x.cost - me.saldo)}` : m || 'pontos'}</small>`
      : `<span>${rgEsc(rgCurto(x.title))}${m ? `<small>${rgEsc(m)}</small>` : ok ? '<small class="ok">resgatado</small>' : ''}</span><b>${fmt(x.cost)}</b>`}</button>`;
  };
  const tabela = !hs.length ? '' : `<div class="rgG num" style="--n:${hs.length}"><span></span>${hs.map(h => `<span class="mu sm cb">${h} hora${h > 1 ? 's' : ''}</span>`).join('')}${Object.keys(BOOSTS).filter(t => mapa[t]).map(t => {
    const v = vale(t);
    return `<div class="rgT ${t}"><b>${nomes[t]}</b><span class="sm ${v ? 'ok' : 'mu'}">${v ? 'Valendo, ' + v : Array.isArray(bs) ? 'Inativo' : ''}</span></div>${hs.map(h => mapa[t][h] == null ? '<span class="fic vz" aria-hidden="true"></span>' : bt(mapa[t][h], 'fic').replace('class="fic', `class="${t} fic`)).join('')}`;
  }).join('')}</div>`;
  const tipo = r && rgDoJogo(r.title) && typeOf(r.title), h = r && +(/(\d+)\s*h/i.exec(r.title)?.[1] || 1), ja = tipo && vale(tipo), min = ja ? Math.floor(parseTime(ja) / 60) + h * 60 : 0;
  const pe = me.fase === 'resgatando' ? '<span class="mu">Resgatando. Não feche o app.</span>'
    : me.fase === 'duvida' ? `<span class="warn">Pedi ${rgEsc(me.feito.nome)}, mas o saldo ainda não mudou.</span> <span class="mu">Confira antes de tentar de novo.</span>`
    : me.saldo == null ? `<span class="warn">Não li seu saldo. Entre na ${platName(p)} pelo app.</span>`
    : tipo ? `<b>${nomes[tipo]} por ${h} h.</b> <span class="mu">${ja ? `Soma ao que já vale e vai a ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}.` : Array.isArray(bs) ? `Fica valendo por ${h} h.` : ''}</span>`
    : r ? `<b>${rgEsc(rgCurto(r.title))}</b>`
    : me.feito ? `<span class="ok">Pronto: ${rgEsc(me.feito.nome)}.</span> <span class="mu">Saíram ${fmt(me.feito.custo)} pontos.</span>`
    : `<span class="mu">${me.lista.every(x => rgMotivo(x, me.saldo)) ? 'Nada disponível agora.' : hs.length ? 'Escolha o bônus e por quanto tempo.' : 'Escolha uma recompensa.'}</span>`;
  return `<div class="mesa">${topo}${me.saldo != null ? `<div class="tubo"><i style="width:${resto}%"></i><i class="sai" style="width:${me.saldo ? custo / base * 100 : 0}%"></i></div>` : ''}${tabela}
    <div class="rgP"><p aria-live="polite">${pe}</p>${me.fase === 'duvida' ? '<button class="bt" data-rg="de-novo">Conferir de novo</button>' : `<button class="bt a num" data-rg="resgatar" ${!r || parado ? 'disabled' : ''}>${me.fase === 'resgatando' ? 'Resgatando' : r ? `Gastar ${fmt(custo)} pontos` : 'Gastar pontos'}</button>`}</div>
    ${outras.length ? `<details class="rgO" ${hs.length ? '' : 'open'}><summary>Outras recompensas do canal (${outras.length})</summary>${outras.map(i => bt(i, 'rgR')).join('')}</details>` : ''}</div>`;
}

(() => {
  $('lives').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rg]'); if (!b || !rg) return;
    const a = b.dataset.rg, c = rg.c;
    if (a === 'fechar') { closeRedeem(); (document.querySelector(`#farmLista [data-canal="${c ? key(c) : ''}"] [data-a=resgatar]`) || $('openRedeem')).focus(); }
    if (a === 'resgatar') resgatarEscolhido();
    if (a === 'de-novo') { closeRedeem(); openRedeem(c); }
    if (a === 'sel' && rg.fase === 'lista') { const i = +b.dataset.i; rg.sel = rg.sel === i ? null : i; rg.feito = null; pintarResgate(); }
  });
  $('resgate').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('rgCanal').value.trim();
    const c = parseChannel(v) || (/^[A-Za-z0-9_-]+$/.test(v) ? { platform: $('rgPlat').value, name: v } : null);
    if (c) openRedeem(c); else $('rgCanal').setCustomValidity('Cole um link da Twitch ou da Kick, ou só o nome.'), $('rgCanal').reportValidity(), $('rgCanal').oninput = () => $('rgCanal').setCustomValidity('');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && rg && !e.defaultPrevented) closeRedeem(); });
})();
