import { useRef, useState } from 'react';
import { CheckCircle2, UploadCloud, X, GripVertical } from 'lucide-react';

// Área de upload com arrastar-e-soltar. Serve para 1 arquivo ou vários.
export default function DropZone({
  titulo,
  descricao,
  extensao, // ex.: '.pdf'
  icone: Icone,
  multiplo = false,
  max = 1,
  obrigatorio = false,
  arquivos,
  onChange,
}) {
  const inputRef = useRef(null);
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState('');

  function adicionar(lista) {
    const validos = [...lista].filter((f) => f.name.toLowerCase().endsWith(extensao));
    if (validos.length < lista.length) setAviso(`Só aceito arquivos ${extensao}`);
    else setAviso('');
    if (!validos.length) return;

    if (!multiplo) return onChange([validos[0]]);

    const nomes = new Set(arquivos.map((f) => f.name + f.size));
    const novos = validos.filter((f) => !nomes.has(f.name + f.size));
    const juntos = [...arquivos, ...novos];
    if (juntos.length > max) setAviso(`Máximo de ${max} arquivos`);
    onChange(juntos.slice(0, max));
  }

  const remover = (i) => onChange(arquivos.filter((_, idx) => idx !== i));
  
  const mover = (i, dir) => {
    if (i + dir < 0 || i + dir >= arquivos.length) return;
    const novos = [...arquivos];
    [novos[i], novos[i + dir]] = [novos[i + dir], novos[i]];
    onChange(novos);
  };

  const temArquivos = arquivos.length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`grid size-10 shrink-0 place-items-center rounded-xl ${
              temArquivos ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            {temArquivos ? <CheckCircle2 size={20} /> : <Icone size={20} />}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{titulo}</h3>
            <p className="text-xs text-slate-500">{descricao}</p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            obrigatorio ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {multiplo ? `${arquivos.length}/${max}` : obrigatorio ? 'Obrigatório' : 'Opcional'}
        </span>
      </header>

      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          if (e.dataTransfer.files.length) adicionar(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
          arrastando
            ? 'border-indigo-500 bg-indigo-50'
            : 'border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40'
        }`}
      >
        <UploadCloud size={22} className="text-slate-400" />
        <p className="text-sm text-slate-600">
          <span className="font-medium text-indigo-600">Clique para escolher</span> ou arraste arquivos aqui
        </p>
        <p className="text-xs text-slate-400">
          {extensao.toUpperCase()}
          {multiplo ? ` · até ${max} arquivos` : ''}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={extensao}
          multiple={multiplo}
          className="hidden"
          onChange={(e) => {
            adicionar(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {aviso && <p className="mt-2 text-xs font-medium text-amber-600">{aviso}</p>}

      {temArquivos && (
        <ul className="mt-4 space-y-2">
          {arquivos.map((f, i) => (
            <li
              key={f.name + f.size + i}
              draggable={multiplo}
              onDragStart={(e) => e.dataTransfer.setData('text/plain', i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = parseInt(e.dataTransfer.getData('text/plain'), 10);
                if (!isNaN(from) && from !== i) {
                  const novos = [...arquivos];
                  const item = novos.splice(from, 1)[0];
                  novos.splice(i, 0, item);
                  onChange(novos);
                }
              }}
              className="group flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-sm shadow-sm transition hover:border-slate-200 hover:shadow-md"
            >
              <div className="flex items-center gap-3 overflow-hidden">
                {multiplo && (
                  <div className="flex items-center gap-1 opacity-40 transition group-hover:opacity-100 cursor-grab active:cursor-grabbing">
                    <GripVertical size={14} className="text-slate-400" />
                    <span className="text-[10px] font-bold text-slate-400 w-3">#{i + 1}</span>
                  </div>
                )}
                <span className="truncate text-slate-700 font-medium">{f.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-xs text-slate-400">
                <span className="mr-2">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
                {multiplo && (
                  <>
                    <button
                      onClick={(e) => { e.stopPropagation(); mover(i, -1); }}
                      disabled={i === 0}
                      className="rounded p-1 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Mover para cima"
                    >
                      ▲
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); mover(i, 1); }}
                      disabled={i === arquivos.length - 1}
                      className="rounded p-1 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Mover para baixo"
                    >
                      ▼
                    </button>
                  </>
                )}
                <button
                  onClick={() => remover(i)}
                  className="rounded p-1 ml-1 text-rose-400 hover:bg-rose-100 hover:text-rose-600 transition"
                  title={`Remover ${f.name}`}
                >
                  <X size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
