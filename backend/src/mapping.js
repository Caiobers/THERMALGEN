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

// "20,0°C" já vem com a unidade; 0,575 é 57,5 % (célula em formato de porcentagem).
function temperaturaAmbiente(v) {
  return /[°º]\s*C/i.test(v) ? v : `${v} °C`;
}
function umidadeAmbiente(v) {
  if (/%/.test(v)) return v;
  const n = Number(String(v).replace(',', '.'));
  if (n > 0 && n <= 1) return `${(n * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} % UR`;
  return `${v} % UR`;
}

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
  revisor_ltl_nome:             { origem: 'manual', rotulo: 'Revisor LTL - Nome', padrao: 'Victor Marques' },
  revisor_ltl_depto:            { origem: 'manual', rotulo: 'Revisor LTL - Departamento', padrao: 'Qualidade' },
  revisor_ltl_resp:             { origem: 'manual', rotulo: 'Revisor LTL - Responsabilidade', padrao: 'Revisão' },

  // ---- 5.1 Condições ambientais ------------------------------------------------
  ambiente_temperatura: { origem: 'xlsx', celula: 'C24', rotuloEsperado: 'Temperatura ambiente (°C)', tratar: temperaturaAmbiente },
  ambiente_umidade:     { origem: 'xlsx', celula: 'C25', rotuloEsperado: 'Umidade relativa (%)', tratar: umidadeAmbiente },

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
    fim: /^criterios de aceitacao/,
  },
  // Resultado dos estudos -> alimenta 5.5 Resumo e as tabelas por estudo
  estudos: {
    cabecalho: 'N° do Estudo',
    colunas: { numero: 'A', programa: 'B', data: 'C', tipo: 'D', resultado: 'E' },
    sufixos: {},
    fim: /^comentarios/,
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
const { acharPrograma } = require('./programas');
const { montarPeroxido } = require('./peroxido');
const { montarCamara } = require('./camara');
const { ligar, outraRodada, semDados } = require('./ligacao');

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

function formatar(numero, casas = ESTUDOS.casasDecimais, maximo = Math.max(casas, 3)) {
  if (numero === null || numero === undefined || Number.isNaN(numero)) return '';
  return Number(numero).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: maximo });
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
    if (def.fim?.test(normalizar(primeira.valor))) break; // já é o título do bloco seguinte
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

// O formulário vem numerado de 1 a 50 e às vezes sobra linha de um ensaio
// anterior. Vale a linha com programa ou dentro da "Quantidade de Estudos".
function separarEstudos(linhas, quantidade) {
  const preenchida = (e) => e.programa || e.data || e.tipo || e.resultado;
  const comPrograma = linhas.some((e) => e.programa);
  const vale = (e) => preenchida(e) && (e.programa || !comPrograma || (quantidade && Number(e.numero) <= quantidade));
  return { validas: linhas.filter(vale), sobras: linhas.filter((e) => preenchida(e) && !vale(e)) };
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
  if (ambTemp) ambTemp = temperaturaAmbiente(ambTemp);

  let ambUmid = get('EN-002');
  if (ambUmid) ambUmid = umidadeAmbiente(ambUmid);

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
    equipamento_ano: get('EQ-006'),
    equipamento_local: get('EQ-007'),

    // Condições ambientais
    ambiente_temperatura: ambTemp,
    ambiente_umidade: ambUmid,

    // Validador / Instrumentos
    calibracao_validador: get('IN-003') ? `${get('IN-001')} ${get('IN-002')} - N.S: ${get('IN-003')}`.trim() : '',
    transdutor_pressao: get('IN-004'),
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
  let pulou = false; // já passou por linha sem preencher
  const cabEstudos = ficha.grade.find(
    (x) => (x.coluna === 1 || x.coluna === 2) && normalizar(x.valor) === 'n do estudo'
  );

  if (cabEstudos) {
    const colNum = cabEstudos.coluna; // coluna do "N° do Estudo" (normalmente 2)
    for (let l = cabEstudos.linha + 1; ; l++) {
      const row = ficha.grade.filter((x) => x.linha === l && x.aba === cabEstudos.aba);
      const celNum = row.find((x) => x.coluna === colNum)?.valor;
      if (!celNum || String(celNum).trim() === '' || String(celNum).includes('[preencher]') || celNum === 'N/C') break;

      // Acabou a tabela: "Comentários Gerais" e o que vem depois não são estudos.
      if (!/^\D{0,12}\d{1,3}\s*[°ºª]?\s*(?:estudo)?$/i.test(String(celNum).trim())) break;
      const m = String(celNum).match(/\d+/);
      const numero = m ? m[0] : String(estudos.length + 1);

      const celTipo = row.find((x) => x.coluna === colNum + 2)?.valor;
      // Linha numerada sem preencher (às vezes oculta): os estudos podem continuar depois dela.
      if (!celTipo || String(celTipo).includes('[preencher]')) { pulou = true; continue; }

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
        ...(pulou ? { depoisDoVazio: true } : {}),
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
  if (valor !== '' && regra.tratar) valor = regra.tratar(valor);
  return valor;
}

// ---- Estudos (ficha + PDFs) -------------------------------------------------
const NOME_FASE_PRINCIPAL = { termodesinfectora: 'Desinfecção', ultrassonica: 'Lavagem', autoclave: 'Esterilização', peroxido: 'Exposição' };

function descobrirTipoPeloNome(nome) {
  const n = normalizar(nome);
  const r = ESTUDOS.tipoPeloNomeDoArquivo.find((x) => n.includes(normalizar(x.contem)));
  return r ? r.tipo : ESTUDOS.tipoPadrao;
}

// Número do estudo: o nome do arquivo e, na falta dele, o nome interno gravado
// pelo software ("09_Termo 02..."), que às vezes fica do ensaio anterior.
const numeroNoNome = (nome) => String(nome || '').match(/^\s*(?:estudo\s*)?0*(\d{1,3})\s*[°ºª]?\s*(?=[_\-.\s])/i)?.[1] || null;
function numeroDoEstudo(pdf) {
  return numeroNoNome(pdf?.nome) || numeroNoNome(pdf?.ensaio?.nome);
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
      i: i < tabelaEstudos.length ? i : -1,
      pdf: pdfs[i],
    }));
  }

  const usados = new Set();
  const pares = tabelaEstudos.map((base, i) => {
    const k = numeros.indexOf(daTabela[i]);
    if (k >= 0) usados.add(k);
    else avisos.push(`Estudo ${base.numero}: está na ficha, mas não veio PDF com esse número.`);
    return { i, pdf: k >= 0 ? pdfs[k] : undefined };
  });
  pdfs.forEach((pdf, k) => {
    if (usados.has(k)) return;
    avisos.push(`${pdf.nome}: PDF do estudo ${numeros[k]}, que não existe na ficha.`);
    pares.push({ i: -1, pdf });
  });
  return pares;
}

// Quando o número não basta: liga por data, programa e carga e dá a cada estudo
// o número do PDF dele, que é o que não se repete entre as fichas.
function parearPorConteudo(fichas, pdfs, escolhidos, avisos) {
  const varias = fichas.length > 1;
  const daFicha = (l) => (varias ? ` da ficha ${l.ficha + 1}` : '');
  const linhas = fichas.flatMap((f, k) => f.estudos.map((e) => ({ ...e, ficha: k, chave: `F${k + 1}-${e.numero}${e.depoisDoVazio ? 'b' : ''}` })));
  const r = ligar(linhas, pdfs, { numeroDoEstudo, escolhidos });
  const numeros = pdfs.map(numeroDoEstudo);
  const unicos = numeros.every(Boolean) && new Set(numeros).size === numeros.length;
  const estudos = [];
  const pares = [];
  const numeroDe = new Map();
  r.pares.forEach(({ linha, pdf }, i) => {
    const numero = !unicos ? String(i + 1) : pdf ? numeroDoEstudo(pdf) : `${linha.numero}${varias ? ` (ficha ${linha.ficha + 1})` : ' (sem PDF)'}`;
    numeroDe.set(linha, numero);
    const { chave, ficha, depoisDoVazio, ...resto } = linha;
    estudos.push({ ...resto, numero, ...(varias ? { ficha: ficha + 1 } : {}), ...(numero !== linha.numero || varias ? { numero_ficha: linha.numero } : {}) });
    pares.push({ i, pdf });
  });
  if (unicos) pares.sort((a, b) => (a.pdf ? Number(numeroDoEstudo(a.pdf)) : 1e6 + a.i) - (b.pdf ? Number(numeroDoEstudo(b.pdf)) : 1e6 + b.i));
  for (const pdf of r.semLinha) {
    const n = numeroDoEstudo(pdf);
    pares.push({ i: -1, pdf, numero: unicos ? n : `${n || '?'} (sem ficha)` });
    avisos.push(`${pdf.nome}: não achei na ficha um estudo com a data, o programa e a carga deste PDF.`);
  }
  for (const l of r.faltam) avisos.push(`Estudo ${l.numero}${daFicha(l)}: está na ficha, mas não veio PDF com a data e o programa dele.`);
  if (r.sobras.length) avisos.push(`Linhas da ficha fora do ensaio: ${r.sobras.map((l) => `${l.numero}${daFicha(l)}`).join(', ')} (sem programa, sem data e sem PDF próprio).`);
  const pdfDe = (p) => ({ id: p.id, nome: p.nome, data: p.ensaio?.data || null, produto: [p.ensaio?.produto, p.valsuite?.secaoTexto].filter(Boolean).join(' · ').replace(/_/g, ' ') });
  // A pergunta da ordem continua na tela, com todas as linhas, depois de respondida.
  const semEscolha = Object.keys(escolhidos).length ? ligar(linhas, pdfs, { numeroDoEstudo }).porOrdem : [];
  const naOrdem = [...semEscolha, ...r.porOrdem.filter((x) => !semEscolha.some((y) => y.linha === x.linha)).map((x) => ({ ...x, grupo: `r${x.grupo}` }))]
    .map((x) => ({ ...x, pdf: r.pares.find((y) => y.linha === x.linha)?.pdf })).filter((x) => x.pdf);
  return {
    pares, estudos,
    ligacao: {
      porOrdem: naOrdem.map(({ linha, pdf, grupo }) => ({ chave: linha.chave, grupo, ficha: linha.ficha + 1, numero_ficha: linha.numero, numero: numeroDe.get(linha), pdf: pdfDe(pdf) })),
      duvidas: r.duvidas.map(({ linha, candidatos }) => ({
        chave: linha.chave, ficha: linha.ficha + 1, numero_ficha: linha.numero, numero: numeroDe.get(linha),
        programa: linha.programa, data: linha.data, tipo: linha.tipo, candidatos: candidatos.map(pdfDe),
      })),
    },
  };
}

function montarEstudos(tabelas, pares, avisos, equipamentoId) {
  const lista = [];

  for (let i = 0; i < pares.length; i++) {
    const { pdf } = pares[i];
    const base = tabelas.estudos[pares[i].i] || {};
    const numero = base.numero || pares[i].numero || (pdf && numeroDoEstudo(pdf)) || String(i + 1);
    let est = null;

    if (pdf) {
      let tempSetPoint = ESTUDOS.temperaturaExposicao;
      if (base.programa && tabelas.programas) {
        const prog = acharPrograma(base.programa, tabelas.programas, (p) => p.nome);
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
      ...(pdf?.id ? { arquivo_id: pdf.id } : {}),
      ...(base.ficha ? { ficha: base.ficha } : {}),
      ...(base.numero_ficha ? { numero_ficha: base.numero_ficha } : {}),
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
    if (['camara', 'ultrassonica', 'peroxido'].includes(equipamentoId)) {
      item.f0 = '-';
      item.tem_f0 = false;
      item.sem_f0 = true;
    }

    // Campos de pressão são exclusivos da Autoclave (não aplicáveis para Lavadora nem Câmara)
    if (equipamentoId === 'autoclave') {
      item.p_min = formatar(est?.pressao?.min, 2, 4) || '-';
      item.p_max = formatar(est?.pressao?.max, 2, 4) || '-';
      item.p_media = formatar(est?.pressao?.media, 2, 4) || '-';
    }

    lista.push(item);
  }
  // O PDF omite o zero final ("2,131"): no quadro as pressões têm as mesmas casas.
  // Estudo exportado só com 2 casas fica com 2, sem precisão que o PDF não tem.
  const pressoes = ['p_min', 'p_max', 'p_media'];
  const casas = (v) => (/^-?\d+,\d+$/.test(v || '') ? v.split(',')[1].length : 0);
  const maior = Math.max(0, ...lista.flatMap((e) => pressoes.map((c) => casas(e[c]))));
  for (const e of lista) {
    const alvo = Math.max(...pressoes.map((c) => casas(e[c]))) > 2 ? maior : 2;
    for (const c of pressoes) if (casas(e[c])) e[c] += '0'.repeat(Math.max(0, alvo - casas(e[c])));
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
function materialDoPrograma(nome, tabelas, pares, manuais) {
  const chave = acharPrograma(nome, Object.keys(manuais?.materiais || {}).filter((k) => manuais.materiais[k]));
  const digitado = (chave && manuais.materiais[chave]) || manuais?.material_lavado;
  if (digitado) return digitado;
  const achados = [];
  tabelas.estudos.forEach((e, i) => {
    if (acharPrograma(e.programa, tabelas.programas, (p) => p.nome)?.nome !== nome) return;
    const daFicha = String(e.tipo || '').match(/^carga\s+(.+)$/i);
    const doPdf = String(pares.find((x) => x.i === i)?.pdf?.ensaio?.produto || '').match(/(?:^|\|)\s*(?:com\s+)?carga\s+([^|]+)$/i);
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
  peroxido: /^(calibracao_|indicador_limpeza|detergente_|criterios_aceitacao_texto$|material_lavado$|soil_test_|sono_check_|transdutor_pressao$|f0_minimo|a0_temperatura)/,
  camara: /^(calibracao_|indicador_|integrador_|detergente_|material_lavado$|soil_test_|sono_check_|transdutor_pressao$|f0_minimo|a0_temperatura)/,
  ultrassonica: /^(calibracao_|indicador_micro_|integrador_quimico_|indicador_limpeza|detergente_multi_|criterios_aceitacao_texto$|transdutor_pressao$|f0_minimo|a0_temperatura)/,
};
const campoSeAplica = (tag, equipamentoId) => !CAMPOS_FORA[equipamentoId]?.test(tag);

// ---- Uma ou mais fichas -------------------------------------------------------
function lerUmaFicha(ficha, avisos) {
  const idx = indexarFicha(ficha);
  const codigos = detectarFormatoFicha(idx) === 'codigos' ? extrairDadosFichaCodigos(idx) : null;
  const f = { nome: ficha.nome || '', idx, codigos };
  const c46 = celulaDaFicha(idx, 'C46')?.valor;
  if (codigos) {
    f.programas = codigos.programas;
    f.estudos = codigos.estudos;
  } else {
    const qtd = Number(valorParaTexto(c46)) || null;
    f.programas = lerTabela(idx, TABELAS.programas, 'programas', avisos);
    const { validas, sobras } = separarEstudos(lerTabela(idx, TABELAS.estudos, 'estudos', avisos), qtd);
    f.estudos = validas;
    if (sobras.length) avisos.push(`Linhas da ficha fora do ensaio: ${sobras.map((e) => e.numero).join(', ')} (sem programa e além da quantidade de estudos).`);
  }
  f.quantidade = /^\d+$/.test(String(c46 ?? '')) ? Number(c46) : null;
  return f;
}

// "Patrimônio e NS do Transdutor de Pressão", na ficha que não tem códigos
function transdutorPeloRotulo(ficha) {
  for (const c of ficha.grade) {
    const t = normalizar(c.valor);
    if (c.coluna > 2 || !/transdutor/.test(t) || !/pressao/.test(t) || /certificado|calibra/.test(t)) continue;
    const v = ficha.grade.filter((x) => x.aba === c.aba && x.linha === c.linha && x.coluna > c.coluna && normalizar(x.valor) !== t) // célula mesclada repete o rótulo
      .sort((a, b) => a.coluna - b.coluna)[0];
    if (v && !naoInformado(v.valor)) return valorParaTexto(v.valor);
  }
  return '';
}
const naoInformado = (v) => /^(|-|n ?a|n ?c|nao consta|nao aplicavel|nao informado|lxxtxxl2026 xxx)$/.test(normalizar(v));

const primeiraData = (f) => Math.min(...f.estudos.map((e) => e.data_ts ?? Infinity));
const mesmo = (a, b) => normalizar(a).replace(/ /g, '') === normalizar(b).replace(/ /g, '');

// O valor de cada campo da tela, lido de uma ficha.
function camposDaFicha(f, ctx, avisos) {
  const r = {};
  const c = { ...ctx, ficha: f?.idx || null };
  for (const [tag, regra] of Object.entries(CAMPOS)) {
    if (!campoSeAplica(tag, ctx.equipamentoId)) continue;
    const cel = ctx.customMapeamento?.[tag];
    const digitado = regra.origem === 'manual' && String(ctx.manuais[tag] ?? '').trim();
    if (cel) r[tag] = resolverCampo(tag, { ...regra, origem: 'xlsx', celula: String(cel).toUpperCase().trim(), rotuloEsperado: null }, c, avisos);
    else if (digitado) r[tag] = digitado;
    else if (f?.codigos && tag in f.codigos.campos) r[tag] = f.codigos.campos[tag] || (tag === 'transdutor_pressao' ? transdutorPeloRotulo(f.idx) : '');
    else r[tag] = resolverCampo(tag, regra, c, avisos) || (tag === 'transdutor_pressao' && f ? transdutorPeloRotulo(f.idx) : '');
  }
  if (!r.sistema_validador && f && !f.codigos) {
    r.sistema_validador = ['C41', 'C42'].map((x) => valorParaTexto(celulaDaFicha(f.idx, x)?.valor)).filter(Boolean).join(' / ');
  }
  return r;
}

// A primeira ficha manda; a outra completa o que falta. Valor diferente nas duas
// não é escolhido em silêncio: volta em `diferencas` para a pessoa decidir.
function juntarCampos(listas, nomes = []) {
  const [base, ...outras] = listas;
  const dados = { ...base };
  const veioDe = {}; // tag -> ficha de onde saiu o valor usado
  const diferencas = [];
  const aprovadores = [1, 2, 3].map((n) => `aprovador${n}_nome`);
  outras.forEach((o, k) => {
    const i = k + 1;
    const divergiu = (tag, outro, mais) => diferencas.push({ tag, usado: dados[tag], outro, origens: [nomes[veioDe[tag] || 0], nomes[i]], ...(mais ? { mais } : {}) });
    if (aprovadores.every((t) => naoInformado(dados[t]))) {
      for (const t of Object.keys(o)) if (/^aprovador/.test(t)) { dados[t] = o[t]; veioDe[t] = i; }
    }
    for (const t of aprovadores) {
      if (naoInformado(o[t]) || aprovadores.some((x) => mesmo(dados[x], o[t]))) continue;
      const n = t.match(/\d/)[0];
      const cargo = (d, m) => ({ aprovador1_resp: d[`aprovador${m}_resp`] || '', aprovador1_depto: d[`aprovador${m}_depto`] || '' });
      divergiu('aprovador1_nome', o[t], [cargo(dados, 1), cargo(o, n)]);
    }
    for (const [tag, v] of Object.entries(o)) {
      if (/^aprovador/.test(tag) || ['auto', 'fixo'].includes(CAMPOS[tag].origem) || naoInformado(v)) continue;
      if (naoInformado(dados[tag])) { dados[tag] = v; veioDe[tag] = i; }
      else if (mesmo(dados[tag], v)) continue;
      else if (tag === 'comentarios') dados[tag] = `${dados[tag]}\n${v}`;
      else divergiu(tag, v);
    }
  });
  return { dados, diferencas };
}

// ---- Função principal -------------------------------------------------------
// `fichas` são as fichas que se complementam; `ficha` é o caso comum, de uma só.
function montarDados({ ficha, fichas, pdfs, manuais = {}, equipamentoId, customMapeamento = {}, correcoes = {}, escolhas = {}, achados }) {
  const avisos = [];
  const lidas = (fichas?.length ? fichas : ficha ? [ficha] : []).map((f) => lerUmaFicha(f, avisos));
  if (lidas.length > 1) lidas.sort((a, b) => (primeiraData(a) === primeiraData(b) ? 0 : primeiraData(a) - primeiraData(b)));
  const fichaIdx = lidas[0]?.idx || null;
  const varias = lidas.length > 1;

  const tabelas = { programas: [], estudos: [] };
  const diferencas = [];
  for (const p of lidas.flatMap((f, i) => f.programas.map((x) => ({ ...x, de: i })))) {
    const iguais = tabelas.programas.filter((x) => mesmo(x.nome, p.nome));
    if (varias && iguais.some((x) => ['temperatura', 'tempo_exposicao', 'tempo_secagem'].every((k) => mesmo(x[k], p[k])))) continue;
    if (varias && iguais.length) {
      const como = (x) => [x.temperatura, x.tempo_exposicao, x.tempo_secagem].filter((v) => v && v !== '-').join(', ') || 'sem valores';
      diferencas.push({ programa: p.nome, opcoes: [iguais[0], p].map((x) => ({ valor: String(x.de + 1), rotulo: como(x), origem: lidas[x.de].nome })) });
    }
    tabelas.programas.push(p);
  }
  // Programa repetido com valores diferentes: fica o da ficha que a pessoa escolheu
  tabelas.programas = tabelas.programas.filter((p) => {
    const de = escolhas.programas?.[p.nome];
    return !['1', '2', '3'].includes(de) || String(p.de + 1) === de || !tabelas.programas.some((x) => mesmo(x.nome, p.nome) && String(x.de + 1) === de);
  }).map(({ de, ...p }) => p);

  let pares;
  let ligacao = { porOrdem: [], duvidas: [] };
  if (varias || (lidas.length && outraRodada(lidas[0].estudos, pdfs, numeroDoEstudo))) {
    ({ pares, ligacao, estudos: tabelas.estudos } = parearPorConteudo(lidas, pdfs, escolhas.ligacoes || {}, avisos));
  } else {
    // Linha solta depois das linhas em branco, sem programa, sem data e sem PDF, é resto do formulário.
    const comPdf = new Set(pdfs.map(numeroDoEstudo));
    tabelas.estudos = (lidas[0]?.estudos || []).filter((e) => !(e.depoisDoVazio && semDados(e) && !comPdf.has(String(e.numero).replace(/^0+/, ''))))
      .map(({ depoisDoVazio, ...e }) => e);
    pares = parearEstudos(tabelas.estudos, pdfs, avisos);
  }
  const semProgramaNemData = pares.filter((x) => x.i >= 0 && x.pdf && semDados(tabelas.estudos[x.i])).map((x) => tabelas.estudos[x.i].numero);

  const estudosOriginais = Object.fromEntries(tabelas.estudos.map((e) => [e.numero, { programa: e.programa, data: e.data, tipo: e.tipo, resultado: e.resultado }]));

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

  const nomes = lidas.map((f) => f.nome);
  const lerCampos = (c, av) => juntarCampos((lidas.length ? lidas : [null]).map((f, i) => camposDaFicha(f, c, i ? [] : av)), nomes);
  Object.assign(dados, lerCampos(ctx, avisos).dados);
  // As diferenças são as dos arquivos, com ou sem resposta da pessoa.
  const original = lerCampos({ ...ctx, manuais: {} }, []);
  diferencas.push(...original.diferencas);

  // O que a ficha deixou vazio e outro arquivo do zip traz.
  const origens = {};
  const completar = (tag, achado) => {
    if (!achado?.valor || !['', '-', CAMPOS[tag].padrao].includes(String(dados[tag] ?? '').trim())) return;
    dados[tag] = achado.valor;
    origens[tag] = achado.origem;
  };
  if (achados) ['numero_relatorio', 'cliente_nome'].forEach((tag) => completar(tag, achados[tag]));

  for (const [tag, valor] of Object.entries(correcoes.campos || {})) {
    if (campoSeAplica(tag, equipamentoId)) dados[tag] = String(valor ?? '').trim();
  }

  if (achados) {
    const doCliente = require('./ingestao/identificacao').enderecosDoCliente(achados.enderecos, dados.cliente_nome);
    if (doCliente.length === 1) completar('cliente_endereco', doCliente[0]); // com dois, a pessoa escolhe
    for (const tag of Object.keys(origens)) if (correcoes.campos?.[tag]) delete origens[tag];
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
      programa_material: materialDoPrograma(p.nome, tabelas, pares, manuais),
    };
  });

  // Sistema validador e sensores: da ficha e dos próprios PDFs.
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

  // F0 mínimo: o que o ValSuite usou no "Relatório de validação"
  if (equipamentoId === 'autoclave' && !dados.f0_minimo_requerido) {
    const minimos = [...new Set(pdfs.map((p) => p.estatisticasGlobais?.letalidadeDetalhe).filter((d) => d?.tipo === 'F0' && d.minimoExigido).map((d) => d.minimoExigido))];
    if (minimos.length === 1) dados.f0_minimo_requerido = formatar(minimos[0]);
    else if (minimos.length) avisos.push(`F0 mínimo: os PDFs usam valores diferentes (${minimos.map((m) => formatar(m)).join('; ')} minutos).`);
  }

  // Estudos
  const estudos = montarEstudos(tabelas, pares, avisos, equipamentoId);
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
    const doAnexo = [...new Set(Object.values(manuais.materiais || {}).filter(Boolean))].join(' / ');
    dados.material_lavado = manuais.material_lavado || dados.material_lavado || doAnexo;
    // 5. Ajuste no tipo dos estudos com Carga (ex: "Carga Mista")
    if (dados.estudos && dados.material_lavado) {
      dados.estudos.forEach((e) => {
        if (e.tipo && e.tipo.trim().toLowerCase() === 'carga') {
          e.tipo = `Carga ${dados.material_lavado}`;
        }
      });
    }
  }

  if (equipamentoId === 'peroxido') montarPeroxido({ dados, tabelas, pdfs, escolhido: manuais.criterio_faixas, ficha: ['C36', 'C37', 'C38', 'C39'].map((c) => valorParaTexto(celulaDaFicha(fichaIdx, c)?.valor)), avisos });
  if (equipamentoId === 'camara') montarCamara({ dados, tabelas, pdfs, escolhido: manuais.criterio_faixas, textoCriterio: [valorParaTexto(celulaDaFicha(fichaIdx, 'C37')?.valor), valorParaTexto(celulaDaFicha(fichaIdx, 'C39')?.valor)].filter((t) => t && !/^n\/?a$/i.test(t)), avisos, formatar });

  // Tags soltas: {estudo1_t_min} ... {estudoN_f0}
  const camposEstudo =
    ['termodesinfectora', 'ultrassonica', 'peroxido'].includes(equipamentoId)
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

  return {
    dados: prepararParaTemplate(dados, equipamentoId), avisos, ligacao, diferencas, semProgramaNemData, original: original.dados, estudosOriginais, origens,
    fichasLidas: lidas.map((f) => ({ nome: f.nome, quantidade: f.quantidade, estudos: f.estudos.filter((e) => e.programa || e.resultado || e.data).length })),
  };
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

module.exports = { CAMPOS, TABELAS, ESTUDOS, montarDados, camposManuais, numeroDoEstudo, numeroNoNome, separarEstudos, normalizar, indexarFicha, celulaDaFicha, valorParaTexto, duracaoPorExtenso, METADATA_CAMPOS_FICHA };
