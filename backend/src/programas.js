// O mesmo programa aparece escrito de jeitos diferentes na ficha, no Anexo A e
// nos PDFs: "Programa Ciclo Express" / "Ciclo Express" / "Express",
// "Anestesia (detergente X)" / "Anestesia 85°C/5Min".
const limpo = (t) =>
  String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const semRotulo = (t) => {
  const r = limpo(t).split(' ').filter((p) => !['programa', 'ciclo'].includes(p)).join(' ');
  return r || limpo(t);
};
// só o nome: sem o que vem entre parênteses e sem temperatura/tempo
const nucleo = (t) => {
  const r = semRotulo(String(t ?? '').replace(/\([^)]*\)/g, ' ').replace(/\d+(?:[.,]\d+)?\s*[°º]\s*C?[\s\S]*$/i, ' '));
  return r || semRotulo(t);
};

// Procura `nome` em `lista`. Só aceita semelhança quando ela aponta para UM item.
function acharPrograma(nome, lista, pegar = (x) => x) {
  if (!limpo(nome)) return null;
  for (const forma of [limpo, semRotulo, nucleo]) {
    const iguais = lista.filter((x) => limpo(pegar(x)) && forma(pegar(x)) === forma(nome));
    if (iguais.length === 1 || (iguais.length && forma === limpo)) return iguais[0];
    if (iguais.length) return null;
  }
  return null;
}

module.exports = { acharPrograma, nucleoDoPrograma: nucleo };
