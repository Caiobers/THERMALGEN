import { useState, useEffect } from 'react';
import {
  FlaskConical, Thermometer, Waves, Droplets, ChevronRight,
  CheckCircle2, AlertCircle, Clock
} from 'lucide-react';
import { getHistorico } from '../store.js';

const EQUIPAMENTOS = [
  {
    id: 'autoclave',
    nome: 'Autoclave',
    descricao: 'Esterilização por vapor saturado sob pressão',
    icone: FlaskConical,
    cor: 'from-indigo-500 to-violet-600',
    fundo: 'bg-indigo-50',
    borda: 'border-indigo-100',
    status: 'ativo',
    termoBusca: 'Autoclave',
  },
  {
    id: 'camara',
    nome: 'Câmara Térmica / Estufa',
    descricao: 'Controle e estabilidade térmica (Câmaras, Estufas, Freezers)',
    icone: Thermometer,
    cor: 'from-amber-500 to-orange-600',
    fundo: 'bg-amber-50',
    borda: 'border-amber-100',
    status: 'ativo',
    termoBusca: 'Câmara',
  },
  {
    id: 'ultrassonica',
    nome: 'Lavadora Ultrassônica',
    descricao: 'Limpeza por cavitação ultrassônica',
    icone: Waves,
    cor: 'from-cyan-500 to-blue-600',
    fundo: 'bg-cyan-50',
    borda: 'border-cyan-100',
    status: 'em_construcao',
    termoBusca: 'Ultrassônica',
  },
  {
    id: 'termodesinfectora',
    nome: 'Lavadora Termodesinfectora',
    descricao: 'Desinfecção por calor úmido e detergente',
    icone: Droplets,
    cor: 'from-emerald-500 to-teal-600',
    fundo: 'bg-emerald-50',
    borda: 'border-emerald-100',
    status: 'ativo',
    termoBusca: 'Termodesinfectora',
  },
];

export default function EquipamentosGallery({ onSelecionarEquipamento }) {
  const [hovered, setHovered] = useState(null);
  const [historico, setHistorico] = useState([]);

  useEffect(() => {
    setHistorico(getHistorico());
  }, []);

  // Calcula contadores e datas dinamicamente baseado no histórico
  const equipamentosComStats = EQUIPAMENTOS.map(eq => {
    const relatoriosDesteEq = historico.filter(h => h.equipamento.includes(eq.termoBusca));
    const totalRelatorios = relatoriosDesteEq.length;
    
    // Pega a data do relatório mais recente (assumindo formato DD/MM/AAAA)
    let ultimoRelatorio = null;
    if (totalRelatorios > 0) {
      const datasOrdenadas = relatoriosDesteEq
        .map(r => r.data)
        .sort((a, b) => {
          const [diaA, mesA, anoA] = a.split('/');
          const [diaB, mesB, anoB] = b.split('/');
          return new Date(`${anoB}-${mesB}-${diaB}`) - new Date(`${anoA}-${mesA}-${diaA}`);
        });
      ultimoRelatorio = datasOrdenadas[0];
    }
    
    return { ...eq, totalRelatorios, ultimoRelatorio };
  });

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Equipamentos</h2>
        <p className="mt-1 text-sm text-slate-500">
          Selecione um equipamento para iniciar um novo relatório de qualificação térmica.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-2">
        {equipamentosComStats.map((eq) => {
          const Icone = eq.icone;
          const ativo = eq.status === 'ativo';
          return (
            <div
              key={eq.id}
              onMouseEnter={() => ativo && setHovered(eq.id)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => ativo && onSelecionarEquipamento(eq)}
              className={`group relative overflow-hidden rounded-2xl border bg-white p-6 transition-all duration-300 ${
                ativo
                  ? 'cursor-pointer border-slate-200 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-500/10 hover:-translate-y-1'
                  : 'cursor-not-allowed border-slate-100 opacity-60'
              }`}
            >
              {/* Gradiente decorativo no fundo */}
              <div
                className={`absolute inset-0 bg-gradient-to-br ${eq.cor} opacity-0 transition-opacity duration-300 ${
                  hovered === eq.id ? 'opacity-[0.04]' : ''
                }`}
              />

              <div className="relative">
                {/* Ícone + badge status */}
                <div className="mb-5 flex items-start justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${eq.cor} shadow-lg`}
                  >
                    <Icone size={22} className="text-white" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ativo ? (
                      <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 size={10} /> Ativo
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                        <Clock size={10} /> Em construção
                      </span>
                    )}
                  </div>
                </div>

                {/* Nome e descrição */}
                <h3 className="mb-1 text-base font-semibold text-slate-900">{eq.nome}</h3>
                <p className="mb-5 text-sm text-slate-500 leading-relaxed">{eq.descricao}</p>

                {/* Linha divisória */}
                <div className="mb-4 h-px bg-slate-100" />

                {/* Stats + CTA */}
                <div className="flex items-center justify-between">
                  <div className="flex gap-4 text-xs text-slate-400">
                    <span>
                      <span className="font-semibold text-slate-700">{eq.totalRelatorios}</span> relatórios
                    </span>
                    {eq.ultimoRelatorio && (
                      <span>
                        Último: <span className="font-medium text-slate-600">{eq.ultimoRelatorio}</span>
                      </span>
                    )}
                  </div>
                  {ativo && (
                    <span
                      className={`flex items-center gap-1 text-xs font-semibold text-indigo-600 transition-transform duration-200 ${
                        hovered === eq.id ? 'translate-x-0.5' : ''
                      }`}
                    >
                      Novo relatório <ChevronRight size={14} />
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
