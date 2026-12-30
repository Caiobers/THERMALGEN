import React, { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Inicio from './components/Inicio.jsx';
import EquipamentosGallery, { PaginaEquipamento } from './components/EquipamentosGallery.jsx';
import StepperWizard from './components/StepperWizard.jsx';
import EnvioZip from './components/EnvioZip.jsx';
import Historico from './components/Historico.jsx';
import TagsPanel from './components/TagsPanel.jsx';
import { equipamento } from './equipamentos.js';
import { irPara } from './ui.jsx';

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
          <h2 className="text-base font-bold text-rose-800">Esta tela travou</h2>
          <p className="mt-1 text-xs text-rose-600 font-mono">{this.state.error?.message}</p>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            className="mt-4 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors shadow-sm"
          >
            Recarregar a página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// O endereço (#/relatorio/<id>) diz onde a pessoa está: F5 e "voltar" do
// navegador funcionam sem perder o lugar.
const lerRota = () => {
  const [pagina, parametro] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { pagina: pagina || 'inicio', parametro };
};

function useRota() {
  const [rota, setRota] = useState(lerRota);
  useEffect(() => {
    const mudou = () => { setRota(lerRota()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', mudou);
    return () => window.removeEventListener('hashchange', mudou);
  }, []);
  return rota;
}

export default function App() {
  const { pagina, parametro } = useRota();
  const eq = equipamento(parametro);

  // Soltar um arquivo fora da área certa não pode tirar a pessoa da tela.
  useEffect(() => {
    const segurar = (e) => e.preventDefault();
    window.addEventListener('dragover', segurar);
    window.addEventListener('drop', segurar);
    return () => { window.removeEventListener('dragover', segurar); window.removeEventListener('drop', segurar); };
  }, []);

  const telas = {
    inicio: ['Início', 'Envie um .zip ou continue de onde parou', <Inicio />, 'inicio'],
    historico: ['Histórico', 'Relatórios gerados neste computador', <Historico />, 'historico'],
    modelos: ['Modelos do Word', 'Modelos de cada equipamento e os campos que eles usam', <TagsPanel />, 'modelos'],
    equipamentos: eq
      ? [eq.nome, eq.descricao, <PaginaEquipamento key={eq.id} tipo={eq.id} />, 'equipamentos']
      : ['Equipamentos', 'Relatórios por tipo de equipamento', <EquipamentosGallery />, 'equipamentos'],
    relatorio: parametro && ['Relatório', 'Preencha o que falta, confira e gere o Word', <EnvioZip key={parametro} id={parametro} />, 'inicio'],
    partes: eq && eq.partes !== false && [null, null, <StepperWizard key={eq.id} equipamento={eq} onVoltar={() => irPara(`equipamentos/${eq.id}`)} />, 'equipamentos'],
  };
  const [titulo, sub, conteudo, menu] = telas[pagina] || telas.inicio;

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar aba={menu} />
      <main className="flex min-w-0 flex-1 flex-col">
        {titulo && (
          <header className="border-b border-slate-200 bg-white px-8 py-4">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{titulo}</h1>
            <p className="text-sm text-slate-600">{sub}</p>
          </header>
        )}
        <div className={`mx-auto w-full flex-1 p-8 ${pagina === 'partes' ? 'max-w-5xl' : 'max-w-6xl'}`}>
          <ErrorBoundary key={window.location.hash}>{conteudo}</ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
