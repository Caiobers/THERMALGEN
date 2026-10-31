import { useState, useEffect } from 'react';
import {
  FileText, CheckCircle2, AlertTriangle, Loader2, Sparkles,
  Thermometer, Check, HelpCircle
} from 'lucide-react';
import { inspecionarEstudos } from '../api.js';

export default function InspecaoEstudos({ arquivosEstudos = [], equipamentoId }) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [estudos, setEstudos] = useState([]);

  useEffect(() => {
    if (!arquivosEstudos || arquivosEstudos.length === 0) {
      setEstudos([]);
      return;
    }

    let cancelado = false;
    setCarregando(true);
    setErro('');

    inspecionarEstudos(arquivosEstudos)
      .then((res) => {
        if (cancelado) return;
        setEstudos(res.estudos || []);
      })
      .catch((err) => {
        if (cancelado) return;
        setErro('Falha ao inspecionar estudos: ' + err.message);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [arquivosEstudos]);

  if (carregando) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-md p-8 text-center shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] animate-apple-step">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 animate-pulse shadow-inner">
          <FileText className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-800">Lendo e identificando dados dos PDFs...</p>
        <p className="text-xs text-slate-400 mt-1">Extraindo temperaturas, letalidade e ciclos dos relatórios anexados</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800 backdrop-blur-sm animate-apple-step">
        <p className="font-semibold flex items-center gap-1.5">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          Aviso sobre a leitura dos estudos
        </p>
        <p className="mt-1 text-amber-700">{erro}</p>
      </div>
    );
  }

  if (estudos.length === 0) return null;

  const totalComDados = estudos.filter((e) => e.status === 'ok').length;

  return (
    <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_25px_-5px_rgba(0,0,0,0.05)] overflow-hidden transition-all duration-300 animate-apple-step">
      {/* Header */}
      <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-blue-50/30 backdrop-blur-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-600 text-white shadow-md shadow-blue-100">
              <Thermometer className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-800 tracking-tight">Pré-validador dos Estudos de Temperatura</h3>
                <span className="rounded-full bg-blue-50 border border-blue-200/60 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  {estudos.length} {estudos.length === 1 ? 'estudo' : 'estudos'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Valores de temperatura, letalidade e ciclo extraídos automaticamente dos arquivos de estudo.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 border border-emerald-200/60 shadow-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
              {totalComDados} com dados completos de temperatura
            </span>
          </div>
        </div>
      </div>

      {/* Tabela de Estudos */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/70 text-slate-400 border-b border-slate-100 font-semibold uppercase tracking-wider text-[11px]">
              <th className="px-4 py-3 w-14 text-center">Nº</th>
              <th className="px-4 py-3">Arquivo de Estudo</th>
              <th className="px-4 py-3">Tipo / Ciclo Detectado</th>
              <th className="px-4 py-3">Temperaturas Extraídas</th>
              <th className="px-4 py-3 text-center">Letalidade</th>
              <th className="px-4 py-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {estudos.map((est) => (
              <tr key={est.numero} className="hover:bg-slate-50/60 transition-colors duration-150">
                {/* Nº */}
                <td className="px-4 py-3.5 text-center font-bold text-slate-700">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 font-mono text-xs text-slate-700 font-semibold border border-slate-200/50">
                    {est.numero}
                  </span>
                </td>

                {/* Arquivo */}
                <td className="px-4 py-3.5">
                  <div className="flex flex-col">
                    <span className="font-semibold text-slate-800 text-xs truncate max-w-[240px]" title={est.arquivo}>
                      {est.arquivo}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {est.tamanho} • {est.paginas} {est.paginas === 1 ? 'página' : 'páginas'}
                    </span>
                  </div>
                </td>

                {/* Tipo / Ciclo */}
                <td className="px-4 py-3.5">
                  <span className="inline-flex items-center rounded-lg bg-slate-100/90 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200/60">
                    {est.tipoCiclo}
                  </span>
                  {est.marcadores && est.marcadores.length > 0 && (
                    <div className="text-[10px] text-blue-600 mt-1 truncate max-w-[170px]" title={est.marcadores.join(', ')}>
                      ● {est.marcadores.length} marcadores de tempo
                    </div>
                  )}
                </td>

                {/* Temperaturas */}
                <td className="px-4 py-3.5">
                  {est.t_media !== null ? (
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="inline-flex items-center rounded bg-slate-100/70 px-1.5 py-0.5 text-slate-600 border border-slate-200/50" title="Temperatura Mínima">
                        Mín: <strong className="text-slate-800 ml-1">{est.t_min ?? '-'}°C</strong>
                      </span>
                      <span className="inline-flex items-center rounded bg-slate-100/70 px-1.5 py-0.5 text-slate-600 border border-slate-200/50" title="Temperatura Máxima">
                        Máx: <strong className="text-slate-800 ml-1">{est.t_max ?? '-'}°C</strong>
                      </span>
                      <span className="inline-flex items-center rounded bg-blue-50 px-2 py-0.5 text-blue-700 font-semibold border border-blue-200/60" title="Temperatura Média">
                        Méd: <strong className="ml-1">{est.t_media ?? '-'}°C</strong>
                      </span>
                    </div>
                  ) : est.isTrend ? (
                    <span className="text-xs text-slate-400 italic">
                      Gráfico/Curvas de tendência (valores informados na Pré-visualização)
                    </span>
                  ) : (
                    <span className="text-xs text-amber-600 italic">
                      Nenhuma temperatura detectada no PDF
                    </span>
                  )}
                </td>

                {/* Letalidade */}
                <td className="px-4 py-3.5 text-center">
                  {est.f0 !== null && est.f0 !== undefined ? (
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/60 px-2.5 py-1 rounded-lg text-xs shadow-2xs">
                      {est.f0} min
                    </span>
                  ) : (
                    <span className="text-slate-300 font-mono text-xs">-</span>
                  )}
                </td>

                {/* Status */}
                <td className="px-4 py-3.5 text-center">
                  {est.status === 'ok' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200/60">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span> Lido
                    </span>
                  ) : est.isTrend ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 border border-blue-200/60">
                      Gráfico
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200/60">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span> Aviso
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer com Dica */}
      <div className="p-3.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-blue-500" />
          <span>
            Valores extraídos diretamente dos relatórios de validação térmica. Todos os valores poderão ser revisados na <strong>Pré-visualização final</strong>.
          </span>
        </span>
      </div>
    </div>
  );
}
