import { AlertTriangle, CheckCircle2, FileArchive, Loader2, X } from 'lucide-react';
import { equipamento } from '../equipamentos.js';
import { irPara, pequeno, primario, secundario } from '../ui.jsx';

const quando = (iso) => {
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  return `em ${new Date(iso).toLocaleDateString('pt-BR')}`;
};

function situacao(p) {
  if (p.lendo) return ['Lendo o zip', 'bg-slate-100 text-slate-700', Loader2];
  if (p.erro) return ['Não consegui ler', 'bg-rose-50 text-rose-800', AlertTriangle];
  if (p.gerado?.desatualizado && !p.gerado.rascunho) return ['Desatualizado: gere de novo', 'bg-amber-100 text-amber-900', AlertTriangle];
  if (p.gerado && !p.gerado.rascunho) return ['Pronto', 'bg-emerald-50 text-emerald-800', CheckCircle2];
  if (!p.bloqueiam && !p.aConferir) return ['Pode gerar', 'bg-emerald-50 text-emerald-800', CheckCircle2];
  const t = [p.bloqueiam && `${p.bloqueiam} faltando`, p.aConferir && `${p.aConferir} para conferir`].filter(Boolean).join(', ');
  return [t, p.bloqueiam ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-900', null];
}

export default function ListaPacotes({ pacotes, aoTirar }) {
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {pacotes.map((p) => {
        const eq = equipamento(p.equipamentoId);
        const Icone = eq?.icone || FileArchive;
        const [texto, cor, Sinal] = situacao(p);
        return (
          <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white ${eq?.cor || 'from-slate-400 to-slate-500'}`}><Icone size={18} /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-slate-900">{p.equipamento || eq?.nome || 'Equipamento não identificado'}{p.cliente ? ` · ${p.cliente}` : ''}</p>
              <p className="truncate text-sm text-slate-600" title={p.zipNome}>{[p.numero || p.zipNome, p.serie && `série ${p.serie}`, `alterado ${quando(p.atualizadoEm)}`].filter(Boolean).join(' · ')}</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${cor}`}>
              {Sinal && <Sinal size={13} className={p.lendo ? 'animate-spin' : ''} />}{texto}
            </span>
            <div className="flex items-center gap-1">
              <button type="button" className={`${aoTirar ? primario : secundario} ${pequeno}`} onClick={() => irPara(`relatorio/${p.id}`)}>{aoTirar ? 'Continuar' : 'Abrir'}</button>
              {aoTirar && !p.lendo && (
                <button type="button" title="Tirar da lista" aria-label={`Tirar da lista: ${p.equipamento || p.zipNome}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" onClick={() => aoTirar(p)}><X size={16} /></button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
