import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { arquivarPacote, enviarPacote, listarPacotes } from '../api.js';
import { estaPronto } from '../equipamentos.js';
import { Erro, SoltarZip, irPara, useDesfazer, zipValido } from '../ui.jsx';
import ListaPacotes from './ListaPacotes.jsx';

// Lista de relatórios por zip, atualizada enquanto algum ainda está sendo lido.
export function usePacotes() {
  const [pacotes, setPacotes] = useState(null);
  const [erro, setErro] = useState('');
  const carregar = useCallback(async () => {
    try { setPacotes(await listarPacotes()); setErro(''); } catch (e) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    if (!pacotes?.some((p) => p.lendo)) return undefined;
    const t = setTimeout(carregar, 2000);
    return () => clearTimeout(t);
  }, [pacotes, carregar]);
  return { pacotes, erro, carregar };
}

export function useTirarDaLista(carregar) {
  const [faixa, avisar] = useDesfazer();
  const [erroTirar, setErro] = useState('');
  const mudar = async (id, v) => { try { await arquivarPacote(id, v); setErro(''); } catch (e) { setErro(e.message); } await carregar(); };
  const tirar = async (p) => { await mudar(p.id, true); avisar('Tirado da lista. Os arquivos continuam no computador.', () => mudar(p.id, false)); };
  return { faixa, tirar, erroTirar };
}

export function EnviarNovo() {
  const [envio, setEnvio] = useState(null);
  const [erro, setErro] = useState('');
  async function enviar(arquivo) {
    const motivo = zipValido(arquivo);
    setErro(motivo);
    if (motivo) return;
    setEnvio(0);
    try {
      const { id } = await enviarPacote(arquivo, setEnvio);
      irPara(`relatorio/${id}`);
    } catch (e) {
      setErro(e.message);
      setEnvio(null);
    }
  }
  return (
    <div className="space-y-3">
      {erro && <Erro texto={erro} />}
      {envio === null ? <SoltarZip aoEnviar={enviar} /> : (
        <div role="status" className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
          <Loader2 size={28} className="mx-auto mb-3 animate-spin text-indigo-600" />
          <p className="font-semibold text-slate-900">Enviando o zip ({Math.round(envio * 100)}%)</p>
        </div>
      )}
    </div>
  );
}

export default function Inicio() {
  const { pacotes, erro, carregar } = usePacotes();
  const { faixa, tirar, erroTirar } = useTirarDaLista(carregar);
  const abertos = pacotes?.filter((p) => !estaPronto(p)) || [];
  const prontos = pacotes?.filter(estaPronto).slice(0, 3) || [];
  return (
    <div className="space-y-8">
      <EnviarNovo />
      {(erro || erroTirar) && <Erro texto={erro || erroTirar} acao={carregar} />}
      {pacotes && (
        <section aria-labelledby="t-andamento">
          <h2 id="t-andamento" className="mb-3 font-semibold text-slate-900">Em andamento ({abertos.length})</h2>
          {abertos.length ? <ListaPacotes pacotes={abertos} aoTirar={tirar} />
            : <p className="rounded-2xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600">Nenhum relatório em aberto. Envie um .zip para começar.</p>}
        </section>
      )}
      {prontos.length > 0 && (
        <section aria-labelledby="t-prontos">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="t-prontos" className="font-semibold text-slate-900">Prontos recentemente</h2>
            <a href="#/historico" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">Ver o Histórico <ChevronRight size={15} /></a>
          </div>
          <ListaPacotes pacotes={prontos} />
        </section>
      )}
      {faixa}
    </div>
  );
}
