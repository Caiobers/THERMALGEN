const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const PizZip = require('pizzip');
const { abrirZip, decodificarNome } = require('../src/ingestao/zip');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-zip-'));
test.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
let n = 0;
function zipar(arquivos) {
  const z = new PizZip();
  for (const [nome, conteudo] of Object.entries(arquivos)) z.file(nome, conteudo, { createFolders: false });
  const caminho = path.join(pasta, `${++n}.zip`);
  fs.writeFileSync(caminho, z.generate({ type: 'nodebuffer', compression: 'DEFLATE' }));
  return [caminho, path.join(pasta, `aberto${n}`)];
}

test('abre, ignora lixo e recusa o que é perigoso', async () => {
  const { itens, recusados } = await abrirZip(...zipar({
    'Eq/Ficha.xlsx': 'a', 'Eq/estudos/1°_x.pdf': 'b', '__MACOSX/x': 'c', 'Eq/Thumbs.db': 'd', 'Eq/~$Ficha.xlsx': 'e',
    'Eq/abrir.bat': 'f', '../fora.pdf': 'g', 'Eq/vazio.pdf': '',
  }));
  assert.deepEqual(itens.map((i) => i.nome).sort(), ['1°_x.pdf', 'Ficha.xlsx']);
  assert.deepEqual(recusados.map((r) => r.nome).sort(), ['../fora.pdf', 'Eq/abrir.bat', 'Eq/vazio.pdf']);
  assert.ok(!fs.existsSync(path.join(pasta, 'fora.pdf')));
  for (const i of itens) assert.match(path.basename(i.caminho), /^item-\d{4}\.(xlsx|pdf)$/);
});

test('respeita os limites de quantidade e de tamanho aberto', async () => {
  const lim = { MAX_ARQUIVOS: 2, MAX_MB_ABERTO: 10, MAX_MB_POR_ARQUIVO: 10 };
  await assert.rejects(abrirZip(...zipar({ a: '1', b: '2', c: '3' }), { limites: lim }), /mais de 2 itens/);
  const grande = 'x'.repeat(2 * 1024 * 1024);
  await assert.rejects(abrirZip(...zipar({ a: grande, b: `${grande}y` }), { limites: { ...lim, MAX_MB_ABERTO: 3 } }), /passa de 3 MB/);
});

test('zip quebrado dá mensagem clara', async () => {
  const c = path.join(pasta, 'ruim.zip');
  fs.writeFileSync(c, 'isto não é um zip');
  await assert.rejects(abrirZip(c, path.join(pasta, 'r')), /não é um \.zip válido/);
});

test('nome acentuado do Windows antigo', () => {
  assert.equal(decodificarNome({ fileNameRaw: Buffer.from([0x31, 0xf8, 0x5f, 0x43, 0x83, 0x6d]) }), '1°_Câm');
  assert.equal(decodificarNome({ fileNameRaw: Buffer.from('Relatório', 'utf8') }), 'Relatório');
});
