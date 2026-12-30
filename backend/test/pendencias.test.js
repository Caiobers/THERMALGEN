const test = require('node:test');
const assert = require('node:assert/strict');
const { levantarPendencias } = require('../src/ingestao/pendencias');
const { numeroDoEstudo } = require('../src/mapping');

const numeroDoArquivo = (i) => numeroDoEstudo({ nome: i.nome, ensaio: i.info?.ensaio });
const base = (itens, extra = {}) => ({
  meta: { zipNome: 'x.zip', itens, manuais: {}, estudos: [], estudosRepetidos: [], recusados: [], equipamentoId: 'termodesinfectora', equipamentoDetectado: {}, ...extra },
  dados: { estudos: [], programas: [] }, avisos: [], ficha: null, pdfs: [], numeroDoArquivo,
});
const item = (tipo, nome, mais = {}) => ({ id: nome, tipo, nome, pasta: 'x', ext: nome.slice(nome.lastIndexOf('.')), info: {}, ...mais });

test('só com .v8x: diz quais estudos faltam e como exportar', () => {
  const p = levantarPendencias(base([1, 2, 10].map((n) => item('original', `${n}°_Lavadora.v8x`, { info: { software: 'ValSuite' } }))));
  const e = p.find((x) => x.codigo === 'estatistica_ausente');
  assert.equal(e.nivel, 'falta');
  assert.match(e.detalhe, /1, 2 e 10/);
  assert.match(e.detalhe, /\.v8x/);
  assert.match(e.comoResolver, /Relatório de Estatísticas/);
  for (const c of ['ficha_ausente', 'anexo_a_ausente', 'certificado_ausente']) assert.ok(p.some((x) => x.codigo === c), c);
});

test('dois certificados ou duas fichas diferentes pedem escolha', () => {
  const p = levantarPendencias(base([
    item('ficha', 'a.xlsx'), item('ficha', 'b.xlsx'),
    item('certificado_validador', 'c1.pdf', { info: { numero: '1' } }), item('certificado_validador', 'c2.pdf', { info: { numero: '2' } }),
  ]));
  assert.deepEqual(p.find((x) => x.codigo === 'ficha_multipla').opcoes.map((o) => o.id), ['todas', 'a.xlsx', 'b.xlsx']);
  assert.equal(p.find((x) => x.codigo === 'certificado_multiplo').opcoes.length, 2);
});

test('limite do A0: sem valor fixo, avisa quando os estudos divergem', () => {
  const b = base([]);
  b.pdfs = [['1', 65], ['2', 80]].map(([n, v]) => ({ nome: `${n}_x.pdf`, linhasTexto: [], estatisticasGlobais: { letalidadeDetalhe: { temperaturaMinima: v } } }));
  b.dados.estudos = b.pdfs.map((x, i) => ({ numero: String(i + 1), arquivo: x.nome, tipo: 'Carga', f0: '40', t_min: '90', t_max: '91', t_media: '90,5' }));
  b.dados.a0_temperatura_minima = '65';
  const a = levantarPendencias(b).find((x) => x.codigo === 'a0_limite');
  assert.equal(a.nivel, 'conferir');
  assert.match(a.detalhe, /65 °C \(estudo 1\); 80 °C \(estudo 2\)/);
  b.pdfs.forEach((x) => { x.estatisticasGlobais.letalidadeDetalhe.temperaturaMinima = null; });
  assert.equal(levantarPendencias(b).find((x) => x.codigo === 'a0_limite').nivel, 'falta');
});

test('a confirmação vale só para o texto que a pessoa viu', () => {
  const faz = (nome) => levantarPendencias(base([item('desconhecido', nome)])).find((x) => x.codigo === 'arquivo_desconhecido').chave;
  assert.equal(faz('a.pdf'), faz('a.pdf'));
  assert.notEqual(faz('a.pdf'), faz('b.pdf'));
});
