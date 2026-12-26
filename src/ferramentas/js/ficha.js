// Lê a ficha que o jogo copia no botão "Copiar p/ ChatGPT" (em português, inglês ou espanhol) e a que o Z Deck monta
// para os Pokémon das contas (fichaTexto, em ferramentas-preload.js). São linhas "- Nome: valor" e uma tabela de atributos.
(function (raiz) {
  const CAMPOS = { especie: ['especie', 'species'], nivel: ['nivel', 'level'], potencia: ['potencia', 'potency'], qualidade: ['qualidade', 'quality', 'calidad'], shiny: ['shiny'],
    nota: ['nota da calculadora', 'calculator score', 'nota de la calculadora'], zmove: ['z-move'], categoria: ['categoria', 'category'], aoe: ['tm aoe', 'aoe tm'] };
  const LINHAS = { HP: 'hp', ATK: 'atk', DEF: 'def', 'SP.ATK': 'spAtk', 'SP.DEF': 'spDef', SPD: 'speed' };
  const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const inteiro = (s) => { const m = /\d[\d.,]*/.exec(s || ''); return m ? Number(m[0].replace(/[.,]/g, '')) : null; }; // "6,978" e "6.978" são 6978
  const decimal = (s) => { const m = /\d+([.,]\d+)?/.exec(s || ''); return m ? Number(m[0].replace(',', '.')) : null; };
  const sim = (s) => /^(sim|si|yes)\b/.test(semAcento(s || ''));

  function lerFicha(texto) {
    const c = {}, ivs = {}, refino = {}; let colIv = -1, colRefino = -1;
    for (const linha of String(texto ?? '').split('\n').map((l) => l.trim())) {
      if (linha[0] === '|') {
        const col = linha.split('|').slice(1).map((x) => x.trim()), nome = LINHAS[col[0].toUpperCase()];
        if (/^stat$/i.test(col[0])) { colIv = col.findIndex((x) => /^IV\b/i.test(x)); colRefino = col.findIndex((x) => /^refin/i.test(x)); }
        else if (nome && colIv > 0) { const iv = inteiro(col[colIv]), r = colRefino > 0 ? inteiro(col[colRefino]) : 0; if (iv != null) ivs[nome] = iv; if (r) refino[nome] = r; }
        continue;
      }
      const m = /^[-*]?\s*([^:]+):\s*(.+)$/.exec(linha); if (!m) continue;
      const campo = Object.keys(CAMPOS).find((k) => CAMPOS[k].includes(semAcento(m[1])));
      if (campo && !(campo in c)) c[campo] = m[2];
    }
    const especie = /^(.*?)\s*(?:\(#(\d+)\).*)?$/.exec(c.especie || ''), z = /^(?:Z-Move|TM)\s+([A-Z]+)/i.exec(c.zmove || '');
    return { id: Number(especie[2]) || null, nome: especie[1].split(' — ')[0].trim() || null, level: inteiro(c.nivel), potencia: inteiro(c.potencia), quality: decimal(c.qualidade), nota: decimal(c.nota),
      shiny: sim(c.shiny), ivs, refino, zmove: z ? z[1].toUpperCase() : null, fisico: !!z && /^(fisico|physical)/.test(semAcento(c.categoria || '')),
      inicial: !!z && /TM do Inicial|Starter TM|TM del Inicial/i.test(c.zmove), aoe: sim(c.aoe) };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = lerFicha; else raiz.lerFicha = lerFicha;
})(typeof self !== 'undefined' ? self : globalThis);
