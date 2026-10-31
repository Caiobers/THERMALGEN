import { useState, useEffect } from 'react';
import {
  Image as ImageIcon, CheckCircle2, AlertTriangle, Eye, Check, Sparkles
} from 'lucide-react';
import { inspecionarAnexo } from '../api.js';

export default function InspecaoAnexoA({ arquivoAnexo }) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [imagens, setImagens] = useState([]);

  useEffect(() => {
    if (!arquivoAnexo) {
      setImagens([]);
      return;
    }

    let cancelado = false;
    setCarregando(true);
    setErro('');

    inspecionarAnexo(arquivoAnexo)
      .then((res) => {
        if (cancelado) return;
        setImagens(res.imagens || []);
      })
      .catch((err) => {
        if (cancelado) return;
        setErro('Falha ao inspecionar Anexo A: ' + err.message);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [arquivoAnexo]);

  if (carregando) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-md p-8 text-center shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] animate-apple-step">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 animate-pulse shadow-inner">
          <ImageIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-800">Extraindo imagens do Anexo A...</p>
        <p className="text-xs text-slate-400 mt-1">Identificando fotos, curvas e gráficos embutidos no Word</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800 backdrop-blur-sm animate-apple-step">
        <p className="font-semibold flex items-center gap-1.5">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          Aviso sobre a leitura do Anexo A
        </p>
        <p className="mt-1 text-amber-700">{erro}</p>
      </div>
    );
  }

  if (imagens.length === 0) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-xs animate-apple-step">
        <p className="text-xs text-slate-400">Nenhuma imagem embutida foi detectada neste documento Word.</p>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_25px_-5px_rgba(0,0,0,0.05)] overflow-hidden transition-all duration-300 animate-apple-step">
      {/* Header */}
      <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-violet-50/30 backdrop-blur-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-violet-600 to-purple-600 text-white shadow-md shadow-violet-100">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-800 tracking-tight">Pré-validador do Anexo A</h3>
                <span className="rounded-full bg-violet-50 border border-violet-200/60 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                  {imagens.length} {imagens.length === 1 ? 'imagem detectada' : 'imagens detectadas'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Fotos e gráficos embutidos no documento Word que serão incorporados à seção de Anexos do relatório.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 border border-emerald-200/60 shadow-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
              Prontas para inclusão automática
            </span>
          </div>
        </div>
      </div>

      {/* Grid de Imagens */}
      <div className="p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {imagens.map((img, i) => (
            <div
              key={i}
              className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 transition-all duration-200 hover:shadow-md hover:border-violet-300 hover:bg-white"
            >
              <div className="relative flex h-40 w-full items-center justify-center overflow-hidden rounded-xl bg-white border border-slate-100 shadow-2xs">
                <img
                  src={img.dataUrl}
                  alt={img.nome}
                  className="max-h-full max-w-full object-contain transition duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                <a
                  href={img.dataUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Visualizar imagem em tamanho real"
                  className="absolute right-2 top-2 rounded-xl bg-slate-900/80 backdrop-blur-xs p-2 text-white opacity-0 transition-all duration-200 group-hover:opacity-100 hover:bg-slate-900 shadow-sm"
                >
                  <Eye size={14} />
                </a>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="font-mono font-medium text-slate-700 truncate max-w-[140px]" title={img.nome}>
                  {img.nome}
                </span>
                <span className="text-slate-500 shrink-0 ml-1 font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200/50">
                  {img.tamanhoFormatado}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="p-3.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-violet-500" />
          <span>
            As imagens acima serão preservadas e inseridas na seção Anexo A do relatório gerado.
          </span>
        </span>
      </div>
    </div>
  );
}
