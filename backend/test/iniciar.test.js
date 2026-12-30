// O app de uso diário não pode vigiar arquivos: no Windows, só ler um script da
// geração já conta como mudança e reiniciaria o servidor no meio do relatório.
const test = require('node:test');
const assert = require('node:assert/strict');
const { scripts } = require('../package.json');

test('o servidor de uso diário não reinicia sozinho', () => {
  assert.doesNotMatch(scripts.dev, /--watch/);
  assert.doesNotMatch(scripts.start, /--watch/);
});
