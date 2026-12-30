// Trocar o zip sem perder o preenchido, lembrar o que foi resolvido, avisar
// quando o Word ficou velho e guardar o Histórico no computador.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const PizZip = require('pizzip');
const cfg = require('../src/config');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-troca-'));
for (const [k, n] of [['PASTA_UPLOADS', 'uploads'], ['PASTA_SAIDA', 'saida'], ['PASTA_DADOS', 'dados']]) {
  cfg[k] = path.join(tmp, n);
  if (n !== 'dados') fs.mkdirSync(cfg[k]);
}
const { pastaDoJob, lerMeta } = require('../src/jobs');
const pacote = require('../src/ingestao/pacote');
const troca = require('../src/ingestao/troca');
const historico = require('../src/historico');
const { situacaoDoWord } = require('../src/gerado');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const gravarZip = (destino, arquivos) => {
  const z = new PizZip();
  for (const [n, c] of Object.entries(arquivos)) z.file(n, c);
  fs.writeFileSync(destino, z.generate({ type: 'nodebuffer' }));
  return destino;
};
async function novo(nome, arquivos) {
  const id = crypto.randomUUID();
  fs.mkdirSync(pastaDoJob(id), { recursive: true });
  await pacote.criarPacote(id, gravarZip(path.join(pastaDoJob(id), 'pacote.zip'), arquivos), nome);
  return id;
}
const trocar = (id, nome, arquivos) => pacote.trocarZip(id, gravarZip(path.join(pastaDoJob(id), 'troca-x.zip'), arquivos), nome);

test('trocar o zip mantém o que foi digitado e só as conferências que não mudaram', async () => {
  const id = await novo('Autoclave L01T01L2026-01.zip', { 'p/estranho.xyz': 'a', 'p/outro.xyz': 'b' });
  let r = await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'LOTE-1', cliente_endereco: 'Rua A' } });
  await pacote.ajustar(id, { confirmar: r.pendencias.filter((p) => p.nivel === 'conferir').map((p) => p.chave) });
  await trocar(id, 'Autoclave L01T01L2026-01 completo.zip', { 'p/estranho.xyz': 'a', 'p/mais.xyz': 'c' });
  assert.equal(pacote.situacaoDoPacote(id), null);
  r = await pacote.revisar(id);
  assert.equal(r.ajustes.manuais.indicador_micro_lote, 'LOTE-1');
  assert.equal(r.zipNome, 'Autoclave L01T01L2026-01 completo.zip');
  const desc = Object.fromEntries(r.pendencias.filter((p) => p.codigo === 'arquivo_desconhecido').map((p) => [p.detalhe.split(':')[0], p.confirmado]));
  assert.deepEqual(desc, { 'estranho.xyz': true, 'mais.xyz': false });
  assert.ok(!r.pendencias.some((p) => p.codigo === 'zip_outro'));
  assert.equal(fs.readdirSync(pastaDoJob(id)).filter((n) => /^(itens|troca)/.test(n)).length, 1, 'sobra só a pasta do zip novo');
});

test('zip novo com outro número de relatório pede conferência', async () => {
  const id = await novo('Autoclave L01T01L2026-01.zip', { 'p/a.xyz': 'a' });
  await trocar(id, 'Autoclave L02T02L2026-99.zip', { 'p/a.xyz': 'a' });
  const p = (await pacote.revisar(id)).pendencias.find((x) => x.codigo === 'zip_outro');
  assert.match(p.detalhe, /era L01T01L2026-01, agora L02T02L2026-99/);
});

test('zip novo com defeito não estraga o relatório aberto', async () => {
  const id = await novo('Autoclave.zip', { 'p/a.xyz': 'a' });
  await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'L9' } });
  const ruim = path.join(pastaDoJob(id), 'troca-y.zip');
  fs.writeFileSync(ruim, 'isto não é zip');
  const log = console.error; console.error = () => {};
  await pacote.trocarZip(id, ruim, 'ruim.zip');
  console.error = log;
  assert.match(pacote.situacaoDoPacote(id).erro, /continua com o zip anterior/);
  assert.equal(pacote.situacaoDoPacote(id), null, 'avisa uma vez só');
  const r = await pacote.revisar(id);
  assert.equal(r.zipNome, 'Autoclave.zip');
  assert.equal(r.ajustes.manuais.indicador_micro_lote, 'L9');
  assert.ok(r.itens.length === 1 && fs.existsSync(lerMeta(id).itens[0].caminho));
});

test('valor digitado que diverge do arquivo novo volta para conferência', () => {
  const de = (tag) => ({ dados: { equipamento_tag: tag, estudos: [{ numero: '3', data: '08/12/2026' }] }, materiais: {} });
  const ajustes = { correcoes: { campos: { equipamento_tag: 'T-2' }, estudos: { 3: { data: '07/12/2026' } } } };
  assert.deepEqual(troca.acharConflitos(ajustes, de('T-1'), de('T-3')), [{ caminho: ['correcoes', 'campos', 'equipamento_tag'], rotulo: 'TAG', novo: 'T-3' }]);
  assert.deepEqual(troca.acharConflitos(ajustes, de('T-1'), de('T-1')), [], 'arquivo não mudou');
  assert.deepEqual(troca.acharConflitos(ajustes, de('T-1'), de('T-2')), [], 'arquivo novo concorda');
  assert.equal(troca.acharConflitos(ajustes, de('T-3'), de('T-3'), [{ caminho: ['correcoes', 'campos', 'equipamento_tag'], novo: 'T-3' }]).length, 1, 'conflito ainda aberto continua');
});

test('campo preenchido continua na tela, editável, e volta a faltar se for apagado', async () => {
  const id = await novo('Autoclave.zip', { 'p/a.xyz': 'a' });
  const lote = (r, onde) => r[onde].find((p) => p.codigo === 'campo_indicador_micro_lote');
  assert.ok(lote(await pacote.revisar(id), 'pendencias'));
  let r = await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'ERRADO' } });
  assert.equal(lote(r, 'resolvidos').campo.valor, 'ERRADO');
  r = await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'CERTO' } });
  assert.equal(lote(r, 'resolvidos').campo.valor, 'CERTO');
  r = await pacote.ajustar(id, { manuais: { indicador_micro_lote: '' } });
  assert.ok(!lote(r, 'resolvidos') && lote(r, 'pendencias'));
});

test('dois ajustes ao mesmo tempo: nenhum se perde', async () => {
  const id = await novo('Autoclave.zip', { 'p/a.xyz': 'a' });
  await Promise.all(['lote', 'modelo', 'fabricante'].map((k) => pacote.ajustar(id, { manuais: { [`indicador_micro_${k}`]: k } })));
  const m = lerMeta(id).ajustes.manuais;
  assert.deepEqual([m.indicador_micro_lote, m.indicador_micro_modelo, m.indicador_micro_fabricante], ['lote', 'modelo', 'fabricante']);
});

test('Word fica desatualizado quando um dado muda, e volta a valer se o dado voltar', async () => {
  const { gerarJob } = require('../src/gerar_job');
  const id = await novo('Autoclave.zip', { 'p/a.xyz': 'a' });
  const r = await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'L1' } });
  const aviso = console.warn; console.warn = () => {};
  await gerarJob(id, r.dados, { rascunho: true });
  console.warn = aviso;
  historico.registrar(id, { ...r.dados, cliente_nome: 'Cliente X' }, 'autoclave');
  const doc = () => historico.listar().find((h) => h.jobId === id).documento;
  assert.equal(doc(), 'rascunho');
  assert.equal((await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'L2' } })).gerado.desatualizado, true);
  assert.equal(doc(), 'desatualizado');
  await pacote.ajustar(id, { manuais: { indicador_micro_lote: 'L1' } });
  assert.equal(situacaoDoWord(lerMeta(id)).desatualizado, false);
});

test('lista em andamento: mostra o que falta e esconde o que foi tirado', async () => {
  const id = await novo('Autoclave.zip', { 'p/a.xyz': 'a' });
  const achar = async () => (await pacote.listarPacotes()).find((p) => p.id === id);
  assert.ok((await achar()).bloqueiam > 0);
  await pacote.arquivar(id, true);
  assert.equal(await achar(), undefined);
  await pacote.arquivar(id, false);
  assert.ok(await achar());
});

test('Histórico: traz o do navegador sem os exemplos, uma vez só, e permite desfazer a exclusão', () => {
  const doNavegador = [
    { id: 1, cliente: 'Hospital Santa Clara', equipamento: 'Autoclave Tuttnauer', data: '14/09/2026', status: 'Aprovado' },
    { id: 1700000000000, cliente: 'Cliente real', equipamento: 'Estufa', data: '01/12/2026', usuario: 'Usuário', status: 'Aprovado' },
  ];
  assert.equal(historico.importar(doNavegador).novos, 1);
  assert.equal(historico.importar(doNavegador).novos, 0);
  const achar = () => historico.listar().find((h) => h.cliente === 'Cliente real');
  const { id } = achar();
  historico.marcarExcluido(id, true);
  assert.equal(achar(), undefined);
  historico.marcarExcluido(id, false);
  assert.equal(achar().resultado, 'aprovado');
});

test('Histórico: situação de relatório gerado não se edita à mão', () => {
  const r = historico.listar().find((h) => h.jobId);
  assert.equal(historico.editar(r.id, { status: 'Aprovado', cliente: 'Novo nome' }).documento, r.documento);
  assert.equal(historico.listar().find((h) => h.id === r.id).cliente, 'Novo nome');
  assert.notEqual(historico.listar().find((h) => h.id === r.id).resultado, 'aprovado');
});

test('Histórico com arquivo estragado avisa e não sobrescreve', () => {
  const f = path.join(cfg.PASTA_DADOS, 'historico.json');
  const antes = fs.readFileSync(f);
  fs.writeFileSync(f, '{quebrado');
  assert.throws(() => historico.importar([{ id: 9, cliente: 'x' }]), /com defeito/);
  assert.equal(fs.readFileSync(f, 'utf8'), '{quebrado');
  fs.writeFileSync(f, antes);
});
