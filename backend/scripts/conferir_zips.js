// Passa um ou mais .zip de equipamento pelo mesmo caminho da tela e mostra o que
// foi lido. Se houver um relatório .docx pronto dentro do zip, compara os números.
//
//   node scripts/conferir_zips.js [--saida pasta] arquivo.zip|pasta ...
//
// Nada é gravado junto dos zips: tudo vai para a pasta de saída (padrão: temporária).
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const PizZip = require('pizzip');
const cfg = require('../src/config');

const args = process.argv.slice(2);
const i = args.indexOf('--saida');
const saida = path.resolve(i >= 0 ? args.splice(i, 2)[1] : fs.mkdtempSync(path.join(os.tmpdir(), 'thermalgen-')));
cfg.PASTA_UPLOADS = path.join(saida, 'envios');
cfg.PASTA_SAIDA = path.join(saida, 'relatorios');
for (const p of [cfg.PASTA_UPLOADS, cfg.PASTA_SAIDA]) fs.mkdirSync(p, { recursive: true });

const { pastaDoJob, lerMeta } = require('../src/jobs');
const { criarPacote, revisar, situacaoDoPacote } = require('../src/ingestao/pacote');
const { gerarJob } = require('../src/gerar_job');

const acharZips = (p) =>
  fs.statSync(p).isDirectory()
    ? fs.readdirSync(p).flatMap((n) => acharZips(path.join(p, n)))
    : /\.zip$/i.test(p) ? [p] : [];

const num = (t) => (String(t ?? '').match(/-?\d+(?:,\d+)?/) || [null])[0];

// Texto de cada quadro "Estudo N" do item Estatísticas de um relatório pronto.
function quadrosDoRelatorio(caminho) {
  const xml = new PizZip(fs.readFileSync(caminho)).file('word/document.xml').asText();
  const linhas = xml.split('</w:p>').map((p) => [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('').trim());
  const inicio = linhas.lastIndexOf('Estatísticas');
  const quadros = {};
  let atual = null;
  for (const l of linhas.slice(inicio + 1)) {
    if (/^Comentários/.test(l)) break;
    const m = l.match(/^Estudo\s*(\d+)/i);
    if (m) atual = m[1];
    if (atual) quadros[atual] = `${quadros[atual] || ''} ${l}`;
  }
  return quadros;
}

function comparar(meta, dados) {
  const pronto = meta.itens.find((x) => x.tipo === 'relatorio_final' && x.ext === '.docx');
  if (!pronto) return ['sem relatório .docx pronto no zip'];
  const quadros = quadrosDoRelatorio(pronto.caminho);
  if (!Object.keys(quadros).length) return ['o relatório pronto não tem quadros "Estudo N": confira os números à mão'];
  const difs = [];
  for (const e of dados.estudos) {
    const texto = quadros[e.numero];
    if (!texto) { difs.push(`estudo ${e.numero}: não está no relatório pronto`); continue; }
    const numeros = new Set(texto.match(/\d+(?:,\d+)?/g));
    const lidos = [e.t_min, e.t_max, e.t_media, e.p_min, e.p_max, e.p_media, e.f0,
      ...(e.fases?.length > 1 ? e.fases.flatMap((f) => [f.min, f.max, f.media, f.fase_t_min, f.fase_t_max, f.fase_t_media]) : [])];
    const fora = [...new Set(lidos.map(num).filter((n) => n && !numeros.has(n)))];
    // número do pronto que não aparece no que foi lido, tirando o próprio nº do estudo
    if ([e.t_min, e.t_max, e.t_media].some((v) => !num(v)) && numeros.size > 2) difs.push(`estudo ${e.numero}: sem temperatura lida | relatório: ${[...numeros].join(' ')}`);
    if (fora.length) difs.push(`estudo ${e.numero}: li ${fora.join('; ')} | relatório: ${[...numeros].join(' ')}`);
  }
  return difs.length ? difs : [`${dados.estudos.length} estudos iguais ao relatório pronto`];
}

(async () => {
  for (const zip of args.flatMap(acharZips)) {
    const id = crypto.randomUUID();
    fs.mkdirSync(pastaDoJob(id), { recursive: true });
    const copia = path.join(pastaDoJob(id), 'pacote.zip');
    fs.copyFileSync(zip, copia);
    console.log(`\n===== ${path.basename(zip)}`);
    await criarPacote(id, copia, path.basename(zip));
    const erro = situacaoDoPacote(id);
    if (erro) { console.log(`ERRO: ${erro.erro}`); continue; }
    const r = await revisar(id);
    const tipos = {};
    r.itens.forEach((x) => { tipos[x.tipo] = (tipos[x.tipo] || 0) + 1; });
    console.log(`equipamento: ${r.equipamentoId} | estudos: ${r.dados.estudos.length} | falta: ${r.bloqueiam} | conferir: ${r.aConferir}`);
    console.log(`arquivos: ${Object.entries(tipos).map(([t, n]) => `${t} ${n}`).join(', ')}`);
    r.pendencias.forEach((p) => console.log(`  [${p.nivel}] ${p.titulo} | ${p.detalhe}`));
    comparar(lerMeta(id), r.dados).forEach((l) => console.log(`  comparação: ${l}`));
    if (r.equipamentoId) {
      try {
        const g = await gerarJob(id, r.dados, { rascunho: !r.podeGerar });
        console.log(`  word: ${path.join(cfg.PASTA_SAIDA, `${id}.docx`)}${g.previewPdf ? ' (com PDF)' : ''}`);
        g.avisos.forEach((a) => console.log(`  aviso: ${a}`));
      } catch (e) { console.log(`  ERRO ao gerar: ${e.message}`); }
    }
  }
  console.log(`\nSaída em ${saida}`);
})();
