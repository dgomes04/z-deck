const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
async function pintar() {
  const d = await window.rel.dados();
  if (!d) return;
  document.body.innerHTML = `<div class="cx r"><span>CPU <b>${esc(d.cpu)}</b> · RAM <b>${esc(d.ram)}</b></span><span class="m">Twitch <b>+${esc(d.tw)}</b> · Kick <b>+${esc(d.kk)}</b></span></div>` +
    d.contas.map(c => `<div class="cx"><div class="r"><span><i class="d ${c.dot}"></i><b>${esc(c.nome)}</b></span><span class="m">${esc(c.dir)}</span></div><div class="m">${esc(c.linha)}</div>${c.chips.length ? `<div class="t">${c.chips.map(([n, q]) => `<span><b>${esc(q)}</b> ${esc(n)}</span>`).join('')}</div>` : ''}</div>`).join('');
}
pintar(); setInterval(pintar, 5000);
