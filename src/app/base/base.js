// Peças usadas por todas as telas: desenhar sem piscar, avisinhos no canto, números que contam e gráficos simples.
const escHub = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const calmo = () => document.body.classList.contains('calmo') || matchMedia('(prefers-reduced-motion: reduce)').matches;

// troca o conteúdo aproveitando os elementos que já estão na tela (não reinicia animação, foco nem rolagem)
function pintar(el, html) {
  if (!el || el._html === html) return;
  el._html = html;
  const t = document.createElement('template'); t.innerHTML = html;
  casar(el, t.content);
}
function casar(velho, novo) {
  const a = [...velho.childNodes], b = [...novo.childNodes];
  b.forEach((n, i) => {
    const v = a[i];
    if (!v) return velho.append(n);
    if (v.nodeType !== n.nodeType || v.nodeName !== n.nodeName || (v.dataset?.k ?? '') !== (n.dataset?.k ?? '')) return v.replaceWith(n);
    if (n.nodeType !== 1) { if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue; return; }
    for (const { name, value } of [...n.attributes]) if (v.getAttribute(name) !== value) v.setAttribute(name, value);
    for (const { name } of [...v.attributes]) if (!n.hasAttribute(name) && name !== 'open') v.removeAttribute(name);
    if (v === document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(v.nodeName)) return; // não atrapalha quem está escrevendo
    casar(v, n);
  });
  a.slice(b.length).forEach(v => v.remove());
}

// transição entre arranjos da mesma tela
const troca = (f) => document.startViewTransition && !calmo() ? document.startViewTransition(f) : f();

// avisinho no canto de baixo. img = desenho do Pokémon (shiny)
function toast(icone, tit, txt = '', img = '') {
  if (document.hidden) return;
  const e = document.createElement('div');
  e.className = 't' + (img ? ' s' : ''); e.setAttribute('role', 'status');
  e.innerHTML = `${img ? `<img src="${escHub(img)}" alt="">` : `<span class="icq">${ic(icone)}</span>`}<div><b></b><div class="sm mu"></div></div>`;
  e.querySelector('b').textContent = tit; e.querySelector('.sm').textContent = txt;
  document.getElementById('tst').append(e);
  setTimeout(() => { e.classList.add('f'); setTimeout(() => e.remove(), 320); }, 5000);
}

// 15.300.000 vira "15,3 mi": cabe nos cartões
function curto(n) {
  if (n == null || isNaN(n)) return '–';
  const a = Math.abs(n), f = (x) => x.toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(x) < 100 ? 1 : 0 });
  return a >= 1e12 ? f(n / 1e12) + ' tri' : a >= 1e9 ? f(n / 1e9) + ' bi' : a >= 1e6 ? f(n / 1e6) + ' mi' : a >= 1e4 ? f(n / 1e3) + ' mil' : Math.round(n).toLocaleString('pt-BR');
}

// número grande que sobe até o valor
function contar(el, v) {
  const de = Number(el.dataset.v) || 0;
  if (el.dataset.v === String(v)) return;
  el.dataset.v = v;
  if (calmo() || document.hidden) { el.textContent = fmt(v); return; }
  const t0 = performance.now();
  (function passo(t) {
    if (el.dataset.v !== String(v)) return; // chegou um valor mais novo
    const p = Math.min(1, Math.max(0, (t - t0) / 800));
    el.textContent = fmt(Math.round(de + (v - de) * (1 - (1 - p) ** 3)));
    if (p < 1) requestAnimationFrame(passo);
  })(t0);
}

// barras de pontos por dia. dias: [{ rot, dica, twitch, kick }]
function barrasPontos(dias) {
  const max = Math.max(1, ...dias.map(d => (d.twitch || 0) + (d.kick || 0)));
  return dias.map((d, i) => `<div style="--k:${dias.length > 10 ? (i / 6).toFixed(1) : i}" title="${escHub(d.dica)}">${d.kick ? `<i class="kk" style="height:${Math.max(1.5, d.kick / max * 100)}%"></i>` : ''}${d.twitch ? `<i class="tw" style="height:${Math.max(1.5, d.twitch / max * 100)}%"></i>` : ''}${d.rot != null ? `<span>${d.rot}</span>` : ''}</div>`).join('');
}

// janela no meio da tela (primeira abertura, apoio, licenças)
let janelaFecha = null, janelaFoco = null;
// com uma janela aberta, Tab e leitor de tela ficam dentro dela
const travarFundo = () => { const on = !!document.querySelector('.veu.on'); for (const q of ['#lado', '#topo', 'main']) document.querySelector(q).inert = on; };
function abrirJanela(html, { nome = '', fixa = false } = {}) {
  janelaFoco ||= document.activeElement;
  janelaFecha = fixa ? null : fecharJanela;
  const j = document.getElementById('jan');
  j.innerHTML = html; j.setAttribute('aria-label', nome);
  document.getElementById('vjan').classList.add('on'); travarFundo();
  return j;
}
function fecharJanela() {
  document.getElementById('vjan').classList.remove('on'); document.getElementById('jan').innerHTML = ''; travarFundo();
  janelaFoco?.focus?.(); janelaFoco = null;
}
// pergunta de sim ou não, na cara do app. Esc, clicar fora ou Cancelar = não
function perguntar(tit, txt, sim) {
  return new Promise((resolve) => {
    const fim = (v) => { fecharJanela(); resolve(v); };
    const j = abrirJanela(`<div class="perg"><h2>${escHub(tit)}</h2><p class="mu">${escHub(txt)}</p><div class="fx"><button class="bt" data-v="">Cancelar</button><button class="bt a" data-v="1">${escHub(sim)}</button></div></div>`, { nome: tit });
    janelaFecha = () => fim(false);
    j.querySelectorAll('.perg button').forEach(b => { b.onclick = () => fim(!!b.dataset.v); });
    j.querySelector('.perg button').focus();
  });
}
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('vjan').addEventListener('mousedown', (e) => { if (e.target.id === 'vjan') janelaFecha?.(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('vjan').classList.contains('on')) janelaFecha?.(); });
  // popovers (<details class="pop">): clicar fora ou Esc fecha
  document.addEventListener('click', (e) => document.querySelectorAll('details.pop[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('details.pop[open]').forEach(d => { d.open = false; d.querySelector('summary').focus(); }); });
});
