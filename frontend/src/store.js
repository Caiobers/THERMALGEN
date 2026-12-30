const HISTORICO_KEY = 'thermalgen_historico';

const historicoInicial = [
  { id: 1, cliente: 'Hospital Santa Clara', equipamento: 'Autoclave Tuttnauer', data: '14/09/2026', usuario: 'Luana C.', status: 'Aprovado' },
  { id: 2, cliente: 'Clínica São Luís', equipamento: 'Autoclave Stermax', data: '02/09/2026', usuario: 'Luana C.', status: 'Aprovado' },
  { id: 3, cliente: 'Lab Biofarma', equipamento: 'Autoclave Sercon', data: '18/08/2026', usuario: 'Luana C.', status: 'Rascunho' },
];

// Situação devolvida pelo backend -> texto do histórico. Só vira "Aprovado"
// quando todos os estudos estão aprovados na ficha.
export const ROTULO_SITUACAO = { aprovado: 'Aprovado', reprovado: 'Reprovado', pendente: 'Rascunho', rascunho: 'Rascunho' };

export function getHistorico() {
  const data = localStorage.getItem(HISTORICO_KEY);
  if (!data) {
    localStorage.setItem(HISTORICO_KEY, JSON.stringify(historicoInicial));
    return historicoInicial;
  }
  return JSON.parse(data);
}

export function setHistorico(itens) {
  localStorage.setItem(HISTORICO_KEY, JSON.stringify(itens));
}
