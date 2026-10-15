// Cada envio de arquivos vira um "job": uma pasta em backend/uploads/<id>/
// com os arquivos + um meta.json. Aqui ficam as funções que leem e processam.
const fs = require('fs');
const path = require('path');
const { PASTA_UPLOADS } = require('./config');
const { lerFicha } = require('./extratores/xlsx');
const { lerPdf } = require('./extratores/pdf');
const { montarDados } = require('./mapping');

const ID_VALIDO = /^[0-9a-f-]{36}$/;

function pastaDoJob(id) {
  if (!ID_VALIDO.test(id)) throw new Error('ID inválido');
  return path.join(PASTA_UPLOADS, id);
}

function lerMeta(id) {
  const arquivo = path.join(pastaDoJob(id), 'meta.json');
  if (!fs.existsSync(arquivo)) return null;
  return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
}

function salvarMeta(id, meta) {
  fs.writeFileSync(path.join(pastaDoJob(id), 'meta.json'), JSON.stringify(meta, null, 2));
}

async function processarJob(id) {
  const meta = lerMeta(id);
  if (!meta) throw new Error('Envio não encontrado');

  const avisos = [];
  const bruto = { pdfs: [], ficha: null };

  // Ficha (Excel)
  let ficha = null;
  if (meta.ficha) {
    try {
      ficha = await lerFicha(meta.ficha.caminho);
      bruto.ficha = { arquivo: meta.ficha.nome, abas: ficha.abas, celulas: ficha.grade };
    } catch (e) {
      avisos.push(`Ficha de Ensaio (${meta.ficha.nome}): não consegui ler — ${e.message}`);
    }
  }

  // PDFs
  const pdfs = [];
  for (const arq of meta.estudos) {
    try {
      const r = await lerPdf(arq.caminho);
      pdfs.push({ 
        nome: arq.nome, 
        matriz: r.matriz, 
        estatisticasGlobais: r.estatisticasGlobais,
        tipoRelatorio: r.tipoRelatorio,
        linhasTexto: r.linhasTexto
      });
      bruto.pdfs.push({
        arquivo: arq.nome,
        paginas: r.paginas,
        linhasDeDados: r.matriz.length,
        textoLinhas: r.linhasTexto,
      });
    } catch (e) {
      avisos.push(`PDF ${arq.nome}: não consegui ler — ${e.message}`);
    }
  }

  const { dados, avisos: avisosMapa } = montarDados({
    ficha,
    pdfs,
    manuais: meta.manuais || {},
    equipamentoId: meta.equipamentoId,
  });
  avisos.push(...avisosMapa);

  // O Anexo A agora é processado via Python COM diretamente no Word gerado (ver server.js)

  // Guarda o bruto em disco (você pode baixar e me mandar para ajustarmos o mapeamento).
  fs.writeFileSync(path.join(pastaDoJob(id), 'bruto.json'), JSON.stringify(bruto, null, 2));

  return { dados, avisos, bruto, arquivos: resumoArquivos(meta) };
}

function resumoArquivos(meta) {
  return {
    estudos: meta.estudos.map((a) => a.nome),
    ficha: meta.ficha?.nome || null,
    anexoA: meta.anexoA?.nome || null,
  };
}

module.exports = { pastaDoJob, lerMeta, salvarMeta, processarJob, resumoArquivos };
