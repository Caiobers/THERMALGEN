import { useEffect, useState, useMemo } from 'react';
import {
  FileText, Download, Copy, Check, Search, Filter,
  Sparkles, CheckCircle2, Clock, Info, ChevronRight,
  FlaskConical, Thermometer, Droplets, Waves, BookOpen
} from 'lucide-react';
import { buscarTemplates } from '../api';
import { equipamento } from '../equipamentos.js';

const ICONES = {
  autoclave: FlaskConical,
  termodesinfectora: Droplets,
  camara: Thermometer,
  ultrassonica: Waves,
};

export default function TagsPanel() {
  const [templates, setTemplates] = useState([]);
  const [templateAtivoId, setTemplateAtivoId] = useState('autoclave');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('todas');
  const [copiadoTag, setCopiadoTag] = useState('');

  useEffect(() => {
    setCarregando(true);
    buscarTemplates()
      .then((r) => {
        setTemplates(r.templates || []);
        if (r.templates && r.templates.length > 0) {
          // Mantém o ativo ou seleciona o primeiro
          if (!r.templates.some(t => t.id === templateAtivoId)) {
            setTemplateAtivoId(r.templates[0].id);
          }
        }
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, []);

  const templateAtivo = useMemo(() => {
    return templates.find((t) => t.id === templateAtivoId) || templates[0];
  }, [templates, templateAtivoId]);

  // Tags filtradas
  const tagsFiltradas = useMemo(() => {
    if (!templateAtivo || !templateAtivo.tags) return [];
    return templateAtivo.tags.filter((t) => {
      const matchBusca =
        busca.trim() === '' ||
        t.raw.toLowerCase().includes(busca.toLowerCase()) ||
        t.descricao.toLowerCase().includes(busca.toLowerCase()) ||
        t.origem.toLowerCase().includes(busca.toLowerCase());

      const matchCat =
        categoriaFiltro === 'todas' || t.categoria === categoriaFiltro;

      return matchBusca && matchCat;
    });
  }, [templateAtivo, busca, categoriaFiltro]);

  function copiarTexto(texto) {
    navigator.clipboard.writeText(`{${texto}}`);
    setCopiadoTag(texto);
    setTimeout(() => setCopiadoTag(''), 2000);
  }

  if (carregando) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        <p className="mt-4 text-sm font-medium">Carregando modelos e metadados...</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <h3 className="font-semibold text-rose-900">Erro ao carregar configurações</h3>
        <p className="mt-1 text-sm text-rose-700">{erro}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Resumo dos templates cadastrados */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Modelos Word Cadastrados</h2>
            <p className="text-xs text-slate-500">
              Cada equipamento possui seu template oficial (.docx) com tags mapeadas para a Ficha de Ensaio e PDFs.
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 border border-indigo-100">
            {templates.filter(t => t.status === 'ativo').length} modelos ativos
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {templates.map((tpl) => {
            const Icone = ICONES[tpl.id] || FileText;
            const selecionado = tpl.id === templateAtivoId;
            const ativo = tpl.status === 'ativo';

            return (
              <div
                key={tpl.id}
                onClick={() => setTemplateAtivoId(tpl.id)}
                className={`relative flex flex-col justify-between rounded-2xl border p-5 cursor-pointer transition-all duration-200 ${
                  selecionado
                    ? 'border-indigo-600 bg-white shadow-md ring-2 ring-indigo-500/10'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${equipamento(tpl.id)?.cor || tpl.cor} shadow text-white`}>
                      <Icone size={20} />
                    </div>
                    {ativo ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <CheckCircle2 size={10} /> Ativo
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                        <Clock size={10} /> Em breve
                      </span>
                    )}
                  </div>

                  <h3 className="font-semibold text-sm text-slate-900">{tpl.nome}</h3>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate" title={tpl.arquivo}>
                    {tpl.arquivo}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{tpl.totalTags} tags ativas</span>
                  {tpl.stats && <span>{tpl.stats.tamanhoFormatado}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detalhes do Template Selecionado */}
      {templateAtivo && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          {/* Header do template ativo */}
          <div className="border-b border-slate-100 bg-slate-50/70 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 font-mono">
                  {templateAtivo.id}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs text-slate-500">{templateAtivo.norma}</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">{templateAtivo.nome}</h3>
              <p className="text-xs text-slate-600 max-w-2xl">{templateAtivo.detalhes}</p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {templateAtivo.existe && (
                <a
                  href={`/api/templates/${templateAtivo.id}/download`}
                  download
                  className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:border-slate-300 transition-colors"
                >
                  <Download size={14} className="text-slate-500" />
                  Baixar Template (.docx)
                </a>
              )}
            </div>
          </div>

          {/* Barra de Busca e Filtro de Categorias */}
          <div className="p-6 border-b border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar tag por nome, origem ou descrição..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-2 text-xs outline-none focus:border-indigo-400 focus:bg-white focus:ring-1 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <Filter size={13} className="text-slate-400 mr-1 shrink-0" />
                <button
                  onClick={() => setCategoriaFiltro('todas')}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    categoriaFiltro === 'todas'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Todas ({templateAtivo.tags.length})
                </button>
                {templateAtivo.categorias.map((cat) => {
                  const count = templateAtivo.tags.filter((t) => t.categoria === cat).length;
                  return (
                    <button
                      key={cat}
                      onClick={() => setCategoriaFiltro(cat)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                        categoriaFiltro === cat
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tabela de Tags */}
          <div className="overflow-x-auto">
            {tagsFiltradas.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                Nenhuma tag encontrada para o filtro informado.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/50 uppercase tracking-wide text-slate-400 font-semibold">
                  <tr>
                    <th className="px-6 py-3">Tag no Word</th>
                    <th className="px-6 py-3">Categoria</th>
                    <th className="px-6 py-3">Origem do Dado</th>
                    <th className="px-6 py-3">Descrição / Significado</th>
                    <th className="px-6 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tagsFiltradas.map((t, idx) => {
                    const isBloco = t.tipo === 'bloco';
                    const foiCopiado = copiadoTag === t.raw;

                    return (
                      <tr
                        key={idx}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isBloco ? 'bg-amber-50/30' : ''
                        }`}
                      >
                        <td className="px-6 py-3 font-mono font-medium">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                              isBloco
                                ? 'bg-amber-100/70 text-amber-900 border border-amber-200'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                            }`}
                          >
                            {`{${t.raw}}`}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {t.categoria}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-slate-700 font-medium">
                          {t.origem}
                        </td>
                        <td className="px-6 py-3 text-slate-500 leading-relaxed max-w-md">
                          {t.descricao}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <button
                            onClick={() => copiarTexto(t.raw)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                              foiCopiado
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                            }`}
                            title="Copiar tag para colar no Word"
                          >
                            {foiCopiado ? (
                              <>
                                <Check size={12} className="text-emerald-700" /> Copiado
                              </>
                            ) : (
                              <>
                                <Copy size={12} /> Copiar
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Guia Rápido de Customização */}
      <div className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/50 to-violet-50/50 p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <BookOpen size={20} />
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 text-sm">Como funcionam as tags no ThermalGen</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              O ThermalGen utiliza o motor <strong>Docxtemplater</strong>. Para adicionar uma nova informação no relatório:
            </p>
            <ol className="list-decimal pl-5 text-xs text-slate-600 space-y-1">
              <li>
                Abra o arquivo <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-indigo-600">.docx</code> do equipamento e digite a tag entre chaves, por exemplo: <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-indigo-600">{'{nova_tag}'}</code>.
              </li>
              <li>
                Para blocos de repetição de tabelas ou listas, utilize a tag de abertura <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-amber-700">{'{#estudos}'}</code> e feche com <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-amber-700">{'{/estudos}'}</code> em parágrafos separados.
              </li>
              <li>
                Vincule o valor correspondente no arquivo <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-slate-800">backend/src/mapping.js</code> indicando a célula da Ficha Excel, se é um campo digitado na tela ou calculado.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
