// Rotas do envio por zip único.
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cfg = require('../config');
const { pastaDoJob, lerMeta } = require('../jobs');
const { gerarJob } = require('../gerar_job');
const { criarPacote, revisar, ajustar, situacaoDoPacote } = require('./pacote');

const rotas = express.Router();
const nomeReal = (nome) => Buffer.from(nome, 'latin1').toString('utf8');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      req.pacoteId = crypto.randomUUID();
      const pasta = pastaDoJob(req.pacoteId);
      fs.mkdir(pasta, { recursive: true }, (e) => cb(e, pasta));
    },
    filename: (req, file, cb) => cb(null, 'pacote.zip'),
  }),
  limits: { fileSize: cfg.ZIP.MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    path.extname(file.originalname).toLowerCase() === '.zip'
      ? cb(null, true)
      : cb(new Error('Envie um arquivo .zip (se for .rar ou .7z, compacte de novo como ZIP).')),
}).single('pacote');

const tratar = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (!e.status) console.error(`[ERRO ${req.method} ${req.originalUrl}]`, e);
    res.status(e.status || (/ID inválido/.test(e.message) ? 400 : 500)).json({ erro: e.message, ...(e.extra || {}) });
  }
};

rotas.post('/', (req, res) => {
  upload(req, res, (err) => {
    if (err || !req.file) {
      if (req.pacoteId) fs.rmSync(pastaDoJob(req.pacoteId), { recursive: true, force: true });
      const msg = err?.code === 'LIMIT_FILE_SIZE' ? `O zip passa de ${cfg.ZIP.MAX_MB} MB.` : err?.message;
      return res.status(400).json({ erro: msg || 'Nenhum arquivo .zip enviado.' });
    }
    criarPacote(req.pacoteId, req.file.path, nomeReal(req.file.originalname)); // segue em segundo plano
    res.status(202).json({ id: req.pacoteId });
  });
});

rotas.get('/:id', tratar(async (req, res) => {
  pastaDoJob(req.params.id);
  res.json(situacaoDoPacote(req.params.id) || (await revisar(req.params.id)));
}));

rotas.post('/:id/ajustes', tratar(async (req, res) => res.json(await ajustar(req.params.id, req.body))));

rotas.post('/:id/gerar', tratar(async (req, res) => {
  const { id } = req.params;
  const rascunho = req.body?.rascunho === true;
  const r = await revisar(id);
  if (!r.equipamentoId) throw Object.assign(new Error('Escolha o tipo de equipamento antes de gerar.'), { status: 409 });
  if (!r.podeGerar && !rascunho) {
    throw Object.assign(new Error('Ainda há pendências. Resolva-as ou gere um rascunho.'), { status: 409 });
  }
  const { dados } = r;
  if (!r.podeGerar) {
    // No rascunho, o que falta fica escrito no lugar certo em vez de sumir.
    for (const p of r.pendencias) {
      if (p.nivel !== 'falta' || typeof p.campo?.caminho !== 'string') continue;
      const tag = p.campo.caminho.split('.').pop();
      if (tag !== 'conclusao_manual') dados[tag] = '[PENDENTE]';
    }
    for (const e of dados.estudos || []) {
      for (const c of ['t_min', 't_max', 't_media']) if (!e[c] || e[c] === '-') e[c] = '[PENDENTE]';
    }
    if (r.pendencias.some((p) => p.codigo === 'insumos') && !dados.insumos?.length) {
      dados.insumos = [{ nome: '[PENDENTE: insumos]', fabricante: '[PENDENTE]', lote: '[PENDENTE]', validade: '[PENDENTE]' }];
    }
  }
  res.json(await gerarJob(id, dados, { rascunho: !r.podeGerar }));
}));

// Foto ou arquivo do pacote, para consultar na revisão
rotas.get('/:id/itens/:item', tratar(async (req, res) => {
  const item = lerMeta(req.params.id)?.itens?.find((i) => i.id === req.params.item);
  if (!item || !fs.existsSync(item.caminho)) throw Object.assign(new Error('Arquivo não encontrado'), { status: 404 });
  const vePagina = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.pdf'].includes(item.ext);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${vePagina ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(item.nome)}`);
  res.sendFile(item.caminho);
}));

module.exports = rotas;
