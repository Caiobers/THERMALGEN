// Todas as conversas da tela com o backend ficam aqui.
// `semConexao` separa "o programa está desligado" de "o pedido foi recusado".
const DESLIGADO = 'Não consegui falar com o ThermalGen. Confira se a janela preta do programa está aberta.';
const falha = (msg, extra) => Object.assign(new Error(msg), extra);

async function resposta(r) {
  const json = await r.json().catch(() => ({}));
  if (r.ok) return json;
  if (!json.erro && r.status >= 500) throw falha(DESLIGADO, { status: r.status, semConexao: true });
  throw falha(json.erro || `Erro ${r.status}`, { status: r.status });
}
const pedir = async (url, opcoes) => {
  let r;
  try { r = await fetch(url, opcoes); } catch { throw falha(DESLIGADO, { semConexao: true }); }
  return resposta(r);
};

export async function inspecionarFicha(arquivoFicha, mapeamento = {}) {
  const form = new FormData();
  form.append('ficha', arquivoFicha);
  if (mapeamento && Object.keys(mapeamento).length > 0) {
    form.append('mapeamento', JSON.stringify(mapeamento));
  }
  return resposta(await fetch('/api/ficha/inspecionar', { method: 'POST', body: form }));
}

export async function inspecionarEstudos(arquivosEstudos) {
  const form = new FormData();
  arquivosEstudos.forEach((f) => form.append('estudos', f));
  return resposta(await fetch('/api/estudos/inspecionar', { method: 'POST', body: form }));
}

export async function inspecionarAnexo(arquivoAnexo) {
  const form = new FormData();
  form.append('anexoA', arquivoAnexo);
  return resposta(await fetch('/api/anexo/inspecionar', { method: 'POST', body: form }));
}

export async function enviarArquivos({ equipamentoId, estudos, ficha, anexoA, manuais = {}, mapeamento = {} }) {
  const form = new FormData();
  if (equipamentoId) form.append('equipamentoId', equipamentoId);
  estudos.forEach((f) => form.append('estudos', f));
  if (ficha) form.append('ficha', ficha);
  if (anexoA) form.append('anexoA', anexoA);
  form.append('manuais', JSON.stringify(manuais));
  if (mapeamento && Object.keys(mapeamento).length > 0) {
    form.append('mapeamento', JSON.stringify(mapeamento));
  }
  return resposta(await fetch('/api/jobs', { method: 'POST', body: form }));
}

export const buscarDados = async (jobId) => resposta(await fetch(`/api/jobs/${jobId}/dados`));
export const gerarRelatorio = async (jobId, dados = null) => {
  const req = { method: 'POST' };
  if (dados) {
    req.headers = { 'Content-Type': 'application/json' };
    req.body = JSON.stringify({ dados });
  }
  return resposta(await fetch(`/api/jobs/${jobId}/gerar`, req));
};
export const buscarTagsDoTemplate = async () => resposta(await fetch('/api/template/tags'));
export const buscarTemplates = async () => resposta(await fetch('/api/templates'));
export const buscarCamposManuais = async (equipamentoId) =>
  resposta(await fetch(`/api/manuais${equipamentoId ? `?equipamentoId=${equipamentoId}` : ''}`));

// ── Envio por .zip único ─────────────────────────────────────────────────────
const json = (corpo) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(corpo),
});

// XMLHttpRequest porque o fetch não informa o andamento do envio.
function enviarZip(url, arquivo, aoAvancar) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('pacote', arquivo);
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.upload.onprogress = (e) => e.lengthComputable && aoAvancar?.(e.loaded / e.total);
    x.onerror = () => reject(falha(DESLIGADO, { semConexao: true }));
    x.onload = () => {
      let r = {};
      try { r = JSON.parse(x.responseText); } catch { /* resposta vazia */ }
      if (x.status >= 200 && x.status < 300) resolve(r);
      else reject(falha(r.erro || DESLIGADO, { status: x.status }));
    };
    x.send(form);
  });
}
export const enviarPacote = (arquivo, aoAvancar) => enviarZip('/api/pacotes', arquivo, aoAvancar);
export const trocarPacote = (id, arquivo, aoAvancar) => enviarZip(`/api/pacotes/${id}/zip`, arquivo, aoAvancar);
export const listarPacotes = async () => (await pedir('/api/pacotes')).pacotes;
export const arquivarPacote = (id, arquivado) => pedir(`/api/pacotes/${id}/arquivar`, json({ arquivado }));
export const buscarPacote = (id) => pedir(`/api/pacotes/${id}`);
export const ajustarPacote = (id, corpo) => pedir(`/api/pacotes/${id}/ajustes`, json(corpo));
export const gerarPacote = (id, rascunho = false) => pedir(`/api/pacotes/${id}/gerar`, json({ rascunho }));
export const urlItemPacote = (id, item) => `/api/pacotes/${id}/itens/${item}`;
export const textoDoItem = (id, item) => pedir(`/api/pacotes/${id}/itens/${item}/texto`);

// ── Histórico ────────────────────────────────────────────────────────────────
const CHAVE_ANTIGA = 'thermalgen_historico';

// Até a versão anterior o Histórico ficava só no navegador. Leva para o
// computador uma vez e guarda a cópia antiga com outro nome.
async function trazerDoNavegador() {
  const antigo = localStorage.getItem(CHAVE_ANTIGA);
  if (!antigo) return;
  let itens = [];
  try { itens = JSON.parse(antigo); } catch { /* ilegível: só guarda a cópia */ }
  if (Array.isArray(itens) && itens.length) await pedir('/api/historico/importar', json({ itens }));
  localStorage.setItem(`${CHAVE_ANTIGA}_copia`, antigo);
  localStorage.removeItem(CHAVE_ANTIGA);
}

export async function listarHistorico() {
  await trazerDoNavegador();
  return (await pedir('/api/historico')).itens;
}
export const criarNoHistorico = (r) => pedir('/api/historico', json(r));
export const editarNoHistorico = (id, r) => pedir(`/api/historico/${encodeURIComponent(id)}`, { ...json(r), method: 'PATCH' });
export const excluirDoHistorico = (id) => pedir(`/api/historico/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const restaurarNoHistorico = (id) => pedir(`/api/historico/${encodeURIComponent(id)}/restaurar`, { method: 'POST' });
