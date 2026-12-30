import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { listarHistorico } from '../api.js';
import { EQUIPAMENTOS, equipamento, estaPronto, maisRecentes, tipoDoRegistro } from '../equipamentos.js';
import { Erro, irPara, secundario } from '../ui.jsx';
import Historico from './Historico.jsx';
import { EnviarNovo, usePacotes, useTirarDaLista } from './Inicio.jsx';
import ListaPacotes from './ListaPacotes.jsx';

const Numero = ({ n, rotulo, forte }) => (
  <div>
    <p className={`text-2xl font-semibold tabular-nums ${n && forte ? 'text-indigo-700' : n ? 'text-slate-900' : 'text-slate-400'}`}>{n}</p>
    <p className="text-xs text-slate-600">{rotulo}</p>
  </div>
);

export default function EquipamentosGallery() {
  const { pacotes, erro, carregar } = usePacotes();
  const [historico, setHistorico] = useState(null);
  const [erroH, setErroH] = useState('');
  const buscar = useCallback(() => listarHistorico().then((h) => { setHistorico(h); setErroH(''); }).catch((e) => setErroH(e.message)), []);
  useEffect(() => { buscar(); }, [buscar]);
  if (erro || erroH) return <Erro texto={erro || erroH} acao={() => { carregar(); buscar(); }} />;
  if (!pacotes || !historico) return <p className="text-sm text-slate-600">Carregando</p>;
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {EQUIPAMENTOS.map((e) => {
        const Icone = e.icone;
        const prontos = maisRecentes(historico.filter((h) => tipoDoRegistro(h) === e.id && h.documento === 'pronto'));
        const abertos = pacotes.filter((p) => p.equipamentoId === e.id && !estaPronto(p));
        return (
          <a key={e.id} href={`#/equipamentos/${e.id}`} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-indigo-600">
            <span className={`flex size-12 items-center justify-center rounded-xl bg-gradient-to-br text-white ${e.cor}`}><Icone size={22} /></span>
            <h2 className="mt-4 font-semibold text-slate-900">{e.nome}</h2>
            <p className="mt-0.5 text-sm text-slate-600">{e.descricao}</p>
            <div className="mt-5 flex gap-8">
              <Numero n={abertos.length} rotulo="em andamento" forte />
              <Numero n={prontos.length} rotulo={prontos.length === 1 ? 'pronto' : 'prontos'} />
            </div>
            <p className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-600">
              {prontos.length ? `Último em ${prontos[0].data}` : 'Nenhum pronto ainda'}
              <span className="inline-flex items-center gap-1 font-medium text-indigo-700">Abrir <ChevronRight size={15} /></span>
            </p>
          </a>
        );
      })}
    </div>
  );
}

export function PaginaEquipamento({ tipo }) {
  const { pacotes, erro, carregar } = usePacotes();
  const { faixa, tirar, erroTirar } = useTirarDaLista(carregar);
  const e = equipamento(tipo);
  const abertos = pacotes?.filter((p) => p.equipamentoId === tipo && !estaPronto(p)) || [];
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href="#/equipamentos" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Equipamentos</a>
        {e.partes !== false && <button type="button" className={secundario} onClick={() => irPara(`partes/${tipo}`)}>Enviar por partes, sem zip</button>}
      </div>
      <EnviarNovo />
      {(erro || erroTirar) && <Erro texto={erro || erroTirar} acao={carregar} />}
      {abertos.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold text-slate-900">Em andamento ({abertos.length})</h2>
          <ListaPacotes pacotes={abertos} aoTirar={tirar} />
        </section>
      )}
      <section>
        <h2 className="mb-3 font-semibold text-slate-900">Relatórios gerados</h2>
        <Historico tipo={tipo} />
      </section>
      {faixa}
    </div>
  );
}
