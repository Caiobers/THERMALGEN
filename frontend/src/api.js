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

// ── Envio por .zip único ─────────────────────────────────────────────────────
const json = (corpo) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(corpo),
});

// XMLHttpRequest porque o fetch não informa o andamento do envio.
export function enviarPacote(arquivo, aoAvancar) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('pacote', arquivo);
    const x = new XMLHttpRequest();
    x.open('POST', '/api/pacotes');
    x.upload.onprogress = (e) => e.lengthComputable && aoAvancar?.(e.loaded / e.total);
    x.onerror = () => reject(new Error('Não consegui falar com o ThermalGen. Ele está ligado?'));
    x.onload = () => {
      let r = {};
      try { r = JSON.parse(x.responseText); } catch { /* resposta vazia */ }
      if (x.status >= 200 && x.status < 300) resolve(r);
      else reject(new Error(r.erro || `Erro ${x.status}`));
    };
    x.send(form);
  });
}
export const buscarPacote = async (id) => resposta(await fetch(`/api/pacotes/${id}`));
export const ajustarPacote = async (id, corpo) => resposta(await fetch(`/api/pacotes/${id}/ajustes`, json(corpo)));
export const gerarPacote = async (id, rascunho = false) => resposta(await fetch(`/api/pacotes/${id}/gerar`, json({ rascunho })));
export const urlItemPacote = (id, item) => `/api/pacotes/${id}/itens/${item}`;
