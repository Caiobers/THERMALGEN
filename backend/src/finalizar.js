// Última passada nos dados antes de irem para o Word.
//
// Roda SEMPRE na hora de gerar (inclusive depois de a pessoa editar valores na
// tela). É aqui que mora o que depende do conjunto: contagem de estudos, lista
// de insumos, fases de cada ciclo e, principalmente, a CONCLUSÃO.
//
// Regra de ouro: o relatório só diz "QUALIFICADO" se todos os estudos tiverem
// resultado "Aprovado" escrito na ficha (ou informado pela pessoa).

const semAcento = (t) =>
  String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const vazio = (v) => v === null || v === undefined || ['', '-'].includes(String(v).trim());

function classificarResultado(txt) {
  const t = semAcento(txt);
  if (/^(reprovado|nao aprovado|nao conforme|reprov)/.test(t)) return 'reprovado';
  if (/^(aprovado|conforme|aprov)/.test(t)) return 'aprovado';
  if (/^(n\/?a|nao aplicavel)$/.test(t)) return 'nao_aplicavel';
  return 'pendente';
}

const CONCLUSAO_APROVADO =
  'Todos os critérios de aceitação foram atendidos. O equipamento encontra-se QUALIFICADO.';

function resultadosDe(dados) {
  return (dados.estudos || []).map((e, i) => ({ numero: e.numero || String(i + 1), resultado: e.resultado }));
}

function avaliarConclusao(dados) {
  const linhas = resultadosDe(dados);
  const de = (tipo) => linhas.filter((l) => classificarResultado(l.resultado) === tipo).map((l) => l.numero);
  const reprovados = de('reprovado');
  const pendentes = de('pendente');

  if (!linhas.length) {
    return { situacao: 'pendente', texto: 'CONCLUSÃO PENDENTE: nenhum estudo com resultado informado.', reprovados, pendentes };
  }
  if (reprovados.length) {
    return {
      situacao: 'reprovado',
      texto: `CONCLUSÃO PENDENTE: estudo(s) ${reprovados.join(', ')} com resultado Reprovado. Definir a conclusão técnica antes de emitir.`,
      reprovados,
      pendentes,
    };
  }
  if (pendentes.length || !de('aprovado').length) {
    return {
      situacao: 'pendente',
      texto: `CONCLUSÃO PENDENTE: estudo(s) ${pendentes.join(', ') || '-'} sem resultado informado na ficha.`,
      reprovados,
      pendentes,
    };
  }
  return { situacao: 'aprovado', texto: CONCLUSAO_APROVADO, reprovados, pendentes };
}

const EXTENSO = [
  'zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze',
  'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte',
];
function porExtenso(n) {
  if (n <= 20) return EXTENSO[n];
  const dez = { 2: 'vinte', 3: 'trinta', 4: 'quarenta', 5: 'cinquenta', 6: 'sessenta', 7: 'setenta', 8: 'oitenta', 9: 'noventa' };
  if (n > 99) return String(n);
  return dez[Math.floor(n / 10)] + (n % 10 ? ` e ${EXTENSO[n % 10]}` : '');
}
// 8 -> "oito (08) estudos consecutivos"
const contagem = (n) =>
  `${porExtenso(n)} (${String(n).padStart(2, '0')}) estudo${n === 1 ? '' : 's'} consecutivo${n === 1 ? '' : 's'}`;

// Insumos: a lista nova (dados.insumos) manda; senão, monta a partir dos campos
// avulsos do passo a passo antigo. Insumo sem nenhum dado não entra.
const INSUMOS_AVULSOS = {
  termodesinfectora: [
    ['indicador_limpeza1', 'Indicador de limpeza 1'],
    ['indicador_limpeza2', 'Indicador de limpeza 2'],
    ['detergente_enzimatico', 'Detergente enzimático'],
    ['detergente_multi', 'Detergente multienzimático'],
  ],
  ultrassonica: [
    ['soil_test', 'Soil Test'],
    ['sono_check', 'Sono Check'],
    ['detergente_enzimatico', 'Detergente enzimático'],
  ],
};
function montarInsumos(dados, equipamentoId) {
  if (Array.isArray(dados.insumos) && dados.insumos.length) {
    return dados.insumos
      .filter(Boolean)
      .map((i) => ({
        insumo_nome: i.nome ?? i.insumo_nome ?? '',
        insumo_fabricante: i.fabricante ?? i.insumo_fabricante ?? '',
        insumo_lote: i.lote ?? i.insumo_lote ?? '',
        insumo_validade: i.validade ?? i.insumo_validade ?? '',
      }))
      .filter((i) => Object.values(i).some((v) => !vazio(v)));
  }
  return (INSUMOS_AVULSOS[equipamentoId] || [])
    .map(([prefixo, nome]) => ({
      insumo_nome: nome,
      insumo_fabricante: dados[`${prefixo}_fabricante`] || '',
      insumo_lote: dados[`${prefixo}_lote`] || '',
      insumo_validade: dados[`${prefixo}_validade`] || '',
    }))
    .filter((i) => i.insumo_fabricante || i.insumo_lote || i.insumo_validade);
}

const comMinutos = (v) => {
  const t = String(v ?? '').trim();
  if (!t || t === '-') return '-';
  return /[a-z]/i.test(t) ? t : `${t} minutos`;
};

function prepararParaTemplate(dadosEntrada, equipamentoId) {
  const dados = { ...dadosEntrada };

  dados.estudos = (dados.estudos || []).map((orig) => {
    const e = { ...orig };
    e.f0 = comMinutos(e.f0);
    const temF0 = e.f0 !== '-';
    e.tem_f0 = temF0;
    e.sem_f0 = !temF0;

    // A fase principal acompanha o que está em t_min/t_max/t_media, que é o que
    // a pessoa edita na tela.
    const fases = Array.isArray(e.fases) ? e.fases : [];
    e.fases = fases.map((f) =>
      f.principal ? { ...f, fase_t_min: e.t_min, fase_t_max: e.t_max, fase_t_media: e.t_media } : f
    );
    const multi = fases.length > 1;
    e.f0_fases = temF0 && multi;
    e.f0_simples = temF0 && !multi;
    e.sem_f0_fases = !temF0 && multi;
    e.sem_f0_simples = !temF0 && !multi;
    return e;
  });

  // Tags soltas {estudo1_t_min}...
  dados.estudos.forEach((e, i) => {
    const pref = `estudo${i + 1}_`;
    for (const campo of ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media', 'p_min', 'p_max', 'p_media', 'f0', 'tem_f0', 'sem_f0']) {
      if (e[campo] !== undefined) dados[pref + campo] = e[campo];
    }
  });

  const ehVazio = (e) => semAcento(e.tipo).includes('vazi');
  const comTipo = dados.estudos.filter((e) => !vazio(e.tipo));
  const nVazio = comTipo.filter(ehVazio).length;
  const nCarga = comTipo.length - nVazio;
  dados.qtd_estudos_vazio = contagem(nVazio);
  dados.qtd_estudos_carga = contagem(nCarga);
  dados.tem_estudos_vazio = nVazio > 0;
  dados.tem_estudos_carga = nCarga > 0;

  dados.insumos = montarInsumos(dados, equipamentoId);
  dados.tem_insumos = dados.insumos.length > 0;
  // Testes de limpeza descritos no item 5.3. Sem escolha explícita saem todos,
  // como no modelo original.
  const testes = dados.testes_limpeza || {};
  for (const t of ['soil', 'proteina', 'sono', 'gke', 'washcheck']) dados[`teste_${t}`] = dados.testes_limpeza ? testes[t] === true : testes[t] !== false;
  dados.tem_sensores = !vazio(dados.sensores_utilizados);
  // Espaços digitados para alinhar na ficha ficam esticados no Word
  if (dados.comentarios) dados.comentarios = String(dados.comentarios).replace(/[ \t\u00a0]{2,}/g, ' ').trim();
  dados.tem_comentarios = !vazio(dados.comentarios);
  // A temperatura a partir da qual o A0 conta não é fixa: vem do que cada PDF
  // declara (ver mapping.js) ou do que a pessoa informar. Sem isso, fica à vista.
  if (equipamentoId === 'termodesinfectora' && vazio(dados.a0_temperatura_minima)) dados.a0_temperatura_minima = '[A CONFIRMAR] ';

  // Câmara: o que a pessoa editou nos campos soltos do passo a passo vale para o
  // primeiro estudo de cada tipo.
  for (const [lista, pref] of [['aberturas', 'ap'], ['quedas', 'qe']]) {
    dados[lista] = (dados[lista] || []).map((r, i) =>
      i ? r : Object.fromEntries(Object.entries(r).map(([k, v]) => [k, dados[`${pref}_${k}`] ?? v])));
  }
  dados.tem_estudos_24h = (dados.estudos_24h || []).length > 0;

  const av = avaliarConclusao(dados);
  dados.situacao = av.situacao;
  // Com estudo reprovado ou sem resultado, um texto escrito pela pessoa pode
  // substituir a pendência. Com tudo aprovado, vale o texto padrão do modelo.
  const manual = String(dados.conclusao_manual || '').trim();
  dados.conclusao = manual && av.situacao !== 'aprovado' ? manual : av.texto;
  return dados;
}

module.exports = {
  prepararParaTemplate, avaliarConclusao, classificarResultado, montarInsumos, contagem, porExtenso, CONCLUSAO_APROVADO,
};
