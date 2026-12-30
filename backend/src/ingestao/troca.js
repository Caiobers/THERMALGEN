// Troca do zip: o que a pessoa preencheu continua, e o que mudou nos arquivos
// volta para conferência.
const { montarDados } = require('../mapping');

const partes = (c) => (Array.isArray(c) ? c : c.split('.'));
const ler = (obj, caminho) => partes(caminho).reduce((o, k) => o?.[k], obj);
const limpo = (v) => (v === null || v === undefined || ['', '-', 'LXXTXXL2026-XXX'].includes(String(v).trim()) || /^\[/.test(String(v)) ? '' : String(v).trim());
const igual = (a, b) => limpo(a).toLowerCase().replace(/\s+/g, ' ') === limpo(b).toLowerCase().replace(/\s+/g, ' ');

const ROTULOS = {
  numero_relatorio: 'Número do relatório', cliente_nome: 'Cliente', cliente_endereco: 'Endereço do cliente',
  equipamento_nome: 'Equipamento', equipamento_fabricante: 'Fabricante', equipamento_modelo: 'Modelo', equipamento_serie: 'Número de série',
  equipamento_tag: 'TAG', equipamento_ano: 'Ano de fabricação', equipamento_local: 'Local de instalação',
  ambiente_temperatura: 'Temperatura ambiente', ambiente_umidade: 'Umidade relativa', sistema_validador: 'Sistema validador',
  certificado_validador: 'Certificado do validador', a0_temperatura_minima: 'A0 conta a partir de (°C)', revisor_ltl_nome: 'Revisor (LTL)',
  comentarios: 'Comentários', aprovador1_nome: 'Responsável no cliente', material_lavado: 'Material lavado',
  f0_minimo_requerido: 'F0 mínimo requerido', transdutor_pressao: 'Transdutor de pressão', calibracao_transdutor: 'Certificado do transdutor',
};

// O que os arquivos dizem, sem nada do que foi digitado.
// `automatico` é o meta já preparado com os ajustes vazios.
function valoresDosArquivos(automatico, { fichas, pdfs }) {
  const { dados } = montarDados({
    fichas, escolhas: automatico.escolhas || {}, pdfs: structuredClone(pdfs), manuais: automatico.manuais, equipamentoId: automatico.equipamentoId, correcoes: {}, achados: automatico.achados,
  });
  return { dados, materiais: automatico.manuais.materiais || {} };
}

function caminhosDigitados(ajustes = {}) {
  const r = [];
  for (const [k, v] of Object.entries(ajustes.correcoes?.campos || {})) r.push({ caminho: ['correcoes', 'campos', k], v, rotulo: ROTULOS[k] || k, arquivo: (a) => a.dados[k] });
  for (const [n, e] of Object.entries(ajustes.correcoes?.estudos || {})) {
    for (const [k, v] of Object.entries(e || {})) r.push({ caminho: ['correcoes', 'estudos', n, k], v, rotulo: `Estudo ${n}: ${k}`, arquivo: (a) => a.dados.estudos.find((x) => String(x.numero) === n)?.[k] });
  }
  for (const [k, v] of Object.entries(ajustes.manuais || {})) {
    if (k === 'materiais') for (const [m, t] of Object.entries(v || {})) r.push({ caminho: ['manuais', 'materiais', m], v: t, rotulo: `Material lavado no programa ${m}`, arquivo: (a) => a.materiais[m] });
    else if (v === null || typeof v !== 'object') r.push({ caminho: ['manuais', k], v, rotulo: ROTULOS[k] || k, arquivo: (a) => a.dados[k] });
  }
  return r.filter((x) => limpo(x.v));
}

// Valor digitado antes x valor novo que chegou no zip.
function acharConflitos(ajustes, antes, depois, anteriores = []) {
  return caminhosDigitados(ajustes).flatMap(({ caminho, v, rotulo, arquivo }) => {
    const novo = arquivo(depois);
    const jaHavia = anteriores.some((c) => c.caminho.join('.') === caminho.join('.') && igual(c.novo, novo));
    if (!limpo(novo) || igual(novo, v) || (igual(novo, arquivo(antes)) && !jaHavia)) return [];
    return [{ caminho, rotulo, novo: limpo(novo) }];
  });
}

const numeroNoZip = (nome) => String(nome || '').match(/L\d{2}T\d{2}L\d{4}-\d+/i)?.[0];

// Sinais de que o zip novo é de outro equipamento.
function sinaisDeOutro(metaAntes, antes, metaDepois, depois) {
  const pares = [
    ['Número de série', antes.dados.equipamento_serie, depois.dados.equipamento_serie],
    ['TAG', antes.dados.equipamento_tag, depois.dados.equipamento_tag],
    ['Cliente', antes.dados.cliente_nome, depois.dados.cliente_nome],
    ['Número do relatório', antes.dados.numero_relatorio, depois.dados.numero_relatorio],
    ['Relatório no nome do zip', numeroNoZip(metaAntes.zipNome), numeroNoZip(metaDepois.zipNome)],
    ['Tipo de equipamento', metaAntes.equipamentoDetectado?.escolhido, metaDepois.equipamentoDetectado?.escolhido],
  ];
  return pares.filter(([, a, b]) => limpo(a) && limpo(b) && !igual(a, b)).map(([r, a, b]) => `${r}: era ${limpo(a)}, agora ${limpo(b)}`);
}

const TODAS = 'todas'; // escolha de usar juntas todas as fichas (ou todos os Anexos A)

// As escolhas guardam o id do arquivo; no zip novo o mesmo arquivo tem outro id.
function levarEscolhas(escolhas = {}, itensAntes, itensDepois) {
  const novoId = (id) => {
    const h = itensAntes.find((i) => i.id === id)?.hash;
    return h && itensDepois.find((i) => i.hash === h && !i.repetidoDe)?.id;
  };
  // "Usar todas juntas" só continua valendo se os arquivos forem os mesmos.
  const hashes = (itens, tipo) => itens.filter((i) => i.tipo === tipo && !i.repetidoDe && !i.reprovado).map((i) => i.hash).sort().join();
  const r = {};
  for (const [k, v] of Object.entries(escolhas)) {
    if (['cargas', 'programas', 'tecnico'].includes(k)) r[k] = v;
    else if (v === TODAS) { if (hashes(itensAntes, k) === hashes(itensDepois, k)) r[k] = v; }
    else if (['estudos', 'ligacoes'].includes(k)) r[k] = Object.fromEntries(Object.entries(v || {}).map(([n, id]) => [n, novoId(id)]).filter(([, id]) => id));
    else if (novoId(v)) r[k] = novoId(v);
  }
  return r;
}

// Só continua conferido o que ficou exatamente igual.
function levarConfirmacoes(confirmados = [], antes, depois, anexoMudou) {
  const valor = (p) => JSON.stringify(p.campo?.valor ?? null);
  return confirmados.filter((c) => {
    const a = antes.find((p) => p.chave === c);
    const d = depois.find((p) => p.chave === c);
    return a && d && valor(a) === valor(d) && !(anexoMudou && /^anexo_/.test(d.codigo));
  });
}

module.exports = { numeroNoZip, valoresDosArquivos, acharConflitos, sinaisDeOutro, levarEscolhas, levarConfirmacoes, ler, igual, limpo, TODAS };
