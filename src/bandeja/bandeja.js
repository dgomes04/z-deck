// O menu em si. Setas, Enter e Esc funcionam; o que vem de fora entra como texto, nunca como HTML.
const m = document.getElementById('m');
const el = (tag, o = {}, ...f) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) if (v != null) e.setAttribute(k, v); e.append(...f.filter((x) => x != null)); return e; };
function item(icone, texto, faz, { fim = null, classe = null, papel = 'menuitem', marcado = null, parado = null } = {}) {
  const b = el('button', { role: papel, 'data-faz': faz, class: classe, 'aria-checked': marcado, 'aria-disabled': parado, tabindex: '-1' }); b.innerHTML = ic(icone); b.append(el('span', {}, texto)); if (fim) b.append(fim); return b;
}
function pintar(d) {
  const foco = document.activeElement?.dataset?.faz;
  m.replaceChildren(...[
    el('div', { class: d.alerta ? 'cab mau' : 'cab' }, el('img', { src: '../../build/icon.png', alt: '' }), el('div', {}, el('b', {}, `Z Deck ${d.versao}`), el('span', {}, d.estado))),
    d.atualizar && item('baixar', d.atualizar.nome, 'atualizar', { classe: 'at', parado: d.atualizar.parado ? 'true' : null }),
    item('home', 'Abrir Z Deck', 'abrir'), item('cols', 'Contas', 'contas'), item('play', 'Lives', 'lives'), item('chart', 'Relatório', 'relatorio'), el('hr'),
    d.pausa !== undefined && item('bell', d.pausa ? 'Avisos pausados' : 'Pausar avisos por 1 hora', 'pausar', { papel: 'menuitemcheckbox', marcado: String(!!d.pausa), fim: d.pausa ? el('em', {}, `até ${d.pausa}`) : null }),
    item('external', 'Iniciar com o Windows', 'inicio', { papel: 'menuitemcheckbox', marcado: String(!!d.inicio), fim: el('span', { class: 'cv' }) }), el('hr'),
    item('x', 'Sair do Z Deck', 'sair')].filter(Boolean));
  (m.querySelector(`[data-faz="${foco || 'abrir'}"]`) || m.querySelector('button')).focus();
  m.style.maxHeight = 'none'; const altura = m.offsetHeight; m.style.maxHeight = ''; // a altura que ele quer, não a que a janela tem agora
  bandeja.pronto(altura);
}
const itens = () => [...m.querySelectorAll('button')];
m.onclick = async (e) => { const b = e.target.closest('button'); if (!b || b.getAttribute('aria-disabled') === 'true') return; const d = await bandeja.faz(b.dataset.faz); if (d) pintar(d); };
m.onmousemove = (e) => { const b = e.target.closest('button'); if (b && b !== document.activeElement) { document.body.classList.remove('tecla'); b.focus(); } };
document.onkeydown = (e) => {
  const l = itens(), i = l.indexOf(document.activeElement), vai = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key === 'Tab' ? (e.shiftKey ? 'ArrowUp' : 'ArrowDown') : e.key];
  document.body.classList.add('tecla'); // o contorno do foco só aparece para quem usa o teclado
  if (e.key === 'Escape') bandeja.fechar(); else if (vai !== undefined) { e.preventDefault(); l.at(vai % l.length)?.focus(); }
};
document.oncontextmenu = (e) => e.preventDefault();
bandeja.dados().then((d) => { if (d) document.fonts.load('13px Inter').catch(() => {}).then(() => pintar(d)); });
