import React, { useState, useEffect } from 'react';
import {
  FlaskConical, Thermometer, Waves, Droplets,
  FileText, History, Settings, ChevronRight, Sparkles,
  LayoutGrid, ClipboardList, Wrench
} from 'lucide-react';
import Sidebar from './components/Sidebar.jsx';
import EquipamentosGallery from './components/EquipamentosGallery.jsx';
import StepperWizard from './components/StepperWizard.jsx';
import EnvioZip from './components/EnvioZip.jsx';
import Historico from './components/Historico.jsx';
import TagsPanel from './components/TagsPanel.jsx';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('Erro de renderização capturado:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900 shadow-sm max-w-xl mx-auto my-8">
          <h2 className="text-base font-bold text-rose-800">Ocorreu um erro na renderização</h2>
          <p className="mt-1 text-xs text-rose-600 font-mono">{this.state.error?.message}</p>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            className="mt-4 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors shadow-sm"
          >
            Recarregar aplicação
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Tela de Início ─────────────────────────────────────────────────────────────
function TelaInicio({ onNavegar }) {
  const cards = [
    {
      rotulo: 'Enviar por partes',
      descricao: 'Sem o zip: escolha o equipamento e envie ficha, PDFs e Anexo A separados',
      icone: FlaskConical,
      cor: 'from-indigo-500 to-violet-600',
      acao: () => onNavegar('equipamentos'),
    },
    {
      rotulo: 'Histórico',
      descricao: 'Consulte todos os relatórios já gerados',
      icone: History,
      cor: 'from-slate-600 to-slate-800',
      acao: () => onNavegar('historico'),
    },
    {
      rotulo: 'Configurações',
      descricao: 'Visualize e gerencie as tags do template Word',
      icone: Wrench,
      cor: 'from-slate-500 to-slate-700',
      acao: () => onNavegar('configuracoes'),
    },
  ];

  return (
    <div className="space-y-12">
      {/* Hero */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950 p-10 text-white shadow-2xl shadow-indigo-900/20">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-indigo-300">
          <Sparkles size={11} /> ThermalGen v2 · Qualificação Térmica
        </div>
        <h1 className="mb-3 text-3xl font-bold tracking-tight">
          Relatórios de qualificação<br />
          <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
            em minutos, não em horas.
          </span>
        </h1>
        <p className="mb-8 max-w-lg text-sm leading-relaxed text-slate-400">
          Envie o .zip que o técnico mandou. O ThermalGen acha a ficha, os PDFs e o Anexo A,
          mostra o que falta e monta o relatório em Word.
        </p>
        <button
          onClick={() => onNavegar('zip')}
          className="flex items-center gap-2 rounded-xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 hover:bg-indigo-400 transition-colors"
        >
          Enviar .zip do equipamento <ChevronRight size={16} />
        </button>
      </div>

      {/* Quick actions */}
      <div>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-slate-400">Ações rápidas</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {cards.map(({ rotulo, descricao, icone: Icone, cor, acao }) => (
            <button
              key={rotulo}
              onClick={acao}
              className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm hover:border-indigo-200 hover:shadow-md transition-all duration-200"
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${cor} shadow`}>
                <Icone size={18} className="text-white" />
              </div>
              <div>
                <p className="mb-0.5 font-semibold text-slate-900">{rotulo}</p>
                <p className="text-xs text-slate-500 leading-relaxed">{descricao}</p>
              </div>
              <ChevronRight size={14} className="ml-auto mt-0.5 text-slate-300 group-hover:text-indigo-500 transition-colors" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── App Shell ─────────────────────────────────────────────────────────────────
const PAGE_TITLES = {
  zip: { titulo: 'Novo relatório', sub: 'Um .zip por equipamento' },
  inicio: { titulo: 'Início', sub: 'Bem-vindo ao ThermalGen' },
  equipamentos: { titulo: 'Equipamentos', sub: 'Selecione um equipamento para iniciar um relatório' },
  historico: { titulo: 'Histórico', sub: 'Todos os relatórios gerados pela plataforma' },
  configuracoes: { titulo: 'Configurações e Templates', sub: 'Templates Word cadastrados, detalhes dos modelos e tags ativas' },
  tags: { titulo: 'Configurações e Templates', sub: 'Templates Word cadastrados, detalhes dos modelos e tags ativas' },
};

export default function App() {
  const [aba, setAba] = useState('inicio');
  const [equipamentoSelecionado, setEquipamentoSelecionado] = useState(null);

  function selecionarEquipamento(eq) {
    setEquipamentoSelecionado(eq);
    setAba('wizard');
  }

  function voltarDaWizard() {
    setEquipamentoSelecionado(null);
    setAba('equipamentos');
  }

  const mostrarHeader = aba !== 'wizard';
  const info = PAGE_TITLES[aba];

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar aba={aba} onTrocar={setAba} />

      <main className="flex-1 flex flex-col overflow-x-hidden">
        {/* Topbar */}
        {mostrarHeader && info && (
          <header className="border-b border-slate-200 bg-white px-8 py-5 sticky top-0 z-10 shadow-sm">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">{info.titulo}</h1>
                <p className="text-sm text-slate-500">{info.sub}</p>
              </div>
            </div>
          </header>
        )}

        {/* Conteúdo */}
        <div className={`flex-1 ${aba === 'wizard' ? 'p-8 max-w-5xl mx-auto w-full' : 'mx-auto max-w-6xl w-full p-8'}`}>
          <ErrorBoundary>
            {aba === 'inicio' && <TelaInicio onNavegar={setAba} />}
            {aba === 'zip' && <EnvioZip />}
            {aba === 'equipamentos' && <EquipamentosGallery onSelecionarEquipamento={selecionarEquipamento} />}
            {aba === 'wizard' && equipamentoSelecionado && (
              <StepperWizard equipamento={equipamentoSelecionado} onVoltar={voltarDaWizard} />
            )}
            {aba === 'historico' && <Historico />}
            {(aba === 'configuracoes' || aba === 'tags') && <TagsPanel />}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
