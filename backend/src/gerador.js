// Motor do docxtemplater: pega o template Word e troca as tags {} pelos dados.
// NÃO recria o documento: só substitui o texto das tags, mantendo toda a
// formatação original do Word.
const fs = require('fs');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const { normalizarFontesZip } = require('./normalizar_fontes');

function explicarErro(erro) {
  const lista = erro?.properties?.errors;
  if (Array.isArray(lista) && lista.length) {
    const msgs = lista.map((e) => {
      const p = e.properties || {};
      return `${p.explanation || e.message}${p.xtag ? ` (tag: ${p.xtag})` : ''}`;
    });
    return `Erro de tag no template Word:\n- ${msgs.join('\n- ')}`;
  }
  return erro.message;
}

function gerarRelatorio(caminhoTemplate, dados) {
  const zip = new PizZip(fs.readFileSync(caminhoTemplate, 'binary'));
  
  // TRUQUE MÁGICO: Substitui os "[preencher aqui]" que o usuário deixou no Word
  // pelas tags oficiais do sistema, automaticamente, antes de mesclar!
  if (zip.files['word/document.xml']) {
    let xml = zip.files['word/document.xml'].asText();
    const camposPreencher = ['t_min', 't_max', 't_media', 'p_min', 'p_max', 'p_media'];
    let pCount = 0;
    xml = xml.replace(/\[preencher aqui\]/g, () => {
      const estudoNum = Math.floor(pCount / 6) + 1;
      const campo = camposPreencher[pCount % 6];
      pCount++;
      return `{estudo${estudoNum}_${campo}}`;
    });
    
    zip.file('word/document.xml', xml);
  }

  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    // Tag sem valor = fica em branco (em vez de escrever "undefined").
    nullGetter: () => '',
  });

  try {
    doc.render(dados);
  } catch (erro) {
    throw new Error(explicarErro(erro));
  }

  // Garante que TODOS os valores inseridos e tabelas fiquem rigorosamente em Arial 10
  const zipFinal = doc.getZip();
  normalizarFontesZip(zipFinal);

  const buffer = zipFinal.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  return buffer;
}

// Lista as tags que existem dentro do template (para a tela "Campos do template").
function listarTagsDoTemplate(caminhoTemplate) {
  const zip = new PizZip(fs.readFileSync(caminhoTemplate, 'binary'));
  const arquivos = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n));
  const tags = new Set();

  for (const nome of arquivos) {
    const xml = zip.file(nome).asText();
    // Junta o texto de cada parágrafo (o Word costuma quebrar tags em pedaços).
    const paragrafos = xml.split('</w:p>');
    for (const p of paragrafos) {
      const texto = (p.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [])
        .map((t) => t.replace(/<[^>]+>/g, ''))
        .join('');
      for (const m of texto.matchAll(/\{([#\/^@]?)\s*([\w.]+)\s*\}/g)) {
        tags.add(m[1] + m[2]);
      }
    }
  }
  return [...tags].sort();
}

// ---- Anexo A -----------------------------------------------------------------
// FASE FINAL (você deixou para o fim): mesclar o Anexo A ao final do relatório.
// Por enquanto devolve o relatório sem alterações.
function anexarAnexoA(bufferRelatorio /*, caminhoAnexoA */) {
  return bufferRelatorio;
}

module.exports = { gerarRelatorio, listarTagsDoTemplate, anexarAnexoA };
