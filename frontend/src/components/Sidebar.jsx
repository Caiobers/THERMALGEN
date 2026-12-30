import { FileText, FlaskConical, History, Home, LayoutGrid } from 'lucide-react';

const PRINCIPAL = [
  { id: 'inicio', rotulo: 'Início', icone: Home },
  { id: 'equipamentos', rotulo: 'Equipamentos', icone: LayoutGrid },
  { id: 'historico', rotulo: 'Histórico', icone: History },
];
const AVANCADO = [{ id: 'modelos', rotulo: 'Modelos do Word', icone: FileText }];

export default function Sidebar({ aba }) {
  const item = ({ id, rotulo, icone: Icone }) => (
    <a
      key={id}
      href={`#/${id}`}
      aria-current={aba === id ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${aba === id ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}
    >
      <Icone size={17} className={aba === id ? 'text-indigo-300' : 'text-slate-400'} /> <span className="max-md:sr-only">{rotulo}</span>
    </a>
  );
  return (
    <aside className="sticky top-0 flex h-screen w-16 shrink-0 flex-col bg-slate-950 md:w-56">
      <a href="#/inicio" className="flex items-center gap-3 px-3.5 py-5 md:px-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600"><FlaskConical size={18} className="text-white" /></span>
        <span className="text-sm font-semibold text-white max-md:sr-only">ThermalGen</span>
      </a>
      <nav aria-label="Principal" className="flex flex-1 flex-col gap-0.5 px-2 pb-4">
        {PRINCIPAL.map(item)}
        <p className="mt-auto px-3 pb-1 text-xs text-slate-400 max-md:sr-only">Avançado</p>
        {AVANCADO.map(item)}
      </nav>
    </aside>
  );
}
