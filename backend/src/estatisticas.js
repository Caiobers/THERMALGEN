// Cálculo determinístico de Mín / Máx / Média da fase de EXPOSIÇÃO.
//
// Regra provisória da fase de exposição: linhas em que a MÉDIA dos 12 sensores
// é maior ou igual à temperatura de exposição do programa.
// (Quando eu vir um PDF real, trocamos por uma regra mais precisa.)

function resumo(valores) {
  if (!valores.length) return null;
  const soma = valores.reduce((a, b) => a + b, 0);
  return { min: Math.min(...valores), max: Math.max(...valores), media: soma / valores.length };
}

function estatisticasExposicao(matriz, temperaturaExposicao) {
  // Acha a fase de exposição: linhas onde a média dos sensores é >= temperaturaExposicao
  const exposicao = matriz.filter((l) => l.mediaTemp >= temperaturaExposicao);
  if (!exposicao.length) return null;

  const temps = resumo(exposicao.flatMap((l) => l.sensores));
  const pressoes = exposicao.map((l) => l.pressao).filter((p) => p !== null);
  const pres = resumo(pressoes);

  // Cálculo do F0 (letalidade) assumindo intervalo dt de 15 segundos (0.25 minutos)
  // Fórmula: F0 = dt * sum( 10 ^ ((T - 121) / 10) )
  const dt = 0.25;
  let f0 = 0;
  for (const l of exposicao) {
    for (const t of l.sensores) {
      f0 += Math.pow(10, (t - 121) / 10) * dt;
    }
  }
  // Média do F0 dos sensores
  f0 = f0 / (exposicao[0]?.sensores.length || 1);

  return {
    temperatura: temps,
    pressao: pres,
    f0,
    amostrasExposicao: exposicao.length,
  };
}

module.exports = { estatisticasExposicao };
