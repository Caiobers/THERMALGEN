// Histórico guardado em arquivo neste computador (backend/dados/historico.json).
// Situação e resultado de um relatório vêm do próprio relatório, não daqui.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { lerMeta } = require('./jobs');
const { fixarGeradoAntigo, situacaoDoWord } = require('./gerado');

const arquivo = () => path.join(cfg.PASTA_DADOS, 'historico.json');
const erro = (msg, status) => Object.assign(new Error(msg), { status });
const hoje = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const texto = (v) => String(v ?? '').trim().slice(0, 300);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Registros de demonstração das versões anteriores.
const EXEMPLOS = new Set(['1|Hospital Santa Clara|Autoclave Tuttnauer', '2|Clínica São Luís|Autoclave Stermax', '3|Lab Biofarma|Autoclave Sercon']);

function ler() {
  if (!fs.existsSync(arquivo())) return [];
  try {
    const itens = JSON.parse(fs.readFileSync(arquivo(), 'utf8'));
    if (Array.isArray(itens)) return itens;
  } catch { /* cai no erro abaixo, sem sobrescrever o arquivo */ }
  throw erro(`O arquivo do Histórico está com defeito: ${arquivo()}`, 500);
}

function gravar(itens) {
  fs.mkdirSync(cfg.PASTA_DADOS, { recursive: true });
  const novo = `${arquivo()}.novo`;
  fs.writeFileSync(novo, JSON.stringify(itens, null, 2));
  fs.renameSync(novo, arquivo()); // troca de uma vez: queda de energia não deixa arquivo pela metade
}

function apresentar(r) {
  const meta = r.jobId ? lerMeta(r.jobId) : null;
  if (meta) fixarGeradoAntigo(meta);
  const word = situacaoDoWord(meta);
  const status = r.status || 'Rascunho';
  const situacao = word ? word.situacao : { Aprovado: 'aprovado', Reprovado: 'reprovado' }[status];
  return {
    id: r.id, jobId: r.jobId || null, manual: !r.jobId, pacote: !!meta?.pacote,
    cliente: r.cliente, equipamento: r.equipamento, numero: r.numero || '', data: r.data, usuario: r.usuario || '',
    tipo: meta?.equipamentoId || r.tipo || null, status,
    documento: word ? (word.desatualizado ? 'desatualizado' : word.rascunho || word.situacao === 'pendente' ? 'rascunho' : 'pronto') : r.jobId ? 'sem_arquivo' : status === 'Rascunho' ? 'rascunho' : 'pronto',
    resultado: ['aprovado', 'reprovado'].includes(situacao) ? situacao : null,
    download: word?.download || null,
  };
}

const listar = () => ler().filter((r) => !r.excluidoEm).map(apresentar);

// Chamado sempre que um Word é gerado.
function registrar(jobId, dados, tipo) {
  const itens = ler();
  const antigo = itens.find((r) => r.jobId === jobId);
  const r = {
    ...antigo, id: antigo?.id || jobId, jobId, tipo, data: hoje(), excluidoEm: undefined,
    cliente: texto(dados.cliente_nome) || 'Cliente não informado',
    equipamento: texto(dados.equipamento_nome) || 'Equipamento', numero: texto(dados.numero_relatorio),
  };
  gravar([r, ...itens.filter((x) => x !== antigo)]);
}

const STATUS = ['Rascunho', 'Aprovado', 'Reprovado'];
function criarManual(c = {}) {
  if (!texto(c.cliente)) throw erro('Informe o cliente.', 400);
  const r = {
    id: crypto.randomUUID(), cliente: texto(c.cliente), equipamento: texto(c.equipamento), numero: texto(c.numero),
    data: texto(c.data) || hoje(), usuario: texto(c.usuario), status: STATUS.includes(c.status) ? c.status : 'Rascunho',
  };
  gravar([r, ...ler()]);
  return apresentar(r);
}

function achar(itens, id) {
  const r = itens.find((x) => String(x.id) === String(id));
  if (!r) throw erro('Registro não encontrado', 404);
  return r;
}

function editar(id, c = {}) {
  const itens = ler();
  const r = achar(itens, id);
  for (const k of ['cliente', 'equipamento', 'numero', 'data', 'usuario']) if (typeof c[k] === 'string') r[k] = texto(c[k]);
  if (!r.jobId && STATUS.includes(c.status)) r.status = c.status;
  gravar(itens);
  return apresentar(r);
}

function marcarExcluido(id, excluir) {
  const itens = ler();
  achar(itens, id).excluidoEm = excluir ? new Date().toISOString() : undefined;
  gravar(itens);
}

// Traz o que estava guardado no navegador. Pode rodar mais de uma vez.
function importar(lista) {
  if (!Array.isArray(lista)) throw erro('Lista inválida', 400);
  const itens = ler();
  const ids = new Set(itens.flatMap((r) => [String(r.id), r.jobId].filter(Boolean)));
  let novos = 0;
  for (const h of lista) {
    if (!h || typeof h !== 'object' || EXEMPLOS.has(`${h.id}|${h.cliente}|${h.equipamento}`)) continue;
    const doLink = String(h.downloadUrl || '').match(/\/api\/jobs\/([0-9a-f-]{36})\/download/)?.[1];
    const jobId = UUID.test(doLink || '') ? doLink : undefined;
    const id = jobId || String(h.id ?? crypto.randomUUID());
    if (ids.has(id)) continue;
    ids.add(id);
    itens.push({
      id, jobId, cliente: texto(h.cliente) || 'Cliente não informado', equipamento: texto(h.equipamento), data: texto(h.data) || hoje(),
      usuario: h.usuario === 'Usuário' ? '' : texto(h.usuario), status: STATUS.includes(h.status) ? h.status : 'Rascunho',
    });
    novos++;
  }
  if (novos) gravar(itens);
  return { novos };
}

module.exports = { listar, registrar, criarManual, editar, marcarExcluido, importar };
