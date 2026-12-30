// "Deixar em branco": sai vazio no Word e para de contar como dúvida. Dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const PizZip = require('pizzip');
const cfg = require('../src/config');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-branco-'));
for (const [k, n] of [['PASTA_UPLOADS', 'uploads'], ['PASTA_SAIDA', 'saida'], ['PASTA_DADOS', 'dados']]) {
  cfg[k] = path.join(tmp, n);
  fs.mkdirSync(cfg[k]);
}
const { pastaDoJob, lerMeta } = require('../src/jobs');
const pacote = require('../src/ingestao/pacote');
const { impressao } = require('../src/gerado');
const { chaveDoBranco, marcarBrancos, esvaziar } = require('../src/ingestao/em_branco');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('marca vale até responder, não libera o final e envelhece o Word', async () => {
  const id = crypto.randomUUID();
  fs.mkdirSync(pastaDoJob(id), { recursive: true });
  const z = new PizZip();
  z.file('p/a.xyz', 'a');
  const zip = path.join(pastaDoJob(id), 'pacote.zip');
  fs.writeFileSync(zip, z.generate({ type: 'nodebuffer' }));
  await pacote.criarPacote(id, zip, 'Autoclave L01T01L2026-01.zip');
  const item = (r) => r.pendencias.find((p) => p.codigo === 'campo_indicador_micro_lote');
  const antes = impressao(lerMeta(id));
  let r = await pacote.ajustar(id, { deixarEmBranco: [item(await pacote.revisar(id)).branco] });
  assert.equal(item(r).emBranco, true);
  assert.equal(r.podeGerar, false);
  assert.notEqual(impressao(lerMeta(id)), antes);
  await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'L-1' } });
  r = await pacote.ajustar(id, { manuais: { indicador_micro_lote: '' } });
  assert.equal(item(r).emBranco, false, 'resposta apagada volta a ser dúvida');
  r = await pacote.ajustar(id, { deixarEmBranco: [item(r).branco] });
  r = await pacote.ajustar(id, { tirarDoBranco: [item(r).branco] });
  assert.equal(item(r).emBranco, false);
});

test('só fica em branco o que é dado do relatório', () => {
  const q = (caminho, respondido = false) => ({ caminho, respondido });
  const falta = { nivel: 'falta', codigo: 'x', chave: 'x:1' };
  assert.equal(chaveDoBranco({ ...falta, campo: { caminho: 'manuais.cliente_endereco' } }), 'x');
  assert.equal(chaveDoBranco({ ...falta, tecnico: true }), null, 'arquivo que faltou');
  assert.equal(chaveDoBranco({ ...falta, perguntas: [q(['escolhas', 'ligacoes', 'a'])] }), null, 'qual PDF é de qual estudo');
  assert.equal(chaveDoBranco({ ...falta, perguntas: [q(['correcoes', 'estudos', '1', 'tipo'])] }), null);
  assert.equal(chaveDoBranco({ nivel: 'conferir', codigo: 'c', chave: 'c:1' }), null, 'só conferência');

  const ps = [
    { nivel: 'conferir', codigo: 'a', chave: 'a:1', porChave: true, perguntas: [q(['manuais', 'transdutor_pressao'], true)] },
    { nivel: 'conferir', codigo: 'b', chave: 'b:1', perguntas: [q(['correcoes', 'estudos', '1', 'programa'], true), q(['correcoes', 'estudos', '2', 'programa'])] },
    { nivel: 'conferir', codigo: 'd', chave: 'd:1', confirmado: true, porChave: true, perguntas: [q(['correcoes', 'campos', 'cliente_nome'], true)] },
  ];
  marcarBrancos(ps, ['a:1', 'b:1', 'd:1']);
  const dados = { transdutor_pressao: 'T-1', cliente_nome: 'Hospital Um', estudos: [{ numero: '1', programa: 'P1' }, { numero: '2', programa: 'P2' }] };
  esvaziar(dados, ps);
  assert.deepEqual(dados, { transdutor_pressao: '', cliente_nome: 'Hospital Um', estudos: [{ numero: '1', programa: 'P1' }, { numero: '2', programa: '' }] });
});
