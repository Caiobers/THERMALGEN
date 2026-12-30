// Confere os números contra zips reais, que não ficam no repositório.
//   THERMALGEN_ZIPS="C:\pasta\com\zips" npm test
// Os valores esperados vêm dos PDFs dos estudos, não do relatório digitado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const cfg = require('../src/config');

const PASTA = process.env.THERMALGEN_ZIPS;
const ESPERADO = {
  32620: { serie: '12180', a0: ['234,86', '235,09', '233,09', '237,37', '226,77', '231,77', '226,3', '231,65', '112,4', '106,54', '109,42', '106,09', '109,71', '111,24', '112,21', '113,43'], falta: ['campo_cliente_endereco', 'insumos', 'testes_limpeza'] },
  33083: { a0: ['36,495', '38,153', '36,972', '35,874', '37,986', '38,186', '37,859', '38,366', '37,741', '58,154', '54,63', '37,323'], falta: ['campo_cliente_endereco', 'insumos', 'testes_limpeza'] },
  33105: { inclui: ['ficha_ausente', 'anexo_a_ausente', 'estatistica_ausente', 'certificado_ausente'] },
  32765: { inclui: ['anexo_a_ausente', 'estatistica_ausente', 'certificado_ausente'] },
  32370: { inclui: ['ficha_ausente', 'anexo_a_ausente', 'estatistica_ausente'] },
};

for (const [numero, esp] of Object.entries(ESPERADO)) {
  // A mesma ordem de serviço pode ter mais de um equipamento, cada um no seu zip.
  const arquivos = PASTA ? fs.readdirSync(PASTA).filter((n) => n.includes(numero) && /\.zip$/i.test(n)) : [];
  for (const [i, arquivo] of (arquivos.length ? arquivos : [null]).entries()) test(`zip ${numero}${i ? ` (${i + 1})` : ''}`, { skip: !arquivo && 'zip não disponível' }, async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-real-'));
    try {
      cfg.PASTA_UPLOADS = tmp;
      const { pastaDoJob } = require('../src/jobs');
      const { criarPacote, revisar } = require('../src/ingestao/pacote');
      const id = crypto.randomUUID();
      fs.mkdirSync(pastaDoJob(id), { recursive: true });
      const copia = path.join(pastaDoJob(id), 'pacote.zip');
      fs.copyFileSync(path.join(PASTA, arquivo), copia);
      await criarPacote(id, copia, arquivo);
      const r = await revisar(id);
      if (esp.serie && !String(r.dados.equipamento_serie).includes(esp.serie)) return t.skip('outro equipamento da mesma ordem de serviço');
      const falta = r.pendencias.filter((p) => p.nivel === 'falta').map((p) => p.codigo);
      assert.equal(r.podeGerar, false);
      if (esp.falta) {
        // Se o zip veio sem o certificado do validador, o app tem que apontar a falta dele.
        // O nome do arquivo também conta: se ele veio e não foi reconhecido, o teste falha.
        const semCertificado = !r.itens.some((x) => x.tipo === 'certificado_validador' || /certificado de calibra.*temperatura.*\.pdf$/i.test(x.nome.normalize('NFC')));
        assert.deepEqual(falta.sort(), [...esp.falta, ...(semCertificado ? ['certificado_ausente'] : [])].sort());
      }
      (esp.inclui || []).forEach((c) => assert.ok(falta.includes(c), c));
      if (esp.a0) {
        const limpo = (v) => String(v).replace(/ minutos$/, '').replace(/(,\d*?)0+$/, '$1').replace(/,$/, '');
        assert.deepEqual(r.dados.estudos.filter((e) => /carga/i.test(e.tipo)).map((e) => limpo(e.f0)), esp.a0);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}
