// Cada envio de arquivos vira um "job": uma pasta em backend/uploads/<id>/
// com os arquivos + um meta.json. Aqui ficam as funções que leem e processam.
const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const { PASTA_UPLOADS } = require('./config');
const { fichasDe } = require('./arquivos');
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

function formatarBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function extrairImagensAnexoA(jobId, caminhoAnexo) {
  if (!caminhoAnexo || !fs.existsSync(caminhoAnexo)) return [];

  try {
    const zip = new PizZip(fs.readFileSync(caminhoAnexo));

    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (!relsFile) return [];
    const relsXml = relsFile.asText();

    const relMatches = [...relsXml.matchAll(/<Relationship\s+([^>]+)>/g)];
    const mediaMap = {};
    for (const match of relMatches) {
      const attrs = match[1];
      const idMatch = attrs.match(/Id="([^"]+)"/);
      const targetMatch = attrs.match(/Target="([^"]+)"/);
      const typeMatch = attrs.match(/Type="([^"]+)"/);
      if (idMatch && targetMatch) {
        const rId = idMatch[1];
        const target = targetMatch[1];
        const isImage = (typeMatch && typeMatch[1].includes('image')) || /\.(png|jpe?g|gif|bmp|webp|tiff?|emf|wmf)$/i.test(target);
        if (isImage) {
          mediaMap[rId] = target;
        }
      }
    }

    const docFile = zip.file('word/document.xml');
    const docXml = docFile ? docFile.asText() : '';

    const pastaImagens = path.join(pastaDoJob(jobId), 'anexo_imagens');
    fs.mkdirSync(pastaImagens, { recursive: true });

    const imagens = [];
    const nomesVistos = new Set();

    for (const [rId, target] of Object.entries(mediaMap)) {
      // Prioriza imagens que estão referenciadas no documento
      if (docXml && !docXml.includes(`"${rId}"`)) {
        continue;
      }

      const rawBase = path.basename(target.replace(/\\/g, '/'));
      let decodedBase = rawBase;
      try {
        decodedBase = decodeURIComponent(rawBase);
      } catch (e) {}
      const cleanName = path.basename(decodedBase);

      if (nomesVistos.has(cleanName)) continue;
      nomesVistos.add(cleanName);

      let zFile = zip.file(`word/media/${rawBase}`) || zip.file(`word/media/${cleanName}`) || zip.file(target);
      if (!zFile) {
        const targetLower = cleanName.toLowerCase();
        for (const fname in zip.files) {
          if (fname.startsWith('word/media/') && fname.toLowerCase().endsWith(targetLower)) {
            zFile = zip.files[fname];
            break;
          }
        }
      }

      if (zFile) {
        const buffer = zFile.asNodeBuffer();
        const caminhoDestino = path.join(pastaImagens, cleanName);
        fs.writeFileSync(caminhoDestino, buffer);

        const ext = path.extname(cleanName).toLowerCase();
        const tipoMime = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.gif': 'image/gif',
          '.bmp': 'image/bmp',
          '.webp': 'image/webp',
          '.emf': 'image/x-emf',
          '.wmf': 'image/x-wmf',
        }[ext] || 'image/jpeg';

        imagens.push({
          id: rId,
          nome: cleanName,
          tamanhoBytes: buffer.length,
          tamanhoFormatado: formatarBytes(buffer.length),
          tipo: tipoMime,
          url: `/api/jobs/${jobId}/anexo-imagem/${encodeURIComponent(cleanName)}`,
        });
      }
    }

    return imagens;
  } catch (err) {
    console.error(`Erro ao extrair imagens do Anexo A para job ${jobId}:`, err);
    return [];
  }
}

async function processarJob(id) {
  const meta = lerMeta(id);
  if (!meta) throw new Error('Envio não encontrado');

  const avisos = [];
  const bruto = { pdfs: [], ficha: null };

  // Ficha (Excel)
  const fichas = [];
  for (const arq of fichasDe(meta)) {
    try {
      const f = await lerFicha(arq.caminho);
      fichas.push({ ...f, nome: arq.nome });
      bruto.ficha ||= { arquivo: arq.nome, abas: f.abas, celulas: f.grade };
    } catch (e) {
      avisos.push(`Ficha de Ensaio (${arq.nome}): não consegui ler — ${e.message}`);
    }
  }
  const ficha = fichas[0] || null;

  // PDFs
  const pdfs = [];
  for (const arq of meta.estudos) {
    try {
      const r = await lerPdfGuardado(arq.caminho);
      pdfs.push({
        id: arq.id,
        nome: arq.nome, 
        matriz: r.matriz, 
        estatisticasGlobais: r.estatisticasGlobais,
        tipoRelatorio: r.tipoRelatorio,
        linhasTexto: r.linhasTexto,
        // sem isto a câmara perde abertura de porta, queda de energia e sensores
        valsuite: r.valsuite,
        fases: r.fases,
        ensaio: r.ensaio,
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

  const { dados, avisos: avisosMapa, ...leitura } = montarDados({
    fichas,
    pdfs,
    manuais: meta.manuais || {},
    equipamentoId: meta.equipamentoId,
    customMapeamento: meta.mapeamento || {},
    correcoes: meta.correcoes || {},
    escolhas: meta.escolhas || {},
    achados: meta.achados,
  });
  avisos.push(...avisosMapa);

  // Extrai imagens do Anexo A para pré-visualização no pré-validador
  let anexoImagens = [];
  if (meta.anexoA && fs.existsSync(meta.anexoA.caminho)) {
    anexoImagens = extrairImagensAnexoA(id, meta.anexoA.caminho);
  }
  dados.anexoImagens = anexoImagens;

  if (dados.numero_relatorio && dados.numero_relatorio !== meta.numero_relatorio) {
    meta.numero_relatorio = dados.numero_relatorio;
    salvarMeta(id, meta);
  }

  // Guarda o bruto em disco
  fs.writeFileSync(path.join(pastaDoJob(id), 'bruto.json'), JSON.stringify(bruto, null, 2));

  return { dados, avisos, bruto, ficha, fichas, leitura, pdfs, arquivos: resumoArquivos(meta), anexoImagens };
}

// Ler 70 PDFs leva alguns segundos e a revisão recalcula a cada ajuste:
// guarda o resultado enquanto o arquivo não mudar.
const lidos = new Map();
async function lerPdfGuardado(caminho) {
  const st = fs.statSync(caminho);
  const versao = `${st.size}:${st.mtimeMs}`;
  const guardado = lidos.get(caminho);
  if (guardado?.versao === versao) return structuredClone(guardado.valor);
  const valor = await lerPdf(caminho);
  if (lidos.size > 300) lidos.delete(lidos.keys().next().value);
  lidos.set(caminho, { versao, valor });
  return structuredClone(valor);
}

function resumoArquivos(meta) {
  return {
    estudos: meta.estudos.map((a) => a.nome),
    ficha: meta.ficha?.nome || null,
    anexoA: meta.anexoA?.nome || null,
  };
}

module.exports = { pastaDoJob, lerMeta, salvarMeta, processarJob, resumoArquivos, extrairImagensAnexoA };
