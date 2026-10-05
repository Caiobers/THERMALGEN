import { useState } from 'react';
import {
  FlaskConical, Home, Monitor, History, Settings,
  Tags, ChevronRight, Sparkles
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'inicio',       rotulo: 'Início',        icone: Home },
  { id: 'equipamentos', rotulo: 'Equipamentos',   icone: Monitor },
  { id: 'historico',    rotulo: 'Histórico',      icone: History },
];

export default function Sidebar({ aba, onTrocar }) {
  return (
    <aside className="hidden w-60 shrink-0 flex-col bg-slate-950 text-slate-300 md:flex h-screen sticky top-0">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-6 border-b border-white/5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-900/50">
          <FlaskConical size={18} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight text-white">ThermalGen</p>
          <p className="text-[10px] text-slate-500">Qualificação Térmica v2</p>
        </div>
      </div>

      {/* Nav principal */}
      <nav className="flex-1 space-y-0.5 px-2 py-4 overflow-y-auto">
        {NAV_ITEMS.map(({ id, rotulo, icone: Icone }) => (
          <button
            key={id}
            onClick={() => onTrocar(id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
              aba === id
                ? 'bg-white/10 text-white shadow-sm'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <Icone size={16} className={aba === id ? 'text-indigo-400' : 'text-slate-500'} />
            {rotulo}
            {aba === id && <ChevronRight size={12} className="ml-auto text-indigo-400" />}
          </button>
        ))}
      </nav>

      {/* Configurações no rodapé */}
      <div className="border-t border-white/5 px-2 py-3">
        <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600">Configurações</p>
        <button
          onClick={() => onTrocar('tags')}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
            aba === 'tags' ? 'bg-white/10 text-white' : 'text-slate-500 hover:bg-white/5 hover:text-slate-300'
          }`}
        >
          <Tags size={16} className="text-slate-500" />
          Campos do template
        </button>

        <div className="mx-1 mt-3 rounded-xl bg-white/[0.03] border border-white/5 p-3 text-xs leading-relaxed text-slate-500">
          <p className="mb-1 font-semibold text-slate-400">Template ativo</p>
          <span className="text-indigo-400 font-medium">Relatório Completo Esterilização</span>
        </div>
      </div>
    </aside>
  );
}
