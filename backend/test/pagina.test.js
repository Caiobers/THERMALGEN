// Regras de página: o que não pode se partir e o que sai do Anexo A.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { manterQuadrosJuntos, manterTrechosJuntos } = require('../src/acabamento');
const { rodarPython } = require('../src/python');

const p = (t, ppr = '') => `<w:p>${ppr && `<w:pPr>${ppr}</w:pPr>`}<w:r><w:t>${t}</w:t></w:r></w:p>`;
const tr = (...c) => `<w:tr>${c.map((x) => `<w:tc>${p(x)}</w:tc>`).join('')}</w:tr>`;
const presos = (xml) => (xml.match(/<w:keepNext\/>/g) || []).length;

test('resumo repete o cabeçalho e o quadro do estudo não se parte', () => {
  const resumo = `<w:tbl><w:tblPr/>${tr('Estudo', 'Programa', 'Vazio/Carga', 'Resultado')}${tr('Estudo 1', 'A', 'Vazio', 'Aprovado').repeat(6)}</w:tbl>`;
  const r = manterQuadrosJuntos(resumo);
  assert.equal((r.match(/<w:tblHeader\/>/g) || []).length, 1);
  assert.equal(presos(r), 12);
  assert.equal(manterQuadrosJuntos(r), r);
});

test('trechos curtos ficam juntos', () => {
  const xml = p('Critério de aceitação:') + p('item') + p('Integrador Químico') + p('Lote:') + p('Validade:') + p('Anexos', '<w:pStyle w:val="Ttulo1"/>') + p('Dados');
  assert.equal(presos(manterTrechosJuntos(xml)), 5);
  assert.match(manterTrechosJuntos('<w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:t>a</w:t><w:br/><w:t>b</w:t></w:r></w:p>'), /w:val="left"/);
});

test('Anexo A: sai o quadro de foto vazio e a seção de câmara vazia sem foto', async () => {
  const vazio = '<w:sdt><w:sdtPr><w:showingPlcHdr/><w:picture/></w:sdtPr><w:sdtContent><w:p><w:r><w:drawing/></w:r></w:p></w:sdtContent></w:sdt>';
  const foto = '<w:p><w:r><w:drawing/></w:r></w:p>';
  const corpo = p('Apresenta o posicionamento dos sensores nos estudos em câmara vazia') + `<w:tbl><w:tr><w:tc>${vazio}</w:tc></w:tr></w:tbl>` + p('Obs.: x')
    + p('Apresenta o posicionamento dos sensores nos estudos com carga') + `<w:tbl><w:tr><w:tc>${foto}</w:tc></w:tr><w:tr><w:tc>${vazio}</w:tc></w:tr></w:tbl>` + p('Obs.: y');
  const py = `
import sys
sys.path.insert(0, sys.argv[1])
from lxml import etree
import mesclar_anexo as m
r = etree.fromstring('<w:body xmlns:w="' + m.W_NS + '">' + open(sys.argv[2], encoding='utf-8').read() + '</w:body>')
s = m.tirar_fotos_vazias(list(r))
sys.stdout.buffer.write(('|'.join(etree.QName(e).localname + ':' + str(len(e.findall('.//' + m.w('tr')))) for e in s)).encode())
`;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'thermalgen-'));
  fs.writeFileSync(path.join(pasta, 'teste.py'), py);
  fs.writeFileSync(path.join(pasta, 'corpo.xml'), corpo);
  const out = await rodarPython(path.join(pasta, 'teste.py'), [path.join(__dirname, '../src/extratores'), path.join(pasta, 'corpo.xml')]);
  fs.rmSync(pasta, { recursive: true });
  assert.equal(out, 'p:0|tbl:1|p:0');
});

test('Anexo A: conta etiqueta solta entre a foto e a "Obs."', () => {
  const { etiquetasSoltas } = require('../src/ingestao/classificar');
  const etiqueta = `<w:p><w:r><wp:anchor a="1"><w:txbxContent>${p('13')}</w:txbxContent>${'<a/>'.repeat(200)}</wp:anchor></w:r></w:p>`;
  const quadro = '<w:tbl><w:tr/></w:tbl>';
  assert.equal(etiquetasSoltas(etiqueta + quadro + etiqueta + etiqueta + p('Obs.: x')), 2);
  assert.equal(etiquetasSoltas(etiqueta + quadro + p('Obs.: x') + etiqueta + quadro), 0);
});

test('comentário da ficha perde os espaços de alinhamento', () => {
  const { prepararParaTemplate } = require('../src/finalizar');
  assert.equal(prepararParaTemplate({ estudos: [], comentarios: 'um.' + ' '.repeat(40) + 'dois.\ntrês' }, 'peroxido').comentarios, 'um. dois.\ntrês');
});

test('todo modelo leva o selo e a linha de acreditação', () => {
  const PizZip = require('pizzip');
  for (const [nome, caminho] of Object.entries(require('../src/config').TEMPLATES)) {
    const zip = new PizZip(fs.readFileSync(caminho));
    assert.match(zip.file('word/header2.xml').asText(), /CRL 1633/, nome);
    const doc = zip.file('word/document.xml').asText();
    const id = doc.slice(0, doc.indexOf('QUALIFICAÇÃO')).match(/r:embed="([^"]+)"/)?.[1];
    const alvo = zip.file('word/_rels/document.xml.rels').asText().match(new RegExp(`<Relationship [^>]*Id="${id}"[^>]*>`))?.[0].match(/Target="([^"]+)"/)[1];
    assert.ok(alvo && zip.file(`word/${alvo}`), nome);
  }
});
