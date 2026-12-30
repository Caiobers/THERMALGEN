import { FlaskConical } from 'lucide-react';

const PAGINAS = [['inicio', 'Início'], ['equipamentos', 'Equipamentos'], ['historico', 'Histórico'], ['modelos', 'Modelos do Word']];

export default function Topo({ aba }) {
  return (
    <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4 sm:px-8">
      <a href="#/inicio" className="flex min-h-11 items-center gap-2.5 text-xl font-bold text-marca-900">
        <FlaskConical size={22} className="text-marca-600" /> ThermalGen
      </a>
      <nav aria-label="Principal" className="flex flex-wrap gap-1">
        {PAGINAS.map(([id, rotulo]) => (
          <a key={id} href={`#/${id}`} aria-current={aba === id ? 'page' : undefined} className={`flex min-h-11 items-center rounded-xl px-3.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-marca-600 ${aba === id ? 'bg-marca-100 text-marca-800' : 'text-slate-700 hover:bg-marca-50'}`}>{rotulo}</a>
        ))}
      </nav>
    </header>
  );
}
