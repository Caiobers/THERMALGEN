// Câmaras, estufas, freezers: estudo de 24 h, abertura de porta e queda de
// energia. Aqui os horários e as três fases vêm dos marcadores do ValSuite.
const { criarBuscador } = require('./marcadores');

const graus = (n) => `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}°C`;

// "150°C" -> "150,0°C"; o que não for um número com unidade fica como está
const formatarGraus = (t) => {
  const m = String(t ?? '').trim().match(/^(-?\d+(?:[.,]\d+)?)\s*(?:[°º]\s*C)?$/i);
  return m ? graus(m[1].replace(',', '.')) : String(t ?? '').trim();
};

// "Temperatura 140°C à 160°C e 170°C à 190°C" -> [[140,160],[170,190]]
function lerFaixas(texto) {
  const re = /(-?\d+(?:[.,]\d+)?)\s*(?:[°º]\s*C)?\s*(?:a|à|á|até|ate)\s*(-?\d+(?:[.,]\d+)?)\s*[°º]\s*C/gi;
  return [...String(texto || '').matchAll(re)].map((m) => [m[1], m[2]].map((x) => Number(x.replace(',', '.'))).sort((a, b) => a - b));
}
const semRepetir = (faixas) => [...new Map(faixas.map((f) => [f.join('|'), f])).values()];

const materialDaCarga = (pdf) => pdf?.ensaio?.produto?.match(/(?:^|\|)\s*(?:com\s+)?carga\s+([^|]+)$/i)?.[1].trim();

// Critério que a pessoa escolheu ou digitou na revisão ("140°C a 160°C")
const faixasEscolhidas = (texto) => lerFaixas(String(texto || '').replace(/(\d)\s*(?=(?:a|à|e|;|,\s|$))/gi, '$1°C '));
const textoDasFaixas = (faixas) => faixas.map((f) => f.map(graus).join(' a ')).join(' e ');

function montarCamara({ dados, tabelas, pdfs, escolhido, textoCriterio, avisos, formatar }) {
  const g = (n) => (n === null || n === undefined ? '-' : `${formatar(n)}°C`);

  // Programação
  const nomes = tabelas.programas.map((p) => p.nome).filter((n) => n && !/^n\/?c$/i.test(n));
  dados.programa_nome = [...new Set(nomes)].join(' / ') || 'N/A';
  const temps = tabelas.programas.map((p) => p.temperatura).filter(Boolean);
  dados.programa_temperatura = temps.map(formatarGraus).join(' / ') || '-';
  dados.programa_tempo_exposicao = [...new Set(tabelas.programas.map((p) => p.tempo_exposicao).filter(Boolean))].join(' / ') || '-';
  dados.programa_umidade = '-';
  dados.tem_umidade = pdfs.some((p) => p.valsuite?.temUmidade);
  dados.sem_umidade = !dados.tem_umidade;

  // Critérios: os da ficha; se ela não trouxer faixa, os que o PDF usou
  const daFicha = semRepetir(textoCriterio.flatMap(lerFaixas));
  const dosPdfs = semRepetir(pdfs.map((p) => p.valsuite?.limites).filter(Boolean));
  const daPessoa = semRepetir(faixasEscolhidas(escolhido));
  const faixas = daPessoa.length ? daPessoa : daFicha.length ? daFicha : dosPdfs;
  const conhecida = (f) => daFicha.some((x) => x.join() === f.join());
  if (daFicha.length && dosPdfs.some((f) => !conhecida(f))) {
    dados.criterio_opcoes = [textoDasFaixas(daFicha), textoDasFaixas(dosPdfs)];
    avisos.push(`Critério: a ficha diz ${daFicha.map((f) => f.map(graus).join(' a ')).join(' e ')}, mas há PDF com ${dosPdfs.filter((f) => !conhecida(f)).map((f) => f.map(graus).join(' a ')).join(' e ')}.`);
  }
  dados.criterios = faixas.map(([min, max]) => ({ min: graus(min), max: graus(max) }));
  dados.criterios_aceitacao_texto = dados.criterios_aceitacao_texto && !faixas.length ? dados.criterios_aceitacao_texto : faixas.length
    ? faixas.map(([min, max]) => `Temperatura máxima ≤ ${graus(max)}\nTemperatura mínima ≥ ${graus(min)}`).join('\n\n')
    : textoCriterio.join('\n');
  dados.criterio_temp_max = faixas.map((f) => graus(f[1])).join(' / ') || '-';
  dados.criterio_temp_min = faixas.map((f) => graus(f[0])).join(' / ') || '-';
  dados.criterio_umid_max = dados.criterio_umid_min = '[PREENCHER]';

  // A que temperatura o estudo rodou: o que está escrito ou, sem isso, a
  // programação mais próxima da média medida.
  const alvos = temps.map((t) => Number(String(t).match(/-?\d+(?:[.,]\d+)?/)?.[0].replace(',', '.'))).filter((n) => !Number.isNaN(n));
  const setpoint = (texto, media) => {
    const m = texto.match(/(-?\d+(?:[.,]\d+)?)\s*[°º]\s*C/i);
    if (m) return `${m[1]}°C`;
    if (!alvos.length || media === null || media === undefined) return '';
    return `${String(alvos.reduce((a, b) => (Math.abs(b - media) < Math.abs(a - media) ? b : a))).replace('.', ',')}°C`;
  };

  dados.estudos_24h = [];
  dados.aberturas = [];
  dados.quedas = [];

  for (const linha of dados.estudos) {
    const pdf = pdfs.find((p) => p.nome === linha.arquivo);
    if (!pdf) continue;
    const v = pdf.valsuite;
    const texto = v?.secaoTexto || pdf.nome || '';
    const material = materialDaCarga(pdf);
    if (/^carga$/i.test(linha.tipo) && material) linha.tipo = `Carga ${material.toLowerCase()}`;
    const { hora, entre } = criarBuscador(v?.marcadores);
    const geral = v?.globalGeral || pdf.estatisticasGlobais?.temperatura || {};
    const com = (sp) => (sp ? ` (${sp})` : '');
    const comum = { numero: linha.numero, resultado: linha.resultado || '', tipo: linha.tipo, inicio: hora(/in[íi]cio/i) || '-', fim: hora(/fim|final/i) || '-' };

    const simulacao = (inicio, meio) => {
      const fase = (re, i) => v?.subSecoes?.find((s) => re.test(s.nome)) || v?.subSecoes?.[i];
      const partes = [fase(inicio, 0), fase(meio, 1), fase(/estabilizado/i, 2)];
      const r = { ...comum, setpoint: setpoint(texto, partes[0]?.media) };
      partes.forEach((s, i) => {
        r[`fase${i + 1}_min`] = g(s?.min);
        r[`fase${i + 1}_max`] = g(s?.max);
        r[`fase${i + 1}_media`] = g(s?.media);
      });
      r.primeiro_fora = hora(/primeiro.*sair|1[ºo].*sair/i) || '-';
      r.ultimo_retorno = hora(/[úu]ltimo.*retorn/i) || '-';
      return r;
    };

    if (/abertura/i.test(texto)) {
      const r = simulacao(/in[íi]cio.*abertura/i, /abertura.*fechamento/i);
      r.abertura = hora(/abertura/i) || '-';
      r.fechamento = hora(/fechamento/i) || '-';
      r.tempo_retorno = entre(/fechamento/i, /[úu]ltimo.*retorn/i) || '-';
      dados.aberturas.push(r);
      linha.programa = `Simulação de abertura de porta${com(r.setpoint)}`;
    } else if (/queda/i.test(texto)) {
      const r = simulacao(/in[íi]cio.*queda/i, /queda.*restabelecimento/i);
      r.queda = hora(/queda/i) || '-';
      r.restabelecimento = hora(/restabelecimento/i) || '-';
      r.tempo_retorno = entre(/restabelecimento/i, /[úu]ltimo.*retorn/i) || '-';
      r.tempo_sem_energia = entre(/queda/i, /primeiro.*sair|1[ºo].*sair/i) || '-';
      dados.quedas.push(r);
      linha.programa = `Simulação de queda de energia${com(r.setpoint)}`;
    } else {
      const horas = texto.match(/(\d+)\s*h(?:oras?)?\b/i)?.[1] || '24';
      const sp = setpoint(texto, geral.media);
      dados.estudos_24h.push({ ...comum, horas, condicao: /vazi/i.test(linha.tipo) ? 'vazio' : 'carga', setpoint: sp, t_min: g(geral.min), t_max: g(geral.max), t_media: g(geral.media) });
      linha.programa = `Estudo de ${horas}h${sp ? ` - ${sp}` : ''}`;
    }
  }

  const condicoes = [...new Set(dados.estudos_24h.map((e) => (e.condicao === 'vazio' ? 'câmara vazia' : 'com carga')))];
  dados.condicoes_24h = condicoes.sort().join(' e ');
  const vazio24 = dados.estudos_24h.find((e) => e.condicao === 'vazio');
  const carga24 = dados.estudos_24h.find((e) => e.condicao === 'carga');
  for (const c of ['min', 'max', 'media']) {
    dados[`e24_vazio_t_${c}`] = vazio24?.[`t_${c}`] || '-';
    dados[`e24_carga_t_${c}`] = carga24?.[`t_${c}`] || '-';
  }

  // Campos soltos que a tela do passo a passo mostra (primeiro de cada tipo)
  dados.tem_abertura_porta = dados.aberturas.length > 0;
  dados.tem_queda_energia = dados.quedas.length > 0;
  for (const [pref, r] of [['ap', dados.aberturas[0]], ['qe', dados.quedas[0]]]) {
    for (const [k, valor] of Object.entries(r || {})) dados[`${pref}_${k}`] = valor;
  }
}

module.exports = { faixasEscolhidas, textoDasFaixas, montarCamara, formatarGraus, lerFaixas, graus };
