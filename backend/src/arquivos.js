// Um relatório pode usar mais de uma ficha e mais de um Anexo A, quando um
// complementa o outro. Envios antigos só têm meta.ficha e meta.anexoA.
const fichasDe = (meta) => meta?.fichas || (meta?.ficha ? [meta.ficha] : []);
const anexosDe = (meta) => meta?.anexos || (meta?.anexoA ? [meta.anexoA] : []);

module.exports = { fichasDe, anexosDe };
