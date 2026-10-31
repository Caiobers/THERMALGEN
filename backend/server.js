// Servidor do ThermalGen. Rode com:  npm run dev  (na pasta raiz do projeto)
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const cfg = require('./src/config');
const { pastaDoJob, lerMeta, salvarMeta, processarJob, resumoArquivos } = require('./src/jobs');
const { camposManuais } = require('./src/mapping');
const { gerarRelatorio, listarTagsDoTemplate, anexarAnexoA } = require('./src/gerador');

fs.mkdirSync(cfg.PASTA_UPLOADS, { recursive: true });
fs.mkdirSync(cfg.PASTA_SAIDA, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json());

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
    const meta = {
      id: req.jobId,
      equipamentoId: req.body?.equipamentoId,
      manuais,
      criadoEm: new Date().toISOString(),
      estudos: (f.estudos || []).map(item),
      ficha: f.ficha ? item(f.ficha[0]) : null,
      anexoA: f.anexoA ? item(f.anexoA[0]) : null,
    };
    salvarMeta(req.jobId, meta);
    res.json({ jobId: req.jobId, arquivos: resumoArquivos(meta) });
  });
});

// 2) Extrair + mapear (devolve o JSON que vai para o Word)
app.get('/api/jobs/:id/dados', async (req, res) => {
  try {
    res.json(await processarJob(req.params.id));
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
    const meta = lerMeta(req.params.id);
    if (!meta) return res.status(404).json({ erro: 'Envio não encontrado' });

    let dadosFinal;
    if (req.body && req.body.dados) {
      dadosFinal = req.body.dados;
    } else {
      const orig = await processarJob(req.params.id);
      dadosFinal = orig.dados;
    }
    
    const isLavadora = meta.equipamentoId === 'termodesinfectora';
    const isCamara = meta.equipamentoId === 'camara';
    const campos = isLavadora
      ? ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media', 'f0']
      : isCamara
      ? ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media']
      : ['arquivo', 'programa', 'data', 'tipo', 'resultado', 't_min', 't_max', 't_media', 'p_min', 'p_max', 'p_media', 'f0'];

    if (Array.isArray(dadosFinal.estudos)) {
      dadosFinal.estudos.forEach((e, idx) => {
        const n = idx + 1;
        const temF0 = !!(e.f0 && e.f0 !== '-' && e.f0 !== '');
        e.tem_f0 = temF0;
        e.sem_f0 = !temF0;
        dadosFinal[`estudo${n}_tem_f0`] = temF0;
        dadosFinal[`estudo${n}_sem_f0`] = !temF0;
        for (const campo of campos) {
          if (e[campo] !== undefined) {
            dadosFinal[`estudo${n}_${campo}`] = e[campo];
          }
        }
      });
    }

    if (dadosFinal.numero_relatorio) {
      meta.numero_relatorio = dadosFinal.numero_relatorio;
      salvarMeta(req.params.id, meta);
    }

    const tpl = cfg.TEMPLATES[meta.equipamentoId] || cfg.TEMPLATES.padrao;
    const buffer = gerarRelatorio(tpl, dadosFinal);
    const arquivoDestino = path.join(cfg.PASTA_SAIDA, `${req.params.id}.docx`);
    fs.writeFileSync(arquivoDestino, buffer);

    // Sempre executa mesclar_anexo.py para mesclar o Anexo A (se existir)
    // e colapsar os parágrafos vazios repetidos entre tabelas, preservando o layout fiel ao modelo
    const anexoCaminho = (meta.anexoA && fs.existsSync(meta.anexoA.caminho)) ? meta.anexoA.caminho : 'None';
    const { execFile } = require('child_process');
    const scriptPy = path.join(__dirname, 'src', 'extratores', 'mesclar_anexo.py');

    await new Promise((resolve) => {
      execFile('python', [scriptPy, arquivoDestino, anexoCaminho], (error, stdout, stderr) => {
        if (error) {
          console.error('Falha ao pós-processar/mesclar documento:', error, stdout, stderr);
        } else {
          console.log('Documento pós-processado com sucesso:', stdout ? stdout.trim() : '');
        }
        resolve();
      });
    });

    res.json({ ok: true, download: `/api/jobs/${req.params.id}/download` });
  } catch (e) {
    console.error('[ERRO /api/jobs/:id/gerar]', e);
    res.status(500).json({ erro: e.message });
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
      termodesinfectora: 'Lavadora Termodesinfectora',
      camara: 'Câmara Térmica',
      ultrassonica: 'Lavadora Ultrassônica',
      padrao: 'Equipamento',
    };
    const tipo = NOMES_EQUIPAMENTOS[meta.equipamentoId] || meta.equipamento_nome || 'Equipamento';
    
    // Nome do arquivo ao ser exportado: "[Referencia LTL] + [Tipo do Equipamento].docx"
    const nomeLimpoRef = String(refLTL).trim().replace(/[\\/:*?"<>|]/g, '-');
    const nomeLimpoTipo = String(tipo).trim().replace(/[\\/:*?"<>|]/g, '-');
    const nomeArquivo = `${nomeLimpoRef} + ${nomeLimpoTipo}.docx`;
    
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

app.listen(cfg.PORTA, () => console.log(`ThermalGen API rodando em http://localhost:${cfg.PORTA}`));
