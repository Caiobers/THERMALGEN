// Cada modelo Word tem que preencher sem erro e sem deixar tag à mostra.
const test = require('node:test');
const assert = require('node:assert/strict');
const PizZip = require('pizzip');
const cfg = require('../src/config');
const { gerarRelatorio } = require('../src/gerador');
const { prepararParaTemplate } = require('../src/finalizar');

const texto = (buf) => [...new PizZip(buf).file('word/document.xml').asText().matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');

for (const [id, modelo] of Object.entries(cfg.TEMPLATES)) {
  if (id === 'padrao') continue;
  test(`modelo ${id}`, () => {
    const dados = prepararParaTemplate({
      numero_relatorio: 'L00T00L2000-1', revisor_ltl_nome: 'Pessoa Revisora', programas: [], aprovadores: [],
      insumos: [{ nome: 'Insumo Teste', fabricante: 'F', lote: 'LOTE-9', validade: '01/2030' }],
      estudos: [{ numero: '1', tipo: 'Vazio', programa: 'P', resultado: 'Reprovado', t_min: '90', t_max: '91', t_media: '90,5', f0: '' }],
    }, id);
    const t = texto(gerarRelatorio(modelo, dados));
    assert.doesNotMatch(t, /\{[#/^]?\w+\}/);
    assert.doesNotMatch(t, /undefined|encontra-se QUALIFICADO/);
    assert.match(t, /Pessoa Revisora/);
    if (id === 'termodesinfectora') assert.match(t, /LOTE-9/);
  });
}
