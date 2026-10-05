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
  
  // Limpa caracteres especiais, quebras de linha viram espaços
  const textoLimpo = textoTotal.replace(/\r?\n/g, ' ');
  
  // Encontra a seção a partir do título até "Análise global dos dados" e pega o resto
  const regexSecao = new RegExp(tituloPagina.replace('Estatisticas', 'Estat[íi]sticas') + '.*?Análise global dos dados(.*)', 'i');
  const matchSecao = textoLimpo.match(regexSecao);
  
  if (!matchSecao) {
    console.log(`\n[PDF EXTRAÇÃO - FALHA] Não encontrou a seção "Análise global dos dados" para: ${tituloPagina}`);
    return result;
  }
  
  const bloco = matchSecao[1];
  
  try {
    // Nova Regex SUPER ROBUSTA.
    // [^0-9-]*? significa: "ignore qualquer coisa (espaços, tabs, pontos, vírgulas, quebras de linha)
    // até encontrar o primeiro dígito ou sinal de menos".
    const regexMin = /m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i;
    const regexMax = /m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i;
    const regexMedia = /m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i;

    const mMin = bloco.match(regexMin);
    if (mMin) result.min = parseFloat(mMin[1].replace(',', '.'));
    
    const mMax = bloco.match(regexMax);
    if (mMax) result.max = parseFloat(mMax[1].replace(',', '.'));
    
    const mMedia = bloco.match(regexMedia);
    if (mMedia) result.media = parseFloat(mMedia[1].replace(',', '.'));

    // Validação de segurança
    if (result.min === null || result.max === null || result.media === null) {
      throw new Error("Não foi possível encontrar todos os 3 valores (Mín, Máx, Média).");
    }

    console.log(`\n--- Extração do PDF para ${tituloPagina} (SUCESSO) ---`);
    console.log(`Resultados: Mín=${result.min}, Máx=${result.max}, Média=${result.media}`);
    console.log(`------------------------------------------------------\n`);

  } catch (error) {
    console.error(`\n[!!! ERRO CRÍTICO NA EXTRAÇÃO !!!]`);
    console.error(`Página: ${tituloPagina}`);
    console.error(`Motivo: ${error.message}`);
    console.error(`\n--- RAW TEXT (TEXTO BRUTO LIDO DO PDF) ---`);
    // Imprime o trecho completo em torno do erro para debug
    console.error(bloco.substring(0, 500));
    console.error(`------------------------------------------\n`);
  }

  return result;
}

function extrairEstatisticasGlobais(textoTotal) {
  return {
    temperatura: extrairEstatisticasRegex(textoTotal, 'Relatório de Estatisticas - Temperatura'),
    pressao: extrairEstatisticasRegex(textoTotal, 'Relatório de Estatisticas - Pressão')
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
  
  return { paginas: r.numpages, linhasTexto, matriz, estatisticasGlobais };
}

module.exports = { lerPdf, MATRIZ };
