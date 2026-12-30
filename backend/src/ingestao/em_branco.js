// "Deixar em branco": a pessoa decide que o dado sai vazio no Word, sem [PENDENTE].
// O item para de contar como dúvida, mas o relatório continua sendo rascunho.
const daTela = (c) => (Array.isArray(c) ? c : String(c || '').split('.'));

// Campo do relatório que a pergunta preenche, ou null se ela não preenche nenhum.
function destino(caminho) {
  const [a, b, c, d] = daTela(caminho);
  if (a === 'manuais' && b === 'materiais') return { material: c };
  if (a === 'manuais' || (a === 'correcoes' && b === 'campos')) return { tag: a === 'manuais' ? b : c };
  if (a === 'correcoes' && b === 'estudos' && d !== 'tipo') return { estudo: c, campo: d }; // Vazio/Carga muda as contas
  return null;
}

// Chave guardada quando o item pode ficar em branco. Conflito usa a chave das
// opções: se os arquivos mudarem, a pergunta volta.
function chaveDoBranco(p) {
  if (p.nivel === 'info') return null;
  if (p.perguntas?.length) return p.perguntas.every((q) => destino(q.caminho)) ? p.chave : null;
  if (p.nivel !== 'falta') return null;
  if (p.campo) return destino(p.campo.caminho) ? p.codigo : null;
  return p.insumos || p.testes || p.corrigirEstudos?.campo === 'resultado' ? p.codigo : null;
}

function marcarBrancos(pendencias, guardados = []) {
  const brancos = new Set(guardados);
  for (const p of pendencias) {
    p.branco = chaveDoBranco(p);
    p.emBranco = !!p.branco && !p.confirmado && brancos.has(p.branco);
  }
}

function esvaziar(dados, pendencias) {
  for (const p of pendencias.filter((x) => x.emBranco)) {
    const caminhos = [p.campo?.caminho, ...(p.perguntas || []).filter((q) => p.porChave || !q.respondido).map((q) => q.caminho)].filter(Boolean);
    for (const { tag, estudo, campo } of caminhos.map(destino)) {
      if (tag) dados[tag] = '';
      const e = estudo && dados.estudos?.find((x) => String(x.numero) === String(estudo));
      if (e) e[campo] = '';
    }
  }
}

module.exports = { chaveDoBranco, marcarBrancos, esvaziar };
