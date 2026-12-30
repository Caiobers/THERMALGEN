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

  // O revisor muda de um relatório para outro: a pessoa pode trocar na tela.
  revisor_ltl_nome:             { origem: 'manual', rotulo: 'Revisor LTL - Nome', padrao: 'Thiago Gomes' },
  revisor_ltl_depto:            { origem: 'manual', rotulo: 'Revisor LTL - Departamento', padrao: 'Qualidade' },
  revisor_ltl_resp:             { origem: 'manual', rotulo: 'Revisor LTL - Responsabilidade', padrao: 'Revisão' },

  // ---- 5.1 Condições ambientais ------------------------------------------------
  ambiente_temperatura: { origem: 'xlsx', celula: 'C24', rotuloEsperado: 'Temperatura ambiente (°C)', sufixo: ' °C' },
  ambiente_umidade:     { origem: 'xlsx', celula: 'C25', rotuloEsperado: 'Umidade relativa (%)', sufixo: ' % UR' },

  // ---- Responsáveis pelo Cliente (Linhas 12 a 14) -----------------------------
  aprovador1_nome: { origem: 'xlsx', celula: 'A12' },
  aprovador1_resp: { origem: 'xlsx', celula: 'C12' },
  aprovador1_depto: { origem: 'xlsx', celula: 'E12' },
  
  aprovador2_nome: { origem: 'xlsx', celula: 'A13', opcional: true },
  aprovador2_resp: { origem: 'xlsx', celula: 'C13', opcional: true },
  aprovador2_depto: { origem: 'xlsx', celula: 'E13', opcional: true },
  
  aprovador3_nome: { origem: 'xlsx', celula: 'A14', opcional: true },
  aprovador3_resp: { origem: 'xlsx', celula: 'C14', opcional: true },
  aprovador3_depto: { origem: 'xlsx', celula: 'E14', opcional: true },

  // ---- Comentários (A99) ------------------------------------------------------
  comentarios: { origem: 'xlsx', celula: 'A99', opcional: true },

  // ---- Campos Manuais (Certificados, Indicadores) -----------------------------
  calibracao_validador: { origem: 'manual', rotulo: 'Cert. Sistema Validador' },
  calibracao_sensores:  { origem: 'manual', rotulo: 'Cert. Sensores' },
  calibracao_transdutor:{ origem: 'manual', rotulo: 'Cert. Transdutor' },

  sistema_validador:        { origem: 'manual', rotulo: 'Sistema Validador' },
  transdutor_pressao:       { origem: 'manual', rotulo: 'Transdutor de Pressão' },
  f0_minimo_requerido:      { origem: 'manual', rotulo: 'F0 Mínimo Requerido (minutos)' },
  a0_temperatura_minima:    { origem: 'manual', rotulo: 'A0 - contar a partir de (°C)' },
  certificado_validador:    { origem: 'manual', rotulo: 'Certificado Validador' },
  sensores_utilizados:      { origem: 'manual', rotulo: 'Sensores Utilizados' },
  criterios_aceitacao_texto:{ origem: 'manual', rotulo: 'Critérios de Aceitação' },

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

  // ---- Campos Manuais (Lavadora Ultrassônica) ----------------------------------
  material_lavado:       { origem: 'manual', rotulo: 'Material Lavado' },
  soil_test_fabricante:  { origem: 'manual', rotulo: 'Soil Test - Fabricante' },
  soil_test_lote:        { origem: 'manual', rotulo: 'Soil Test - Lote' },
  soil_test_validade:    { origem: 'manual', rotulo: 'Soil Test - Validade' },
  sono_check_fabricante: { origem: 'manual', rotulo: 'Sono Check - Fabricante' },
  sono_check_lote:       { origem: 'manual', rotulo: 'Sono Check - Lote' },
  sono_check_validade:   { origem: 'manual', rotulo: 'Sono Check - Validade' },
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
    sufixos: {},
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
const { prepararParaTemplate } = require('./finalizar');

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

function formatarIntervalo(intervaloStr) {
  if (!intervaloStr) return '';
  const m = intervaloStr.match(/(?:(\d+)\.)?(\d{1,2}):(\d{2}):(\d{2})/);
  if (!m) return intervaloStr;
  const dias = m[1] ? parseInt(m[1], 10) : 0;
  const horas = parseInt(m[2], 10);
  const minutos = parseInt(m[3], 10);
  const segundos = parseInt(m[4], 10);

  const partes = [];
  if (dias > 0) partes.push(`${dias} dia${dias > 1 ? 's' : ''}`);
  if (horas > 0) partes.push(`${horas} hora${horas > 1 ? 's' : ''}`);
  if (minutos > 0) partes.push(`${minutos} minuto${minutos > 1 ? 's' : ''}`);
  if (segundos > 0) partes.push(`${segundos} segundo${segundos > 1 ? 's' : ''}`);

  if (partes.length === 0) return '0 segundos';
  if (partes.length === 1) return partes[0];
  return partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1];
}

function formatarDataHoraValSuite(dataHoraStr) {
  if (!dataHoraStr) return '';
  const m = dataHoraStr.match(/(\d{2}\/\d{2}\/\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return dataHoraStr;
  return `${m[1]} - ${m[2]}h${m[3]}min${m[4]}s`;
}

function acharMarcador(marcadores, regexOuTermo) {
  if (!marcadores) return null;
  const reg = typeof regexOuTermo === 'string' ? new RegExp(regexOuTermo, 'i') : regexOuTermo;
  for (const [k, v] of Object.entries(marcadores)) {
    if (reg.test(k)) return v;
  }
  return null;
}

// Valor do Excel -> texto. Inteiros sem separador de milhar (nº de série, ano).
function valorParaTexto(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
  return String(v).trim();
}

const dataBR = (ts) => new Date(ts).toLocaleDateString('pt-BR', { timeZone: 'UTC' });

// ---- Acesso à ficha ---------------------------------------------------------
// "[preencher]" é o texto do formulário em branco, não um dado.
const ehPreencher = (v) => /^\[?\s*preencher(\s+aqui)?\s*\]?$/i.test(String(v ?? '').trim());

function indexarFicha(fichaOriginal) {
  const ficha = { ...fichaOriginal, grade: fichaOriginal.grade.filter((c) => !ehPreencher(c.valor)) };
  const porEndereco = new Map();
  for (const c of ficha.grade) porEndereco.set(`${c.aba}!${c.endereco}`, c);
  return { ...ficha, porEndereco };
}

function celulaDaFicha(ficha, ref) {
  if (!ficha) return null;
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
    if (!c || c.valor === null || c.valor === undefined || String(c.valor).trim() === '') {
      if (!regra.opcional) {
        avisos.push(`{${tag}}: a célula ${regra.celula} está vazia na ficha.`);
      }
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
      if (!regra.opcional) {
        avisos.push(`{${tag}}: rótulo "${regra.rotulo}" não encontrado na ficha.`);
      }
      return '';
    }
    const viz = ficha.grade
      .filter((c) => c.aba === rotulo.aba && c.linha === rotulo.linha && c.coluna > rotulo.coluna)
      .sort((a, b) => a.coluna - b.coluna)[0];
    if (!viz || viz.valor === null || viz.valor === undefined || String(viz.valor).trim() === '') {
      if (!regra.opcional) {
        avisos.push(`{${tag}}: rótulo "${regra.rotulo}" achado, mas sem valor à direita.`);
      }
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

function detectarFormatoFicha(ficha) {
  if (!ficha || !ficha.grade) return 'legado';
  const temCodigos = ficha.grade.some(
    (c) => c.coluna === 1 && /^(CL|EQ|EN|PR|ID|CR|IN|RS|CM)-\d+/i.test(String(c.valor || '').trim())
  );
  return temCodigos ? 'codigos' : 'legado';
}

function extrairDadosFichaCodigos(ficha) {
  const porCodigo = new Map();
  for (const c of ficha.grade) {
    if (c.coluna === 1 && c.valor) {
      const cod = String(c.valor).trim().toUpperCase();
      const celulasLinha = ficha.grade.filter((x) => x.linha === c.linha && x.aba === c.aba);
      const rotulo = celulasLinha.find((x) => x.coluna === 2)?.valor || '';
      const valor = celulasLinha.find((x) => x.coluna === 3)?.valor || '';
      porCodigo.set(cod, { linha: c.linha, rotulo, valor: valorParaTexto(valor), celulasLinha });
    }
  }

  const get = (cod) => porCodigo.get(cod.toUpperCase())?.valor || '';

  // 1. Campos cadastrais
  let ambTemp = get('EN-001');
  if (ambTemp && !ambTemp.includes('°C') && !ambTemp.includes('ºC')) ambTemp += ' °C';

  let ambUmid = get('EN-002');
  if (ambUmid && !ambUmid.includes('%')) ambUmid += ' % UR';

  const campos = {
    numero_relatorio: get('ID-001'),
    proposta_numero: get('ID-002'),
    cliente_nome: get('CL-001'),
    cliente_endereco: get('CL-002'),

    // Aprovadores
    aprovador1_nome: get('CL-003'),
    aprovador1_resp: 'Revisão',
    aprovador1_depto: get('CL-004'),
    aprovador2_nome: get('CL-005'),
    aprovador2_resp: 'Aprovação',
    aprovador2_depto: get('CL-006'),
    aprovador3_nome: get('CL-007'),
    aprovador3_resp: get('CL-007') ? 'Aprovação' : '',
    aprovador3_depto: get('CL-008'),

    // Equipamento
    equipamento_nome: get('EQ-001'),
    equipamento_fabricante: get('EQ-002'),
    equipamento_modelo: get('EQ-003'),
    equipamento_serie: get('EQ-004'),
    equipamento_tag: get('EQ-005'),
    equipamento_ano: get('EQ-006') === 'N/C' ? '-' : get('EQ-006'),
    equipamento_local: get('EQ-007'),

    // Condições ambientais
    ambiente_temperatura: ambTemp,
    ambiente_umidade: ambUmid,

    // Validador / Instrumentos
    calibracao_validador: get('IN-003') ? `${get('IN-001')} ${get('IN-002')} - N.S: ${get('IN-003')}`.trim() : '',
    calibracao_transdutor: get('IN-004'),
    sistema_validador: [get('IN-001'), get('IN-002')].filter(Boolean).join(' / '),

    // Comentários
    comentarios: get('CM-001'),
  };

  // 2. Programas do Equipamento
  const programas = [];
  for (let p = 1; p <= 15; p++) {
    const pad = String(p).padStart(3, '0');
    const nome = get(`PR-${pad}-01`);
    if (!nome || nome === 'N/C' || nome === '-') continue;

    let temp = get(`PR-${pad}-02`);
    let tempoExp = get(`PR-${pad}-03`);
    let tempoSec = get(`PR-${pad}-04`);

    programas.push({
      nome,
      temperatura: temp,
      tempo_exposicao: tempoExp,
      tempo_secagem: tempoSec === 'N/C' ? '-' : tempoSec,
    });
  }

  // 3. Estudos da tabela de resultados
  const estudos = [];
  const cabEstudos = ficha.grade.find(
    (x) => (x.coluna === 1 || x.coluna === 2) && normalizar(x.valor) === 'n do estudo'
  );

  if (cabEstudos) {
    const colNum = cabEstudos.coluna; // coluna do "N° do Estudo" (normalmente 2)
    for (let l = cabEstudos.linha + 1; ; l++) {
      const row = ficha.grade.filter((x) => x.linha === l && x.aba === cabEstudos.aba);
      const celNum = row.find((x) => x.coluna === colNum)?.valor;
      if (!celNum || String(celNum).trim() === '' || String(celNum).includes('[preencher]') || celNum === 'N/C') break;

      const m = String(celNum).match(/\d+/);
      const numero = m ? m[0] : String(estudos.length + 1);

      const celTipo = row.find((x) => x.coluna === colNum + 2)?.valor;
      if (!celTipo || String(celTipo).includes('[preencher]')) break;

      const celProg = row.find((x) => x.coluna === colNum + 1)?.valor || '';
      const celRes = row.find((x) => x.coluna === colNum + 3)?.valor || ''; // vazio fica vazio: quem aprova é o técnico
      const celDataObj = row.find((x) => x.coluna === colNum + 4);

      let dataStr = '';
      let dataTs = undefined;
      if (celDataObj) {
        if (celDataObj.data) {
          dataTs = celDataObj.data;
          dataStr = dataBR(dataTs);
        } else if (celDataObj.valor) {
          dataStr = valorParaTexto(celDataObj.valor);
          if (/^\d{4}-\d{2}-\d{2}/.test(dataStr)) {
            const [ano, mes, dia] = dataStr.split('T')[0].split('-');
            dataTs = Date.UTC(parseInt(ano), parseInt(mes) - 1, parseInt(dia));
            dataStr = `${dia}/${mes}/${ano}`;
          } else if (/^\d{2}\/\d{2}\/\d{4}/.test(dataStr)) {
            const [dia, mes, ano] = dataStr.split('/');
            dataTs = Date.UTC(parseInt(ano), parseInt(mes) - 1, parseInt(dia));
          }
        }
      }

      estudos.push({
        numero,
        programa: valorParaTexto(celProg),
        tipo: valorParaTexto(celTipo),
        resultado: valorParaTexto(celRes),
        data: dataStr,
        data_ts: dataTs,
      });
    }
  }

  return { campos, programas, estudos };
}

function periodoDoEnsaio(estudos) {
  const datas = (estudos || [])
    .map((e) => {
      if (e.data_ts !== undefined) return e.data_ts;
      if (e.data) {
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(e.data)) {
          const [d, m, y] = e.data.split('/');
          return Date.UTC(parseInt(y), parseInt(m) - 1, parseInt(d));
        }
        if (/^\d{4}-\d{2}-\d{2}/.test(e.data)) {
          const [y, m, d] = e.data.split('T')[0].split('-');
          return Date.UTC(parseInt(y), parseInt(m) - 1, parseInt(d));
        }
      }
      return undefined;
    })
    .filter((t) => t !== undefined && !isNaN(t));

  if (!datas.length) return '';
  const ini = dataBR(Math.min(...datas));
  const fim = dataBR(Math.max(...datas));
  return ini === fim ? ini : `${ini} à ${fim}`;
}

// ---- Resolver um campo ------------------------------------------------------
function resolverCampo(tag, regra, ctx, avisos) {
  let valor = '';
  switch (regra.origem) {
    case 'xlsx': {
      let r = regra;
      if (ctx.customMapeamento && ctx.customMapeamento[tag]) {
        r = { ...regra, celula: String(ctx.customMapeamento[tag]).toUpperCase().trim(), rotuloEsperado: null };
      }
      if (ctx.ficha) valor = buscarNaFicha(ctx.ficha, r, avisos, tag);
      break;
    }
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
const NOME_FASE_PRINCIPAL = { termodesinfectora: 'Desinfecção', ultrassonica: 'Lavagem', autoclave: 'Esterilização' };

function descobrirTipoPeloNome(nome) {
  const n = normalizar(nome);
  const r = ESTUDOS.tipoPeloNomeDoArquivo.find((x) => n.includes(normalizar(x.contem)));
  return r ? r.tipo : ESTUDOS.tipoPadrao;
}

// Número do estudo: primeiro o nome interno gravado pelo software ("09_Termo 02...")
// e, na falta dele, o nome do arquivo.
function numeroDoEstudo(pdf) {
  for (const nome of [pdf?.ensaio?.nome, pdf?.nome]) {
    const m = String(nome || '').match(/^\s*(?:estudo\s*)?0*(\d{1,3})\s*[°ºª]?\s*(?=[_\-.\s])/i);
    if (m) return m[1];
  }
  return null;
}

// Liga cada PDF ao estudo de mesmo número. Só volta para a ordem de envio quando
// os nomes não trazem número nenhum (ou trazem repetido).
function parearEstudos(tabelaEstudos, pdfs, avisos) {
  const numeros = pdfs.map(numeroDoEstudo);
  const confiavel = pdfs.length > 0 && numeros.every(Boolean) && new Set(numeros).size === numeros.length;
  const daTabela = tabelaEstudos.map((e) => String(e.numero || '').match(/\d+/)?.[0]?.replace(/^0+/, ''));

  if (!tabelaEstudos.length || !confiavel || !numeros.some((n) => daTabela.includes(n))) {
    if (tabelaEstudos.length && pdfs.length) {
      avisos.push('Não consegui ligar os PDFs aos estudos pelo número no nome; usei a ordem dos arquivos. Confira cada estudo.');
    }
    return Array.from({ length: Math.max(tabelaEstudos.length, pdfs.length) }, (_, i) => ({
      base: tabelaEstudos[i] || {},
      pdf: pdfs[i],
    }));
  }

  const usados = new Set();
  const pares = tabelaEstudos.map((base, i) => {
    const k = numeros.indexOf(daTabela[i]);
    if (k >= 0) usados.add(k);
    else avisos.push(`Estudo ${base.numero}: está na ficha, mas não veio PDF com esse número.`);
    return { base, pdf: k >= 0 ? pdfs[k] : undefined };
  });
  pdfs.forEach((pdf, k) => {
    if (usados.has(k)) return;
    avisos.push(`${pdf.nome}: PDF do estudo ${numeros[k]}, que não existe na ficha.`);
    pares.push({ base: {}, pdf });
  });
  return pares;
}

function montarEstudos(tabelas, pdfs, avisos, equipamentoId) {
  const tabelaEstudos = tabelas.estudos;
  const lista = [];
  const pares = parearEstudos(tabelaEstudos, pdfs, avisos);

  for (let i = 0; i < pares.length; i++) {
    const { base, pdf } = pares[i];
    const numero = base.numero || (pdf && numeroDoEstudo(pdf)) || String(i + 1);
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
      // A conta feita a partir da matriz usa a base do F0 (121 °C). Só serve para autoclave.
      if (est && equipamentoId !== 'autoclave') est.f0 = null;
      if (est && !est.pressao) est.pressao = {};
      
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
        if (pdf.tipoRelatorio === 'trend' || /gr[áa]fico/i.test(pdf.nome)) {
          avisos.push(`Estudo ${numero} (${pdf.nome}): arquivo de gráfico (Trend Report) sem tabela de temperaturas. Os campos foram preenchidos com '-' e podem ser informados na Pré-visualização.`);
        } else {
          avisos.push(`Estudo ${numero} (${pdf.nome}): não encontrei matriz nem resumo global no PDF.`);
        }
      } else if (!est?.temperatura.media) {
        avisos.push(`Estudo ${numero} (${pdf.nome}): nenhuma linha atingiu ${tempSetPoint}°C e sem resumo.`);
      }
    }

    const formatTemp = (val) => {
      if (val === null || val === undefined || Number.isNaN(val) || val === '') return '-';
      const f = formatar(val);
      return f ? `${f}ºC` : '-';
    };

    const item = {
      numero,
      arquivo: pdf?.nome || '',
      programa: base.programa || '',
      data: base.data || '',
      data_ts: base.data_ts,
      tipo: base.tipo || (pdf ? descobrirTipoPeloNome(pdf.nome) : ''),
      resultado: base.resultado || '',
      t_min: formatTemp(est?.temperatura?.min),
      t_max: formatTemp(est?.temperatura?.max),
      t_media: formatTemp(est?.temperatura?.media),
      f0: est?.f0 !== undefined && est?.f0 !== null ? formatar(est.f0, 2) + ' minutos' : '-',
      tem_f0: est?.f0 !== undefined && est?.f0 !== null,
      sem_f0: !(est?.f0 !== undefined && est?.f0 !== null),
      fases: (pdf?.fases || []).map((f) => ({
        fase_nome: f.nome || NOME_FASE_PRINCIPAL[equipamentoId] || 'Exposição',
        fase_t_min: formatTemp(f.min),
        fase_t_max: formatTemp(f.max),
        fase_t_media: formatTemp(f.media),
        principal: !!f.principal,
      })),
    };

    const det = pdf?.estatisticasGlobais?.letalidadeDetalhe;
    if (det?.aviso) avisos.push(`Estudo ${numero}: ${det.aviso}`);

    // Na lavadora o critério de A0 é só do ciclo com carga; em câmara vazia o
    // relatório não traz letalidade.
    if (equipamentoId === 'termodesinfectora' && /vazi/i.test(item.tipo)) {
      item.f0 = '-';
      item.tem_f0 = false;
      item.sem_f0 = true;
    }

    // Lethality (F0/A0) não se aplica a Câmaras nem Lavadora Ultrassônica
    if (equipamentoId === 'camara' || equipamentoId === 'ultrassonica') {
      item.f0 = '-';
      item.tem_f0 = false;
      item.sem_f0 = true;
    }

    // Campos de pressão são exclusivos da Autoclave (não aplicáveis para Lavadora nem Câmara)
    if (equipamentoId === 'autoclave') {
      item.p_min = formatar(est?.pressao?.min, 2) || '-';
      item.p_max = formatar(est?.pressao?.max, 2) || '-';
      item.p_media = formatar(est?.pressao?.media, 2) || '-';
    }

    lista.push(item);
  }
  return lista;
}

// "3" -> "3 minutos" | "1min" -> "1 minuto" | "00:04:00" -> "4 minutos"
// "Não Aplicável" continua "Não Aplicável" (antes virava "Não Aplicável min minutos").
function duracaoPorExtenso(valor) {
  const t = String(valor ?? '').trim();
  if (!t || t === '-' || /^n\/c$/i.test(t)) return '-';
  const plural = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`;
  const hms = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hms) {
    const [h, m, seg] = [Number(hms[1]), Number(hms[2]), Number(hms[3] || 0)];
    const partes = [];
    if (h) partes.push(plural(h, 'hora'));
    if (m) partes.push(plural(m, 'minuto'));
    if (seg) partes.push(plural(seg, 'segundo'));
    return partes.join(' e ') || '-';
  }
  const num = t.match(/^(\d+(?:[.,]\d+)?)\s*(min(?:uto)?s?\.?)?$/i);
  if (!num) return t;
  const txt = num[1].replace('.', ',');
  return `${txt} minuto${Number(num[1].replace(',', '.')) === 1 ? '' : 's'}`;
}

// Material lavado em cada programa: o que a pessoa digitou ou, no ValSuite, a
// descrição da carga que o técnico escreveu no ensaio ("Carga Instrumental").
function materialDoPrograma(nome, tabelas, pdfs, manuais) {
  const chave = Object.keys(manuais?.materiais || {}).find((k) => normalizar(k) === normalizar(nome) && manuais.materiais[k]);
  const digitado = (chave && manuais.materiais[chave]) || manuais?.material_lavado;
  if (digitado) return digitado;
  const achados = [];
  tabelas.estudos.forEach((e, i) => {
    if (normalizar(e.programa) !== normalizar(nome)) return;
    const daFicha = String(e.tipo || '').match(/^carga\s+(.+)$/i);
    const doPdf = String(pdfs[i]?.ensaio?.produto || '').match(/(?:^|\|)\s*(?:com\s+)?carga\s+([^|]+)$/i);
    const m = (daFicha || doPdf)?.[1]?.trim();
    if (m && !achados.includes(m)) achados.push(m);
  });
  return achados.join(' / ') || '-';
}

// Quais campos existem em cada equipamento. Vale para a montagem dos dados E para
// o formulário da tela (antes eram duas listas que podiam divergir).
const CAMPOS_FORA = {
  termodesinfectora: /^(calibracao_|indicador_micro_|integrador_quimico_|criterios_aceitacao_texto$|material_lavado$|soil_test_|sono_check_|transdutor_pressao$|f0_minimo)/,
  autoclave: /^(calibracao_validador$|calibracao_sensores$|indicador_limpeza|detergente_|criterios_aceitacao_texto$|material_lavado$|soil_test_|sono_check_|a0_temperatura)/,
  camara: /^(calibracao_|indicador_|integrador_|detergente_|material_lavado$|soil_test_|sono_check_|transdutor_pressao$|f0_minimo|a0_temperatura)/,
  ultrassonica: /^(calibracao_|indicador_micro_|integrador_quimico_|indicador_limpeza|detergente_multi_|criterios_aceitacao_texto$|transdutor_pressao$|f0_minimo|a0_temperatura)/,
};
const campoSeAplica = (tag, equipamentoId) => !CAMPOS_FORA[equipamentoId]?.test(tag);

// ---- Função principal -------------------------------------------------------
function montarDados({ ficha, pdfs, manuais = {}, equipamentoId, customMapeamento = {}, correcoes = {} }) {
  const avisos = [];
  const fichaIdx = ficha ? indexarFicha(ficha) : null;
  const formato = detectarFormatoFicha(fichaIdx);

  let tabelas = { programas: [], estudos: [] };
  let dadosFichaCodigos = null;

  if (fichaIdx) {
    if (formato === 'codigos') {
      dadosFichaCodigos = extrairDadosFichaCodigos(fichaIdx);
      tabelas.programas = dadosFichaCodigos.programas;
      tabelas.estudos = dadosFichaCodigos.estudos;
    } else {
      tabelas.programas = lerTabela(fichaIdx, TABELAS.programas, 'programas', avisos);
      tabelas.estudos = lerTabela(fichaIdx, TABELAS.estudos, 'estudos', avisos);
    }
  }

  // O que a pessoa corrigiu na revisão vale mais que a ficha.
  tabelas.programas = tabelas.programas.map((p, i) => ({ ...p, ...(correcoes.programas?.[i] || {}) }));
  tabelas.estudos = tabelas.estudos.map((e) => {
    const c = correcoes.estudos?.[e.numero];
    if (!c) return e;
    return { ...e, ...c, ...(c.data ? { data_ts: undefined } : {}) };
  });

  const ctx = { ficha: fichaIdx, pdfs, manuais, tabelas, equipamentoId, customMapeamento };
  const dados = {};
  if (Array.isArray(manuais.insumos)) dados.insumos = manuais.insumos;
  if (manuais.testes_limpeza) dados.testes_limpeza = manuais.testes_limpeza;
  if (manuais.conclusao_manual) dados.conclusao_manual = manuais.conclusao_manual;

  for (const [tag, regra] of Object.entries(CAMPOS)) {
    if (!campoSeAplica(tag, equipamentoId)) continue;

    if (customMapeamento && customMapeamento[tag]) {
      const cel = String(customMapeamento[tag]).toUpperCase().trim();
      const regraCustom = { ...regra, origem: 'xlsx', celula: cel, rotuloEsperado: null };
      dados[tag] = resolverCampo(tag, regraCustom, ctx, avisos);
    } else if (dadosFichaCodigos && (tag in dadosFichaCodigos.campos)) {
      dados[tag] = dadosFichaCodigos.campos[tag];
    } else {
      dados[tag] = resolverCampo(tag, regra, ctx, avisos);
    }
  }

  for (const [tag, valor] of Object.entries(correcoes.campos || {})) {
    if (campoSeAplica(tag, equipamentoId)) dados[tag] = String(valor ?? '').trim();
  }

  // Tags adicionais do mapeamento customizado
  if (customMapeamento && fichaIdx) {
    for (const [tag, celula] of Object.entries(customMapeamento)) {
      if (dados[tag] === undefined && celula) {
        const c = celulaDaFicha(fichaIdx, String(celula).toUpperCase().trim());
        if (c && c.valor !== null && c.valor !== undefined) {
          dados[tag] = valorParaTexto(c.valor);
        }
      }
    }
  }

  // Programas:  {#programas} {programa_nome} {programa_temperatura}
  //             {programa_tempo_exposicao} {programa_tempo_secagem} {/programas}
  dados.programas = tabelas.programas.map((p) => {
    let temp = String(p.temperatura || '');
    if (/^\d+$/.test(temp)) temp += ',0ºC';
    else if (/^\d+\s*[°º]\s*C$/i.test(temp)) temp = temp.replace(/\s*[°º]\s*C$/i, ',0ºC');
    else if (/^\d+,\d+$/.test(temp)) temp += 'ºC';

    const tempoExp = duracaoPorExtenso(p.tempo_exposicao);
    const tempoSec = duracaoPorExtenso(p.tempo_secagem);

    return {
      programa_nome: p.nome || '',
      programa_temperatura: temp,
      programa_tempo_exposicao: tempoExp,
      programa_tempo_secagem: tempoSec,
      programa_material: materialDoPrograma(p.nome, tabelas, pdfs, manuais),
    };
  });

  // Sistema validador e sensores: da ficha e dos próprios PDFs.
  if (!dados.sistema_validador && fichaIdx) {
    const fab = dadosFichaCodigos ? '' : valorParaTexto(celulaDaFicha(fichaIdx, 'C41')?.valor);
    const mod = dadosFichaCodigos ? '' : valorParaTexto(celulaDaFicha(fichaIdx, 'C42')?.valor);
    dados.sistema_validador = dadosFichaCodigos
      ? dadosFichaCodigos.campos.sistema_validador || ''
      : [fab, mod].filter(Boolean).join(' / ');
  }
  if (!dados.sensores_utilizados) {
    const todos = [];
    pdfs.forEach((p) => (p.valsuite?.sensores || []).forEach((x) => !todos.includes(x) && todos.push(x)));
    dados.sensores_utilizados = todos.length > 1 ? `${todos.slice(0, -1).join(', ')} e ${todos[todos.length - 1]}` : todos[0] || '';
  }

  // A0: a temperatura mínima de contagem depende de cada estudo, então é lida dos PDFs.
  if (equipamentoId === 'termodesinfectora') {
    dados.a0_temperatura_minima = String(manuais.a0_temperatura_minima ?? '').trim().replace('.', ',');
    const limites = pdfs
      .map((p) => p.estatisticasGlobais?.letalidadeDetalhe)
      .filter((d) => d && d.tipo === 'A0' && d.temperaturaMinima !== null)
      .map((d) => d.temperaturaMinima);
    const distintos = [...new Set(limites)];
    if (!dados.a0_temperatura_minima && distintos.length) {
      const contar = (v) => limites.filter((x) => x === v).length;
      const usado = distintos.reduce((a, b) => (contar(b) > contar(a) ? b : a));
      dados.a0_temperatura_minima = String(usado).replace('.', ',');
      if (distintos.length > 1) {
        avisos.push(`A0: os PDFs usam temperaturas mínimas diferentes (${distintos.map((v) => `${String(v).replace('.', ',')} °C`).join(', ')}). Coloquei ${dados.a0_temperatura_minima} °C no texto; confira.`);
      }
    }
  }

  // Estudos
  const estudos = montarEstudos(tabelas, pdfs, avisos, equipamentoId);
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

  // Ajustes para Termodesinfectora
  if (equipamentoId === 'termodesinfectora' && dados.programas && dados.programas.length > 0) {
    if (!dados.programa_nome) dados.programa_nome = dados.programas.map((p) => p.programa_nome).filter(Boolean).join(' / ') || dados.programas[0].programa_nome;
    if (!dados.programa_temperatura) dados.programa_temperatura = dados.programas.map((p) => p.programa_temperatura).filter(Boolean).join(' / ') || dados.programas[0].programa_temperatura;
    if (!dados.programa_tempo_exposicao) dados.programa_tempo_exposicao = dados.programas[0].programa_tempo_exposicao;
  }

  // Ajustes e estruturação específicos para LAVADORA ULTRASSÔNICA
  if (equipamentoId === 'ultrassonica') {
    // 1. Programação do equipamento
    if (dados.programas && dados.programas.length > 0) {
      if (!dados.programa_nome) dados.programa_nome = dados.programas.map((p) => p.programa_nome).filter(Boolean).join(' / ') || dados.programas[0].programa_nome;
      if (!dados.programa_temperatura) dados.programa_temperatura = dados.programas.map((p) => p.programa_temperatura).filter(Boolean).join(' / ') || dados.programas[0].programa_temperatura;
      if (!dados.programa_tempo_exposicao) dados.programa_tempo_exposicao = dados.programas[0].programa_tempo_exposicao;
    }

    // 2. Material, validador e insumos: o que não foi informado fica em branco e
    // vira pendência. Nunca preencher lote, validade ou certificado por padrão.
    dados.material_lavado = manuais.material_lavado || dados.material_lavado || '';
    for (const c of ['soil_test', 'sono_check', 'detergente_enzimatico']) {
      if (!['fabricante', 'lote', 'validade'].every((k) => dados[`${c}_${k}`])) {
        avisos.push(`Insumo "${c.replace(/_/g, ' ')}": falta fabricante, lote ou validade.`);
      }
    }

    // 5. Ajuste no tipo dos estudos com Carga (ex: "Carga Mista")
    if (dados.estudos && dados.material_lavado) {
      dados.estudos.forEach((e) => {
        if (e.tipo && e.tipo.trim().toLowerCase() === 'carga') {
          e.tipo = `Carga ${dados.material_lavado}`;
        }
      });
    }
  }

  // Ajustes e estruturação específicos para CÂMARAS
  if (equipamentoId === 'camara') {
    // 1. Programação do equipamento qualificado
    const nomesProg = tabelas.programas.map((p) => p.nome).filter((n) => n && n !== 'N/C');
    dados.programa_nome = nomesProg.length ? nomesProg.join(' / ') : 'N/A';

    const tempsProg = tabelas.programas.map((p) => p.temperatura).filter(Boolean);
    dados.programa_temperatura = tempsProg.length ? tempsProg.join(' / ') : '-';

    dados.programa_tempo_exposicao = tabelas.programas[0]?.tempo_exposicao || '24 horas';

    dados.programa_umidade = '-';

    // 2. Critérios de aceitação
    const celCrit = celulaDaFicha(fichaIdx, 'C39');
    const critRaw = celCrit?.valor ? valorParaTexto(celCrit.valor) : '';
    if (/140.*160.*170.*190/i.test(critRaw)) {
      dados.criterios_aceitacao_texto =
        'Temperatura máxima ≤ 160,0°C\nTemperatura mínima ≥ 140,0°C\n\nTemperatura máxima ≤ 190,0°C\nTemperatura mínima ≥ 170,0°C';
      dados.criterio_temp_max = '160,0°C / 190,0°C';
      dados.criterio_temp_min = '140,0°C / 170,0°C';
      dados.criterio_umid_max = 'N/A';
      dados.criterio_umid_min = 'N/A';
    } else if (critRaw) {
      dados.criterios_aceitacao_texto = critRaw;
      dados.criterio_temp_max = critRaw;
      dados.criterio_temp_min = critRaw;
      dados.criterio_umid_max = 'N/A';
      dados.criterio_umid_min = 'N/A';
    } else {
      dados.criterios_aceitacao_texto = '-';
      dados.criterio_temp_max = '-';
      dados.criterio_temp_min = '-';
      dados.criterio_umid_max = 'N/A';
      dados.criterio_umid_min = 'N/A';
    }

    // 4. Montar estudos 24h, abertura de porta e queda de energia
    dados.estudos_24h = [];
    dados.tem_abertura_porta = false;
    dados.tem_queda_energia = false;

    let setpointPadrao = '180°C';

    dados.estudos.forEach((estudoLinha, idx) => {
      const pdf = pdfs.find((p) => p.nome === estudoLinha.arquivo);
      if (!pdf) return;
      const v = pdf.valsuite;
      const secNome = v?.secaoTexto || pdf.nome || '';
      const baseEst = tabelas.estudos.find((t) => t.numero === estudoLinha.numero) || {};

      const mSp = secNome.match(/(\d+)\s*°?C/i);
      const setpointAtual = mSp ? `${mSp[1]}°C` : (tempsProg[idx] || setpointPadrao);
      if (mSp) setpointPadrao = `${mSp[1]}°C`;

      if (/abertura/i.test(secNome)) {
        dados.tem_abertura_porta = true;
        dados.ap_num = `Estudo ${estudoLinha.numero}`;
        dados.ap_res = estudoLinha.resultado || '';
        dados.ap_setpoint = setpointAtual;
        dados.ap_inicio = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /in[íi]cio/i)?.dataHora || v?.dataInicio);
        dados.ap_abertura = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /abertura/i)?.dataHora);
        dados.ap_primeiro_fora = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /primeiro.*sair|1[ºo].*sair/i)?.dataHora);
        dados.ap_fechamento = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /fechamento/i)?.dataHora);
        dados.ap_ultimo_retorno = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /[úu]ltimo.*retorn/i)?.dataHora);
        dados.ap_fim = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /fim|final/i)?.dataHora || v?.dataFim);

        const sub1 = v?.subSecoes?.find((s) => /in[íi]cio.*abertura/i.test(s.nome)) || v?.subSecoes?.[0];
        const sub2 = v?.subSecoes?.find((s) => /abertura.*fechamento/i.test(s.nome)) || v?.subSecoes?.[1];
        const sub3 = v?.subSecoes?.find((s) => /estabilizado/i.test(s.nome)) || v?.subSecoes?.[2];

        dados.ap_fase1_min = formatar(sub1?.min);
        dados.ap_fase1_max = formatar(sub1?.max);
        dados.ap_fase1_media = formatar(sub1?.media);

        dados.ap_fase2_min = formatar(sub2?.min);
        dados.ap_fase2_max = formatar(sub2?.max);
        dados.ap_fase2_media = formatar(sub2?.media);

        dados.ap_fase3_min = formatar(sub3?.min);
        dados.ap_fase3_max = formatar(sub3?.max);
        dados.ap_fase3_media = formatar(sub3?.media);

        dados.ap_tempo_retorno = formatarIntervalo(acharMarcador(v?.marcadores, /[úu]ltimo.*retorn/i)?.intervalo);

        if (dados.estudos[idx]) {
          dados.estudos[idx].programa = `Simulação de abertura de porta (${setpointAtual})`;
          if (!dados.estudos[idx].tipo) dados.estudos[idx].tipo = baseEst.tipo || 'Carga vidrarias';
        }
      } else if (/queda/i.test(secNome)) {
        dados.tem_queda_energia = true;
        dados.qe_num = `Estudo ${estudoLinha.numero}`;
        dados.qe_res = estudoLinha.resultado || '';
        dados.qe_setpoint = setpointAtual;
        dados.qe_inicio = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /in[íi]cio/i)?.dataHora || v?.dataInicio);
        dados.qe_queda = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /queda/i)?.dataHora);
        dados.qe_primeiro_fora = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /primeiro.*sair|1[ºo].*sair/i)?.dataHora);
        dados.qe_restabelecimento = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /restabelecimento/i)?.dataHora);
        dados.qe_ultimo_retorno = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /[úu]ltimo.*retorn/i)?.dataHora);
        dados.qe_fim = formatarDataHoraValSuite(acharMarcador(v?.marcadores, /fim|final/i)?.dataHora || v?.dataFim);

        const sub1 = v?.subSecoes?.find((s) => /in[íi]cio.*queda/i.test(s.nome)) || v?.subSecoes?.[0];
        const sub2 = v?.subSecoes?.find((s) => /queda.*restabelecimento/i.test(s.nome)) || v?.subSecoes?.[1];
        const sub3 = v?.subSecoes?.find((s) => /estabilizado/i.test(s.nome)) || v?.subSecoes?.[2];

        dados.qe_fase1_min = formatar(sub1?.min);
        dados.qe_fase1_max = formatar(sub1?.max);
        dados.qe_fase1_media = formatar(sub1?.media);

        dados.qe_fase2_min = formatar(sub2?.min);
        dados.qe_fase2_max = formatar(sub2?.max);
        dados.qe_fase2_media = formatar(sub2?.media);

        dados.qe_fase3_min = formatar(sub3?.min);
        dados.qe_fase3_max = formatar(sub3?.max);
        dados.qe_fase3_media = formatar(sub3?.media);

        dados.qe_tempo_retorno = formatarIntervalo(acharMarcador(v?.marcadores, /[úu]ltimo.*retorn/i)?.intervalo);
        dados.qe_tempo_sem_energia = formatarIntervalo(acharMarcador(v?.marcadores, /primeiro.*sair|1[ºo].*sair/i)?.intervalo);

        if (dados.estudos[idx]) {
          dados.estudos[idx].programa = `Simulação de queda de energia (${setpointAtual})`;
          if (!dados.estudos[idx].tipo) dados.estudos[idx].tipo = baseEst.tipo || 'Carga vidrarias';
        }
      } else {
        const tipoEst = baseEst.tipo || (secNome.toLowerCase().includes('vazio') ? 'vazio' : 'carga');
        dados.estudos_24h.push({
          numero: estudoLinha.numero,
          resultado: estudoLinha.resultado || '',
          tipo: tipoEst,
          setpoint: setpointAtual,
          inicio: formatarDataHoraValSuite(acharMarcador(v?.marcadores, /in[íi]cio/i)?.dataHora || v?.dataInicio),
          fim: formatarDataHoraValSuite(acharMarcador(v?.marcadores, /fim|final/i)?.dataHora || v?.dataFim),
          t_min: formatar(v?.globalGeral?.min ?? pdf.estatisticasGlobais?.temperatura?.min),
          t_max: formatar(v?.globalGeral?.max ?? pdf.estatisticasGlobais?.temperatura?.max),
          t_media: formatar(v?.globalGeral?.media ?? pdf.estatisticasGlobais?.temperatura?.media),
        });

        if (dados.estudos[idx]) {
          dados.estudos[idx].programa = `Estudo de 24h - ${setpointAtual}`;
          if (!dados.estudos[idx].tipo) dados.estudos[idx].tipo = baseEst.tipo || 'Carga vidrarias';
        }
      }
    });

    // Consolidar estudos para as tabelas do modelo oficial de Câmara (Tabela 2, 3 e 4)
    const e24Vazio = dados.estudos_24h.find((e) => e.tipo?.toLowerCase()?.includes('vazio'));
    const e24Carga = dados.estudos_24h.find((e) => !e.tipo?.toLowerCase()?.includes('vazio'));

    if (e24Vazio) {
      dados.e24_vazio_num = `Estudo ${e24Vazio.numero}`;
      dados.e24_vazio_res = e24Vazio.resultado;
      dados.e24_vazio_t_min = e24Vazio.t_min ? e24Vazio.t_min + '°C' : '-';
      dados.e24_vazio_t_max = e24Vazio.t_max ? e24Vazio.t_max + '°C' : '-';
      dados.e24_vazio_t_media = e24Vazio.t_media ? e24Vazio.t_media + '°C' : '-';
    } else {
      dados.e24_vazio_num = '-';
      dados.e24_vazio_res = 'N/A';
      dados.e24_vazio_t_min = '-';
      dados.e24_vazio_t_max = '-';
      dados.e24_vazio_t_media = '-';
    }

    if (e24Carga) {
      dados.e24_carga_num = `Estudo ${e24Carga.numero}`;
      dados.e24_carga_res = e24Carga.resultado;
      dados.e24_carga_t_min = e24Carga.t_min ? e24Carga.t_min + '°C' : '-';
      dados.e24_carga_t_max = e24Carga.t_max ? e24Carga.t_max + '°C' : '-';
      dados.e24_carga_t_media = e24Carga.t_media ? e24Carga.t_media + '°C' : '-';
    } else {
      dados.e24_carga_num = '-';
      dados.e24_carga_res = 'N/A';
      dados.e24_carga_t_min = '-';
      dados.e24_carga_t_max = '-';
      dados.e24_carga_t_media = '-';
    }

    if (dados.tem_abertura_porta) {
      if (dados.ap_fase1_min && dados.ap_fase1_min !== '-') dados.ap_fase1_min += '°C';
      if (dados.ap_fase1_max && dados.ap_fase1_max !== '-') dados.ap_fase1_max += '°C';
      if (dados.ap_fase1_media && dados.ap_fase1_media !== '-') dados.ap_fase1_media += '°C';
      if (dados.ap_fase2_min && dados.ap_fase2_min !== '-') dados.ap_fase2_min += '°C';
      if (dados.ap_fase2_max && dados.ap_fase2_max !== '-') dados.ap_fase2_max += '°C';
      if (dados.ap_fase2_media && dados.ap_fase2_media !== '-') dados.ap_fase2_media += '°C';
      if (dados.ap_fase3_min && dados.ap_fase3_min !== '-') dados.ap_fase3_min += '°C';
      if (dados.ap_fase3_max && dados.ap_fase3_max !== '-') dados.ap_fase3_max += '°C';
      if (dados.ap_fase3_media && dados.ap_fase3_media !== '-') dados.ap_fase3_media += '°C';
    } else {
      dados.ap_num = '-';
      dados.ap_res = 'N/A';
      dados.ap_fase1_min = '-'; dados.ap_fase1_max = '-'; dados.ap_fase1_media = '-';
      dados.ap_fase2_min = '-'; dados.ap_fase2_max = '-'; dados.ap_fase2_media = '-';
      dados.ap_fase3_min = '-'; dados.ap_fase3_max = '-'; dados.ap_fase3_media = '-';
    }

    if (dados.tem_queda_energia) {
      if (dados.qe_fase1_min && dados.qe_fase1_min !== '-') dados.qe_fase1_min += '°C';
      if (dados.qe_fase1_max && dados.qe_fase1_max !== '-') dados.qe_fase1_max += '°C';
      if (dados.qe_fase1_media && dados.qe_fase1_media !== '-') dados.qe_fase1_media += '°C';
      if (dados.qe_fase2_min && dados.qe_fase2_min !== '-') dados.qe_fase2_min += '°C';
      if (dados.qe_fase2_max && dados.qe_fase2_max !== '-') dados.qe_fase2_max += '°C';
      if (dados.qe_fase2_media && dados.qe_fase2_media !== '-') dados.qe_fase2_media += '°C';
      if (dados.qe_fase3_min && dados.qe_fase3_min !== '-') dados.qe_fase3_min += '°C';
      if (dados.qe_fase3_max && dados.qe_fase3_max !== '-') dados.qe_fase3_max += '°C';
      if (dados.qe_fase3_media && dados.qe_fase3_media !== '-') dados.qe_fase3_media += '°C';
    } else {
      dados.qe_num = '-';
      dados.qe_res = 'N/A';
      dados.qe_fase1_min = '-'; dados.qe_fase1_max = '-'; dados.qe_fase1_media = '-';
      dados.qe_fase2_min = '-'; dados.qe_fase2_max = '-'; dados.qe_fase2_media = '-';
      dados.qe_fase3_min = '-'; dados.qe_fase3_max = '-'; dados.qe_fase3_media = '-';
    }

    // Umidade Relativa (valores padrão quando sem sensor de umidade)
    dados.tem_umidade = !!dados.tem_umidade;
    dados.sem_umidade = !dados.tem_umidade;
    dados.e24_vazio_ur_min = '-'; dados.e24_vazio_ur_max = '-'; dados.e24_vazio_ur_media = '-';
    dados.e24_carga_ur_min = '-'; dados.e24_carga_ur_max = '-'; dados.e24_carga_ur_media = '-';
    dados.ap_fase1_ur_min = '-'; dados.ap_fase1_ur_max = '-'; dados.ap_fase1_ur_media = '-';
    dados.ap_fase2_ur_min = '-'; dados.ap_fase2_ur_max = '-'; dados.ap_fase2_ur_media = '-';
    dados.ap_fase3_ur_min = '-'; dados.ap_fase3_ur_max = '-'; dados.ap_fase3_ur_media = '-';
    dados.qe_fase1_ur_min = '-'; dados.qe_fase1_ur_max = '-'; dados.qe_fase1_ur_media = '-';
    dados.qe_fase2_ur_min = '-'; dados.qe_fase2_ur_max = '-'; dados.qe_fase2_ur_media = '-';
    dados.qe_fase3_ur_min = '-'; dados.qe_fase3_ur_max = '-'; dados.qe_fase3_ur_media = '-';
  }

  // Tags soltas: {estudo1_t_min} ... {estudoN_f0}
  const camposEstudo =
    (equipamentoId === 'termodesinfectora' || equipamentoId === 'ultrassonica')
      ? ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media', 'f0']
      : equipamentoId === 'camara'
      ? ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media']
      : ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media', 'p_min', 'p_max', 'p_media', 'f0'];

  for (let n = 1; n <= Math.max(60, estudos.length); n++) {
    const e = estudos[n - 1] || {};
    for (const campo of camposEstudo) {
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
        if (val === '' || val === '-') {
          val = '-';
        } else if (!val.includes('°C') && !val.includes('ºC')) {
          val = val + 'ºC';
        }
      }

      dados[`estudo${n}_${campo}`] = val;
    }
    
    // Booleanos para condicional de cada estudo solto
    dados[`estudo${n}_tem_f0`] = !!e.tem_f0;
    dados[`estudo${n}_sem_f0`] = !e.tem_f0;
  }

  return { dados: prepararParaTemplate(dados, equipamentoId), avisos };
}

// Campos que a pessoa digita na tela (origem 'manual')
const camposManuais = (equipamentoId) =>
  Object.entries(CAMPOS)
    .filter(([tag, r]) => r.origem === 'manual' && campoSeAplica(tag, equipamentoId))
    .map(([tag, r]) => ({ tag, rotulo: r.rotulo, padrao: r.padrao }));


const METADATA_CAMPOS_FICHA = [
  // Ficha Técnica / Equipamento
  { tag: 'equipamento_nome', rotulo: 'Nome do Equipamento', categoria: 'Equipamento', celulaPadrao: 'C16', rotuloEsperado: 'Nome do equipamento', dica: 'Ex: Autoclave Hospitalar, Lavadora Termodesinfectora, Estufa' },
  { tag: 'equipamento_fabricante', rotulo: 'Fabricante', categoria: 'Equipamento', celulaPadrao: 'C17', rotuloEsperado: 'Fabricante', dica: 'Ex: CISA, FANEM, Baumer, Steris' },
  { tag: 'equipamento_modelo', rotulo: 'Modelo', categoria: 'Equipamento', celulaPadrao: 'C18', rotuloEsperado: 'Modelo', dica: 'Ex: 104H2PETSSV, 515/2-C' },
  { tag: 'equipamento_serie', rotulo: 'Número de Série', categoria: 'Equipamento', celulaPadrao: 'C19', rotuloEsperado: 'Número de série', dica: 'Número de série gravado na placa de identificação' },
  { tag: 'equipamento_tag', rotulo: 'TAG / Identificação', categoria: 'Equipamento', celulaPadrao: 'C20', rotuloEsperado: 'TAG / Identificação', dica: 'Identificação interna no cliente (ex: TERMO 02, CQL-111, AUT-01)' },
  { tag: 'equipamento_ano', rotulo: 'Ano de Fabricação', categoria: 'Equipamento', celulaPadrao: 'C21', rotuloEsperado: 'Ano de fabricação', dica: 'Ano de fabricação (ex: 2007, 2018, N/C)' },
  { tag: 'equipamento_local', rotulo: 'Local de Instalação / Setor', categoria: 'Equipamento', celulaPadrao: 'C22', rotuloEsperado: 'Local de instalação', dica: 'Setor onde o equipamento está instalado (ex: CME, CQ-Laboratório)' },

  // Identificação do Relatório e Cliente
  { tag: 'numero_relatorio', rotulo: 'Número do Relatório (Ref. LTL)', categoria: 'Identificação', celulaPadrao: 'C4', rotuloEsperado: 'Número do relatório', dica: 'Código do relatório LTL (ex: L14T09L2026-81)' },
  { tag: 'cliente_nome', rotulo: 'Cliente / Razão Social', categoria: 'Identificação', celulaPadrao: 'C6', rotuloEsperado: 'Cliente', dica: 'Nome completo da instituição ou empresa' },
  { tag: 'cliente_endereco', rotulo: 'Endereço do Cliente', categoria: 'Identificação', celulaPadrao: 'C7', opcional: true, dica: 'Endereço da unidade ensaiada' },

  // Condições Ambientais e Observações
  { tag: 'ambiente_temperatura', rotulo: 'Temperatura Ambiente (°C)', categoria: 'Condições', celulaPadrao: 'C24', rotuloEsperado: 'Temperatura ambiente (°C)', dica: 'Temperatura da sala durante os ensaios' },
  { tag: 'ambiente_umidade', rotulo: 'Umidade Relativa (%)', categoria: 'Condições', celulaPadrao: 'C25', rotuloEsperado: 'Umidade relativa (%)', dica: 'Umidade relativa da sala durante os ensaios' },
  { tag: 'comentarios', rotulo: 'Comentários / Observações', categoria: 'Condições', celulaPadrao: 'A99', opcional: true, dica: 'Observações gerais na linha 99 ou final da ficha' },

  // Aprovadores do Cliente
  { tag: 'aprovador1_nome', rotulo: 'Aprovador 1 - Nome', categoria: 'Aprovadores', celulaPadrao: 'A12', dica: 'Nome do primeiro responsável no cliente' },
  { tag: 'aprovador1_resp', rotulo: 'Aprovador 1 - Função/Cargo', categoria: 'Aprovadores', celulaPadrao: 'C12', dica: 'Função ou responsabilidade (ex: Aprovação)' },
  { tag: 'aprovador1_depto', rotulo: 'Aprovador 1 - Setor/Departamento', categoria: 'Aprovadores', celulaPadrao: 'E12', dica: 'Departamento (ex: Engenharia Clínica, CME)' },
  { tag: 'aprovador2_nome', rotulo: 'Aprovador 2 - Nome', categoria: 'Aprovadores', celulaPadrao: 'A13', opcional: true, dica: 'Nome do segundo responsável (se houver)' },
  { tag: 'aprovador2_resp', rotulo: 'Aprovador 2 - Função/Cargo', categoria: 'Aprovadores', celulaPadrao: 'C13', opcional: true, dica: 'Função do segundo responsável' },
  { tag: 'aprovador2_depto', rotulo: 'Aprovador 2 - Setor/Departamento', categoria: 'Aprovadores', celulaPadrao: 'E13', opcional: true, dica: 'Departamento do segundo responsável' },
  { tag: 'aprovador3_nome', rotulo: 'Aprovador 3 - Nome', categoria: 'Aprovadores', celulaPadrao: 'A14', opcional: true, dica: 'Nome do terceiro responsável (se houver)' },
  { tag: 'aprovador3_resp', rotulo: 'Aprovador 3 - Função/Cargo', categoria: 'Aprovadores', celulaPadrao: 'C14', opcional: true, dica: 'Função do terceiro responsável' },
  { tag: 'aprovador3_depto', rotulo: 'Aprovador 3 - Setor/Departamento', categoria: 'Aprovadores', celulaPadrao: 'E14', opcional: true, dica: 'Departamento do terceiro responsável' },
];

module.exports = { CAMPOS, TABELAS, ESTUDOS, montarDados, camposManuais, numeroDoEstudo, normalizar, indexarFicha, celulaDaFicha, valorParaTexto, duracaoPorExtenso, METADATA_CAMPOS_FICHA };
