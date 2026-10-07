// =============================================================================
//  DICIONÁRIO DE MAPEAMENTO  (é AQUI que você manda no "de/para")
// =============================================================================
//  Cada linha de CAMPOS é:   nome_da_tag_no_word : { de onde vem o valor }
//  No Word:  {cliente_nome}     Aqui:  cliente_nome  (sem chaves)
//
//  ORIGENS POSSÍVEIS
//    { origem: 'xlsx', celula: 'C6', rotuloEsperado: 'Cliente' }
//        Pega a célula C6 da Ficha. O "rotuloEsperado" é uma TRAVA DE SEGURANÇA:
//        o sistema confere se o texto da coluna A dessa linha é "Cliente". Se
//        um dia o formulário mudar de layout, aparece um aviso na tela em vez
//        de preencher o dado errado em silêncio.
//    { origem: 'xlsx', rotulo: 'Cliente' }
//        Procura o rótulo e pega a célula à direita (use se não souber a célula).
//    { origem: 'manual', rotulo: 'Endereço' }
//        Campo que a pessoa digita na tela antes de gerar.
//    { origem: 'auto',  valor: (ctx) => ... }   valor calculado
//    { origem: 'fixo',  valor: 'texto' }        texto fixo
//
//  OPÇÕES EXTRAS (qualquer campo xlsx):
//    sufixo: ' °C'        -> escreve o valor seguido de " °C"
//    padrao: 'ABC'        -> usado quando o valor vem vazio / sem ficha
// =============================================================================

const CAMPOS = {
  // ---- Cabeçalho e página 1 --------------------------------------------------
  numero_relatorio: {
    origem: 'xlsx', celula: 'C4', rotuloEsperado: 'Número do relatório',
    padrao: 'LXXTXXL2026-XXX',
  },
  cliente_nome:     { origem: 'xlsx', celula: 'C6', rotuloEsperado: 'Cliente' },
  cliente_endereco: { origem: 'manual', rotulo: 'Endereço do cliente' },
  data_emissao:     { origem: 'auto', valor: () => hojeBR() },
  data_ensaio:      { origem: 'auto', valor: (ctx) => periodoDoEnsaio(ctx.tabelas.estudos) },

  // ---- Equipamento ------------------------------------------------------------
  equipamento_nome:       { origem: 'xlsx', celula: 'C16', rotuloEsperado: 'Nome do equipamento' },
  equipamento_fabricante: { origem: 'xlsx', celula: 'C17', rotuloEsperado: 'Fabricante' },
  equipamento_modelo:     { origem: 'xlsx', celula: 'C18', rotuloEsperado: 'Modelo' },
  equipamento_serie:      { origem: 'xlsx', celula: 'C19', rotuloEsperado: 'Número de série' },
  equipamento_tag:        { origem: 'xlsx', celula: 'C20', rotuloEsperado: 'TAG / Identificação' },
  equipamento_ano:        { origem: 'xlsx', celula: 'C21', rotuloEsperado: 'Ano de fabricação' },
  equipamento_local:      { origem: 'xlsx', celula: 'C22', rotuloEsperado: 'Local de instalação' },

  // ---- Página 2: quadro "Elaboração e revisão - LTL" (valores fixos) ----------
  elaborador_nome:             { origem: 'fixo', valor: 'Luana Carolina Fernandes Anjos' },
  elaborador_departamento:     { origem: 'fixo', valor: 'Relatório' },
  elaborador_responsabilidade: { origem: 'fixo', valor: 'Elaboração' },

  // ---- 5.1 Condições ambientais ------------------------------------------------
  ambiente_temperatura: { origem: 'xlsx', celula: 'C24', rotuloEsperado: 'Temperatura ambiente (°C)', sufixo: ' °C' },
  ambiente_umidade:     { origem: 'xlsx', celula: 'C25', rotuloEsperado: 'Umidade relativa (%)', sufixo: ' % UR' },

  // ---- Responsáveis pelo Cliente (Linhas 12 a 14) -----------------------------
  aprovador1_nome: { origem: 'xlsx', celula: 'A12' },
  aprovador1_resp: { origem: 'xlsx', celula: 'C12' },
  aprovador1_depto: { origem: 'xlsx', celula: 'E12' },
  
  aprovador2_nome: { origem: 'xlsx', celula: 'A13' },
  aprovador2_resp: { origem: 'xlsx', celula: 'C13' },
  aprovador2_depto: { origem: 'xlsx', celula: 'E13' },
  
  aprovador3_nome: { origem: 'xlsx', celula: 'A14' },
  aprovador3_resp: { origem: 'xlsx', celula: 'C14' },
  aprovador3_depto: { origem: 'xlsx', celula: 'E14' },

  // ---- Comentários (A99) ------------------------------------------------------
  comentarios: { origem: 'xlsx', celula: 'A99' },

  // ---- Campos Manuais (Certificados, Indicadores) -----------------------------
  calibracao_validador: { origem: 'manual', rotulo: 'Cert. Sistema Validador' },
  calibracao_sensores:  { origem: 'manual', rotulo: 'Cert. Sensores' },
  calibracao_transdutor:{ origem: 'manual', rotulo: 'Cert. Transdutor' },

  indicador_micro_fabricante: { origem: 'manual', rotulo: 'Ind. Micro - Fabricante' },
  indicador_micro_modelo:     { origem: 'manual', rotulo: 'Ind. Micro - Modelo' },
  indicador_micro_lote:       { origem: 'manual', rotulo: 'Ind. Micro - Lote' },
  indicador_micro_validade:   { origem: 'manual', rotulo: 'Ind. Micro - Validade' },

  integrador_quimico_fabricante: { origem: 'manual', rotulo: 'Int. Químico - Fabricante' },
  integrador_quimico_modelo:     { origem: 'manual', rotulo: 'Int. Químico - Modelo' },
  integrador_quimico_lote:       { origem: 'manual', rotulo: 'Int. Químico - Lote' },
  integrador_quimico_validade:   { origem: 'manual', rotulo: 'Int. Químico - Validade' },

  // ---- Campos Manuais (Lavadora) ----------------------------------------------
  indicador_limpeza1_fabricante: { origem: 'manual', rotulo: 'Ind. Limpeza 1 - Fabricante' },
  indicador_limpeza1_lote:       { origem: 'manual', rotulo: 'Ind. Limpeza 1 - Lote' },
  indicador_limpeza1_validade:   { origem: 'manual', rotulo: 'Ind. Limpeza 1 - Validade' },

  indicador_limpeza2_fabricante: { origem: 'manual', rotulo: 'Ind. Limpeza 2 - Fabricante' },
  indicador_limpeza2_lote:       { origem: 'manual', rotulo: 'Ind. Limpeza 2 - Lote' },
  indicador_limpeza2_validade:   { origem: 'manual', rotulo: 'Ind. Limpeza 2 - Validade' },

  detergente_enzimatico_fabricante: { origem: 'manual', rotulo: 'Det. Enzimático - Fabricante' },
  detergente_enzimatico_lote:       { origem: 'manual', rotulo: 'Det. Enzimático - Lote' },
  detergente_enzimatico_validade:   { origem: 'manual', rotulo: 'Det. Enzimático - Validade' },

  detergente_multi_fabricante: { origem: 'manual', rotulo: 'Det. Multi - Fabricante' },
  detergente_multi_lote:       { origem: 'manual', rotulo: 'Det. Multi - Lote' },
  detergente_multi_validade:   { origem: 'manual', rotulo: 'Det. Multi - Validade' },
};

// =============================================================================
//  TABELAS DA FICHA (blocos que têm quantidade variável de linhas)
// =============================================================================
//  O sistema acha a linha de cabeçalho pelo texto (coluna A) e lê para baixo
//  até a primeira linha com a coluna A vazia. Assim funciona com 1 ou 50 linhas.
//  "colunas" diz qual coluna do Excel vira cada campo.
const TABELAS = {
  // 5.2 Programação -> {#programas} ... {/programas}
  programas: {
    cabecalho: 'Nome do programa',
    colunas: { nome: 'A', temperatura: 'C', tempo_exposicao: 'D', tempo_secagem: 'E' },
    // Texto colado depois do valor. Ex.: tempo_exposicao: ' min'
    sufixos: { tempo_exposicao: ' min', tempo_secagem: ' min' },
  },
  // Resultado dos estudos -> alimenta 5.5 Resumo e as tabelas por estudo
  estudos: {
    cabecalho: 'N° do Estudo',
    colunas: { numero: 'A', programa: 'B', data: 'C', tipo: 'D', resultado: 'E' },
    sufixos: {},
  },
};

// =============================================================================
//  ESTUDOS (PDFs)
// =============================================================================
const ESTUDOS = {
  // Temperatura de exposição usada para achar a fase de "Exposição" nos PDFs.
  temperaturaExposicao: 121,
  casasDecimais: 2,
  // Só usado se NÃO houver ficha: adivinha Vazio/Carga pelo nome do arquivo.
  tipoPeloNomeDoArquivo: [
    { contem: 'vazio', tipo: 'Vazio' },
    { contem: 'carga', tipo: 'Carga' },
  ],
  tipoPadrao: 'Vazio',
};

// =============================================================================
//  A PARTIR DAQUI É O MOTOR. Você não precisa mexer (por enquanto).
// =============================================================================
const { estatisticasExposicao } = require('./estatisticas');

const hojeBR = () => new Date().toLocaleDateString('pt-BR');

function normalizar(txt) {
  return String(txt ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ') // tira ":", "°", "º", pontuação etc.
    .trim();
}

function letraParaNumero(letra) {
  return letra.toUpperCase().split('').reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
}

function formatar(numero, casas = ESTUDOS.casasDecimais) {
  if (numero === null || numero === undefined || Number.isNaN(numero)) return '';
  return Number(numero).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: Math.max(casas, 3) });
}

// Valor do Excel -> texto. Inteiros sem separador de milhar (nº de série, ano).
function valorParaTexto(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
  return String(v).trim();
}

const dataBR = (ts) => new Date(ts).toLocaleDateString('pt-BR', { timeZone: 'UTC' });

// ---- Acesso à ficha ---------------------------------------------------------
function indexarFicha(ficha) {
  const porEndereco = new Map();
  for (const c of ficha.grade) porEndereco.set(`${c.aba}!${c.endereco}`, c);
  return { ...ficha, porEndereco };
}

function celulaDaFicha(ficha, ref) {
  let aba = ficha.abas[0];
  let endereco = ref;
  if (ref.includes('!')) [aba, endereco] = ref.split('!');
  return ficha.porEndereco.get(`${aba}!${endereco.toUpperCase()}`) || null;
}

// Confere se o rótulo (primeira célula preenchida à esquerda, na mesma linha) bate.
function rotuloConfere(ficha, celula, esperado) {
  const esquerda = ficha.grade
    .filter((c) => c.aba === celula.aba && c.linha === celula.linha && c.coluna < celula.coluna)
    .sort((a, b) => a.coluna - b.coluna)[0];
  return { ok: !!esquerda && normalizar(esquerda.valor) === normalizar(esperado), achado: esquerda?.valor };
}

function buscarNaFicha(ficha, regra, avisos, tag) {
  if (regra.celula) {
    const c = celulaDaFicha(ficha, regra.celula);
    if (!c) {
      avisos.push(`{${tag}}: a célula ${regra.celula} está vazia na ficha.`);
      return '';
    }
    if (regra.rotuloEsperado) {
      const r = rotuloConfere(ficha, c, regra.rotuloEsperado);
      if (!r.ok) {
        avisos.push(
          `{${tag}}: ATENÇÃO — na célula ${regra.celula} esperava o rótulo "${regra.rotuloEsperado}", mas a linha tem "${r.achado ?? 'nada'}". O layout da ficha mudou?`
        );
      }
    }
    return valorParaTexto(c.valor);
  }

  if (regra.rotulo) {
    const alvo = normalizar(regra.rotulo);
    const rotulo = ficha.grade.filter((c) => normalizar(c.valor) === alvo)[(regra.ocorrencia || 1) - 1];
    if (!rotulo) {
      avisos.push(`{${tag}}: rótulo "${regra.rotulo}" não encontrado na ficha.`);
      return '';
    }
    const viz = ficha.grade
      .filter((c) => c.aba === rotulo.aba && c.linha === rotulo.linha && c.coluna > rotulo.coluna)
      .sort((a, b) => a.coluna - b.coluna)[0];
    if (!viz) {
      avisos.push(`{${tag}}: rótulo "${regra.rotulo}" achado, mas sem valor à direita.`);
      return '';
    }
    return valorParaTexto(viz.valor);
  }
  return '';
}

// ---- Tabelas da ficha -------------------------------------------------------
function lerTabela(ficha, def, nome, avisos) {
  const alvo = normalizar(def.cabecalho);
  const cab = ficha.grade.find((c) => c.coluna === 1 && normalizar(c.valor) === alvo);
  if (!cab) {
    avisos.push(`Tabela "${nome}": não achei o cabeçalho "${def.cabecalho}" na coluna A da ficha.`);
    return [];
  }
  const linhas = [];
  for (let l = cab.linha + 1; ; l++) {
    const primeira = ficha.grade.find((c) => c.aba === cab.aba && c.linha === l && c.coluna === 1);
    if (!primeira) break; // coluna A vazia = acabou a tabela
    const item = {};
    for (const [campo, letra] of Object.entries(def.colunas)) {
      const c = ficha.grade.find((x) => x.aba === cab.aba && x.linha === l && x.coluna === letraParaNumero(letra));
      let v = c ? valorParaTexto(c.valor) : '';
      if (v && def.sufixos?.[campo] && !/^n\/?a$/i.test(v)) v += def.sufixos[campo];
      item[campo] = v;
      if (c?.data !== undefined) item[`${campo}_ts`] = c.data;
    }
    linhas.push(item);
  }
  return linhas;
}

function periodoDoEnsaio(estudos) {
  const datas = (estudos || []).map((e) => e.data_ts).filter((t) => t !== undefined);
  if (!datas.length) return '';
  const ini = dataBR(Math.min(...datas));
  const fim = dataBR(Math.max(...datas));
  return ini === fim ? ini : `${ini} - ${fim}`;
}

// ---- Resolver um campo ------------------------------------------------------
function resolverCampo(tag, regra, ctx, avisos) {
  let valor = '';
  switch (regra.origem) {
    case 'xlsx':
      if (ctx.ficha) valor = buscarNaFicha(ctx.ficha, regra, avisos, tag);
      break;
    case 'manual':
      valor = String(ctx.manuais[tag] ?? '').trim();
      break;
    case 'auto':
      valor = regra.valor(ctx) ?? '';
      break;
    case 'fixo':
      valor = regra.valor;
      break;
    default:
      avisos.push(`{${tag}}: origem "${regra.origem}" desconhecida.`);
  }
  if (valor === '' && regra.padrao !== undefined) return regra.padrao;
  if (valor !== '' && regra.sufixo) valor += regra.sufixo;
  return valor;
}

// ---- Estudos (ficha + PDFs) -------------------------------------------------
function descobrirTipoPeloNome(nome) {
  const n = normalizar(nome);
  const r = ESTUDOS.tipoPeloNomeDoArquivo.find((x) => n.includes(normalizar(x.contem)));
  return r ? r.tipo : ESTUDOS.tipoPadrao;
}

function montarEstudos(tabelas, pdfs, avisos) {
  const tabelaEstudos = tabelas.estudos;
  const total = Math.max(tabelaEstudos.length, pdfs.length);
  const lista = [];

  for (let i = 0; i < total; i++) {
    const base = tabelaEstudos[i] || {};
    const pdf = pdfs[i]; // por enquanto: o PDF nº i vai com o estudo nº i (ordem de envio)
    const numero = base.numero || String(i + 1);
    let est = null;

    if (pdf) {
      let tempSetPoint = ESTUDOS.temperaturaExposicao;
      if (base.programa && tabelas.programas) {
        const prog = tabelas.programas.find((p) => normalizar(p.nome) === normalizar(base.programa));
        if (prog && prog.temperatura) {
          const match = String(prog.temperatura).match(/\d+/);
          if (match) tempSetPoint = Number(match[0]);
        }
      }
      
      est = pdf.matriz.length ? estatisticasExposicao(pdf.matriz, tempSetPoint) : { temperatura: {}, pressao: {}, f0: null };
      
      // Usa os dados globais lidos diretamente do PDF, se disponíveis (sobrescreve os calculados)
      if (pdf.estatisticasGlobais) {
        if (!est) est = { temperatura: {}, pressao: {}, f0: null };
        if (pdf.estatisticasGlobais.temperatura.min !== null) est.temperatura.min = pdf.estatisticasGlobais.temperatura.min;
        if (pdf.estatisticasGlobais.temperatura.max !== null) est.temperatura.max = pdf.estatisticasGlobais.temperatura.max;
        if (pdf.estatisticasGlobais.temperatura.media !== null) est.temperatura.media = pdf.estatisticasGlobais.temperatura.media;
        
        if (pdf.estatisticasGlobais.pressao.min !== null) est.pressao.min = pdf.estatisticasGlobais.pressao.min;
        if (pdf.estatisticasGlobais.pressao.max !== null) est.pressao.max = pdf.estatisticasGlobais.pressao.max;
        if (pdf.estatisticasGlobais.pressao.media !== null) est.pressao.media = pdf.estatisticasGlobais.pressao.media;
        
        if (pdf.estatisticasGlobais.letalidade !== undefined && pdf.estatisticasGlobais.letalidade !== null) {
           est.f0 = pdf.estatisticasGlobais.letalidade;
        }
      }

      if (!pdf.matriz.length && !pdf.estatisticasGlobais?.temperatura.media) {
        avisos.push(`Estudo ${numero} (${pdf.nome}): não encontrei matriz nem resumo global no PDF.`);
      } else if (!est?.temperatura.media) {
        avisos.push(`Estudo ${numero} (${pdf.nome}): nenhuma linha atingiu ${tempSetPoint}°C e sem resumo.`);
      }
    }

    lista.push({
      numero,
      arquivo: pdf?.nome || '',
      programa: base.programa || '',
      data: base.data || '',
      data_ts: base.data_ts,
      tipo: base.tipo || (pdf ? descobrirTipoPeloNome(pdf.nome) : ''),
      resultado: base.resultado || '',
      t_min: formatar(est?.temperatura.min),
      t_max: formatar(est?.temperatura.max),
      t_media: formatar(est?.temperatura.media),
      p_min: formatar(est?.pressao?.min, 2),
      p_max: formatar(est?.pressao?.max, 2) || '-',
      p_media: formatar(est?.pressao?.media, 2) || '-',
      f0: est?.f0 !== undefined && est?.f0 !== null ? formatar(est.f0, 2) + ' minutos' : '-',
      tem_f0: est?.f0 !== undefined && est?.f0 !== null,
      sem_f0: !(est?.f0 !== undefined && est?.f0 !== null),
    });
  }
  return lista;
}

// ---- Função principal -------------------------------------------------------
function montarDados({ ficha, pdfs, manuais = {} }) {
  const avisos = [];
  const fichaIdx = ficha ? indexarFicha(ficha) : null;

  // Tabelas da ficha
  const tabelas = {
    programas: fichaIdx ? lerTabela(fichaIdx, TABELAS.programas, 'programas', avisos) : [],
    estudos: fichaIdx ? lerTabela(fichaIdx, TABELAS.estudos, 'estudos', avisos) : [],
  };

  const ctx = { ficha: fichaIdx, pdfs, manuais, tabelas };
  const dados = {};

  for (const [tag, regra] of Object.entries(CAMPOS)) {
    dados[tag] = resolverCampo(tag, regra, ctx, avisos);
  }

  // Programas:  {#programas} {programa_nome} {programa_temperatura}
  //             {programa_tempo_exposicao} {programa_tempo_secagem} {/programas}
  dados.programas = tabelas.programas.map((p) => {
    let temp = p.temperatura;
    // Se for só número inteiro (ex: "93"), adiciona ",0ºC". Se já tiver "ºC", mantém.
    if (/^\d+$/.test(temp)) temp += ',0ºC';
    else if (/^\d+,\d+$/.test(temp)) temp += 'ºC';
    
    return {
      programa_nome: p.nome,
      programa_temperatura: temp,
      programa_tempo_exposicao: p.tempo_exposicao.replace(' min', ' minutos'),
      programa_tempo_secagem: p.tempo_secagem.replace(' min', ' minutos'),
    };
  });

  // Estudos
  const estudos = montarEstudos(tabelas, pdfs, avisos);
  const tipoIs = (e, t) => normalizar(e.tipo) === t;
  dados.estudos = estudos;
  dados.estudos_vazio = estudos.filter((e) => tipoIs(e, 'vazio'));
  dados.estudos_carga = estudos.filter((e) => tipoIs(e, 'carga'));

  // Aprovadores dinâmicos (para o usuário usar {#aprovadores} no Word)
  dados.aprovadores = [];
  const adicionarAprovador = (n, r, d) => {
    if (dados[n] || dados[r] || dados[d]) {
      dados.aprovadores.push({
        nome: dados[n] || '',
        resp: dados[r] || '',
        depto: dados[d] || '',
      });
    }
  };
  adicionarAprovador('aprovador1_nome', 'aprovador1_resp', 'aprovador1_depto');
  adicionarAprovador('aprovador2_nome', 'aprovador2_resp', 'aprovador2_depto');
  adicionarAprovador('aprovador3_nome', 'aprovador3_resp', 'aprovador3_depto');



  // Tags soltas: {estudo1_t_min} ... {estudo60_f0}
  for (let n = 1; n <= 60; n++) {
    const e = estudos[n - 1] || {};
    for (const campo of ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media', 'p_min', 'p_max', 'p_media', 'f0']) {
      let val = e[campo] ?? '';
      
      // Se for pressão e estiver vazio, coloca "-"
      if (['p_min', 'p_max', 'p_media'].includes(campo) && val === '') {
        val = '-';
      }
      // Se for f0
      if (campo === 'f0') {
        if (val === '' || val === '-') {
          val = '-';
        } else if (!val.includes('minutos')) {
          val = val + ' minutos';
        }
      }
      // Se for temperatura e não tiver valor, também coloca "-"
      if (['t_min', 't_max', 't_media'].includes(campo)) {
        if (val === '') {
          val = '-';
        } else {
          val = val + ' °C';
        }
      }

      dados[`estudo${n}_${campo}`] = val;
    }
    
    // Booleanos para condicional de cada estudo solto
    dados[`estudo${n}_tem_f0`] = !!e.tem_f0;
    dados[`estudo${n}_sem_f0`] = !e.tem_f0;
  }

  return { dados, avisos };
}

// Campos que a pessoa digita na tela (origem 'manual')
const camposManuais = () =>
  Object.entries(CAMPOS)
    .filter(([, r]) => r.origem === 'manual')
    .map(([tag, r]) => ({ tag, rotulo: r.rotulo }));

module.exports = { CAMPOS, TABELAS, ESTUDOS, montarDados, camposManuais };
