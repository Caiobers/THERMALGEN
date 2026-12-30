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

// "2.360,37" -> 2360.37 | "93.77" -> 93.77 | "95,138" -> 95.138
// Quando há os dois separadores, o último é o decimal. Com um só, ele é o decimal
// (os programas dos validadores sempre imprimem casas decimais).
function paraNumero(txt) {
  if (txt === null || txt === undefined) return null;
  let t = String(txt).trim();
  const ponto = t.lastIndexOf('.');
  const virgula = t.lastIndexOf(',');
  if (ponto >= 0 && virgula >= 0) {
    t = ponto > virgula ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.');
  } else {
    t = t.replace(',', '.');
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

function paraNumeros(linha) {
  // Remove horas (10:32:05) e datas (01/02/2026) para não virarem "números".
  const limpa = linha
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');
  const achados = limpa.match(/-?\d+(?:[.,]\d+)?/g) || [];
  return achados.map(paraNumero).filter((n) => Number.isFinite(n));
}

// "Test Data Report" do XValHP: o cabeçalho diz quais colunas são sensores
// (#101, #102...) e quais são letalidade acumulada (F101...). Os canais 21 e 22
// de cada módulo são de corrente (transdutor), não de temperatura.
function extrairMatrizXVal(linhasTexto) {
  const cab = linhasTexto.find((l) => /^Date & Time\s+Action\s+#\d+/i.test(l));
  if (!cab || !linhasTexto.some((l) => /Test Data Report/i.test(l))) return null;
  const colunas = cab.match(/#\d+|\bF\d+/g) || [];
  const temperatura = colunas
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.startsWith('#') && ![21, 22].includes(Number(c.slice(1)) % 100))
    .map(({ i }) => i);
  const linhas = [];
  for (const l of linhasTexto) {
    const m = l.match(/^(?:ON\s+|OFF\s+)?\d{2}\/\d{2}\/\d{2,4}\s+\d{2}:\d{2}:\d{2}\s+(.+)$/);
    if (!m) continue;
    const nums = m[1].trim().split(/\s+/).map(paraNumero);
    if (nums.length < colunas.length) continue;
    const sensores = temperatura.map((i) => nums[i]).filter((n) => n !== null);
    if (!sensores.length) continue;
    linhas.push({ sensores, pressao: null, mediaTemp: sensores.reduce((a, b) => a + b, 0) / sensores.length });
  }
  return linhas;
}

function extrairMatriz(linhasTexto) {
  const { nSensores, colunasAntes, colunasDepois, colunaPressaoDepois } = MATRIZ;
  const minimo = colunasAntes + nSensores + colunasDepois;
  const linhas = [];

  const xval = extrairMatrizXVal(linhasTexto);
  if (xval) return xval;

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
    const mMin = bloco.match(/m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)*)/i);
    const mMax = bloco.match(/m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)*)/i);
    const mMedia = bloco.match(/m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)*)/i);
    if (mMin) result.min = paraNumero(mMin[1]);
    if (mMax) result.max = paraNumero(mMax[1]);
    if (mMedia) result.media = paraNumero(mMedia[1]);
    if (result.media !== null) return result;
  }

  // 2. Tenta formato Lavadora / XValHP ("Statistic's name: ... Advanced Statistics :")
  // Aceita "Estatisticas", "Estatiticas", "Estatísticas", etc.
  const regexLav = new RegExp(`Statistic's name:.*?${tipo}.*?Advanced Statistics\\s*:(.*?)(?=Statistic's name:|$)`, 'i');
  // Há técnico que dá outro nome à seção ("Relatório de estatisticas - A0"). Aí
  // vale a grandeza que o programa escreve: "Advanced Statistics : Temp:".
  const secoes = textoLimpo.split(/Statistic's name:/i).slice(1);
  const doTipo = (x) => new RegExp(tipo, 'i').test(x.slice(0, 80));
  const semNome = tipo === 'Temperatura' && !secoes.some(doTipo)
    ? secoes.map((x) => x.match(/Advanced Statistics\s*:(\s*Temp.*)$/i)).filter(Boolean)
    : [];
  const matchLav = semNome.length === 1 ? semNome[0] : textoLimpo.match(regexLav);
  if (matchLav) {
    const bloco = matchLav[1];
    const mMin = bloco.match(/Min\(min\).*?:\s*(-?\d+(?:[.,]\d+)*)/i);
    const mMax = bloco.match(/Max\(max\).*?:\s*(-?\d+(?:[.,]\d+)*)/i);
    const mMedia = bloco.match(/Overall Mean\s*:\s*(-?\d+(?:[.,]\d+)*)/i);
    if (mMin) result.min = paraNumero(mMin[1]);
    if (mMax) result.max = paraNumero(mMax[1]);
    if (mMedia) result.media = paraNumero(mMedia[1]);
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
          .map(paraNumero)
          .filter((n) => n !== null);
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
  const mAuto = textoLimpo.match(/Letalidade\s*-\s*m[íi]n\.?\s*S[ée]rie\s*Letalidade\s*:\s*(-?\d+(?:[.,]\d+)*)/i);
  if (mAuto) {
    return paraNumero(mAuto[1]);
  }

  // Formato Lavadora / XValHP:
  // 1. Prioriza seção dedicada com nome de Letalidade / A0
  const regexSecaoA0 = /Statistic's name:\s*(?:Letalidade\s*A\s*0|Relat[óo]rio\s+(?:de\s+)?A\s*0|\bA\s*0\b)(.*?)(?=Statistic's name:|$)/i;
  const matchA0 = textoLimpo.match(regexSecaoA0);
  const blocoAlvo = matchA0 ? matchA0[1] : textoLimpo;

  const matchFAcc = blocoAlvo.match(/F\s*Acc\.?\s+([\d,\.\s]+)/i);
  if (matchFAcc) {
    const numbers = matchFAcc[1].trim().split(/\s+/).map(paraNumero);
    const validNumbers = numbers.filter((n) => n !== null);
    if (validNumbers.length > 0) {
      return Math.min(...validNumbers);
    }
  }

  // Fallback: se não achou no bloco específico, tenta qualquer "F Acc." no texto
  const fallbackFAcc = textoLimpo.match(/F\s*Acc\.?\s+([\d,\.\s]+)/i);
  if (fallbackFAcc) {
    const numbers = fallbackFAcc[1].trim().split(/\s+/).map(paraNumero);
    const validNumbers = numbers.filter((n) => n !== null);
    if (validNumbers.length > 0) {
      return Math.min(...validNumbers);
    }
  }

  return null;
}

// Letalidade SEMPRE em minutos (decisão da equipe para o relatório).
// O XValHP já imprime em minutos. O ValSuite imprime o A0 em SEGUNDOS (a
// referência dele é "Letalidade mín.: 600,00" = 10 min) e o F0 em minutos.
function interpretarLetalidade(textoTotal) {
  const valorOriginal = extrairLetalidadeMinima(textoTotal);
  if (valorOriginal === null) return null;
  const t = textoTotal.replace(/\r?\n/g, ' ');
  const ehValSuite = /ValSuite/i.test(t);
  const mRef = t.match(/Temperatura de Refer[êe]ncia(?: \(°C\))?:\s*([\d.,]+)/i) || t.match(/Tb Temp\.?\s*=\s*\+?([\d.,]+)/i);
  const referencia = mRef ? paraNumero(mRef[1]) : null;
  const mMin =
    t.match(/temperatura m[íi]n\.? de letalidade(?: \(°C\))?:\s*([\d.,]+)/i) ||
    t.match(/Min\. Temp\. To Calc\. P Value\s*=\s*\+?([\d.,]+)/i);
  const tipo =
    /Relat[óo]rio de A\s*0|Letalidade\s*A\s*0/i.test(t) || (referencia !== null && referencia <= 100) ? 'A0' : 'F0';
  const emSegundos = ehValSuite && tipo === 'A0';
  const res = {
    tipo,
    valorOriginal,
    unidadeOriginal: emSegundos ? 'segundos' : 'minutos',
    minutos: emSegundos ? valorOriginal / 60 : valorOriginal,
    temperaturaMinima: mMin ? paraNumero(mMin[1]) : null,
    temperaturaReferencia: referencia,
    minimoExigido: paraNumero(t.match(/Valor de Letalidade M[íi]n\.?:\s*([\d.,]+)/i)?.[1]),
    aviso: null,
  };

  // Trava: o A0 do ciclo inteiro não pode ser menor que o da própria retenção.
  // Se for, o valor provavelmente não está na unidade que assumimos.
  if (emSegundos) {
    const mDur = t.match(/Tempo de In[íi]cio:[^]*?Dura[çc][ãa]o:\s*(\d+):(\d{2}):(\d{2})\s*Min\. Temperatura de reten[çc][ãa]o:\s*([\d.,]+)/i);
    if (mDur) {
      const seg = Number(mDur[1]) * 3600 + Number(mDur[2]) * 60 + Number(mDur[3]);
      const piso = seg * Math.pow(10, (paraNumero(mDur[4]) - 80) / 10);
      if (valorOriginal < piso * 0.95) {
        res.aviso = `A0 de ${valorOriginal} é menor que o mínimo esperado para a retenção (${Math.round(piso)} s). Confira se o ValSuite exportou em segundos.`;
      }
    }
  }
  return res;
}

function extrairEstatisticasGlobais(textoTotal) {
  const letalidade = interpretarLetalidade(textoTotal);
  return {
    temperatura: extrairEstatisticasRegex(textoTotal, 'Temperatura'),
    pressao: extrairEstatisticasRegex(textoTotal, 'Press[ãa]o'),
    letalidade: letalidade ? letalidade.minutos : null,
    letalidadeDetalhe: letalidade,
  };
}

// As seções "Temperatura_Lavagem 1", "Temperatura_Lavagem 2" e "Temperatura" do
// ValSuite são FASES do mesmo ciclo. A que se chama só "Temperatura" é a da fase
// crítica (desinfecção/esterilização); as outras têm o nome da fase depois do "_".
function montarFases(subSecoes) {
  // Há técnico que chama a seção da fase crítica de "A0"/"F0" em vez de
  // "Temperatura"; o tipo de dado gravado pelo programa desfaz a dúvida.
  const letal = (s) => /^[af]\s*0$/i.test(s.nome) && /temperatura/i.test(s.grandeza || '');
  const fases = subSecoes
    .filter((s) => /^temperatura/i.test(s.nome) || letal(s))
    .map((s) => ({
      nome: (letal(s) ? '' : s.nome).replace(/^temperatura/i, '').replace(/^[\s_\-–:]+/, '').trim(),
      min: s.min,
      max: s.max,
      media: s.media,
      principal: false,
    }));
  if (!fases.length) return [];
  const semNome = fases.filter((f) => !f.nome);
  const principal =
    semNome.length === 1
      ? semNome[0]
      : fases.find((f) => /desinfec|esteriliz|exposi/i.test(f.nome)) ||
        fases.reduce((a, b) => (b.media > a.media ? b : a));
  principal.principal = true;
  principal.inferida = semNome.length !== 1 && fases.length > 1;
  return fases;
}

// Nome interno do ensaio e data em que ele rodou, escritos pelo próprio programa.
function identificarEnsaio(texto) {
  const r = nomeEData(texto);
  // Quem rodou o ensaio, no ValSuite. Se o campo estiver vazio, a linha seguinte é outro rótulo.
  const operador = texto.match(/^\s*Operador:[ \t]*([^\n\r:]*)$/im)?.[1].replace(/\s+/g, ' ').trim();
  return operador && /\p{L}{2}/u.test(operador) ? { ...r, operador } : r;
}

function nomeEData(texto) {
  const xNome = texto.match(/Test \(Template\):\s*([^\n\r]+)/i);
  const xData = texto.match(/Performed\s*:\s*(\d{2})\/(\d{2})\/(\d{2,4})/i);
  if (xNome) {
    return {
      nome: xNome[1].trim(),
      data: xData ? `${xData[1]}/${xData[2]}/${xData[3].length === 2 ? '20' + xData[3] : xData[3]}` : null,
      produto: null,
    };
  }
  const v = texto.match(/(\d{2}\/\d{2}\/\d{4}) \d{2}:\d{2}:\d{2}\s+\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}\s*\n([^\n]+)\n\s*Recipiente/i);
  const mProd = texto.match(/Produto:\s*\n([^\n]*)\n([^\n]*)\n\s*Texto da Se/i);
  if (v) return { nome: v[2].trim(), data: v[1], produto: mProd ? `${mProd[1].trim()} | ${mProd[2].trim()}` : null };
  return { nome: null, data: null, produto: null };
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
    const regexLinhaMarc = /(?:Descri[çc][ãa]o|Marca de Tempo \d+)\s*([\s\S]*?)(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s*((?:\d+\.)?\d{2}:\d{2}:\d{2})/g;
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
    const mGlobal = corpoSub.match(/An[áa]lise global dos dados[\s\S]*?m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)*)[\s\S]*?m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)*)[\s\S]*?m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)*)/i);
    if (mGlobal) {
      subSecoes.push({
        nome: nomeSub,
        grandeza: corpoSub.match(/Dados S[ée]rie Tipo:\s*([^\n\r]+)/i)?.[1].trim() || null,
        min: paraNumero(mGlobal[1]),
        max: paraNumero(mGlobal[2]),
        media: paraNumero(mGlobal[3])
      });
    }
  }

  // 4. Global geral
  let globalGeral = { min: null, max: null, media: null };
  const mGlobalGeral = texto.match(/An[áa]lise global dos dados[\s\S]*?m[íi]n[^0-9-]*?(-?\d+(?:[.,]\d+)*)[\s\S]*?m[áa]x[^0-9-]*?(-?\d+(?:[.,]\d+)*)[\s\S]*?m[ée]dia[^0-9-]*?(-?\d+(?:[.,]\d+)*)/i);
  if (mGlobalGeral) {
    globalGeral = {
      min: paraNumero(mGlobalGeral[1]),
      max: paraNumero(mGlobalGeral[2]),
      media: paraNumero(mGlobalGeral[3])
    };
  }

  // 5. Sensores
  const sensores = [];
  const canais = new Map(); // sensor -> canal
  for (const m of texto.matchAll(/TA\s*-\s*(\d+)\s*-\s*CH\s*(X?\d+)/g)) {
    if (!canais.has(m[1])) canais.set(m[1], m[2]);
  }
  const ordem = (c) => (c.startsWith('X') ? 1000 + Number(c.slice(1)) : Number(c));
  sensores.push(...[...canais.keys()].sort((a, b) => ordem(canais.get(a)) - ordem(canais.get(b))));

  // Registradores sem fio: "700001 LC 01 47,89 °C 21/09/2026 ..."
  if (!canais.size) {
    for (const m of texto.matchAll(/^\s*(\d{4,7})\s+([A-Z]{1,3}\s*\d{1,3})\s+-?[\d.,]+\s*°C\s+\d{2}\/\d{2}\/\d{4}/gm)) {
      if (!canais.has(m[1])) { canais.set(m[1], m[2]); sensores.push(m[1]); }
    }
  }

  // 6. Critério usado no "Relatório de Limite"
  const mLim = texto.match(/Crit[ée]rios:\s*(-?[\d.,]+)\s*°C\s*[<>]=?\s*Valor\s*[<>]=?\s*(-?[\d.,]+)\s*°C/i);
  const limites = mLim ? [paraNumero(mLim[1]), paraNumero(mLim[2])].sort((a, b) => a - b) : null;

  return {
    isValSuite: true,
    limites,
    tempoMinimo: texto.match(/Crit[ée]rios de tempo:\s*(\d{1,2}:\d{2}:\d{2})/i)?.[1] || null,
    resultadoLimite: texto.match(/Teste de Resultado Total:\s*([^\n\r]+)/i)?.[1].trim() || null,
    temUmidade: subSecoes.some((s) => /umidade/i.test(`${s.nome} ${s.grandeza || ''}`)),
    secaoTexto,
    marcadores,
    subSecoes,
    globalGeral,
    sensores,
    canais: Object.fromEntries(canais)
  };
}

async function lerPdf(caminho) {
  const buf = Buffer.isBuffer(caminho) ? caminho : fs.readFileSync(caminho);
  const dataBuffer = new Uint8Array(buf.length);
  buf.copy(dataBuffer);

  const r = await pdfParse(dataBuffer, { pagerender: render_page });
  return interpretarTexto(r.text, r.numpages);
}

function interpretarTexto(texto, paginas = 1) {
  const linhasTexto = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const matriz = extrairMatriz(linhasTexto);
  let estatisticasGlobais = extrairEstatisticasGlobais(texto);
  
  const valsuite = parseValSuite(texto);
  const fases = valsuite ? montarFases(valsuite.subSecoes) : [];
  const principal = fases.find((f) => f.principal);
  if (principal) {
    // Vai para o relatório a fase crítica, não a primeira que aparece (Lavagem 1).
    estatisticasGlobais.temperatura = { min: principal.min, max: principal.max, media: principal.media };
  } else if (valsuite && valsuite.globalGeral && valsuite.globalGeral.media !== null) {
    estatisticasGlobais.temperatura = valsuite.globalGeral;
  }

  let isTrendReport = /trend\s*report/i.test(texto) || /gr[áa]fico\s*(geral|do\s*gr[áa]fico)/i.test(texto);
  // Se for ValSuite e tiver estatísticas globais ou sub-seções, é um relatório de estatísticas (não descartar como gráfico simples)
  if (valsuite && (valsuite.globalGeral.media !== null || valsuite.subSecoes.length > 0)) {
    isTrendReport = false;
  }
  
  return { 
    paginas: paginas, 
    linhasTexto, 
    matriz, 
    estatisticasGlobais,
    fases,
    ensaio: identificarEnsaio(texto),
    valsuite,
    tipoRelatorio: isTrendReport ? 'trend' : 'statistics'
  };
}

module.exports = { lerPdf, interpretarTexto, MATRIZ, extrairEstatisticasGlobais, parseValSuite, montarFases, interpretarLetalidade, paraNumero, extrairMatriz };
