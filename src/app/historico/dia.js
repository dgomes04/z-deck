// Tela Relatório: o dia de hoje e os anteriores, com setas. O detalhe por conta existe a partir da versão 2.0.
let diaVoltar = 0; // quantos dias para trás na lista
const DIAS_RARO = Object.keys(ITEM_INFO);
// hoje vem do que está sendo contado agora; os outros, do histórico
function listaDias() { return [{ day: stats().day, hoje: true }, ...(cfg.hist || []).filter(h => h.day !== stats().day).sort((a, b) => b.day.localeCompare(a.day))]; }
function diaDetalhe(n) {
  const d = listaDias()[n]; if (!d) return null;
  if (!d.hoje) return d;
  const pts = { twitch: {}, kick: {} }; for (const x of Object.values(stats().points || {})) if (x.gained > 0 && pts[x.plat]) pts[x.plat][x.name] = x.gained;
  return { day: d.day, hoje: true, shinies: (stats().shinyNovos || []).length, pts, det: detalheDe(stats()) };
}
function totaisDoDia(d) {
  const accs = Object.values(d.det?.acc || {}), soma = (k) => accs.reduce((t, a) => t + (a[k] || 0), 0);
  return { shinies: d.shinies || 0, drops: d.det ? accs.reduce((t, a) => t + DIAS_RARO.reduce((s, k) => s + (a.got?.[k] || 0), 0), 0) : null, xp: d.det ? soma('xpG') : null, ouro: d.det ? soma('ouroG') : null,
    pontos: Object.values(d.pts || {}).reduce((t, p) => t + Object.values(p).reduce((a, b) => a + b, 0), 0), bonus: (d.det?.boosts || []).length };
}
const diaNome = (d, n) => { const x = new Date(d.day + 'T12:00'), ontem = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE'); return d.hoje ? `Hoje, até ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : d.day === ontem ? 'Ontem' : x.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };
function pintarDia() {
  if (!cfg?.settings || document.body.dataset.tela !== 'relatorio') return;
  const total = listaDias().length; diaVoltar = Math.max(0, Math.min(diaVoltar, total - 1));
  const d = diaDetalhe(diaVoltar), t = totaisDoDia(d), hora = (x) => new Date(x).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('relDia').textContent = diaNome(d); $('relProx').disabled = diaVoltar === 0; $('relAnt').disabled = diaVoltar >= total - 1;
  pintar($('relNum'), [['Shinies', fmt(t.shinies)], ['Drops raros', t.drops == null ? '–' : fmt(t.drops)], ['XP ganho', curto(t.xp)], ['Ouro ganho', curto(t.ouro)], ['Pontos', fmt(t.pontos)]].map(([n, v]) => `<div><b class="big num">${v}</b><span class="mu sm">${n}</span></div>`).join(''));
  const mais = (a, b) => a != null && b != null && a > b ? ` <span class="ok">+${fmt(a - b)}</span>` : '', taxa = (g, ms) => ms > 10 * 60e3 ? curto(g / (ms / 3600e3)) : '–';
  const linhas = Object.values(d.det?.acc || {});
  pintar($('relContas'), !d.det ? '<h2>Por conta</h2><p class="mu mt">Esse dia é de antes da versão 2.0, que passou a guardar os detalhes. Só os totais ficaram.</p>' : `<h2>Por conta</h2><div class="sc"><table class="tb"><thead><tr><th>Conta</th><th>Treinador</th><th>Pokémon em campo</th><th>XP por hora</th><th>Ouro por hora</th><th>Hunt</th></tr></thead><tbody>${linhas.map(a => `<tr><td><b>${escHub(a.name)}</b></td><td>${a.tlvl != null ? fmt(a.tlvl) : '–'}${mais(a.tlvl, a.tlvl0)}</td><td>${escHub(a.pk || '–')} ${a.plvl != null ? fmt(a.plvl) : ''}${mais(a.plvl, a.plvl0)}</td><td>${taxa(a.xpG, a.msG)}</td><td>${taxa(a.ouroG, a.msG)}</td><td class="mu">${escHub(a.hunt || '–')}</td></tr>`).join('') || '<tr><td colspan="6" class="mu">Nenhuma conta lida ainda.</td></tr>'}</tbody></table></div><p class="mu sm" style="margin-top:8px">XP e ouro por hora são a média do tempo caçando com o app aberto.</p>`);
  const l = d.det || {}, cartao = (n, itens) => `<div class="cx"><h2>${n} <span class="mu num">${itens.length || ''}</span></h2><div class="lst">${itens.map(([h, x]) => `<div class="li"><span class="mu num">${hora(h)}</span> ${escHub(x)}</div>`).join('') || '<p class="mu sm" style="padding:9px 0">Nada nesse dia.</p>'}</div></div>`, ord = (v) => (v || []).slice().sort((a, b) => b.t - a.t);
  pintar($('relListas'), d.det ? cartao('Shinies', ord(l.shinyNovos).map(x => [x.t, `${x.nome}${x.pot ? `, P${x.pot}` : ''}${x.nivel != null ? `, nível ${fmt(x.nivel)}` : ''}, ${x.conta}`])) + cartao('Bônus resgatados', ord(l.boosts).map(b => [b.t, `${b.label} em ${b.ch}, ${fmt(b.cost)} pontos`])) + (l.hunts?.length ? cartao('Trocas de hunt', ord(l.hunts).map(h => [h.t, `${h.acc}: ${h.from ? h.from + ' para ' : ''}${h.to}${h.gain || ''}`])) : '') : '');
}
// aviso "Resumo do dia", na hora escolhida. Às 8:00 conta o dia anterior
function resumoDoDia(agora = new Date()) {
  const s = cfg?.settings, h = Number(s?.resumoHora ?? 23), dia = agora.toLocaleDateString('sv-SE');
  if (!s?.pokeAccounts || agora.getHours() < h || s.resumoEm === dia) return;
  s.resumoEm = dia; save();
  const d = h < 12 ? (cfg.hist || []).find(x => x.day === new Date(agora - 864e5).toLocaleDateString('sv-SE')) : diaDetalhe(0); if (!d) return;
  const t = totaisDoDia(d); if (!t.pontos && !t.xp && !t.shinies) return; // dia vazio não vira aviso
  avisar('resumo', h < 12 ? 'Resumo de ontem' : 'Resumo do dia', `${t.shinies} shiny${t.shinies === 1 ? '' : 's'}, ${t.drops ?? 0} drops raros, ${curto(t.xp)} de XP, ${curto(t.ouro)} de ouro e ${fmt(t.pontos)} pontos nas lives.`.replace('shinys', 'shinies'), { everyMin: 0 });
}
(async function diaInit() {
  while (typeof cfg === 'undefined' || !cfg?.settings?.pokeAccounts) await new Promise(r => setTimeout(r, 200));
  $('relAnt').onclick = () => { diaVoltar++; pintarDia(); }; $('relProx').onclick = () => { diaVoltar--; pintarDia(); };
  $('relBtn').onclick = () => window.api.relatorio();
  setInterval(() => { if (!document.hidden) pintarDia(); resumoDoDia(); }, 30e3);
})();
