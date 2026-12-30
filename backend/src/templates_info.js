const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { listarTagsDoTemplate } = require('./gerador');
const { CAMPOS } = require('./mapping');

const EQUIPAMENTOS_INFO = {
  autoclave: {
    nome: 'Autoclave',
    tipo: 'Esterilização a Vapor',
    norma: 'NBR ISO 17665 / RDC 658',
    descricao: 'Esterilização por vapor saturado sob pressão para materiais cirúrgicos e laboratoriais.',
    cor: 'from-indigo-500 to-violet-600',
    status: 'ativo',
    detalhes: 'Gera relatórios com controle de pressão, temperatura e letalidade F0 para ciclos vazio e com carga.'
  },
  peroxido: {
    nome: 'Autoclave de Peróxido',
    tipo: 'Esterilização por Peróxido de Hidrogênio',
    norma: 'Normas citadas na ficha',
    descricao: 'Esterilização a baixa temperatura, com critério por faixa de temperatura.',
    cor: 'from-sky-500 to-indigo-600',
    status: 'ativo',
    detalhes: 'Derivado do modelo de autoclave a vapor, sem F0, pressão, estanqueidade e Bowie & Dick. Usado pelo envio por zip.'
  },
  termodesinfectora: {
    nome: 'Lavadora Termodesinfectora',
    tipo: 'Limpeza e Termodesinfecção',
    norma: 'NBR 16328 / ISO 15883 / RDC 658',
    descricao: 'Desinfecção térmica por calor úmido com detergente enzimático/multienzimático.',
    cor: 'from-emerald-500 to-teal-600',
    status: 'ativo',
    detalhes: 'Controle de ciclos de lavagem e desinfecção com letalidade mínima A0, indicadores de limpeza e detergentes.'
  },
  camara: {
    nome: 'Câmara Térmica / Estufa',
    tipo: 'Estabilidade Térmica',
    norma: 'NBR 16328 / Requisitos ANVISA',
    descricao: 'Controle de estabilidade térmica contínua em Câmaras Frias, Estufas e Freezers.',
    cor: 'from-amber-500 to-orange-600',
    status: 'ativo',
    detalhes: 'Estudos de distribuição térmica 24h, testes de abertura de porta e queda de energia com curvas de recuperação.'
  },
  ultrassonica: {
    nome: 'Lavadora Ultrassônica',
    tipo: 'Limpeza por Cavitação',
    norma: 'NBR 16328 / ISO 15883',
    descricao: 'Limpeza de canulados e instrumentais finos por meio de cavitação acústica.',
    cor: 'from-cyan-500 to-blue-600',
    status: 'ativo',
    detalhes: 'Gera relatórios com ensaios térmicos em câmara vazia e com carga, testes de cavitação (SonoCheck), indicadores de limpeza (Soil Test) e dosagem de detergente enzimático.'
  }
};

function detalharTag(rawTag) {
  const isLoopOpen = rawTag.startsWith('#');
  const isLoopClose = rawTag.startsWith('/');
  const tag = rawTag.replace(/^[#\/]/, '');

  if (isLoopOpen || isLoopClose) {
    let desc = 'Bloco de repetição / condicional do docxtemplater';
    if (tag === 'estudos') desc = 'Iteração sobre cada ensaio/estudo realizado';
    else if (tag === 'programas') desc = 'Iteração sobre a programação do ciclo do equipamento';
    else if (tag === 'aprovadores') desc = 'Iteração sobre os responsáveis do cliente para assinatura';
    else if (tag === 'tem_f0') desc = 'Exibido somente quando o ciclo possui cálculo de letalidade (F0 ou A0)';
    else if (tag === 'sem_f0') desc = 'Exibido se o ciclo não utiliza cálculo de letalidade';
    else if (tag === 'estudos_24h') desc = 'Iteração sobre os estudos de estabilidade térmica 24 horas';
    else if (tag === 'tem_abertura_porta') desc = 'Condicional para exibição do teste de abertura de porta';
    else if (tag === 'tem_queda_energia') desc = 'Condicional para exibição do teste de queda de energia';

    return {
      raw: rawTag,
      tag,
      tipo: 'bloco',
      origem: isLoopOpen ? 'Abertura de Bloco' : 'Fechamento de Bloco',
      categoria: 'Estrutura & Repetição',
      descricao: desc
    };
  }

  if (CAMPOS[tag]) {
    const c = CAMPOS[tag];
    let orig = 'Mapeamento Geral';
    let cat = 'Informações Gerais';
    let desc = c.rotulo || tag;

    if (c.origem === 'xlsx') {
      orig = 'Ficha Excel ' + (c.celula ? `(${c.celula})` : `[${c.rotulo}]`);
      cat = 'Ficha de Ensaio (Excel)';
      desc = c.rotuloEsperado || c.rotulo || `Extraído da célula ${c.celula}`;
    } else if (c.origem === 'manual') {
      orig = 'Entrada Manual na Tela';
      cat = 'Dados Manuais / Certificados';
      desc = c.rotulo || tag;
    } else if (c.origem === 'fixo') {
      orig = 'Fixo Padrão LTL';
      cat = 'Equipe Técnica LTL';
      desc = `Valor padrão LTL: ${c.valor}`;
    } else if (c.origem === 'auto') {
      orig = 'Calculado Automaticamente';
      cat = 'Metadados do Relatório';
      desc = 'Gerado automaticamente pelo sistema';
    }

    return {
      raw: rawTag,
      tag,
      tipo: 'campo',
      origem: orig,
      categoria: cat,
      descricao: desc
    };
  }

  if (tag.startsWith('programa_')) {
    return {
      raw: rawTag,
      tag,
      tipo: 'programa',
      origem: 'Ficha Excel (Ciclos)',
      categoria: 'Programação do Equipamento',
      descricao: 'Parâmetro do programa (nome, setpoint, desinfecção ou secagem)'
    };
  }

  if (['t_min','t_max','t_media','p_min','p_max','p_media','f0','resultado','programa','tipo','numero','data'].includes(tag)) {
    return {
      raw: rawTag,
      tag,
      tipo: 'estudo',
      origem: 'PDFs dos Estudos',
      categoria: 'Estatísticas dos Estudos',
      descricao: 'Valor extraído automaticamente das tabelas dos relatórios do validador'
    };
  }

  if (tag.startsWith('ap_') || tag.startsWith('qe_')) {
    return {
      raw: rawTag,
      tag,
      tipo: 'especial',
      origem: 'Ficha / Anexo Câmara',
      categoria: 'Ensaios Especiais (Câmaras)',
      descricao: tag.startsWith('ap_') ? 'Estudo de recuperação após abertura de porta' : 'Estudo de autonomia por queda de energia'
    };
  }

  return {
    raw: rawTag,
    tag,
    tipo: 'geral',
    origem: 'Sistema / Contexto',
    categoria: 'Outros',
    descricao: 'Tag personalizada do documento'
  };
}

function listarTemplates() {
  const lista = [];

  for (const [id, info] of Object.entries(EQUIPAMENTOS_INFO)) {
    const caminho = cfg.TEMPLATES?.[id];
    const existe = caminho && fs.existsSync(caminho);
    let tagsRaw = [];
    let stats = null;

    if (existe) {
      tagsRaw = listarTagsDoTemplate(caminho);
      const s = fs.statSync(caminho);
      stats = {
        tamanhoBytes: s.size,
        tamanhoFormatado: (s.size / 1024).toFixed(1) + ' KB',
        atualizadoEm: s.mtime.toLocaleDateString('pt-BR') + ' ' + s.mtime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      };
    }

    const tagsDetalhadas = tagsRaw.map(detalharTag);
    const categoriasSet = new Set(tagsDetalhadas.map(t => t.categoria));

    lista.push({
      id,
      ...info,
      arquivo: caminho ? path.basename(caminho) : 'modelo_ultrassonica.docx (pendente)',
      caminhoRelativo: caminho ? path.relative(path.join(__dirname, '..', '..'), caminho) : null,
      existe,
      stats,
      totalTags: tagsDetalhadas.length,
      categorias: [...categoriasSet].sort(),
      tags: tagsDetalhadas
    });
  }

  return lista;
}

function obterCaminhoTemplate(id) {
  const caminho = cfg.TEMPLATES?.[id];
  if (!caminho || !fs.existsSync(caminho)) return null;
  return caminho;
}

module.exports = {
  listarTemplates,
  obterCaminhoTemplate
};
