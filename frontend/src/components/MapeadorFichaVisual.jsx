import { useState, useEffect, useMemo } from 'react';
import {
  Table2, RotateCcw, Search, CheckCircle2, AlertTriangle,
  Sparkles, Check, X, FileSpreadsheet, ArrowRight
} from 'lucide-react';
import { inspecionarFicha } from '../api.js';

export default function MapeadorFichaVisual({
  arquivoFicha,
  mapeamento = {},
  onChangeMapeamento,
  equipamentoId
}) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [camposMeta, setCamposMeta] = useState([]);
  const [grade, setGrade] = useState([]);
  const [abas, setAbas] = useState([]);
  const [abaAtiva, setAbaAtiva] = useState('');
  const [busca, setBusca] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState('todos');
  const [notificacao, setNotificacao] = useState(null);

  // Inspeciona o arquivo assim que ele muda
  useEffect(() => {
    if (!arquivoFicha) {
      setCamposMeta([]);
      setGrade([]);
      return;
    }
    let cancelado = false;
    setCarregando(true);
    setErro('');

    inspecionarFicha(arquivoFicha, mapeamento)
      .then((res) => {
        if (cancelado) return;
        setCamposMeta(res.campos || []);
        setGrade(res.grade || []);
        setAbas(res.abas || []);
        if (res.abas && res.abas.length > 0) {
          setAbaAtiva(res.abas[0]);
        }
      })
      .catch((err) => {
        if (cancelado) return;
        setErro('Não foi possível ler a planilha: ' + err.message);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [arquivoFicha]);

  // Lookup rápido de valor de célula na grade em tempo real
  const mapaValoresGrade = useMemo(() => {
    const map = new Map();
    for (const c of grade) {
      if (!abaAtiva || c.aba === abaAtiva) {
        map.set(c.endereco.toUpperCase(), String(c.valor ?? '').trim());
      }
    }
    return map;
  }, [grade, abaAtiva]);

  // Monta a lista de campos resolvidos com a célula atual (customizada ou padrão) e o valor lido
  const camposResolvidos = useMemo(() => {
    return camposMeta.map((meta) => {
      const celulaAtual = (mapeamento[meta.tag] || meta.celulaPadrao).toUpperCase().trim();
      const isCustom = celulaAtual !== meta.celulaPadrao.toUpperCase();
      const valor = mapaValoresGrade.get(celulaAtual) || '';
      const status = valor !== '' ? 'ok' : meta.opcional ? 'vazio' : 'alerta';
      return {
        ...meta,
        celulaAtual,
        isCustom,
        valor,
        status,
      };
    });
  }, [camposMeta, mapeamento, mapaValoresGrade]);

  // Filtro de busca e categorias
  const camposFiltrados = useMemo(() => {
    return camposResolvidos.filter((c) => {
      const bateCat = categoriaAtiva === 'todos' || c.categoria === categoriaAtiva;
      if (!bateCat) return false;
      if (!busca.trim()) return true;
      const q = busca.toLowerCase();
      return (
        c.rotulo.toLowerCase().includes(q) ||
        c.tag.toLowerCase().includes(q) ||
        c.celulaAtual.toLowerCase().includes(q) ||
        c.valor.toLowerCase().includes(q)
      );
    });
  }, [camposResolvidos, categoriaAtiva, busca]);

  // Estatísticas do mapeamento
  const stats = useMemo(() => {
    const total = camposResolvidos.length;
    const ok = camposResolvidos.filter((c) => c.status === 'ok').length;
    const alertas = camposResolvidos.filter((c) => c.status === 'alerta').length;
    const customizados = camposResolvidos.filter((c) => c.isCustom).length;
    return { total, ok, alertas, customizados };
  }, [camposResolvidos]);

  // Categorias disponíveis para tabs
  const categorias = useMemo(() => {
    const set = new Set(camposMeta.map((c) => c.categoria));
    return ['todos', ...Array.from(set)];
  }, [camposMeta]);

  // Atualiza uma célula para um campo específico
  function atualizarCelula(tag, novaCelula) {
    const limpo = novaCelula.toUpperCase().trim();
    const meta = camposMeta.find((c) => c.tag === tag);
    const novo = { ...mapeamento };

    if (!limpo || (meta && limpo === meta.celulaPadrao.toUpperCase())) {
      delete novo[tag];
    } else {
      novo[tag] = limpo;
    }
    onChangeMapeamento(novo);

    const rotulo = meta?.rotulo || tag;
    mostrarToast(`Célula ${limpo || meta?.celulaPadrao} vinculada a "${rotulo}"`);
  }

  // Restaura um campo para o padrão
  function restaurarPadrao(tag) {
    const novo = { ...mapeamento };
    delete novo[tag];
    onChangeMapeamento(novo);
    mostrarToast(`Restaurado para o padrão.`);
  }

  // Restaura todos os campos para os padrões
  function restaurarTudo() {
    onChangeMapeamento({});
    mostrarToast('Todos os campos foram restaurados para as células padrão.');
  }

  function mostrarToast(msg) {
    setNotificacao(msg);
    setTimeout(() => setNotificacao(null), 3000);
  }

  if (carregando) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-md p-8 text-center shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] animate-apple-step">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 animate-pulse shadow-inner">
          <FileSpreadsheet className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-800">Lendo e validando células da Ficha Técnica...</p>
        <p className="text-xs text-slate-400 mt-1">Identificando coordenadas e valores em tempo real</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800 backdrop-blur-sm animate-apple-step">
        <p className="font-semibold flex items-center gap-1.5">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          Aviso sobre a leitura da ficha
        </p>
        <p className="mt-1 text-amber-700">{erro}</p>
      </div>
    );
  }

  if (camposMeta.length === 0) return null;

  return (
    <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_25px_-5px_rgba(0,0,0,0.05)] overflow-hidden transition-all duration-300 animate-apple-step">
      {/* Toast flutuante */}
      {notificacao && (
        <div className="bg-slate-900 text-white px-4 py-2.5 text-xs font-medium flex items-center justify-between transition-all shadow-lg animate-apple-step">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {notificacao}
          </span>
          <button onClick={() => setNotificacao(null)} className="text-slate-400 hover:text-white transition-colors">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header do Mapeador */}
      <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-indigo-50/30 backdrop-blur-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-100">
              <Table2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-800 tracking-tight">Pré-validador da Ficha Técnica</h3>
                <span className="rounded-full bg-indigo-50 border border-indigo-200/60 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                  De / Para de Células
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Valide os dados extraídos da planilha ou ajuste a coordenada de qualquer campo se o layout mudar.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {stats.customizados > 0 && (
              <button
                type="button"
                onClick={restaurarTudo}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-rose-600 transition-all shadow-xs active:scale-95"
                title="Restaura todas as células para as coordenadas padrão"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar Padrões ({stats.customizados})
              </button>
            )}
          </div>
        </div>

        {/* Badges de Resumo */}
        <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100/80 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200/50">
            <span className="h-2 w-2 rounded-full bg-slate-400"></span>
            Total de campos: <strong>{stats.total}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-100">
            <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
            Lidos na planilha: <strong>{stats.ok}</strong>
          </span>
          {stats.alertas > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 border border-amber-200/60">
              <span className="h-2 w-2 rounded-full bg-amber-500"></span>
              Células vazias: <strong>{stats.alertas}</strong>
            </span>
          )}
          {stats.customizados > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 border border-indigo-100">
              <Sparkles className="h-3 w-3 text-indigo-500" />
              Customizados: <strong>{stats.customizados}</strong>
            </span>
          )}
          {abaAtiva && (
            <span className="ml-auto text-xs text-slate-400">
              Aba: <strong className="text-slate-600 font-medium">{abaAtiva}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Barra de Filtros e Busca de Campos */}
      <div className="p-3.5 bg-slate-50/50 border-b border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Categorias estilo Apple Segmented Control */}
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/60 overflow-x-auto">
            {categorias.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoriaAtiva(cat)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all capitalize whitespace-nowrap ${
                  categoriaAtiva === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {cat === 'todos' ? 'Todos os Campos' : cat}
              </button>
            ))}
          </div>

          {/* Busca */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar campo, tag ou célula..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all shadow-2xs"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabela De/Para de Células: Campo -> Valor Lido -> Célula Origem */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/70 text-slate-400 border-b border-slate-100 font-semibold uppercase tracking-wider text-[11px]">
              <th className="px-5 py-3 w-[45%]">Campo no Relatório (Tag Word)</th>
              <th className="px-5 py-3 w-[35%]">Valor Lido na Planilha</th>
              <th className="px-5 py-3 w-[20%] text-center">Célula Origem (Excel)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {camposFiltrados.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-10 text-center text-slate-400">
                  Nenhum campo encontrado para o filtro aplicado.
                </td>
              </tr>
            ) : (
              camposFiltrados.map((c) => {
                return (
                  <tr
                    key={c.tag}
                    className={`transition-colors duration-150 ${
                      c.isCustom ? 'bg-indigo-50/30' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    {/* 1. Campo no Relatório (Tag Word) */}
                    <td className="px-5 py-3.5">
                      <div className="flex flex-col">
                        <span className="font-semibold text-slate-800 text-sm">{c.rotulo}</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <code className="text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded font-mono font-medium border border-indigo-100/60">
                            {'{' + c.tag + '}'}
                          </code>
                          <span className="text-[10px] text-slate-400">• {c.categoria}</span>
                          {c.dica && (
                            <span className="text-[10px] text-slate-400 truncate max-w-[220px]" title={c.dica}>
                              ({c.dica})
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* 2. Valor Lido na Planilha */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        {c.valor ? (
                          <span className="font-semibold text-slate-800 bg-slate-100/80 px-2.5 py-1 rounded-lg text-xs border border-slate-200/50">
                            {c.valor}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-xs">
                            (vazio na célula {c.celulaAtual})
                          </span>
                        )}

                        {c.status === 'ok' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold border border-emerald-200/60">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span> OK
                          </span>
                        ) : c.opcional ? (
                          <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-500 px-2 py-0.5 text-[10px] font-medium border border-slate-200/50">
                            Opcional
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-[10px] font-semibold border border-amber-200/60"
                            title="Esta célula está vazia na planilha. Você pode alterar a coordenada ao lado."
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span> Vazia
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 3. Célula Origem (Excel) */}
                    <td className="px-5 py-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5 justify-center">
                        <input
                          type="text"
                          maxLength={6}
                          value={c.celulaAtual}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                            atualizarCelula(c.tag, val);
                          }}
                          className={`w-16 rounded-xl border px-2.5 py-1 text-center font-mono text-xs font-bold uppercase transition-all shadow-2xs ${
                            c.isCustom
                              ? 'border-indigo-400 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-100'
                              : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
                          }`}
                        />
                        {c.isCustom && (
                          <button
                            type="button"
                            onClick={() => restaurarPadrao(c.tag)}
                            className="text-slate-400 hover:text-indigo-600 p-1 rounded-lg hover:bg-slate-100 transition-all"
                            title={`Restaurar padrão (${c.celulaPadrao})`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {c.isCustom && (
                        <div className="text-[10px] text-indigo-600 mt-0.5 font-medium">
                          padrão: <span className="font-mono">{c.celulaPadrao}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer com Dicas */}
      <div className="p-3.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          <span>
            Qualquer alteração feita nesta tela é <strong>automaticamente repassada</strong> para a geração do relatório Word.
          </span>
        </span>
        <span className="text-slate-400">
          Suporta coordenadas simples (ex: <code className="font-mono text-slate-600">C19</code>) e coordenadas em outras abas (ex: <code className="font-mono text-slate-600">Planilha1!B12</code>).
        </span>
      </div>
    </div>
  );
}
