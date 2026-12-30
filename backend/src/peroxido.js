// Esterilizador por peróxido de hidrogênio (baixa temperatura). Não tem vapor:
// nada de F0, pressão, Bowie & Dick ou estanqueidade. O critério é uma faixa.
const { lerFaixas, graus, faixasEscolhidas, textoDasFaixas } = require('./camara');
const { formatarDuracao } = require('./marcadores');

function montarPeroxido({ dados, tabelas, pdfs, ficha, escolhido, avisos }) {
  const [normaVazio, criterioVazio, normaCarga, criterioCarga] = ficha;
  const doPdf = pdfs.map((p) => p.valsuite?.limites).filter(Boolean);
  const unicas = [...new Map(doPdf.map((f) => [f.join('|'), f])).values()];
  const faixas = {};
  for (const [quando, texto] of [['vazio', criterioVazio], ['carga', criterioCarga]]) {
    faixas[quando] = lerFaixas(texto)[0] || (unicas.length === 1 ? unicas[0] : null);
    dados[`criterio_${quando}_min`] = faixas[quando] ? graus(faixas[quando][0]) : '';
    dados[`criterio_${quando}_max`] = faixas[quando] ? graus(faixas[quando][1]) : '';
  }
  const fora = unicas.filter((f) => ![faixas.vazio, faixas.carga].some((x) => x && x.join() === f.join()));
  if (fora.length) {
    const daFicha = [faixas.vazio, faixas.carga].filter(Boolean);
    dados.criterio_opcoes = [textoDasFaixas(daFicha), textoDasFaixas(unicas)];
  }
  // O que a pessoa escolheu: uma faixa para tudo ou a do vazio e a da carga
  const daPessoa = faixasEscolhidas(escolhido);
  if (daPessoa.length) ['vazio', 'carga'].forEach((q, i) => {
    faixas[q] = daPessoa[i] || daPessoa[0];
    dados[`criterio_${q}_min`] = graus(faixas[q][0]);
    dados[`criterio_${q}_max`] = graus(faixas[q][1]);
  });
  dados.faixas = faixas;
  if (fora.length) avisos.push(`Critério: a ficha diz ${dados.criterio_opcoes[0]}, mas há PDF com ${fora.map((f) => f.map(graus).join(' a ')).join(' e ')}.`);

  const tempos = [...new Set(pdfs.map((p) => p.valsuite?.tempoMinimo).filter(Boolean))];
  dados.criterio_tempo = tempos.map((t) => formatarDuracao(t.split(':').reduce((s, x) => s * 60 + Number(x), 0))).join(' / ');
  dados.tem_criterio_tempo = !!dados.criterio_tempo;

  // Referências: só as normas que o técnico citou como critério
  dados.normas = [...new Set([normaVazio, normaCarga].flatMap((t) => String(t || '').split(/\s+e\s+|[;,/]/)).map((t) => t.trim()).filter((t) => /\d{4}/.test(t)))]
    .map((norma) => ({ norma }));
}

module.exports = { montarPeroxido };
