// Cliente, endereço e número do relatório achados fora da ficha: ordem de
// serviço, certificado feito para o cliente e nome do zip. Só preenchem o que a
// ficha deixou vazio, e a tela mostra de onde vieram.
const { normalizar } = require('../mapping');
const { numeroNoZip, limpo } = require('./troca');

const mesmoNome = (a, b) => normalizar(a).replace(/[^a-z0-9]/g, '') === normalizar(b).replace(/[^a-z0-9]/g, '');

// "AVENIDA BRASIL, 10 - CENTRO - Guarulhos/SP" -> "Avenida Brasil, 10 - Centro - Guarulhos/SP"
function semGritar(texto) {
  return limpo(String(texto ?? '').replace(/\s+/g, ' ')).replace(/[\p{L}]+/gu, (p, i) => {
    if (p !== p.toUpperCase() || p.length < 2) return p;
    if (/^(DE|DA|DO|DAS|DOS)$/.test(p)) return i ? p.toLowerCase() : p[0] + p.slice(1).toLowerCase();
    if (p.length < 3 || /^(CEP|[IVXLC]+)$/.test(p)) return p;
    return p[0] + p.slice(1).toLowerCase();
  });
}

function acharIdentificacao(meta) {
  const itens = (meta.itens || []).filter((i) => !i.repetidoDe);
  const ordens = itens.filter((i) => i.tipo === 'ordem_servico' && i.info);
  const pasta = meta.itens?.[0]?.pasta?.split('/')[0];
  const numero = numeroNoZip(`${meta.zipNome} ${pasta || ''}`);
  const nomes = ordens.map((i) => i.info.cliente).filter(Boolean);
  return {
    numero_relatorio: numero ? { valor: numero, origem: 'Nome do zip' } : null,
    cliente_nome: nomes.length && nomes.every((n) => mesmoNome(n, nomes[0])) ? { valor: semGritar(nomes[0]), origem: 'Ordem de serviço' } : null,
    enderecos: [
      ...ordens.filter((i) => i.info.endereco).map((i) => ({ nomes: [i.info.cliente || ''], valor: semGritar(i.info.endereco), origem: 'Ordem de serviço' })),
      ...itens.filter((i) => i.tipo === 'certificado_outro').flatMap((i) => (i.info?.enderecos || []).map((e) => ({ nomes: e.perto, valor: semGritar(e.endereco), origem: `Calibração: ${i.nome}` }))),
    ],
  };
}

// Endereço só entra sozinho quando o documento traz o mesmo cliente do relatório.
function enderecosDoCliente(enderecos = [], cliente) {
  const vistos = [];
  for (const e of enderecos) if (limpo(cliente) && e.nomes.some((n) => mesmoNome(n, cliente)) && !vistos.some((v) => mesmoNome(v.valor, e.valor))) vistos.push(e);
  return vistos;
}

module.exports = { acharIdentificacao, enderecosDoCliente, semGritar };
