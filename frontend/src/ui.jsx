import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, UploadCloud } from 'lucide-react';

export const caixa = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
export const entrada = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100';
export const botao = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50';
export const primario = `${botao} bg-indigo-600 text-white hover:bg-indigo-700`;
export const secundario = `${botao} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;
export const pequeno = '!rounded-lg !px-3 !py-1.5 !text-xs';

export const irPara = (rota) => { window.location.hash = `#/${rota}`; };

export function Erro({ texto, acao, rotulo = 'Tentar de novo' }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <span className="flex min-w-0 items-start gap-2"><AlertCircle size={18} className="mt-0.5 shrink-0" /> {texto}</span>
      {acao && <button type="button" onClick={acao} className={`${secundario} ${pequeno}`}>{rotulo}</button>}
    </div>
  );
}

// Aviso no rodapé com "Desfazer", para não precisar de "tem certeza?".
export function useDesfazer() {
  const [aviso, setAviso] = useState(null);
  const relogio = useRef();
  useEffect(() => () => clearTimeout(relogio.current), []);
  const avisar = useCallback((texto, desfazer) => {
    clearTimeout(relogio.current);
    setAviso({ texto, desfazer });
    relogio.current = setTimeout(() => setAviso(null), 10000);
  }, []);
  const faixa = aviso && (
    <div role="status" className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-xl">
      {aviso.texto}
      <button type="button" className="font-semibold text-indigo-300 hover:text-white" onClick={() => { setAviso(null); aviso.desfazer(); }}>Desfazer</button>
    </div>
  );
  return [faixa, avisar];
}

export const zipValido = (arquivo) => (/\.zip$/i.test(arquivo?.name || '') ? '' : 'Envie um arquivo .zip. Se for .rar ou .7z, compacte de novo como ZIP.');

export function SoltarZip({ aoEnviar }) {
  const ref = useRef(null);
  const [sobre, setSobre] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current.click()}
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); if (e.dataTransfer.files[0]) aoEnviar(e.dataTransfer.files[0]); }}
        className={`flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${sobre ? 'border-indigo-500 bg-indigo-50' : 'border-indigo-200 bg-white hover:border-indigo-400'}`}
      >
        <UploadCloud size={32} className="text-indigo-600" />
        <span className="text-base font-semibold text-slate-900">Arraste o .zip do equipamento aqui</span>
        <span className="text-sm text-slate-600">ou clique para escolher. Um zip por equipamento, do jeito que o técnico mandou.</span>
      </button>
      <input ref={ref} type="file" accept=".zip" className="hidden" aria-label="Arquivo .zip" onChange={(e) => { if (e.target.files[0]) aoEnviar(e.target.files[0]); e.target.value = ''; }} />
    </>
  );
}
