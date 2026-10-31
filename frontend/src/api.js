// Todas as conversas da tela com o backend ficam aqui.
async function resposta(r) {
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.erro || `Erro ${r.status}`);
  return json;
}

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
