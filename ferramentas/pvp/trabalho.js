// Simula fora da tela, para a página não travar
importScripts('motor.js', 'conta.js');
let R = null, op = null, grupo = null;
onmessage = (e) => {
  const m = e.data;
  if (m.regras) { R = m.regras; op = { efeito: PvpConta.fazerEfeito(R), passivas: R.passivas }; return; }
  if (m.grupo) { grupo = PvpMotor.grupo(m.grupo, op); return; }
  // muitas formações contra muitos adversários (posição geral)
  if (m.fs) return postMessage({ id: m.id, r: grupo(m.fs, m.advs, m.vars, m.n) });
  // cada tarefa é uma lista de lutas [time A, time B]; devolve o resumo de cada uma
  const r = m.lutas.map(([a, b]) => { const s = PvpMotor.simular(a, b, m.n, op); return m.curto ? { chance: s.chance } : s; });
  postMessage({ id: m.id, r });
};
