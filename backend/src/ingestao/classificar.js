// Descobre o que cada arquivo É, olhando para o CONTEÚDO. O nome e a pasta só
// desempatam: cada técnico escreve de um jeito.
const fs = require('fs');
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const PizZip = require('pizzip');
const { lerPdf } = require('../extratores/pdf');
const { lerFicha } = require('../extratores/xlsx');
const { normalizar } = require('../mapping');

const FOTOS = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.bmp', '.gif', '.tif', '.tiff']);
const ORIGINAIS = { '.v8x': 'ValSuite', '.dhe': 'XValHP', '.dhp': 'XValHP' };

const ROTULOS = {
  ficha: 'Ficha de ensaio',
  anexo_a: 'Anexo A (posição dos sensores)',
  evidencias: 'Evidências da limpeza',
  estatistica: 'Estatística do estudo',
  grafico: 'Gráfico do estudo',
  dados: 'Lista de dados do estudo',
  visao_geral: 'Visão geral dos canais',
  certificado_validador: 'Certificado do validador',
  certificado_outro: 'Outro certificado',
  ordem_servico: 'Ordem de serviço',
  foto: 'Foto',
  original: 'Arquivo original do validador',
  relatorio_final: 'Relatório pronto (não usado)',
  desconhecido: 'Não reconhecido',
};

async function textoInicial(caminho, paginas = 2) {
  const r = await pdfParse(new Uint8Array(fs.readFileSync(caminho)), { max: paginas });
  return r.text || '';
}

const semEspaco = (t) => t.replace(/\s+/g, ' ');

// Texto sem espaço nem pontuação: serve para procurar números de série, que no
// PDF saem soltos, longe do rótulo.
const compactar = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

function dadosDoCertificado(t) {
  const p = (re) => (t.match(re) || [])[1]?.trim() || null;
  const numero = p(/N[º°o]\s*(\d{8}\s*-\s*\d+)/)?.replace(/\s/g, '') || null;
  const m = numero?.match(/^(\d{2})(\d{2})(\d{4})/);
  return {
    numero,
    data: m ? `${m[1]}/${m[2]}/${m[3]}` : null,
    modelo: p(/Modelo:\s*([^\n]+)/),
    fabricante: p(/Fabricante:\s*([^\n]+)/),
    texto: compactar(t),
    identificacao: p(/Identifica[çc][ãa]o:\s*([^\n]+)/),
  };
}

// Certificado feito para o cliente: o endereço vem perto do nome, mas o PDF
// solta as linhas fora de ordem; guarda as vizinhas para achar o cliente depois.
const RUA = /^(?:r\.|rua|av\.?|avenida|al\.|alameda|p[çc]a\.?|pra[çc]a|rod\.?|rodovia|estr\.?|estrada|travessa|largo)\s.*\d/i;
function enderecosDoTexto(t) {
  const linhas = t.split(/\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return linhas.flatMap((l, i) => (RUA.test(l) ? [{ perto: linhas.slice(Math.max(0, i - 2), i + 3).filter((x) => x !== l), endereco: l }] : [])).slice(0, 10);
}

function dadosDaOrdem(t) {
  const linhas = t.split(/\n/).map((l) => l.trim());
  const depois = (re) => {
    const i = linhas.findIndex((l) => re.test(l));
    return i >= 0 ? linhas[i + 1] || null : null;
  };
  const endereco = depois(/^Endere[çc]o Fiscal/i);
  const servico = depois(/^Endere[çc]o do Servi[çc]o/i);
  return {
    cliente: depois(/^Cliente/i),
    endereco: servico && !/conforme/i.test(servico) ? servico : endereco,
  };
}

async function classificarPdf(item) {
  const t = await textoInicial(item.caminho);
  const liso = semEspaco(t);
  // Relatório já emitido: "... L14T09L2026-81 ... rev00.pdf". Os nomes dos
  // estudos também trazem o número do relatório, mas não terminam em "rev".
  const emitido = /L\d{2}T\d{2}L\d{4}-\d+.*\b(rev\.?\s*\d+|marca)\.pdf$/i.test(item.nome);
  if (emitido && !/Statistics Report|ValSuite/i.test(liso)) return { tipo: 'relatorio_final' };
  if (liso.trim().length < 30) return { tipo: 'desconhecido', motivo: 'PDF sem texto (parece digitalizado ou foto).' };

  if (/RELAT[ÓO]RIO DE\s+(?:RE)?QUALIFICA[ÇC][ÃA]O/i.test(liso)) return { tipo: 'relatorio_final' };
  if (/Dados Gerais da Ordem de Servi[çc]o/i.test(liso)) return { tipo: 'ordem_servico', info: dadosDaOrdem(t) };

  // XValHP
  if (/Statistics Report/i.test(liso)) return estudo(item, 'estatistica', 'XValHP');
  if (/Test Data Report/i.test(liso)) return estudo(item, 'dados', 'XValHP');
  if (/Trend Report/i.test(liso)) return estudo(item, 'grafico', 'XValHP');

  // ValSuite: a estatística costuma vir dentro do PDF "Gráficos"
  if (/ValSuite/i.test(liso) || /Lista de dados.*TA -/i.test(liso) || /Vis[ãa]o geral dos canais/i.test(liso)) {
    return estudo(item, null, 'ValSuite');
  }

  if (/certifica(do|te)/i.test(liso + item.nome) && /calibra/i.test(liso + item.nome)) {
    const info = dadosDoCertificado(t);
    const doCliente = /sistema em calibra[çc][ãa]o/i.test(liso);
    if (info.numero && !doCliente) return { tipo: 'certificado_validador', info };
    return { tipo: 'certificado_outro', info: { ...info, enderecos: enderecosDoTexto(t) } };
  }
  if (/antes e depois da lavagem|efici[êe]ncia da limpeza/i.test(liso)) return { tipo: 'evidencias' };
  if (/posicionamento dos sensores/i.test(liso)) {
    return { tipo: 'desconhecido', motivo: 'É o Anexo A, mas em PDF. O relatório precisa do arquivo Word (.docx).' };
  }
  return { tipo: 'desconhecido', motivo: 'Não reconheci o conteúdo deste PDF.' };
}

async function estudo(item, tipoFixo, software) {
  const r = await lerPdf(item.caminho);
  const g = r.estatisticasGlobais;
  const temEstatistica = g.temperatura.media !== null;
  let tipo = tipoFixo;
  if (!tipo) {
    const t = r.linhasTexto.slice(0, 400).join(' ');
    if (temEstatistica) tipo = 'estatistica';
    else if (/Lista de dados/i.test(t)) tipo = 'dados';
    else if (/Vis[ãa]o geral dos canais/i.test(t)) tipo = 'visao_geral';
    else tipo = 'grafico';
  }
  return {
    tipo,
    info: {
      software,
      ensaio: r.ensaio,
      sensores: r.valsuite?.sensores || [],
      paginas: r.paginas,
      temEstatistica,
      temGrafico: tipo === 'grafico' || r.linhasTexto.some((l) => /^Gr[áa]fico$/i.test(l)),
      temDados: tipo === 'dados' || r.linhasTexto.some((l) => /^Lista de dados$/i.test(l)),
    },
  };
}

// Texto das células de cada tabela, na ordem (células vazias fora).
function celulasPorTabela(xml) {
  return (xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []).map((t) =>
    (t.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || [])
      .map((c) => textoXml(c).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
  );
}
const textoXml = (x) =>
  (x.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<\/w:p>/g) || [])
    .map((p) => (p === '</w:p>' ? ' ' : p.replace(/<[^>]+>/g, '')))
    .join('')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");

// Anexo A: "Detalhe montagem da carga | Instrumental | Programa | P1 ..."
// Espaços de foto do Word em que ninguém colou a imagem.
const fotosVazias = (xml) => [...xml.matchAll(/<w:sdtPr>(?:(?!<\/w:sdtPr>)[\s\S])*<\/w:sdtPr>/g)].filter((m) => /<w:picture\b/.test(m[0]) && /<w:showingPlcHdr/.test(m[0])).length;

// Etiquetas de sensor presas a uma linha vazia depois do quadro da foto: em geral
// sobraram de outra montagem e empurram a "Obs." para a página seguinte.
function etiquetasSoltas(xml) {
  let n = 0;
  // o texto da própria etiqueta não conta
  const limpo = xml.replace(/<w:txbxContent>[\s\S]*?<\/w:txbxContent>/g, '');
  for (const parte of limpo.split('</w:tbl>').slice(1)) {
    const antes = parte.split(/<w:tbl>|<w:t(?: [^>]*)?>/)[0];
    const resto = [...parte.split('<w:tbl>')[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map((m) => m[1]).join('');
    if (/^\s*Obs/i.test(resto)) n += (antes.match(/<wp:anchor /g) || []).length;
  }
  return n;
}

function cargasDoAnexo(xml) {
  const cargas = [];
  for (const cel of celulasPorTabela(xml)) {
    cel.forEach((c, i) => {
      if (!/^detalhe (da )?montagem da carga:?$/i.test(c)) return;
      const j = cel.findIndex((x, k) => k > i && /^programa:?$/i.test(x));
      if (j > 0 && j - i === 2 && cel[j + 1]) cargas.push({ programa: cel[j + 1], material: cel[i + 1] });
    });
  }
  return cargas;
}

function classificarDocx(item) {
  const zip = new PizZip(fs.readFileSync(item.caminho));
  const xml = zip.file('word/document.xml')?.asText();
  if (!xml) return { tipo: 'desconhecido', motivo: 'Documento Word sem conteúdo.' };
  const t = semEspaco(textoXml(xml));
  const n = normalizar(t);
  if (/relatorio de (re)?qualificacao/.test(n) || (/conclusao/.test(n) && /resumo dos resultados/.test(n))) {
    const emBranco = (t.match(/\[\s*preencher/gi) || []).length >= 3;
    return emBranco
      ? { tipo: 'desconhecido', motivo: 'Modelo de relatório em branco. Não é usado.' }
      : { tipo: 'relatorio_final' };
  }
  if (/posicionamento dos sensores/.test(n) || /detalhe (da )?montagem da carga/.test(n)) {
    return { tipo: 'anexo_a', info: { cargas: cargasDoAnexo(xml), temVazio: /sensores nos estudos (em|de) camara vazi/.test(n), fotosVazias: fotosVazias(xml), etiquetasSoltas: etiquetasSoltas(xml), imagens: Object.keys(zip.files).filter((f) => /^word\/media\/./.test(f)).length } };
  }
  if (/antes e depois da lavagem|eficiencia da limpeza/.test(n) || /evid[eê]ncia/i.test(item.nome)) return { tipo: 'evidencias' };
  if (/anexo\s*a\b/i.test(item.nome)) return { tipo: 'anexo_a', info: { cargas: [], imagens: 0 } };
  return { tipo: 'desconhecido', motivo: 'Não reconheci o conteúdo deste documento Word.' };
}

async function classificarXlsx(item) {
  const f = await lerFicha(item.caminho);
  const textos = new Set(f.grade.map((c) => normalizar(c.valor)));
  const ehFicha = textos.has('ficha de ensaio') || (textos.has('n do estudo') && textos.has('numero do relatorio')) ||
    f.grade.some((c) => c.coluna === 1 && /^(CL|EQ|EN|PR|ID|IN|RS)-\d{3}/i.test(String(c.valor)));
  return ehFicha ? { tipo: 'ficha' } : { tipo: 'desconhecido', motivo: 'Planilha que não é a ficha de ensaio.' };
}

async function classificar(item) {
  const base = { reprovado: /reprovad/i.test(`${item.pasta}/${item.nome}`) };
  try {
    if (FOTOS.has(item.ext)) return { ...base, tipo: 'foto' };
    if (ORIGINAIS[item.ext]) return { ...base, tipo: 'original', info: { software: ORIGINAIS[item.ext] } };
    if (item.ext === '.pdf') return { ...base, ...(await classificarPdf(item)) };
    if (item.ext === '.docx') return { ...base, ...classificarDocx(item) };
    if (['.xlsx', '.xlsm'].includes(item.ext)) return { ...base, ...(await classificarXlsx(item)) };
    if (item.ext === '.xls') return { ...base, tipo: 'desconhecido', motivo: 'Excel antigo (.xls). Salve como .xlsx e reenvie.' };
    if (item.ext === '.doc') return { ...base, tipo: 'desconhecido', motivo: 'Word antigo (.doc). Salve como .docx e reenvie.' };
    if (['.zip', '.rar', '.7z'].includes(item.ext)) return { ...base, tipo: 'desconhecido', motivo: 'Arquivo compactado dentro do zip. Extraia antes de compactar a pasta.' };
    return { ...base, tipo: 'desconhecido', motivo: 'Tipo de arquivo que o relatório não usa.' };
  } catch (e) {
    return { ...base, tipo: 'desconhecido', erro: true, motivo: `Não consegui abrir: ${e.message}` };
  }
}

module.exports = { enderecosDoTexto, compactar, classificar, ROTULOS, cargasDoAnexo, etiquetasSoltas };
