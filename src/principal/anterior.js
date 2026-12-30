// Quem já usava o app com outra identificação não perde nada: os logins, as configurações e o "iniciar com o Windows" vêm
// junto. A identificação anterior fica em anterior.json, que não faz parte do código: { "pasta": "...", "exe": "..." }.
const fs = require('fs'), path = require('path');
const lerAnterior = (dir) => { try { const a = JSON.parse(fs.readFileSync(path.join(dir, 'anterior.json'), 'utf8')); return a && typeof a === 'object' ? a : {}; } catch { return {}; } };
// Devolve a pasta de dados a usar. Muda o nome da antiga uma vez só; se não der agora (app aberto, arquivo preso), segue nela
function pastaDeDados(base, nome, antes) {
  const nova = path.join(base, nome), velha = antes && antes !== nome && path.basename(antes) === antes ? path.join(base, antes) : null, usada = (p) => fs.existsSync(path.join(p, 'config.json'));
  if (!velha || usada(nova) || !usada(velha)) return nova;
  try {
    if (fs.existsSync(nova)) fs.rmdirSync(nova); // só sai se estiver vazia: com algo dentro, dá erro e nada é mexido
    fs.renameSync(velha, nova); return nova;
  } catch { return velha; }
}
// Entradas do "iniciar com o Windows" que são deste app com outra identificação. txt: a saída de reg query
function iniciosAntigos(txt, exeAtual, exeAntes, idAtual) {
  return String(txt).split(/\r?\n/).map((l) => /^\s+(.+?)\s+REG_\w+\s+(.+)$/.exec(l)).filter((m) => {
    if (!m || m[1] === idAtual || !/\s--hidden\b/i.test(m[2])) return false;
    const exe = (/^"([^"]+)"/.exec(m[2])?.[1] || m[2].split(/\s+--/)[0]).trim().toLowerCase();
    return exe === String(exeAtual).toLowerCase() || (!!exeAntes && path.win32.basename(exe) === exeAntes.toLowerCase());
  }).map((m) => m[1]);
}
// A entrada atual aponta para outro programa? (o app aberto pelo código já gravou o Electron vazio no lugar do Z Deck)
function inicioTorto(txt, exeAtual, idAtual) {
  const m = String(txt).split(/\r?\n/).map((l) => /^\s+(.+?)\s+REG_\w+\s+(.+)$/.exec(l)).find((x) => x && x[1] === idAtual);
  return !!m && !m[2].toLowerCase().replace(/^"/, '').startsWith(String(exeAtual).toLowerCase());
}
module.exports = { lerAnterior, pastaDeDados, iniciosAntigos, inicioTorto };
