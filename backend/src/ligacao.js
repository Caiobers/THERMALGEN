// Liga cada linha da ficha ao PDF do estudo quando o número sozinho não basta:
// duas fichas no mesmo relatório (as duas começam no 1) ou PDFs de outra rodada.
//
// Vale a data, o programa e Vazio/Carga. O número só desempata. O que continuar
// em dúvida não é ligado: a pessoa escolhe na revisão.
const { nucleoDoPrograma } = require('./programas');

const texto = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/_/g, ' ');
const DIA = 864e5;
const LONGE = 7;

const ts = (t) => {
  const m = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
};
const semZeros = (n) => String(n ?? '').match(/\d+/)?.[0].replace(/^0+(?=\d)/, '') || null;

// "Prog 03 Inst 01", "Programa 05", "17-Liquidos", "05- Descontaminação", "02 Uniformes"
function numerosDePrograma(t, { noComeco = true } = {}) {
  const r = new Set();
  for (const m of texto(t).matchAll(/\bprog(?:rama)?\b[\s.:°ºn-]*0*(\d{1,3})\b/g)) r.add(m[1]);
  if (noComeco) for (const parte of texto(t).split('|')) {
    const m = parte.match(/^\s*0*(\d{1,3})\s*[-–.]?\s+(?!(?:min|minutos?|h|horas?|seg|segundos?|c|graus|x|l|litros?)\b)[a-z]|^\s*0*(\d{1,3})\s*[-–]\s*[a-z]/);
    if (m) r.add(m[1] || m[2]);
  }
  return r;
}

function descreverPdf(pdf, i, numeroDoEstudo) {
  const { nome, produto, data } = pdf.ensaio || {};
  const secao = pdf.valsuite?.secaoTexto;
  const programas = numerosDePrograma(pdf.nome, { noComeco: false });
  for (const t of [nome, secao]) for (const n of numerosDePrograma(t, { noComeco: false })) programas.add(n);
  for (const n of numerosDePrograma(produto)) programas.add(n);
  const tudo = texto(`${pdf.nome} | ${nome || ''} | ${produto || ''} | ${secao || ''}`);
  const vazio = /\bvazi[oa]\b/.test(tudo), carga = /\bcarga\b/.test(tudo);
  return {
    i, pdf, numero: semZeros(numeroDoEstudo(pdf)), data: ts(data), programas, tudo: ` ${tudo.replace(/[^a-z0-9]+/g, ' ')} `,
    tipo: vazio !== carga ? (vazio ? 'vazio' : 'carga') : null,
  };
}

// 1 = igual, -1 = diferente, 0 = não dá para saber
function comparar(linha, p) {
  const dl = ts(linha.data);
  const dias = dl === null || p.data === null ? null : Math.abs(dl - p.data) / DIA;
  const nl = numerosDePrograma(linha.programa);
  let programa = 0;
  if (nl.size && p.programas.size) programa = [...nl].some((n) => p.programas.has(n)) ? 1 : -1;
  else {
    const nome = nucleoDoPrograma(linha.programa);
    if (nome.length > 3 && p.tudo.includes(` ${nome} `)) programa = 1;
  }
  const t = /vazi/.test(texto(linha.tipo)) ? 'vazio' : /carga/.test(texto(linha.tipo)) ? 'carga' : null;
  const tipo = t && p.tipo ? (t === p.tipo ? 1 : -1) : 0;
  return { dias, programa, tipo, numero: !!p.numero && p.numero === semZeros(linha.numero), conflito: programa < 0 || tipo < 0 };
}

const semDados = (l) => !l.programa && !l.data;

// Uma ficha só, ligada pelo número, mas os PDFs dessas datas são outros.
function outraRodada(linhas, pdfs, numeroDoEstudo) {
  const ps = pdfs.map((p, i) => descreverPdf(p, i, numeroDoEstudo));
  return linhas.some((l) => {
    const c = ps.map((p) => comparar(l, p));
    const doNumero = c.find((x) => x.numero);
    return doNumero?.dias > LONGE && c.some((x) => !x.numero && x.dias === 0 && !x.conflito);
  });
}

// linhas: { chave, numero, programa, data, tipo, resultado }
// devolve pares (linha -> índice do PDF) e o que a pessoa precisa olhar
function ligar(linhas, pdfs, { numeroDoEstudo, escolhidos = {} }) {
  const ps = pdfs.map((p, i) => descreverPdf(p, i, numeroDoEstudo));
  const livres = new Set(ps);
  const par = new Map(); // linha -> p
  const porOrdem = [];
  const unir = (l, p) => { par.set(l, p); livres.delete(p); };
  const pendentes = () => linhas.filter((l) => !par.has(l));

  // 0. O que a pessoa escolheu na revisão
  for (const l of linhas) {
    const p = [...livres].find((x) => x.pdf.id && x.pdf.id === escolhidos[l.chave]);
    if (p) unir(l, p);
  }

  // Só une quando a linha tem um candidato e o candidato tem uma linha.
  const unirUnicos = (serve) => {
    const pares = pendentes().map((l) => [l, [...livres].filter((p) => serve(l, comparar(l, p)))]);
    for (const [l, c] of pares) if (c.length === 1 && pares.filter(([, x]) => x.includes(c[0])).length === 1) unir(l, c[0]);
  };

  // 1. Mesma data, mesmo programa e mesmo número
  unirUnicos((l, c) => !semDados(l) && !c.conflito && c.numero && c.dias === 0 && c.programa >= 0);

  // 2. Mesmo número e mesmo programa, com a data perto ou em branco
  unirUnicos((l, c) => !semDados(l) && !c.conflito && c.numero && c.programa > 0 && (c.dias === null || c.dias <= LONGE));

  // 3. Mesma data e mesmo programa: na ordem, se a quantidade fecha
  const grupos = new Map();
  for (const l of pendentes().filter((x) => !semDados(x))) {
    const c = [...livres].filter((p) => { const x = comparar(l, p); return !x.conflito && x.dias === 0 && x.programa > 0; });
    const k = c.map((p) => p.i).join(',');
    if (k) grupos.set(k, { candidatos: c, linhas: [...(grupos.get(k)?.linhas || []), l] });
  }
  const todosGrupos = [...grupos.values()];
  for (const g of todosGrupos) {
    const cruzado = todosGrupos.some((o) => o !== g && o.candidatos.some((p) => g.candidatos.includes(p)));
    if (cruzado || g.linhas.length !== g.candidatos.length || new Set(g.linhas.map((l) => l.ficha)).size > 1) continue;
    const ordenados = [...g.candidatos].sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999) || a.pdf.nome.localeCompare(b.pdf.nome, 'pt', { numeric: true }));
    g.linhas.forEach((l, i) => { unir(l, ordenados[i]); if (g.linhas.length > 1) porOrdem.push({ linha: l, pdf: ordenados[i].pdf, grupo: todosGrupos.indexOf(g) }); });
  }

  // 4. Linha sem programa e sem data: só resta o número, e nunca um PDF que
  // pode ser de um estudo que tem data e programa na ficha
  const disputado = (p) => pendentes().some((l) => { const c = comparar(l, p); return !semDados(l) && !c.conflito && c.dias !== null && c.dias <= LONGE; });
  const disputados = new Set([...livres].filter(disputado));
  const pares = pendentes().filter(semDados).map((l) => [l, [...livres].filter((p) => { const c = comparar(l, p); return !disputados.has(p) && !c.conflito && c.numero; })]);
  for (const [l, c] of pares) if (c.length === 1 && pares.filter(([, x]) => x.includes(c[0])).length === 1) unir(l, c[0]);

  // 5. O resto a pessoa decide
  const duvidas = [];
  const sobras = [];
  const faltam = [];
  for (const l of pendentes()) {
    const c = [...livres].map((p) => ({ p, c: comparar(l, p) })).filter(({ p, c: x }) => !x.conflito && (semDados(l) ? x.numero && !disputados.has(p) : x.dias === null || x.dias <= LONGE));
    if (c.length) duvidas.push({ linha: l, candidatos: c.sort((a, b) => (a.c.dias ?? 99) - (b.c.dias ?? 99) || a.p.i - b.p.i).map(({ p }) => p.pdf) });
    // linha sem programa nem data e sem PDF é resto do formulário
    else if (semDados(l)) sobras.push(l);
    else faltam.push(l);
  }
  return {
    pares: linhas.filter((l) => !sobras.includes(l)).map((linha) => ({ linha, pdf: par.get(linha)?.pdf })),
    semLinha: [...livres].sort((a, b) => a.i - b.i).map((p) => p.pdf),
    porOrdem, duvidas, sobras, faltam,
  };
}

module.exports = { ligar, outraRodada, numerosDePrograma, semDados, semZeros };
