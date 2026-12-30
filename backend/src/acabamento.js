// Últimos retoques no .docx já montado (depois do Anexo A):
//  - tira o amarelo que marca os campos dentro do modelo;
//  - deixa o índice só com as seções que existem no relatório, na numeração certa.
const fs = require('fs');
const PizZip = require('pizzip');

const PARAGRAFO = /<w:p[ >](?:(?!<w:p[ >])[\s\S])*?<\/w:p>/g;
const texto = (xml) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');

const chave = (t) => t.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();

// Remonta as linhas do índice a partir dos títulos numerados que ficaram no
// relatório. As páginas são as do modelo até o Word atualizá-las.
function arrumarIndice(xml) {
  const linhas = [];
  const titulos = [];
  let novos = 0;
  xml = xml.replace(PARAGRAFO, (p) => {
    const nivel = Number(p.match(/<w:pStyle w:val="Ttulo([123])"/)?.[1]);
    const titulo = texto(p).trim();
    if (!nivel || !titulo || !/<w:numPr>/.test(p)) return p;
    let alvo = p.match(/<w:bookmarkStart [^>]*w:name="(_Toc\d+)"/)?.[1];
    if (!alvo) {
      novos++;
      alvo = `_Toc9900000${String(novos).padStart(2, '0')}`;
      const id = 990000 + novos;
      p = p
        .replace('</w:pPr>', `</w:pPr><w:bookmarkStart w:id="${id}" w:name="${alvo}"/>`)
        .replace(/<\/w:p>$/, `<w:bookmarkEnd w:id="${id}"/></w:p>`);
    }
    titulos.push({ nivel, titulo, alvo });
    return p;
  });
  for (const m of xml.matchAll(PARAGRAFO)) {
    const nivel = Number(m[0].match(/<w:pStyle w:val="Sumrio([123])"/)?.[1]);
    if (nivel && /PAGEREF/.test(m[0])) {
      const partes = [...m[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((x) => x[1]);
      linhas.push({ xml: m[0], inicio: m.index, fim: m.index + m[0].length, nivel, pagina: partes[partes.length - 1], titulo: chave(partes.slice(1, -1).join('')) });
    }
  }
  if (!linhas.length || !titulos.length) return xml;

  const primeira = linhas[0].xml;
  const corte = primeira.indexOf('<w:hyperlink ');
  const inicioCampo = primeira.slice(primeira.indexOf('</w:pPr>') + 8, corte);
  const molde = (nivel) => linhas.slice(1).find((l) => l.nivel === nivel)?.xml;
  if (corte < 0 || titulos.some((t) => !molde(t.nivel))) return xml;

  const contador = [0, 0, 0];
  let pagina = linhas[0].pagina;
  const prontas = titulos.map((t, i) => {
    contador[t.nivel - 1]++;
    contador.fill(0, t.nivel);
    const numero = t.nivel === 1 ? `${contador[0]}.` : contador.slice(0, t.nivel).join('.');
    pagina = linhas.find((l) => l.titulo === chave(t.titulo))?.pagina || pagina;
    const modelo = molde(t.nivel);
    const total = (modelo.match(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g) || []).length;
    let n = 0;
    const linha = modelo
      .replace(/_Toc\d+/g, () => t.alvo)
      .replace(/(<w:t(?: [^>]*)?>)[^<]*(<\/w:t>)/g, (_, a, b) => {
        n++;
        const valor = n === 1 ? numero : n === 2 ? t.titulo : n === total ? pagina : '';
        return a + valor + b;
      });
    return i ? linha : linha.replace('</w:pPr>', () => `</w:pPr>${inicioCampo}`);
  });
  return xml.slice(0, linhas[0].inicio) + prontas.join('') + xml.slice(linhas[linhas.length - 1].fim);
}

// Mantém cada quadro "Estudo N" inteiro na mesma página: todas as linhas, menos
// a última, ficam presas à seguinte.
function manterQuadrosJuntos(xml) {
  return xml.replace(/<w:tbl>(?:(?!<w:tbl>)[\s\S])*?<\/w:tbl>/g, (tbl) => {
    if (!/^Estudo\s*\d+/i.test(texto(tbl)) || !/M[ií]nima/.test(texto(tbl))) return tbl;
    const linhas = tbl.split(/(?=<w:tr[ >])/);
    return linhas
      .map((l, i) => (i === 0 || i === linhas.length - 1 ? l : l.replace(/<w:p(?: [^>]*)?>(?:(?!<\/w:p>)[\s\S])*/g, (p) => {
        if (/<w:keepNext/.test(p)) return p;
        if (/<w:pStyle [^>]*\/>/.test(p)) return p.replace(/(<w:pStyle [^>]*\/>)/, '$1<w:keepNext/>');
        if (/<w:pPr>/.test(p)) return p.replace('<w:pPr>', '<w:pPr><w:keepNext/>');
        return p.replace(/^(<w:p(?: [^>]*)?>)/, '$1<w:pPr><w:keepNext/></w:pPr>');
      })))
      .join('');
  });
}

function darAcabamento(caminho) {
  const zip = new PizZip(fs.readFileSync(caminho));
  for (const nome of Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))) {
    const antes = zip.file(nome).asText();
    let xml = antes.replace(/<w:highlight [^>]*\/>/g, '');
    if (nome === 'word/document.xml') xml = manterQuadrosJuntos(arrumarIndice(xml));
    if (xml !== antes) zip.file(nome, xml);
  }
  fs.writeFileSync(caminho, zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

module.exports = { darAcabamento, arrumarIndice };
