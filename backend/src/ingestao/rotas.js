// Rotas do envio por zip único.
const { esvaziar } = require('./em_branco');
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const cfg = require('../config');
const { pastaDoJob, lerMeta } = require('../jobs');
const { gerarJob } = require('../gerar_job');
const historico = require('../historico');
const { lerFicha } = require('../extratores/xlsx');
const { criarPacote, trocarZip, revisar, revisarSemFila, ajustar, arquivar, listarPacotes, emFila, exigirLivre, situacaoDoPacote } = require('./pacote');

const rotas = express.Router();
const nomeReal = (nome) => Buffer.from(nome, 'latin1').toString('utf8');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      if (req.params.id) return cb(null, pastaDoJob(req.params.id)); // troca do zip
      req.pacoteId = crypto.randomUUID();
      const pasta = pastaDoJob(req.pacoteId);
      fs.mkdir(pasta, { recursive: true }, (e) => cb(e, pasta));
    },
    filename: (req, file, cb) => cb(null, req.params.id ? `troca-${crypto.randomUUID()}.zip` : 'pacote.zip'),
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

const motivoDoEnvio = (err) => (err?.code === 'LIMIT_FILE_SIZE' ? `O zip passa de ${cfg.ZIP.MAX_MB} MB.` : err?.message);

rotas.get('/', tratar(async (req, res) => res.json({ pacotes: await listarPacotes() })));

rotas.post('/', (req, res) => {
  upload(req, res, (err) => {
    if (err || !req.file) {
      if (req.pacoteId) fs.rmSync(pastaDoJob(req.pacoteId), { recursive: true, force: true });
      const msg = motivoDoEnvio(err);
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

rotas.post('/:id/zip', tratar(async (req, res) => {
  const { id } = req.params;
  if (!lerMeta(id)?.pacote) throw Object.assign(new Error('Pacote não encontrado'), { status: 404 });
  exigirLivre(id);
  await new Promise((ok, falha) => upload(req, res, (err) => (err || !req.file
    ? falha(Object.assign(new Error(motivoDoEnvio(err) || 'Nenhum arquivo .zip enviado.'), { status: 400 })) : ok())));
  try { exigirLivre(id); } catch (e) { fs.rmSync(req.file.path, { force: true }); throw e; }
  trocarZip(id, req.file.path, nomeReal(req.file.originalname)); // segue em segundo plano
  res.status(202).json({ id });
}));

rotas.post('/:id/arquivar', tratar(async (req, res) => {
  await arquivar(req.params.id, req.body?.arquivado !== false);
  res.json({ ok: true });
}));

rotas.post('/:id/ajustes', tratar(async (req, res) => res.json(await ajustar(req.params.id, req.body))));

rotas.post('/:id/gerar', tratar(async (req, res) => {
  const { id } = req.params;
  exigirLivre(id);
  res.json(await emFila(id, () => gerarPacote(id, req.body?.rascunho === true)));
}));

async function gerarPacote(id, rascunho) {
  const r = await revisarSemFila(id);
  if (!r.equipamentoId) throw Object.assign(new Error('Escolha o tipo de equipamento antes de gerar.'), { status: 409 });
  if (!r.podeGerar && !rascunho) {
    throw Object.assign(new Error('Ainda há pendências. Resolva-as ou gere um rascunho.'), { status: 409 });
  }
  const { dados } = r;
  if (!r.podeGerar) {
    // No rascunho, o que falta fica escrito no lugar certo em vez de sumir.
    for (const p of r.pendencias) {
      if (p.emBranco || p.nivel !== 'falta' || typeof p.campo?.caminho !== 'string') continue;
      const tag = p.campo.caminho.split('.').pop();
      if (tag !== 'conclusao_manual') dados[tag] = '[PENDENTE]';
    }
    // Pergunta ainda sem resposta e sem valor nenhum
    for (const q of r.pendencias.filter((p) => !p.confirmado && !p.emBranco).flatMap((p) => p.perguntas || [])) {
      const tag = /^(manuais|correcoes\.campos)\.(\w+)$/.exec(q.caminho.join('.'))?.[2];
      if (tag && ['', '-'].includes(String(dados[tag] ?? '').trim())) dados[tag] = '[PENDENTE]';
    }
    for (const e of dados.estudos || []) {
      for (const c of ['t_min', 't_max', 't_media']) if (!e[c] || e[c] === '-') e[c] = '[PENDENTE]';
    }
    if (r.pendencias.some((p) => p.codigo === 'insumos' && !p.emBranco) && !dados.insumos?.length) {
      dados.insumos = [{ nome: '[PENDENTE: insumos]', fabricante: '[PENDENTE]', lote: '[PENDENTE]', validade: '[PENDENTE]' }];
    }
    esvaziar(dados, r.pendencias);
  }
  const semConclusao = r.pendencias.some((p) => p.codigo === 'conclusao' && p.emBranco);
  const g = await gerarJob(id, dados, { rascunho: !r.podeGerar, semConclusao });
  historico.registrar(id, r.dados, r.equipamentoId);
  return g;
}

// Foto ou arquivo do pacote, para consultar na revisão
rotas.get('/:id/itens/:item', tratar(async (req, res) => {
  const item = lerMeta(req.params.id)?.itens?.find((i) => i.id === req.params.item);
  if (!item || !fs.existsSync(item.caminho)) throw Object.assign(new Error('Arquivo não encontrado'), { status: 404 });
  const vePagina = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.pdf'].includes(item.ext);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${vePagina ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(item.nome)}`);
  res.sendFile(item.caminho);
}));

// Ficha e Anexo A como texto simples, para consultar ao lado da pergunta.
const MAX_LINHAS = 600;
rotas.get('/:id/itens/:item/texto', tratar(async (req, res) => {
  const item = lerMeta(req.params.id)?.itens?.find((i) => i.id === req.params.item);
  if (!item || !fs.existsSync(item.caminho)) throw Object.assign(new Error('Arquivo não encontrado'), { status: 404 });
  let linhas;
  if (item.ext === '.xlsx') {
    const { abas, grade } = await lerFicha(item.caminho);
    const porLinha = new Map();
    for (const c of grade) {
      const chave = `${c.aba}|${c.linha}`;
      if (!porLinha.has(chave)) porLinha.set(chave, { aba: abas.length > 1 ? c.aba : '', onde: String(c.linha), celulas: [] });
      const { celulas } = porLinha.get(chave);
      const texto = String(c.valor);
      if (celulas[celulas.length - 1] !== texto) celulas.push(texto); // célula mesclada repete o valor
    }
    linhas = [...porLinha.values()];
  } else if (item.ext === '.docx') {
    const { value } = await mammoth.extractRawText({ path: item.caminho });
    linhas = value.split(/\n+/).map((t) => t.trim()).filter(Boolean).map((t, i) => ({ onde: String(i + 1), celulas: [t] }));
  } else throw Object.assign(new Error('Este arquivo não tem texto para mostrar.'), { status: 400 });
  res.json({ linhas: linhas.slice(0, MAX_LINHAS), cortado: linhas.length > MAX_LINHAS });
}));

module.exports = rotas;
