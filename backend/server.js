// Servidor do ThermalGen. Rode com:  npm run dev  (na pasta raiz do projeto)
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const cfg = require('./src/config');
const { pastaDoJob, lerMeta, salvarMeta, processarJob, resumoArquivos } = require('./src/jobs');
const { camposManuais, METADATA_CAMPOS_FICHA } = require('./src/mapping');
const { lerFicha } = require('./src/extratores/xlsx');
const { lerPdf } = require('./src/extratores/pdf');
const PizZip = require('pizzip');
const { listarTagsDoTemplate } = require('./src/gerador');
const { gerarJob } = require('./src/gerar_job');
const historico = require('./src/historico');
const { situacaoDoWord } = require('./src/gerado');
const { rodarPython } = require('./src/python');
const { listarTemplates, obterCaminhoTemplate } = require('./src/templates_info');

fs.mkdirSync(cfg.PASTA_UPLOADS, { recursive: true });
fs.mkdirSync(cfg.PASTA_SAIDA, { recursive: true });

const app = express();
// Só a própria tela (neste computador) conversa com a API.
const ORIGEM_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
app.use(cors({ origin: (origem, cb) => cb(null, !origem || ORIGEM_LOCAL.test(origem)) }));
app.use(express.json({ limit: '10mb' }));

// ---------- Upload (multer) ----------
const EXTENSOES = { estudos: '.pdf', ficha: '.xlsx', anexoA: '.docx' };

// O navegador manda nomes acentuados em latin1; aqui corrigimos para UTF-8.
const nomeReal = (nome) => Buffer.from(nome, 'latin1').toString('utf8');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, pastaDoJob(req.jobId)),
  filename: (req, file, cb) => {
    req.contador = (req.contador || 0) + 1;
    cb(null, `${file.fieldname}-${req.contador}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const uploadMem = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
});

const upload = multer({
  storage,
  limits: { fileSize: cfg.MAX_MB_POR_ARQUIVO * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const esperado = EXTENSOES[file.fieldname];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!esperado) return cb(new Error(`Campo inesperado: ${file.fieldname}`));
    if (ext !== esperado) {
      return cb(new Error(`"${nomeReal(file.originalname)}" não é um arquivo ${esperado} (campo ${file.fieldname}).`));
    }
    cb(null, true);
  },
}).fields([
  { name: 'estudos', maxCount: cfg.MAX_PDFS },
  { name: 'ficha', maxCount: 1 },
  { name: 'anexoA', maxCount: 1 },
]);

function criarPastaDoJob(req, res, next) {
  req.jobId = crypto.randomUUID();
  fs.mkdirSync(pastaDoJob(req.jobId), { recursive: true });


  next();
}

// ---------- Rotas ----------
app.get('/api/saude', (req, res) => res.json({ ok: true }));

// Lista todos os templates cadastrados e suas tags ativas
app.get('/api/templates', (req, res) => {
  try {
    res.json({ templates: listarTemplates() });
  } catch (e) {
    console.error('[ERRO /api/templates]', e);
    res.status(500).json({ erro: e.message });
  }
});

// Download do arquivo de template Word (.docx)
app.get('/api/templates/:id/download', (req, res) => {
  try {
    const caminho = obterCaminhoTemplate(req.params.id);
    if (!caminho) return res.status(404).json({ erro: 'Template não encontrado' });
    res.download(caminho, path.basename(caminho));
  } catch (e) {
    console.error('[ERRO /api/templates/:id/download]', e);
    res.status(500).json({ erro: e.message });
  }
});

// Envio por zip único
app.use('/api/pacotes', require('./src/ingestao/rotas'));

// ---------- Histórico ----------
const doHistorico = (fn) => (req, res) => {
  try { res.json(fn(req) ?? { ok: true }); } catch (e) {
    if (!e.status) console.error('[ERRO /api/historico]', e);
    res.status(e.status || 500).json({ erro: e.message });
  }
};
app.get('/api/historico', doHistorico(() => ({ itens: historico.listar() })));
app.post('/api/historico', doHistorico((req) => historico.criarManual(req.body)));
app.post('/api/historico/importar', doHistorico((req) => historico.importar(req.body?.itens)));
app.patch('/api/historico/:id', doHistorico((req) => historico.editar(req.params.id, req.body)));
app.delete('/api/historico/:id', doHistorico((req) => historico.marcarExcluido(req.params.id, true)));
app.post('/api/historico/:id/restaurar', doHistorico((req) => historico.marcarExcluido(req.params.id, false)));

// Tags encontradas dentro do template Word
app.get('/api/template/tags', (req, res) => {
  try {
    const eq = req.query?.equipamentoId;
    const tpl = (eq && cfg.TEMPLATES?.[eq]) || cfg.TEMPLATES?.padrao || cfg.TEMPLATE;
    res.json({ tags: listarTagsDoTemplate(tpl) });
  } catch (e) {
    console.error('[ERRO /api/template/tags]', e);
    res.status(500).json({ erro: `Não consegui abrir o template: ${e.message}` });
  }
});

// Campos que a pessoa digita na tela (origem 'manual' no mapping.js)
app.get('/api/manuais', (req, res) => res.json({ campos: camposManuais(req.query?.equipamentoId) }));

// 1) Receber arquivos (pode vir sem nenhum: gera relatório em branco)
app.post('/api/jobs', criarPastaDoJob, (req, res) => {
  upload(req, res, (err) => {
    if (err) {
      fs.rmSync(pastaDoJob(req.jobId), { recursive: true, force: true });
      return res.status(400).json({ erro: err.message });
    }
    const f = req.files || {};
    const item = (a) => ({ nome: nomeReal(a.originalname), caminho: a.path });
    let manuais = {};
    try {
      manuais = JSON.parse(req.body?.manuais || '{}');
    } catch (e) {
      /* ignora JSON ruim */
    }
    let mapeamento = {};
    try {
      mapeamento = JSON.parse(req.body?.mapeamento || '{}');
    } catch (e) {}
    const meta = {
      id: req.jobId,
      equipamentoId: req.body?.equipamentoId,
      manuais,
      mapeamento,
      criadoEm: new Date().toISOString(),
      estudos: (f.estudos || []).map(item),
      ficha: f.ficha ? item(f.ficha[0]) : null,
      anexoA: f.anexoA ? item(f.anexoA[0]) : null,
    };
    salvarMeta(req.jobId, meta);
    res.json({ jobId: req.jobId, arquivos: resumoArquivos(meta) });
  });
});


// Inspecionar Ficha de Ensaio (Mapeador De/Para de Células)
app.post('/api/ficha/inspecionar', uploadMem.single('ficha'), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ erro: 'Nenhum arquivo de ficha (.xlsx) enviado para inspeção.' });
    }
    const f = await lerFicha(req.file.buffer);
    let customMap = {};
    try {
      customMap = JSON.parse(req.body?.mapeamento || '{}');
    } catch (_) {}

    const campos = METADATA_CAMPOS_FICHA.map((meta) => {
      const celulaAtual = (customMap[meta.tag] || meta.celulaPadrao).toUpperCase().trim();
      const cellData = f.grade.find(
        (c) => c.aba === f.abas[0] && c.endereco.toUpperCase() === celulaAtual
      );
      const valor =
        cellData && cellData.valor !== null && cellData.valor !== undefined
          ? String(cellData.valor).trim()
          : '';
      const isCustom = celulaAtual !== meta.celulaPadrao.toUpperCase();
      return {
        ...meta,
        celulaAtual,
        valor,
        isCustom,
        status: valor !== '' ? 'ok' : meta.opcional ? 'vazio' : 'alerta',
      };
    });

    res.json({
      ok: true,
      abas: f.abas,
      totalCelulas: f.grade.length,
      grade: f.grade.filter((c) => c.aba === f.abas[0]),
      campos,
    });
  } catch (err) {
    console.error('[ERRO /api/ficha/inspecionar]', err);
    res.status(500).json({ erro: 'Falha ao inspecionar a planilha: ' + err.message });
  }
});

// Inspecionar Estudos de Temperatura (PDFs)
app.post('/api/estudos/inspecionar', uploadMem.array('estudos', cfg.MAX_PDFS), async (req, res) => {
  try {
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ erro: 'Nenhum arquivo PDF enviado para inspeção.' });
    }

    const estudos = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const nome = nomeReal(f.originalname);
      try {
        const r = await lerPdf(f.buffer);
        const glob = r.estatisticasGlobais || {};
        const temp = glob.temperatura || {};
        const f0Val = glob.letalidade;

        const tMin = temp.min !== null && temp.min !== undefined ? Number(temp.min.toFixed(2)) : null;
        const tMax = temp.max !== null && temp.max !== undefined ? Number(temp.max.toFixed(2)) : null;
        const tMed = temp.media !== null && temp.media !== undefined ? Number(temp.media.toFixed(2)) : null;
        const letalidade = f0Val !== null && f0Val !== undefined ? Number(f0Val.toFixed(2)) : null;

        const isTrend = r.tipoRelatorio === 'trend' || /gr[áa]fico/i.test(nome) || /trend/i.test(nome);
        const temDados = tMed !== null;

        let cicloDetectado = 'Desconhecido';
        if (/vazio/i.test(nome)) cicloDetectado = 'Vazio';
        else if (/carga/i.test(nome)) cicloDetectado = 'Carga';
        else if (/termo/i.test(nome) || /desinfec/i.test(nome)) cicloDetectado = 'Termodesinfecção';
        else if (/24\s*h/i.test(nome)) cicloDetectado = '24 Horas';
        else if (/queda/i.test(nome)) cicloDetectado = 'Queda de Energia';
        else if (/porta/i.test(nome)) cicloDetectado = 'Abertura de Porta';
        else cicloDetectado = isTrend ? 'Gráfico (Curvas)' : 'Estatísticas';

        estudos.push({
          numero: i + 1,
          arquivo: nome,
          tamanho: (f.size / 1024).toFixed(1) + ' KB',
          paginas: r.paginas,
          tipoCiclo: cicloDetectado,
          t_min: tMin,
          t_max: tMax,
          t_media: tMed,
          f0: letalidade,
          isTrend,
          status: temDados ? 'ok' : isTrend ? 'trend' : 'alerta',
          tipoRelatorio: r.tipoRelatorio || (isTrend ? 'trend' : 'statistics'),
          marcadores: r.valsuite?.marcadores ? Object.keys(r.valsuite.marcadores) : [],
        });
      } catch (err) {
        estudos.push({
          numero: i + 1,
          arquivo: nome,
          tamanho: (f.size / 1024).toFixed(1) + ' KB',
          paginas: 0,
          tipoCiclo: 'Erro na leitura',
          t_min: null,
          t_max: null,
          t_media: null,
          f0: null,
          isTrend: false,
          status: 'erro',
          erro: err.message,
        });
      }
    }

    res.json({ ok: true, total: estudos.length, estudos });
  } catch (err) {
    console.error('[ERRO /api/estudos/inspecionar]', err);
    res.status(500).json({ erro: 'Falha ao inspecionar estudos: ' + err.message });
  }
});

// Inspecionar Anexo A (Word docx - imagens)
app.post('/api/anexo/inspecionar', uploadMem.single('anexoA'), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ erro: 'Nenhum arquivo de Anexo A (.docx) enviado para inspeção.' });
    }

    const zip = new PizZip(req.file.buffer);
    const relsFile = zip.file('word/_rels/document.xml.rels');
    const relsXml = relsFile ? relsFile.asText() : '';
    const docFile = zip.file('word/document.xml');
    const docXml = docFile ? docFile.asText() : '';

    const relMatches = [...relsXml.matchAll(/<Relationship\s+([^>]+)>/g)];
    const mediaMap = {};
    for (const match of relMatches) {
      const attrs = match[1];
      const idMatch = attrs.match(/Id="([^"]+)"/);
      const targetMatch = attrs.match(/Target="([^"]+)"/);
      const typeMatch = attrs.match(/Type="([^"]+)"/);
      if (idMatch && targetMatch) {
        const rId = idMatch[1];
        const target = targetMatch[1];
        const isImage = (typeMatch && typeMatch[1].includes('image')) || /\.(png|jpe?g|gif|bmp|webp|tiff?)$/i.test(target);
        if (isImage) {
          mediaMap[rId] = target;
        }
      }
    }

    const imagens = [];
    const nomesVistos = new Set();

    for (const [rId, target] of Object.entries(mediaMap)) {
      if (docXml && !docXml.includes(`"${rId}"`)) continue;
      const rawBase = path.basename(target.replace(/\\/g, '/'));
      if (nomesVistos.has(rawBase)) continue;
      nomesVistos.add(rawBase);

      const zFile = zip.file(`word/media/${rawBase}`) || zip.file(target);
      if (zFile) {
        const imgBuf = zFile.asNodeBuffer();
        const ext = path.extname(rawBase).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
        imagens.push({
          nome: rawBase,
          tamanho: imgBuf.length,
          tamanhoFormatado: (imgBuf.length / 1024).toFixed(1) + ' KB',
          dataUrl: `data:${mime};base64,${imgBuf.toString('base64')}`,
        });
      }
    }

    res.json({ ok: true, total: imagens.length, imagens });
  } catch (err) {
    console.error('[ERRO /api/anexo/inspecionar]', err);
    res.status(500).json({ erro: 'Falha ao inspecionar o Anexo A: ' + err.message });
  }
});


// 2) Extrair + mapear (devolve o JSON que vai para o Word)
app.get('/api/jobs/:id/dados', async (req, res) => {
  try {
    const { ficha, pdfs, ...resto } = await processarJob(req.params.id);
    res.json(resto);
  } catch (e) {
    console.error('[ERRO /api/jobs/:id/dados]', e);
    res.status(500).json({ erro: e.message });
  }
});

// Imagens extraídas do Anexo A para o pré-validador
app.get('/api/jobs/:id/anexo-imagem/:nome', (req, res) => {
  try {
    const nome = path.basename(req.params.nome);
    const caminho = path.join(pastaDoJob(req.params.id), 'anexo_imagens', nome);
    if (!fs.existsSync(caminho)) {
      return res.status(404).json({ erro: 'Imagem não encontrada' });
    }
    const ext = path.extname(nome).toLowerCase();
    const tipoMime = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.bmp': 'image/bmp',
      '.webp': 'image/webp',
    }[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', tipoMime);
    res.sendFile(caminho);
  } catch (e) {
    res.status(400).json({ erro: e.message });
  }
});

// Dados brutos (texto dos PDFs + células do Excel) para baixar e me enviar
app.get('/api/jobs/:id/bruto', async (req, res) => {
  try {
    const { bruto } = await processarJob(req.params.id);
    res.setHeader('Content-Disposition', 'attachment; filename="thermalgen-dados-brutos.json"');
    res.json(bruto);
  } catch (e) {
    console.error('[ERRO /api/jobs/:id/bruto]', e);
    res.status(500).json({ erro: e.message });
  }
});

// 3) Gerar o .docx
app.post('/api/jobs/:id/gerar', async (req, res) => {
  try {
    const dados = req.body?.dados || (await processarJob(req.params.id)).dados;
    const g = await gerarJob(req.params.id, dados);
    historico.registrar(req.params.id, dados, lerMeta(req.params.id)?.equipamentoId);
    res.json(g);
  } catch (e) {
    console.error('[ERRO /api/jobs/:id/gerar]', e);
    res.status(e.status || 500).json({ erro: e.message });
  }
});

app.get('/api/jobs/:id/preview-pdf', async (req, res) => {
  try {
    pastaDoJob(req.params.id); // valida o id
    const arquivoPdf = path.join(cfg.PASTA_SAIDA, `${req.params.id}.pdf`);
    const arquivoDocx = path.join(cfg.PASTA_SAIDA, `${req.params.id}.docx`);

    if (!fs.existsSync(arquivoPdf)) {
      if (!fs.existsSync(arquivoDocx)) {
        return res.status(404).json({ erro: 'Relatório ainda não gerado' });
      }
      await rodarPython(path.join(__dirname, 'src', 'extratores', 'converter_pdf.py'), [arquivoDocx, arquivoPdf]).catch((e) =>
        console.error('Erro gerando PDF sob demanda:', e.message)
      );
    }

    if (!fs.existsSync(arquivoPdf)) {
      return res.status(500).json({ erro: 'Não foi possível gerar a prévia em PDF' });
    }

    const meta = lerMeta(req.params.id) || {};
    const refLTL = meta.numero_relatorio || 'S-N';
    const nomeLimpoRef = String(refLTL).trim().replace(/[\\/:*?"<>|]/g, '-');

    const NOMES_EQUIPAMENTOS = {
      autoclave: 'Autoclave',
      peroxido: 'Autoclave de Peróxido',
      termodesinfectora: 'Lavadora Termodesinfectora',
      camara: 'Câmara Térmica',
      ultrassonica: 'Lavadora Ultrassônica',
      padrao: 'Equipamento',
    };
    const tipo = NOMES_EQUIPAMENTOS[meta.equipamentoId] || meta.equipamento_nome || 'Equipamento';
    const nomeLimpoTipo = String(tipo).trim().replace(/[\\/:*?"<>|]/g, '-');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${nomeLimpoRef} - ${nomeLimpoTipo}.pdf"`);
    res.sendFile(arquivoPdf);
  } catch (e) {
    res.status(400).json({ erro: e.message });
  }
});

app.get('/api/jobs/:id/download', (req, res) => {
  try {
    pastaDoJob(req.params.id); // valida o id
    const arquivo = path.join(cfg.PASTA_SAIDA, `${req.params.id}.docx`);
    if (!fs.existsSync(arquivo)) return res.status(404).json({ erro: 'Relatório ainda não gerado' });
    
    const meta = lerMeta(req.params.id) || {};
    const refLTL = meta.numero_relatorio || 'S-N';
    
    const NOMES_EQUIPAMENTOS = {
      autoclave: 'Autoclave',
      peroxido: 'Autoclave de Peróxido',
      termodesinfectora: 'Lavadora Termodesinfectora',
      camara: 'Câmara Térmica',
      ultrassonica: 'Lavadora Ultrassônica',
      padrao: 'Equipamento',
    };
    const tipo = NOMES_EQUIPAMENTOS[meta.equipamentoId] || meta.equipamento_nome || 'Equipamento';
    
    // Nome do arquivo ao ser exportado: "[Referencia LTL] + [Tipo do Equipamento].docx"
    const nomeLimpoRef = String(refLTL).trim().replace(/[\\/:*?"<>|]/g, '-');
    const nomeLimpoTipo = String(tipo).trim().replace(/[\\/:*?"<>|]/g, '-');
    const nomeArquivo = `${situacaoDoWord(meta)?.desatualizado ? 'DESATUALIZADO - ' : ''}${meta.rascunho ? 'RASCUNHO - ' : ''}${nomeLimpoRef} - ${nomeLimpoTipo}.docx`;
    
    res.download(arquivo, nomeArquivo);
  } catch (e) {
    res.status(400).json({ erro: e.message });
  }
});

// Se o frontend já foi "buildado" (npm run build), o backend serve a tela também.
if (fs.existsSync(cfg.PASTA_FRONT_BUILD)) {
  app.use(express.static(cfg.PASTA_FRONT_BUILD));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(cfg.PASTA_FRONT_BUILD, 'index.html')));
}

if (require.main === module) {
  app.listen(cfg.PORTA, '127.0.0.1', () => console.log(`ThermalGen API rodando em http://localhost:${cfg.PORTA}`));
}

module.exports = app;
