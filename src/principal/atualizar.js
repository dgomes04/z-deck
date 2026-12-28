// Atualizar pelo próprio app: baixa a versão nova do GitHub, confere o arquivo e instala. Nada baixa nem reinicia sem clique.
// O estado vai para a tela: parado, baixando, pronta ou erro.
const MB = 1048576;
// o motivo em palavras; "site" = tentar de novo não adianta agora
function motivo(e) {
  const c = String(e?.code || ''), m = `${c} ${e?.message || e}`;
  if (/ENOSPC/.test(m)) return 'O disco está cheio.';
  if (/CHECKSUM|sha512/i.test(m)) return 'O arquivo chegou com defeito e foi descartado.';
  if (/ZD_SEM|CHANNEL_FILE|LATEST_VERSION|HttpError: 404|HTTP_ERROR_404|\b404\b/.test(m)) return 'O arquivo desta versão ainda não está disponível.';
  if (/ZD_PARADO|net::|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|timed? ?out|HTTP_ERROR_5/i.test(m)) return 'A internet caiu ou está lenta demais.';
  if (/EPERM|EACCES|EBUSY/.test(m)) return 'O Windows não deixou gravar o arquivo.';
  return 'Algo impediu o download.';
}
const erro = (code) => Object.assign(new Error(code), { code });
function criar({ updater, Token, avisar = () => {}, pode = true, parado = 60e3 }) {
  let estado = { etapa: 'parado', pode }, token = null, desistir = null, antes = Promise.resolve(), reiniciar = false, instalou = false, relogio = null;
  const muda = (n) => { estado = { pode, ...n }; avisar(estado); };
  updater.autoDownload = false; updater.autoInstallOnAppQuit = false; updater.allowDowngrade = false; updater.allowPrerelease = false;
  updater.requestHeaders = { 'x-user-staging-id': 'z-deck' }; // no lugar do código único por pessoa que a biblioteca mandaria
  updater.on('error', () => {}); // os erros chegam pela promessa
  const vigia = () => { clearTimeout(relogio); relogio = setTimeout(() => { desistir?.(erro('ZD_PARADO')); token?.cancel(); }, parado); };
  updater.on('download-progress', (p) => {
    if (estado.etapa !== 'baixando' || !token || token.cancelled) return;
    vigia(); muda({ etapa: 'baixando', versao: estado.versao, pct: Math.min(100, Math.floor(p.percent || 0)), feito: Math.round((p.transferred || 0) / MB), total: Math.round((p.total || 0) / MB) });
  });
  async function baixar() {
    if (!pode || estado.etapa === 'baixando' || estado.etapa === 'pronta') return estado;
    const meu = token = new Token(), saida = new Promise((_, n) => { desistir = n; }); saida.catch(() => {});
    let versao = estado.versao; muda({ etapa: 'baixando', versao, pct: 0 }); vigia();
    try {
      await Promise.race([antes, new Promise((r) => setTimeout(r, 5000)), saida]); // o download cancelado há pouco ainda pode estar fechando
      const r = await Promise.race([updater.checkForUpdates(), saida]);
      if (!r?.isUpdateAvailable) throw erro('ZD_SEM');
      versao = r.updateInfo.version; muda({ etapa: 'baixando', versao, pct: 0 }); vigia();
      const d = updater.downloadUpdate(meu); antes = d.then(() => {}, () => {});
      await Promise.race([d, saida]);
      muda({ etapa: 'pronta', versao });
    } catch (e) {
      if (e.code === 'ZD_CANCELADO') muda({ etapa: 'parado' }); else muda({ etapa: 'erro', versao, motivo: motivo(e) });
    } finally { clearTimeout(relogio); if (token === meu) token = null; }
    return estado;
  }
  return {
    estado: () => estado, baixar,
    // a versão mais nova que já dá para baixar; só pergunta, não baixa
    async procurar(espera = 20e3) {
      if (!pode) return null;
      if (estado.etapa === 'baixando' || estado.etapa === 'pronta') return estado.versao || null;
      let t; try { return (await Promise.race([updater.checkForUpdates(), new Promise((_, n) => { t = setTimeout(() => n(erro('ZD_PARADO')), espera); })]))?.updateInfo?.version || null; } finally { clearTimeout(t); }
    },
    cancelar() { if (estado.etapa === 'baixando') { desistir?.(erro('ZD_CANCELADO')); token?.cancel(); } },
    // o app fecha primeiro, por inteiro, e só então o instalador começa: assim ele nunca encerra à força contas abertas
    reiniciar(sair) { if (estado.etapa !== 'pronta') return false; reiniciar = true; sair(); return true; },
    aoSair(codigo = 0) { if (estado.etapa !== 'pronta' || codigo !== 0 || instalou) return false; instalou = true; return updater.install(true, reiniciar); },
  };
}
module.exports = { criar, motivo };
