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

function extrairEstatisticasRegex(textoTotal, tipo) {
  const result = { min: null, max: null, media: null };
  const textoLimpo = textoTotal.replace(/\r?\n/g, ' ');

  // 1. Tenta formato Autoclave ("Análise global dos dados")
  const regexAuto = new RegExp(`(?:Relat[óo]rio\\s+de\\s+Estat[íi]sticas?\\s*-\\s*)?${tipo}.*?An[áa]lise\\s+global\\s+dos\\s+dados(.*)`, 'i');
  const matchAuto = textoLimpo.match(regexAuto);
  if (matchAuto) {
    const bloco = matchAuto[1];
    const mMin = bloco.match(/m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    const mMax = bloco.match(/m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    const mMedia = bloco.match(/m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    if (mMin) result.min = parseFloat(mMin[1].replace(',', '.'));
    if (mMax) result.max = parseFloat(mMax[1].replace(',', '.'));
    if (mMedia) result.media = parseFloat(mMedia[1].replace(',', '.'));
    if (result.media !== null) return result;
  }

  // 2. Tenta formato Lavadora / XValHP ("Statistic's name: ... Advanced Statistics :")
  // Aceita "Estatisticas", "Estatiticas", "Estatísticas", etc.
  const regexLav = new RegExp(`Statistic's name:.*?${tipo}.*?Advanced Statistics\\s*:(.*?)(?=Statistic's name:|$)`, 'i');
  const matchLav = textoLimpo.match(regexLav);
  if (matchLav) {
    const bloco = matchLav[1];
    const mMin = bloco.match(/Min\(min\).*?:\s*(-?\d+(?:[.,]\d+)?)/i);
    const mMax = bloco.match(/Max\(max\).*?:\s*(-?\d+(?:[.,]\d+)?)/i);
    const mMedia = bloco.match(/Overall Mean\s*:\s*(-?\d+(?:[.,]\d+)?)/i);
    if (mMin) result.min = parseFloat(mMin[1].replace(',', '.'));
    if (mMax) result.max = parseFloat(mMax[1].replace(',', '.'));
    if (mMedia) result.media = parseFloat(mMedia[1].replace(',', '.'));
    if (result.media !== null) return result;
  }

  // 3. Fallback: Se tiver "Statistic's name: ... ${tipo}", busca tabela de resumo de sensores (Min / Max / Avg)
  const regexSecao = new RegExp(`Statistic's name:.*?${tipo}(.*?)(?=Statistic's name:|$)`, 'i');
  const matchSecao = textoLimpo.match(regexSecao);
  if (matchSecao) {
    const bloco = matchSecao[1];
    const mMinRow = bloco.match(/\bMin\s+([\d,\.\s]+?)(?=\bMax\b)/i);
    const mMaxRow = bloco.match(/\bMax\s+([\d,\.\s]+?)(?=\bDelta\b)/i);
    const mAvgRow = bloco.match(/\bAvg\s+([\d,\.\s]+?)(?=\bStDev\b)/i);

    if (mMinRow && mMaxRow && mAvgRow) {
      const parseNums = (str) =>
        str
          .trim()
          .split(/\s+/)
          .map((n) => parseFloat(n.replace(',', '.')))
          .filter((n) => !isNaN(n));
      const mins = parseNums(mMinRow[1]);
      const maxs = parseNums(mMaxRow[1]);
      const avgs = parseNums(mAvgRow[1]);

      if (mins.length && maxs.length && avgs.length) {
        result.min = Math.min(...mins);
        result.max = Math.max(...maxs);
        result.media = avgs.reduce((a, b) => a + b, 0) / avgs.length;
        result.media = Math.round(result.media * 1000) / 1000;
        return result;
      }
    }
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

  // Formato Lavadora / XValHP:
  // 1. Prioriza seção dedicada com nome de Letalidade / A0
  const regexSecaoA0 = /Statistic's name:\s*(?:Letalidade\s*A\s*0|Relat[óo]rio\s+de\s+A\s*0|\bA\s*0\b)(.*?)(?=Statistic's name:|$)/i;
  const matchA0 = textoLimpo.match(regexSecaoA0);
  const blocoAlvo = matchA0 ? matchA0[1] : textoLimpo;

  const matchFAcc = blocoAlvo.match(/F\s*Acc\.?\s+([\d,\.\s]+)/i);
  if (matchFAcc) {
    const numbers = matchFAcc[1].trim().split(/\s+/).map((n) => parseFloat(n.replace(',', '.')));
    const validNumbers = numbers.filter((n) => !isNaN(n));
    if (validNumbers.length > 0) {
      return Math.min(...validNumbers);
    }
  }

  // Fallback: se não achou no bloco específico, tenta qualquer "F Acc." no texto
  const fallbackFAcc = textoLimpo.match(/F\s*Acc\.?\s+([\d,\.\s]+)/i);
  if (fallbackFAcc) {
    const numbers = fallbackFAcc[1].trim().split(/\s+/).map((n) => parseFloat(n.replace(',', '.')));
    const validNumbers = numbers.filter((n) => !isNaN(n));
    if (validNumbers.length > 0) {
      return Math.min(...validNumbers);
    }
  }

  return null;
}

function extrairEstatisticasGlobais(textoTotal) {
  return {
    temperatura: extrairEstatisticasRegex(textoTotal, 'Temperatura'),
    pressao: extrairEstatisticasRegex(textoTotal, 'Press[ãa]o'),
    letalidade: extrairLetalidadeMinima(textoTotal)
  };
}

function render_page(pageData) {
  return pageData
    .getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false })
    .then(function (textContent) {
      let lastY,
        text = '';
      for (const item of textContent.items) {
        if (lastY == item.transform[5] || !lastY) {
          text += (text && !text.endsWith(' ') ? ' ' : '') + item.str;
        } else {
          text += '\n' + item.str;
        }
        lastY = item.transform[5];
      }
      return text;
    });
}

function parseValSuite(texto) {
  const isValSuite = /ValSuite/i.test(texto);
  if (!isValSuite) return null;

  // 1. Texto da Seção
  const mSecao = texto.match(/Texto da Se[çc][ãa]o:\s*([^\n\r]+)/i);
  const secaoTexto = mSecao ? mSecao[1].trim() : '';

  // 2. Marcadores de Tempo
  const marcadores = {};
  const blocoMarcadores = texto.match(/Relat[óo]rio marcador de tempo[\s\S]*?(?=Nome:\s*Relat[óo]rio|An[áa]lise global dos dados|$)/i);
  if (blocoMarcadores) {
    const regexLinhaMarc = /(?:Descri[çc][ãa]o|Marca de Tempo \d+)\s*([\s\S]*?)(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})((?:\d+\.)?\d{2}:\d{2}:\d{2})/g;
    let m;
    while ((m = regexLinhaMarc.exec(blocoMarcadores[0])) !== null) {
      const nomeLimpo = m[1].replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
      if (nomeLimpo && !nomeLimpo.startsWith('Gerado por')) {
        marcadores[nomeLimpo] = {
          dataHora: m[2].trim(),
          intervalo: m[3] ? m[3].trim() : null
        };
      }
    }
  }

  // 3. Sub-seções de estatísticas
  const subSecoes = [];
  const regexSub = /Nome:\s*Relat[óo]rio de Estat[íi]sticas\s*-\s*([^\n\r]+)([\s\S]*?)(?=Nome:\s*Relat[óo]rio de Estat[íi]sticas|Gerado por ValSuite Pro|$)/gi;
  let match;
  while ((match = regexSub.exec(texto)) !== null) {
    const nomeSub = match[1].trim();
    const corpoSub = match[2];
    const mGlobal = corpoSub.match(/An[áa]lise global dos dados[\s\S]*?m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)?)[\s\S]*?m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)?)[\s\S]*?m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
    if (mGlobal) {
      subSecoes.push({
        nome: nomeSub,
        min: parseFloat(mGlobal[1].replace(',', '.')),
        max: parseFloat(mGlobal[2].replace(',', '.')),
        media: parseFloat(mGlobal[3].replace(',', '.'))
      });
    }
  }

  // 4. Global geral
  let globalGeral = { min: null, max: null, media: null };
  const mGlobalGeral = texto.match(/An[áa]lise global dos dados[\s\S]*?m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)?)[\s\S]*?m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)?)[\s\S]*?m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)?)/i);
  if (mGlobalGeral) {
    globalGeral = {
      min: parseFloat(mGlobalGeral[1].replace(',', '.')),
      max: parseFloat(mGlobalGeral[2].replace(',', '.')),
      media: parseFloat(mGlobalGeral[3].replace(',', '.'))
    };
  }

  // 5. Sensores
  const sensores = [];
  const regexSens = /TA\s*-\s*(\d+)\s*-\s*CH\s*\d+/g;
  let mSens;
  while ((mSens = regexSens.exec(texto)) !== null) {
    if (!sensores.includes(mSens[1])) {
      sensores.push(mSens[1]);
    }
  }

  return {
    isValSuite: true,
    secaoTexto,
    marcadores,
    subSecoes,
    globalGeral,
    sensores
  };
}

async function lerPdf(caminho) {
  const buf = Buffer.isBuffer(caminho) ? caminho : fs.readFileSync(caminho);
  const dataBuffer = new Uint8Array(buf.length);
  buf.copy(dataBuffer);

  const r = await pdfParse(dataBuffer, { pagerender: render_page });
  const linhasTexto = r.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const matriz = extrairMatriz(linhasTexto);
  let estatisticasGlobais = extrairEstatisticasGlobais(r.text);
  
  const valsuite = parseValSuite(r.text);
  if (valsuite && valsuite.globalGeral && valsuite.globalGeral.media !== null) {
    estatisticasGlobais.temperatura = valsuite.globalGeral;
  }

  let isTrendReport = /trend\s*report/i.test(r.text) || /gr[áa]fico\s*(geral|do\s*gr[áa]fico)/i.test(r.text);
  // Se for ValSuite e tiver estatísticas globais ou sub-seções, é um relatório de estatísticas (não descartar como gráfico simples)
  if (valsuite && (valsuite.globalGeral.media !== null || valsuite.subSecoes.length > 0)) {
    isTrendReport = false;
  }
  
  return { 
    paginas: r.numpages, 
    linhasTexto, 
    matriz, 
    estatisticasGlobais,
    valsuite,
    tipoRelatorio: isTrendReport ? 'trend' : 'statistics'
  };
}

module.exports = { lerPdf, MATRIZ, extrairEstatisticasGlobais, parseValSuite };
