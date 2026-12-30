// Regras da revisão que não dependem da tela.

// Item respondido troca de lista, mas continua sendo o mesmo passo.
export const idDoPasso = (p) => (p.resolvido || p.campo || p.perguntas || p.opcoes || p.insumos || p.testes || p.corrigirEstudos ? p.codigo : p.chave || p.codigo);
export const resolvido = (p) => !!(p.resolvido || p.confirmado);

// Só o técnico resolve: não há nada para digitar nem escolher aqui.
export const soDoTecnico = (p) => p.nivel === 'falta' && !p.resolvido && !!p.tecnico && !p.campo && !p.perguntas && !p.opcoes && !p.escolha && !p.corrigirEstudos;

// Próximo passo sem resposta depois do atual. Os deixados para depois não voltam sozinhos.
export function proximoPasso(passos, atual, adiados = new Set()) {
  const i = passos.findIndex((p) => p.id === atual);
  const volta = [...passos.slice(i + 1), ...passos.slice(0, Math.max(i, 0))];
  return volta.find((p) => !p.pronto && !adiados.has(p.id))?.id ?? null;
}

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const letra = (i) => LETRAS[i] || String(i + 1);
export const extensao = (nome) => (String(nome).match(/\.[^.]+$/)?.[0] || '').toLowerCase();
const simples = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// "Estudo 1, 2 e 10" -> ['1', '2', '10']
const estudosCitados = (texto) => [...String(texto || '').matchAll(/\bestudos?\s+((?:\d+(?:\s*,\s*|\s+e\s+)?)+)/gi)].flatMap((m) => m[1].match(/\d+/g));

// Documentos que ajudam a responder, na ordem em que valem a pena, com a letra
// das opções que cada um sustenta e os valores para destacar.
export function documentosDoPasso(p, r) {
  if (!p) return [];
  const itens = r.itens.filter((i) => !i.repetidoDe);
  const docs = new Map();
  const por = (i, letras = [], valores = []) => {
    if (!i) return;
    const d = docs.get(i.id) || { id: i.id, nome: i.nome, tipo: i.tipo, rotulo: i.rotulo, letras: [], valores: [] };
    d.letras = [...new Set([...d.letras, ...letras])];
    d.valores = [...new Set([...d.valores, ...valores.map(String).filter((v) => v.trim().length > 1)])];
    docs.set(i.id, d);
  };
  const doTipo = (t) => itens.filter((i) => i.tipo === t);
  const doEstudo = (n) => {
    const arquivo = r.dados.estudos.find((e) => String(e.numero) === String(n))?.arquivo;
    return arquivo && itens.find((i) => i.nome === arquivo);
  };
  const fichas = doTipo('ficha');
  const daOrigem = (origem, estudo) => {
    const o = simples(origem);
    const achados = [...String(origem || '').matchAll(/[^;·]+/g)].flatMap(([x]) => itens.filter((i) => x.includes(i.nome)));
    if (/\bficha\b/.test(o)) {
      const n = o.match(/ficha (\d)/)?.[1];
      achados.push(...(n && fichas[n - 1] ? [fichas[n - 1]] : fichas));
    }
    if (/\bpdfs?\b/.test(o)) achados.push(...[...(estudo ? [doEstudo(estudo)] : []), ...estudosCitados(origem).map(doEstudo)]);
    if (/anexo/.test(o)) achados.push(...doTipo('anexo_a'));
    if (/certificado/.test(o) && !achados.length) achados.push(...doTipo('certificado_validador'));
    if (/ordem de servico/.test(o)) achados.push(...doTipo('ordem_servico'));
    return achados.filter(Boolean);
  };

  const varias = (p.perguntas || []).length > 1;
  for (const q of p.perguntas || []) {
    const estudo = q.caminho[1] === 'estudos' ? q.caminho[2] : null;
    q.opcoes.forEach((o, i) => {
      const l = varias ? [] : [letra(i)];
      const direto = itens.find((x) => x.id === o.valor || x.nome === o.valor);
      (direto ? [direto] : daOrigem(o.origem, estudo)).forEach((x) => por(x, l, direto ? [] : [o.valor]));
    });
    if (estudo) por(doEstudo(estudo));
  }
  (p.opcoes || []).forEach((o, i) => por(itens.find((x) => x.id === o.id), [letra(i)]));

  const doTexto = simples([p.titulo, p.detalhe, p.codigo].join(' '));
  if (/\bfotos?\b|insumos/.test(doTexto)) doTipo('foto').forEach((i) => por(i));

  const texto = [p.titulo, p.detalhe, ...(p.arquivos || [])].join(' ');
  itens.filter((i) => texto.includes(i.nome)).forEach((i) => por(i));
  estudosCitados(texto).slice(0, 12).forEach((n) => por(doEstudo(n)));
  const t = simples(`${texto} ${p.codigo}`);
  if (/certificado/.test(t)) doTipo('certificado_validador').forEach((i) => por(i));
  if (/anexo a\b|anexo_/.test(t)) doTipo('anexo_a').forEach((i) => por(i));
  if (/\bficha\b/.test(t) || (p.campo && !/foto/.test(t))) fichas.forEach((i) => por(i, [], [p.campo?.valor || '']));
  if (p.campo?.sugestao) doTipo('ordem_servico').forEach((i) => por(i, [], [p.campo.sugestao]));
  return [...docs.values()];
}

// Campos que ainda estão em dúvida: aparecem nas dúvidas, não nos dados lidos.
export function emDuvida(passos) {
  const abertos = passos.filter((p) => !p.pronto || p.emBranco).flatMap((p) => p.itens || [p]);
  const partes = (c) => (Array.isArray(c) ? c : String(c || '').split('.'));
  return new Set(abertos.flatMap((p) => [p.campo?.caminho, ...(p.perguntas || []).map((q) => q.caminho)]).filter(Boolean).map(partes).filter((c) => c[1] !== 'estudos').map((c) => c.at(-1)));
}

// "3,02" e "3,14" de vários estudos -> "3,02 a 3,14"
export function faixa(estudos, menor, maior) {
  const numeros = (c) => estudos.map((e) => e[c]).filter((v) => /^-?\d+(?:[.,]\d+)?$/.test(String(v ?? '').trim()))
    .map((v) => ({ v: String(v).trim(), n: Number(String(v).replace(',', '.')) })).sort((a, b) => a.n - b.n);
  const [a, b] = [numeros(menor)[0], numeros(maior).at(-1)];
  return a && b ? `${a.v} a ${b.v}` : '';
}
