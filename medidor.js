// Quanto cada página gasta. Lives do mesmo site dividem um processo só, e o Chromium só mede o processo inteiro:
// o gasto dele é repartido por igual entre as páginas que o usam, sem contar duas vezes nem cair todo na primeira.
function repartir(paginas, mbDe, cpuDe) { // paginas: [{ id, pids: Set }]
  const usam = new Map();
  for (const p of paginas) for (const pid of p.pids) usam.set(pid, (usam.get(pid) || 0) + 1);
  return paginas.map(p => {
    const l = [...p.pids], soma = (f) => l.reduce((s, pid) => s + (f(pid) || 0) / usam.get(pid), 0);
    return { id: p.id, mb: soma(mbDe), cpu: soma(cpuDe), juntas: Math.max(1, ...l.map(pid => usam.get(pid))) };
  });
}
module.exports = { repartir };
