// Lê um PDF de estudo e tenta montar a matriz de dados (12 sensores).
// IMPORTANTE: o formato exato do seu PDF ainda não foi visto. Por isso esta
// fase devolve também o TEXTO BRUTO, para ajustarmos juntos o MATRIZ abaixo.
const fs = require('fs');
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

// ----- AJUSTE AQUI conforme o seu PDF ---------------------------------------
const MATRIZ = {
  nSensores: 12,
  colunasAntes: 1, // quantas colunas existem ANTES dos sensores (ex.: tempo/índice)
  colunasDepois: 0, // quantas colunas existem DEPOIS dos sensores (ex.: pressão)
  colunaPressaoDepois: null, // ex.: 1 = primeira coluna depois dos sensores é a pressão. null = sem pressão
};
// -----------------------------------------------------------------------------

function paraNumeros(linha) {
  // Remove horas (10:32:05) e datas (01/02/2026) para não virarem "números".
  const limpa = linha
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');
  const achados = limpa.match(/-?\d+(?:[.,]\d+)?/g) || [];
  return achados.map((n) => parseFloat(n.replace(',', '.'))).filter((n) => Number.isFinite(n));
}

function extrairMatriz(linhasTexto) {
  const { nSensores, colunasAntes, colunasDepois, colunaPressaoDepois } = MATRIZ;
  const minimo = colunasAntes + nSensores + colunasDepois;
  const linhas = [];

  for (const texto of linhasTexto) {
    const nums = paraNumeros(texto);
    if (nums.length < minimo) continue;
    const sensores = nums.slice(colunasAntes, colunasAntes + nSensores);
    const pressao =
      colunaPressaoDepois != null ? nums[colunasAntes + nSensores + (colunaPressaoDepois - 1)] : null;
    linhas.push({
      sensores,
      pressao: Number.isFinite(pressao) ? pressao : null,
      mediaTemp: sensores.reduce((a, b) => a + b, 0) / sensores.length,
    });
  }
  return linhas;
}

function extrairEstatisticasRegex(textoTotal, tituloPagina) {
  const result = { min: null, max: null, media: null };
  const textoLimpo = textoTotal.replace(/\r?\n/g, ' ');
  
  // Tenta formato Autoclave ("Análise global dos dados")
  let regexSecao = new RegExp(tituloPagina.replace('Estatisticas', 'Estat[íi]sticas') + '.*?Análise global dos dados(.*)', 'i');
  let matchSecao = textoLimpo.match(regexSecao);
  
  if (matchSecao) {
    const bloco = matchSecao[1];
    const mMin = bloco.match(/m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    const mMax = bloco.match(/m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    const mMedia = bloco.match(/m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    if (mMin) result.min = parseFloat(mMin[1].replace(',', '.'));
    if (mMax) result.max = parseFloat(mMax[1].replace(',', '.'));
    if (mMedia) result.media = parseFloat(mMedia[1].replace(',', '.'));
    return result;
  }
  
  // Tenta formato Lavadora ("Advanced Statistics :")
  // Lavadora title is "Statistic's name: Relatório de estatisticas - Temperatura"
  regexSecao = new RegExp("Statistic's name:.*?" + tituloPagina.replace('Estatisticas', 'estatisticas') + '.*?Advanced Statistics\\s*:(.*)', 'i');
  matchSecao = textoLimpo.match(regexSecao);
  
  if (matchSecao) {
    const bloco = matchSecao[1];
    const mMin = bloco.match(/Min\(min\).*?:\s*(-?\d+(?:[.,]\d+)?)/i);
    const mMax = bloco.match(/Max\(max\).*?:\s*(-?\d+(?:[.,]\d+)?)/i);
    const mMedia = bloco.match(/Overall Mean\s*:\s*(-?\d+(?:[.,]\d+)?)/i);
    if (mMin) result.min = parseFloat(mMin[1].replace(',', '.'));
    if (mMax) result.max = parseFloat(mMax[1].replace(',', '.'));
    if (mMedia) result.media = parseFloat(mMedia[1].replace(',', '.'));
    return result;
  }
  
  return result;
}

function extrairLetalidadeMinima(textoTotal) {
  const textoLimpo = textoTotal.replace(/\r?\n/g, ' ');

  // Formato Autoclave: "Letalidade - mín. Série Letalidade:38,26"
  const mAuto = textoLimpo.match(/Letalidade\s*-\s*m[íi]n\.?\s*S[ée]rie\s*Letalidade\s*:\s*(-?\d+(?:[.,]\d+)?)/i);
  if (mAuto) {
    return parseFloat(mAuto[1].replace(',', '.'));
  }

  // Formato Lavadora
  const regexSecao = /Statistic's name:\s*Relatório de A0(.*?)(?=Statistic's name:|$)/i;
  const matchSecao = textoLimpo.match(regexSecao);

  if (matchSecao) {
    const bloco = matchSecao[1];
    const matchFAcc = bloco.match(/F Acc\.\s+([\d,\.\s]+)/i);
    if (matchFAcc) {
      const numbers = matchFAcc[1].trim().split(/\s+/).map(n => parseFloat(n.replace(',', '.')));
      const validNumbers = numbers.filter(n => !isNaN(n));
      if (validNumbers.length > 0) {
        return Math.min(...validNumbers);
      }
    }
  }
  return null;
}

function extrairEstatisticasGlobais(textoTotal) {
  return {
    temperatura: extrairEstatisticasRegex(textoTotal, 'Relatório de Estatisticas - Temperatura'),
    pressao: extrairEstatisticasRegex(textoTotal, 'Relatório de Estatisticas - Pressão'),
    letalidade: extrairLetalidadeMinima(textoTotal)
  };
}

async function lerPdf(caminho) {
  const r = await pdfParse(fs.readFileSync(caminho));
  const linhasTexto = r.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const matriz = extrairMatriz(linhasTexto);
  const estatisticasGlobais = extrairEstatisticasGlobais(r.text);
  
  const isTrendReport = /trend\s*report/i.test(r.text) || /gr[áa]fico\s*(geral|do\s*gr[áa]fico)/i.test(r.text);
  
  return { 
    paginas: r.numpages, 
    linhasTexto, 
    matriz, 
    estatisticasGlobais,
    tipoRelatorio: isTrendReport ? 'trend' : 'statistics'
  };
}

module.exports = { lerPdf, MATRIZ };
