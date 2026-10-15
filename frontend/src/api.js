// Todas as conversas da tela com o backend ficam aqui.
async function resposta(r) {
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.erro || `Erro ${r.status}`);
  return json;
}

export async function enviarArquivos({ equipamentoId, estudos, ficha, anexoA, manuais = {} }) {
  const form = new FormData();
  if (equipamentoId) form.append('equipamentoId', equipamentoId);
  estudos.forEach((f) => form.append('estudos', f));
  if (ficha) form.append('ficha', ficha);
  if (anexoA) form.append('anexoA', anexoA);
  form.append('manuais', JSON.stringify(manuais));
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
export const buscarCamposManuais = async (equipamentoId) =>
  resposta(await fetch(`/api/manuais${equipamentoId ? `?equipamentoId=${equipamentoId}` : ''}`));
