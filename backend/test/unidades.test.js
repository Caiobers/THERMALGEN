const test = require('node:test');
const assert = require('node:assert/strict');
const { interpretarLetalidade, paraNumero } = require('../src/extratores/pdf');
const { numeroDoEstudo } = require('../src/mapping');
const { avaliarConclusao, montarInsumos, prepararParaTemplate, contagem } = require('../src/finalizar');
const { arrumarIndice } = require('../src/acabamento');

test('números com milhar e decimal', () => {
  assert.equal(paraNumero('2.189,70'), 2189.7);
  assert.equal(paraNumero('2,189.70'), 2189.7);
  assert.equal(paraNumero('92,58'), 92.58);
  assert.equal(paraNumero('-'), null);
});

test('A0 do ValSuite vem em segundos e sai em minutos, com o limite do PDF', () => {
  const r = interpretarLetalidade(
    'ValSuite Pro Relatório de A0 Temperatura de Referência (°C): 80,00 Temperatura mín. de letalidade (°C): 65,00 Letalidade - mín. Série Letalidade:2189,70'
  );
  assert.equal(r.tipo, 'A0');
  assert.equal(r.unidadeOriginal, 'segundos');
  assert.ok(Math.abs(r.minutos - 36.495) < 1e-9);
  assert.equal(r.temperaturaMinima, 65);
});

test('F0 do ValSuite continua em minutos', () => {
  const r = interpretarLetalidade('ValSuite Pro Relatório de F0 Temperatura de Referência (°C): 121,10 Letalidade - mín. Série Letalidade:38,26');
  assert.equal(r.tipo, 'F0');
  assert.equal(r.minutos, 38.26);
});

test('número do estudo vem do nome', () => {
  assert.equal(numeroDoEstudo({ nome: '1°_Lavadora NS 12.pdf' }), '1');
  assert.equal(numeroDoEstudo({ nome: '03_Autoclave.pdf' }), '3');
  assert.equal(numeroDoEstudo({ nome: 'Estudo 12 - carga.pdf' }), '12');
  assert.equal(numeroDoEstudo({ nome: 'Carga Flash.pdf' }), null);
});

test('conclusão só é "QUALIFICADO" com todos aprovados', () => {
  const com = (...r) => avaliarConclusao({ estudos: r.map((resultado, i) => ({ numero: String(i + 1), resultado })) }, 'autoclave').situacao;
  assert.equal(com('Aprovado', 'Aprovado'), 'aprovado');
  assert.equal(com('Aprovado', 'Reprovado'), 'reprovado');
  assert.equal(com('Aprovado', ''), 'pendente');
  assert.equal(com(), 'pendente');
});

test('insumos não somem quando a lista passa duas vezes', () => {
  const dados = { estudos: [], insumos: [{ nome: 'Detergente', fabricante: 'F', lote: '1', validade: '01/2030' }, { nome: '', lote: '' }] };
  const uma = montarInsumos(dados, 'termodesinfectora');
  assert.equal(uma.length, 1);
  assert.deepEqual(montarInsumos({ insumos: uma }, 'termodesinfectora'), uma);
  assert.equal(prepararParaTemplate(prepararParaTemplate(dados, 'termodesinfectora'), 'termodesinfectora').insumos.length, 1);
});

test('contagem por extenso', () => {
  assert.equal(contagem(16), 'dezesseis (16) estudos consecutivos');
  assert.equal(contagem(1), 'um (01) estudo consecutivo');
});

test('índice acompanha as seções que ficaram', () => {
  const p = (estilo, corpo, extra = '') => `<w:p ><w:pPr><w:pStyle w:val="${estilo}"/>${extra}</w:pPr>${corpo}</w:p>`;
  const t = (x) => `<w:r><w:t>${x}</w:t></w:r>`;
  const linha = (n, num, tit, alvo, pg) => p(`Sumrio${n}`, `${num === '1.' ? '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' : ''}<w:hyperlink w:anchor="${alvo}">${t(num)}${t(tit)}<w:instrText> PAGEREF ${alvo} </w:instrText>${t(pg)}</w:hyperlink>`);
  const titulo = (n, tit, alvo) => p(`Ttulo${n}`, (alvo ? `<w:bookmarkStart w:id="1" w:name="${alvo}"/>` : '') + t(tit), '<w:numPr></w:numPr>');
  const xml = arrumarIndice(
    linha(1, '1.', 'Objetivo', '_Toc1', '4') + linha(1, '2.', 'Ensaios', '_Toc2', '5') + linha(2, '2.1', 'Teste X', '_Toc3', '5') + linha(2, '2.2', 'Teste Y', '_Toc4', '6') +
    titulo(1, 'Objetivo', '_Toc1') + titulo(1, 'Ensaios', '_Toc2') + titulo(2, 'Teste Y')
  );
  const indice = [...xml.matchAll(/<w:p >(?:(?!<w:p )[\s\S])*?Sumrio[\s\S]*?<\/w:p>/g)].map((m) => [...m[0].matchAll(/<w:t>([^<]*)/g)].map((x) => x[1]).join('|'));
  assert.deepEqual(indice, ['1.|Objetivo|4', '2.|Ensaios|5', '2.1|Teste Y|6']);
  assert.equal((xml.match(/fldCharType="begin"/g) || []).length, 1);
  const alvo = xml.match(/w:name="(_Toc99\d+)"/)[1];
  assert.ok(xml.includes(`w:anchor="${alvo}"`));
});
