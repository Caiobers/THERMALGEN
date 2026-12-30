// Gera o .docx de um envio: preenche o modelo, junta o Anexo A e tenta o PDF de
// prévia. O Word só aparece como pronto se TODAS as etapas obrigatórias deram certo.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { lerMeta, salvarMeta, processarJob } = require('./jobs');
const { gerarRelatorio } = require('./gerador');
const { prepararParaTemplate } = require('./finalizar');
const { rodarPython } = require('./python');
const { darAcabamento } = require('./acabamento');
const { impressao } = require('./gerado');
const { anexosDe } = require('./arquivos');

const EXTRATORES = path.join(__dirname, 'extratores');

async function gerarJob(id, dadosDaTela, { rascunho = false, semConclusao = false } = {}) {
  const meta = lerMeta(id);
  if (!meta) throw Object.assign(new Error('Envio não encontrado'), { status: 404 });

  const base = dadosDaTela || (await processarJob(id)).dados;
  const dados = prepararParaTemplate(base, meta.equipamentoId);
  if (rascunho && meta.pacote && !dados.testes_limpeza) for (const k of Object.keys(dados)) if (/^teste_/.test(k)) dados[k] = false;
  if (rascunho) dados.conclusao = semConclusao ? '' : '[PENDENTE: a conclusão só sai depois de resolver as pendências]';

  const docx = path.join(cfg.PASTA_SAIDA, `${id}.docx`);
  const pdf = path.join(cfg.PASTA_SAIDA, `${id}.pdf`);
  const parcial = path.join(cfg.PASTA_SAIDA, `${id}.parcial.docx`);
  // Nada de versão antiga sobrando se algo falhar no meio.
  for (const f of [docx, pdf, parcial]) fs.rmSync(f, { force: true });

  const tpl = cfg.TEMPLATES[meta.equipamentoId] || cfg.TEMPLATES.padrao;
  fs.writeFileSync(parcial, gerarRelatorio(tpl, dados));

  const anexos = anexosDe(meta).map((a) => a.caminho);
  if (anexos.some((a) => !fs.existsSync(a))) throw new Error('O arquivo do Anexo A não está mais na pasta deste envio. Envie de novo.');
  try {
    await rodarPython(path.join(EXTRATORES, 'mesclar_anexo.py'), [parcial, ...anexos]);
    darAcabamento(parcial);
  } catch (e) {
    fs.rmSync(parcial, { force: true });
    throw new Error(`Não consegui montar o relatório com o Anexo A: ${e.message}`);
  }
  fs.renameSync(parcial, docx);

  meta.numero_relatorio = dados.numero_relatorio || meta.numero_relatorio;
  meta.equipamento_nome = dados.equipamento_nome || meta.equipamento_nome;
  meta.situacao = rascunho ? 'rascunho' : dados.situacao;
  meta.rascunho = rascunho;
  meta.gerado = { em: new Date().toISOString(), situacao: meta.situacao, rascunho, impressao: impressao(meta) };
  salvarMeta(id, meta);

  const avisos = [];
  try {
    await rodarPython(path.join(EXTRATORES, 'converter_pdf.py'), [docx, pdf]);
  } catch (e) {
    console.warn('Prévia em PDF não gerada:', e.message);
    avisos.push(`O Word foi gerado, mas a prévia em PDF não: ${e.message}`);
  }

  return {
    ok: true,
    situacao: meta.situacao,
    rascunho,
    avisos,
    download: `/api/jobs/${id}/download`,
    previewPdf: fs.existsSync(pdf) ? `/api/jobs/${id}/preview-pdf` : null,
  };
}

module.exports = { gerarJob };
