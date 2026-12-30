// Marcadores de tempo do ValSuite: "Abertura de Porta 20/08/2026 09:28:51 ..."
const MOLDE = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/;

function formatarDuracao(segundos) {
  const plural = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`;
  const partes = [[86400, 'dia'], [3600, 'hora'], [60, 'minuto'], [1, 'segundo']]
    .map(([tam, u]) => { const n = Math.floor(segundos / tam); segundos %= tam; return n ? plural(n, u) : null; })
    .filter(Boolean);
  if (!partes.length) return '0 segundos';
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

function criarBuscador(marcadores) {
  const achar = (re) => Object.entries(marcadores || {}).find(([nome]) => re.test(nome))?.[1]?.dataHora?.match(MOLDE) || null;
  const seg = (m) => Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]) / 1000;
  return {
    hora: (re) => { const m = achar(re); return m ? `${m[1]}/${m[2]}/${m[3]} - ${m[4]}h${m[5]}min${m[6]}s` : ''; },
    entre: (a, b) => { const [x, y] = [achar(a), achar(b)]; return x && y && seg(y) >= seg(x) ? formatarDuracao(seg(y) - seg(x)) : ''; },
  };
}

module.exports = { criarBuscador, formatarDuracao };
