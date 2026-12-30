// Regras da tela de perguntas: ordem dos passos e documentos ao lado. Dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const carregar = () => import(pathToFileURL(path.join(__dirname, '../../frontend/src/revisao.js')).href);

const item = (id, tipo, nome) => ({ id, tipo, nome, rotulo: tipo });
const r = {
  itens: [item('f1', 'ficha', 'Ficha A.xlsx'), item('f2', 'ficha', 'Ficha B.xlsx'), item('p1', 'estatistica', '01_x.pdf'), item('p3', 'estatistica', '03_x.pdf'), item('a', 'anexo_a', 'Anexo A.docx'), item('g', 'foto', 'placa.jpg')],
  dados: { estudos: [{ numero: '1', arquivo: '01_x.pdf' }, { numero: '3', arquivo: '03_x.pdf' }] },
};

test('próximo passo: pula respondidos e adiados, dá a volta e para no fim', async () => {
  const { proximoPasso } = await carregar();
  const ps = [['a', false], ['b', true], ['c', false], ['d', false]].map(([id, pronto]) => ({ id, pronto }));
  assert.equal(proximoPasso(ps, 'a'), 'c');
  assert.equal(proximoPasso(ps, 'd'), 'a');
  assert.equal(proximoPasso(ps, 'a', new Set(['a', 'c'])), 'd');
  assert.equal(proximoPasso(ps, 'd', new Set(['a', 'c', 'd'])), null);
  assert.equal(proximoPasso([{ id: 'x', pronto: false }], 'x'), null);
});

test('documentos: a letra da opção leva ao arquivo de onde ela veio', async () => {
  const { documentosDoPasso } = await carregar();
  const p = { codigo: 'x', titulo: 'Data', detalhe: '', perguntas: [{ caminho: ['correcoes', 'estudos', '3', 'data'], opcoes: [{ valor: '07/12/2026', origem: 'Ficha' }, { valor: '08/12/2026', origem: 'PDF' }] }] };
  const d = documentosDoPasso(p, r);
  assert.deepEqual(d.map((x) => [x.id, x.letras.join()]), [['f1', 'A'], ['f2', 'A'], ['p3', 'B']]);
  assert.deepEqual(d[0].valores, ['07/12/2026']);
  assert.deepEqual(documentosDoPasso({ codigo: 'y', titulo: 'Qual PDF?', detalhe: '', opcoes: [{ id: 'p3' }, { id: 'p1' }] }, r).map((x) => x.id), ['p3', 'p1']);
});

test('documentos: estudos e fotos citados no texto', async () => {
  const { documentosDoPasso } = await carregar();
  assert.deepEqual(documentosDoPasso({ codigo: 'criterio', titulo: 'Valor fora', detalhe: 'Estudo 1 e 3.' }, r).map((x) => x.id), ['p1', 'p3']);
  assert.deepEqual(documentosDoPasso({ codigo: 'campo_lote', titulo: 'Lote', detalhe: 'Consulte a foto do rótulo.', campo: { rotulo: 'Lote' } }, r).map((x) => x.id), ['g']);
  assert.deepEqual(documentosDoPasso({ codigo: 'arquivo_desconhecido', titulo: 'Arquivo', detalhe: 'z.xyz: nada' }, r), []);
});

test('o que só o técnico resolve não vira pergunta', async () => {
  const { soDoTecnico, idDoPasso } = await carregar();
  assert.ok(soDoTecnico({ nivel: 'falta', tecnico: true, codigo: 'ficha_ausente' }));
  assert.ok(!soDoTecnico({ nivel: 'falta', tecnico: true, campo: {} }));
  assert.equal(idDoPasso({ codigo: 'c', chave: 'c:1', perguntas: [] }), 'c');
  assert.equal(idDoPasso({ codigo: 'c', chave: 'c:1' }), 'c:1');
});

test('dado em dúvida não aparece como lido, e a faixa junta os estudos', async () => {
  const { emDuvida, faixa } = await import('../../frontend/src/revisao.js');
  const passos = [
    { pronto: false, campo: { caminho: 'manuais.cliente_endereco' } },
    { pronto: false, perguntas: [{ caminho: ['correcoes', 'campos', 'equipamento_serie'] }, { caminho: ['correcoes', 'estudos', '3', 'data'] }] },
    { pronto: true, campo: { caminho: 'manuais.sistema_validador' } },
  ];
  assert.deepEqual([...emDuvida(passos)], ['cliente_endereco', 'equipamento_serie']);
  assert.equal(faixa([{ a: '3,02', b: '3,1' }, { a: '-', b: '-' }, { a: '2,9', b: '10,2' }], 'a', 'b'), '2,9 a 10,2');
  assert.equal(faixa([{ a: '-' }], 'a', 'a'), '');
});
