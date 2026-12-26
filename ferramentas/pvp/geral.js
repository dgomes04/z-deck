// Posição geral: procura uma formação só, que renda bem contra muitos adversários, e não a melhor contra um deles.
// Roda na página e no Node. Quem luta é o motor, por "rodar"; aqui fica só a escolha do que testar.
(function (raiz) {
  const LG = [[1, 6], [0, 7], [0, 7], [2, 5], [2, 5]], INI = [0, 6, 14, 22, 26], CASAS = 30, QTD = 8, VARS = [0, 1, 2, 3, 4, 5, 6, 7], FOLGA = 0.02;
  const casaDe = (l, c) => INI[l] + c - LG[l][0], existe = (l, c) => l >= 0 && l < 5 && c >= LG[l][0] && c <= LG[l][1];
  const ondeFica = (casa) => { let l = 4; while (INI[l] > casa) l--; return [l, casa - INI[l] + LG[l][0]]; };
  const semente = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  // sorte com semente: os mesmos dados dão sempre a mesma resposta
  const sorteio = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // Formações vistas em partidas de verdade, do Pokémon mais "de frente" para o mais "de trás" (ver papeis). Muita gente põe
  // um de longe na frente, como isca, então a posição de fábrica quase nunca é a real. As 16 primeiras vêm de partidas gravadas e
  // as outras foram deduzidas de relatórios; as que o app grava (partidas) entram junto e, quando há bastante, ficam no lugar delas.
  const VISTAS = [[9,8,10,23,22],[3,2,10,9,17],[3,2,18,1,17],[4,5,2,23,18],[1,3,4,2,27],[8,26,10,0,5],[12,11,13,25,19],[3,1,4,24,25],[3,4,1,2,18],[4,3,1,2,9],[18,11,19,20,25],[0,5,1,3,17],[15,9,1,19,11],[11,10,3,20,19],[27,24,28,29,16],[3,2,4,1,9],[3,21,11,26,29],[2,21,27,10,23],[6,27,17,23,28],[6,29,9,23,21],[13,27,10,26,23],[12,28,16,22,24],[3,6,25,9,29],[3,2,25,9,29],[27,2,12,14,20],[29,10,20,7,11],[25,21,11,12,8],[3,29,25,20,0],[28,19,13,8,27],[27,6,29,1,28],[19,20,5,21,13],[2,29,20,11,25],[29,14,25,21,12],[27,6,23,28,20],[4,7,3,9,23],[12,15,3,9,16],[17,14,3,20,29],[26,7,14,28,6],[15,23,26,28,10],[8,11,16,21,3]];
  const papeis = (time) => time.map((u, i) => [u.alc * 10 + Math.log(u.hp), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  // O jogo não mostra as posições do adversário: se já lutamos com ele, valem as que ele usou; senão, oito prováveis
  function provaveis(time, nick, { vistas = [], dele = [] } = {}) {
    if (dele.length) return Array.from({ length: QTD }, (_, i) => dele[i % dele.length]);
    const r = sorteio(semente(nick)), base = vistas.length >= 40 ? vistas : [...VISTAS, ...vistas], p = papeis(time), out = [], usadas = new Set();
    while (out.length < QTD) { let k = Math.floor(r() * base.length); if (usadas.size < base.length) while (usadas.has(k)) k = (k + 1) % base.length; usadas.add(k); const de = base[k].map((c, i) => [r(), i]).sort((a, b) => a[0] - b[0]).slice(0, p.length).map((x) => x[1]).sort((a, b) => a - b), f = []; p.forEach((i, o) => { f[i] = base[k][de[o]]; }); out.push(f); }
    return out;
  }
  // um terço dos adversários fica fora da busca, só para a prova
  function dividir(nicks) { const o = nicks.map((n, i) => [semente('p' + n), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), k = nicks.length < 6 ? 0 : Math.round(nicks.length / 3); return { prova: o.slice(0, k), busca: o.slice(k) }; }
  function vizinhas(b) {
    const o = []; for (let i = 0; i < b.length; i++) for (let c = 0; c < CASAS; c++) { if (c === b[i]) continue; const j = b.indexOf(c); if (j >= 0 && j < i) continue; const t = [...b]; t[i] = c; if (j >= 0) t[j] = b[i]; o.push(t); }
    return o;
  }
  const media = (l) => l.reduce((s, x) => s + x, 0) / (l.length || 1), mudou = (a, b) => a.filter((c, i) => c !== b[i]).length;

  // rodar(formações, adversários, posições, n) → para cada formação, a chance contra cada adversário
  // atual: a do jogo; guardada: a recomendada antes, se houver; rapida: só confere se surgiu coisa melhor que a guardada
  async function procurar({ atual, guardada = null, nicks, rodar, rapida = false, avisa = () => {}, parar = () => false }) {
    const { busca, prova } = dividir(nicks), notas = async (fs, n, vs = VARS) => (await rodar(fs, busca, vs, n)).map(media), r = sorteio(semente(atual.join() + nicks.length));
    const melhores = async (fs, n, fica, vs) => { const c = await notas(fs, n, vs); return fs.map((f, i) => [c[i], f]).sort((a, b) => b[0] - a[0]).slice(0, fica).map((x) => x[1]); };
    const inicios = rapida ? [guardada] : [atual, ...(guardada ? [guardada] : [])];
    if (!rapida) { // começos bem diferentes, para não parar na primeira que parece boa
      const soltas = Array.from({ length: 160 }, () => { const f = []; while (f.length < atual.length) { const c = Math.floor(r() * CASAS); if (!f.includes(c)) f.push(c); } return f; });
      const l = await melhores(await melhores(soltas, 1, 40, [0, 1]), 2, 12); if (parar()) return null;
      for (const f of l) if (inicios.length < 5 + (guardada ? 1 : 0) && inicios.every((x) => mudou(x, f) >= Math.min(3, f.length))) inicios.push(f);
    }
    const finais = [], RODADAS = rapida ? 3 : 6;
    for (let k = 0; k < inicios.length; k++) {
      let f = inicios[k], [v] = await notas([f], 6);
      for (let q = 0; q < RODADAS; q++) {
        avisa((k + q / RODADAS) / (inicios.length + 0.4));
        let l = await melhores(vizinhas(f), 1, 24, [q % QTD]); if (parar()) return null;
        l = await melhores(l, 1, 8, q % 2 ? [0, 2, 4, 6] : [1, 3, 5, 7]); if (parar()) return null;
        l = await melhores(l, 2, 2); const c = await notas(l, 6); if (parar()) return null;
        const i = c.indexOf(Math.max(...c)); if (c[i] - v < 0.006) break; f = l[i]; v = c[i];
      }
      if (!finais.some((x) => x.join() === f.join())) finais.push(f);
    }
    avisa(inicios.length / (inicios.length + 0.4));
    const fixa = guardada || atual, todos = nicks.map((_, i) => i), fs = [atual, fixa, ...finais], t = await rodar(fs, todos, VARS, 20); if (parar()) return null;
    const em = (i, l) => media(l.map((k) => t[i][k])), pr = prova.length ? prova : busca;
    // quem foi escolhido só pela busca tende a servir só para aqueles adversários: as finalistas disputam com o mesmo peso na prova
    const nota = fs.map((_, i) => (em(i, busca) + em(i, pr)) / 2), topo = Math.max(...nota);
    // entre as praticamente iguais, a que pede menos mudanças
    const k = fs.map((_, i) => i).filter((i) => topo - nota[i] < 0.005).sort((a, b) => mudou(fs[a], fixa) - mudou(fs[b], fixa) || nota[b] - nota[a])[0];
    const passou = fs[k].join() !== fixa.join() && em(k, busca) - em(1, busca) >= FOLGA && em(k, pr) - em(1, pr) >= FOLGA;
    // a guardada também precisa continuar valendo mais que a do jogo
    const i = passou ? k : em(1, todos) >= em(0, todos) ? 1 : 0;
    avisa(1);
    return { casas: fs[i], trocou: passou, chance: em(i, todos), antes: em(0, todos), ganhoProva: prova.length ? em(i, prova) - em(0, prova) : null, prova: prova.length, por: t[i] };
  }
  const api = { casaDe, ondeFica, LG, VARS, papeis, provaveis, dividir, procurar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.PvpGeral = api;
})(typeof self !== 'undefined' ? self : globalThis);
