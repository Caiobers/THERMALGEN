// Diz se o Word que está no disco ainda corresponde aos dados da tela.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { fichasDe, anexosDe } = require('./arquivos');

const ordenado = (v) => {
  if (Array.isArray(v)) return v.map(ordenado);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])]));
  return v;
};

// Resumo de tudo o que entra no relatório. Mudou o resumo, o Word ficou velho.
function impressao(meta) {
  const hash = (a) => (a ? meta.itens?.find((i) => i.id === a.id)?.hash || a.nome : null);
  const base = {
    equipamento: meta.equipamentoId,
    manuais: meta.manuais || {},
    correcoes: meta.correcoes || {},
    ficha: hash(meta.ficha),
    anexoA: hash(meta.anexoA),
    estudos: (meta.estudos || []).map((e) => [e.nome, hash(e)]),
  };
  // Só entram quando existem, para não envelhecer o Word de quem usa uma ficha só.
  if (fichasDe(meta).length > 1) base.fichas = fichasDe(meta).map(hash);
  if (anexosDe(meta).length > 1) base.anexos = anexosDe(meta).map(hash);
  // Endereço que veio do zip, e não digitado: mudou o arquivo, mudou o relatório.
  if (!base.manuais.cliente_endereco && meta.achados?.enderecos?.length) base.enderecos = meta.achados.enderecos.map((e) => [e.nomes, e.valor]);
  if (meta.emBranco?.length) base.emBranco = [...meta.emBranco].sort();
  const ligacoes = Object.entries(meta.escolhas?.ligacoes || {});
  if (Object.keys(meta.escolhas?.programas || {}).length) base.programas = meta.escolhas.programas;
  if (ligacoes.length) base.ligacoes = Object.fromEntries(ligacoes.map(([k, id]) => [k, hash({ id })]));
  return crypto.createHash('sha1').update(JSON.stringify(ordenado(base))).digest('hex');
}

const caminhoDocx = (id) => path.join(cfg.PASTA_SAIDA, `${id}.docx`);

// Relatórios gerados antes desta versão não têm resumo guardado: se os dados
// foram mexidos depois do Word, ele conta como desatualizado.
function fixarGeradoAntigo(meta) {
  if (meta.gerado || !meta.situacao || !fs.existsSync(caminhoDocx(meta.id))) return false;
  const doWord = fs.statSync(caminhoDocx(meta.id)).mtimeMs;
  const doMeta = fs.statSync(path.join(cfg.PASTA_UPLOADS, meta.id, 'meta.json')).mtimeMs;
  meta.gerado = {
    em: new Date(doWord).toISOString(), situacao: meta.situacao, rascunho: !!meta.rascunho,
    impressao: doMeta - doWord > 1000 ? 'antes-da-mudanca' : impressao(meta),
  };
  return true;
}

function situacaoDoWord(meta) {
  if (!meta?.gerado || !fs.existsSync(caminhoDocx(meta.id))) return null;
  const { em, situacao, rascunho, impressao: feita } = meta.gerado;
  return {
    em, situacao, rascunho,
    desatualizado: !!meta.pacote && feita !== impressao(meta),
    download: `/api/jobs/${meta.id}/download`,
    previewPdf: fs.existsSync(path.join(cfg.PASTA_SAIDA, `${meta.id}.pdf`)) ? `/api/jobs/${meta.id}/preview-pdf` : null,
  };
}

module.exports = { impressao, fixarGeradoAntigo, situacaoDoWord };
