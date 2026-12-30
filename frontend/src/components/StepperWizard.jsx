import { useState, useEffect, useRef } from 'react';
import {
  FileSpreadsheet, FileText, FileType2, GripVertical,
  UploadCloud, X, CheckCircle2, ChevronRight, ChevronLeft,
  Loader2, Download, Pencil, Check, AlertTriangle, Braces, Table2,
  Save, Image as ImageIcon, Sparkles, Eye
} from 'lucide-react';
import { buscarCamposManuais, buscarDados, enviarArquivos, gerarRelatorio } from '../api.js';
import MapeadorFichaVisual from './MapeadorFichaVisual.jsx';
import InspecaoEstudos from './InspecaoEstudos.jsx';
import InspecaoAnexoA from './InspecaoAnexoA.jsx';
import { ROTULO_SITUACAO, getHistorico, setHistorico } from '../store.js';

// ... (Omitindo DropzoneWizard e PreviewPanel por serem longos, vou usar replace no trecho final)

// ── Dropzone Interna ──────────────────────────────────────────────────────────
function DropzoneWizard({ titulo, descricao, extensao, icone: Icone, multiplo = false, max = 1, arquivos, onChange }) {
  const inputRef = useRef(null);
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState('');

  function adicionar(lista) {
    const validos = [...lista].filter(f => f.name.toLowerCase().endsWith(extensao));
    if (validos.length < lista.length) setAviso(`Só aceito arquivos ${extensao}`);
    else setAviso('');
    if (!validos.length) return;
    if (!multiplo) return onChange([validos[0]]);
    const nomes = new Set(arquivos.map(f => f.name + f.size));
    const novos = validos.filter(f => !nomes.has(f.name + f.size));
    const juntos = [...arquivos, ...novos];
    if (juntos.length > max) setAviso(`Máximo de ${max} arquivos`);
    onChange(juntos.slice(0, max));
  }

  function mover(i, dir) {
    const novos = [...arquivos];
    const j = i + dir;
    if (j < 0 || j >= novos.length) return;
    [novos[i], novos[j]] = [novos[j], novos[i]];
    onChange(novos);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${arquivos.length ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'}`}>
          {arquivos.length ? <CheckCircle2 size={20} /> : <Icone size={20} />}
        </div>
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{titulo}</h4>
          <p className="text-xs text-slate-500">{descricao}</p>
        </div>
        {multiplo && (
          <span className="ml-auto text-xs font-medium text-slate-400">{arquivos.length}/{max} arquivos</span>
        )}
      </div>

      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={e => { e.preventDefault(); setArrastando(false); if (e.dataTransfer.files.length) adicionar(e.dataTransfer.files); }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-8 text-center transition-all duration-200 ${
          arrastando ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40'
        }`}
      >
        <UploadCloud size={24} className="text-slate-400" />
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-indigo-600">Clique para escolher</span> ou arraste aqui
        </p>
        <p className="text-xs text-slate-400">{extensao.toUpperCase()}{multiplo ? ` · até ${max} arquivos` : ''}</p>
        <input ref={inputRef} type="file" accept={extensao} multiple={multiplo} className="hidden"
          onChange={e => { adicionar(e.target.files); e.target.value = ''; }} />
      </div>

      {aviso && <p className="text-xs font-medium text-amber-600">{aviso}</p>}

      {arquivos.length > 0 && (
        <ul className="space-y-2">
          {arquivos.map((f, i) => (
            <li
              key={f.name + i}
              draggable={multiplo}
              onDragStart={e => e.dataTransfer.setData('text/plain', i)}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                const from = parseInt(e.dataTransfer.getData('text/plain'), 10);
                if (!isNaN(from) && from !== i) {
                  const novos = [...arquivos];
                  const item = novos.splice(from, 1)[0];
                  novos.splice(i, 0, item);
                  onChange(novos);
                }
              }}
              className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm hover:border-slate-200 hover:shadow-sm transition-all"
            >
              {multiplo && (
                <div className="flex items-center gap-1 cursor-grab opacity-40 group-hover:opacity-100 transition-opacity">
                  <GripVertical size={14} className="text-slate-400" />
                  <span className="text-[10px] font-bold text-slate-400">#{i+1}</span>
                </div>
              )}
              <span className="flex-1 truncate font-medium text-slate-700">{f.name}</span>
              <span className="text-xs text-slate-400">{(f.size/1024/1024).toFixed(2)} MB</span>
              {multiplo && (
                <>
                  <button onClick={() => mover(i, -1)} disabled={i===0} className="rounded p-1 hover:bg-slate-200 disabled:opacity-20 text-slate-400">▲</button>
                  <button onClick={() => mover(i, +1)} disabled={i===arquivos.length-1} className="rounded p-1 hover:bg-slate-200 disabled:opacity-20 text-slate-400">▼</button>
                </>
              )}
              <button onClick={() => onChange(arquivos.filter((_,idx) => idx !== i))} className="rounded p-1 text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors">
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Painel de Dados / Preview ─────────────────────────────────────────────────
function PreviewPanel({ jobId, equipamentoId, dados, avisos, editando, onChangeDados, anexoImagens = [] }) {
  const imagens = (anexoImagens && anexoImagens.length > 0) ? anexoImagens : (dados?.anexoImagens || []);
  const [modo, setModo] = useState('campos');
  const isLavadora = equipamentoId === 'termodesinfectora';
  const isCamara = equipamentoId === 'camara';
  const isUltrassonica = equipamentoId === 'ultrassonica';

  const colunas = (isCamara || isUltrassonica)
    ? [
        ['numero', 'Nº'],
        ['programa', 'Programa'],
        ['data', 'Data'],
        ['tipo', 'Tipo'],
        ['resultado', 'Resultado'],
        ['t_min', 'T. Mín (°C)'],
        ['t_max', 'T. Máx (°C)'],
        ['t_media', 'T. Média (°C)'],
      ]
    : isLavadora
    ? [
        ['numero', 'Nº'],
        ['programa', 'Programa'],
        ['data', 'Data'],
        ['tipo', 'Tipo'],
        ['resultado', 'Resultado'],
        ['t_min', 'T. Mín (°C)'],
        ['t_max', 'T. Máx (°C)'],
        ['t_media', 'T. Média (°C)'],
        ['f0', 'Letalidade (A0)'],
      ]
    : [
        ['numero', 'Nº'],
        ['programa', 'Programa'],
        ['data', 'Data'],
        ['tipo', 'Tipo'],
        ['resultado', 'Resultado'],
        ['t_min', 'T. Mín (°C)'],
        ['t_max', 'T. Máx (°C)'],
        ['t_media', 'T. Média (°C)'],
        ['p_min', 'P. Mín (Bar)'],
        ['p_max', 'P. Máx (Bar)'],
        ['p_media', 'P. Média (Bar)'],
        ['f0', 'Letalidade (F0)'],
      ];

  const simples = Object.entries(dados).filter(([k, v]) => {
    if (typeof v === 'object' || /^estudo\d+_/.test(k)) return false;
    if (isLavadora) {
      if (k === 'calibracao_transdutor' || k.startsWith('p_') || k.includes('pressao')) return false;
    }
    if (isUltrassonica) {
      if (k === 'calibracao_transdutor' || k.startsWith('p_') || k.includes('pressao') || k.includes('f0')) return false;
    }
    if (isCamara) {
      if (
        k === 'calibracao_transdutor' ||
        k === 'calibracao_validador' ||
        k === 'calibracao_sensores' ||
        k.startsWith('p_') ||
        k.includes('pressao') ||
        k.includes('f0') ||
        k.startsWith('ap_') ||
        k.startsWith('qe_') ||
        k.startsWith('tem_')
      ) return false;
    }
    return true;
  });

  const estudos = dados.estudos || [];
  const programas = dados.programas || [];

  const upSimples = (k, v) => onChangeDados({ ...dados, [k]: v });
  const upEstudo = (i, k, v) => { const n=[...estudos]; n[i]={...n[i],[k]:v}; onChangeDados({...dados,estudos:n}); };
  const upProg = (i, k, v) => { const n=[...programas]; n[i]={...n[i],[k]:v}; onChangeDados({...dados,programas:n}); };
  const up24h = (i, k, v) => {
    const n = [...(dados.estudos_24h || [])];
    n[i] = { ...n[i], [k]: v };
    onChangeDados({ ...dados, estudos_24h: n });
  };

  return (
    <div className="space-y-5">
      {editando && (
        <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
          <Pencil size={15} className="text-indigo-600 shrink-0" />
          <p className="text-sm font-medium text-indigo-800">Modo edição ativo — altere qualquer valor antes de gerar</p>
        </div>
      )}
      {/* Card de Validação Final: "Todos os valores OK" ou "X pontos pendentes" */}
      {avisos.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-white to-emerald-50/40 p-5 shadow-sm transition-all duration-300 animate-apple-step">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-md shadow-emerald-200">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">Todos os valores validados com sucesso (OK)</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200/60">
                    <Check size={12} /> 100% Pronto
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ficha técnica, relatórios de estudo e anexos foram checados e estão prontos para a geração do relatório oficial.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-800 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                Ficha Técnica OK
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-800 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                {estudos.length} {estudos.length === 1 ? 'estudo validado' : 'estudos validados'}
              </span>
              {imagens.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-800 shadow-2xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                  {imagens.length} imagens no Anexo A
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/90 via-white to-amber-50/40 p-5 shadow-sm transition-all duration-300 animate-apple-step">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-md shadow-amber-200 mt-0.5">
                <AlertTriangle size={24} />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    {avisos.length} {avisos.length === 1 ? 'ponto pendente de atenção' : 'pontos pendentes de atenção'}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200/60">
                    Revisão Recomendada
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Identificamos apontamentos nos dados extraídos. Você pode prosseguir normalmente ou editar os valores abaixo:
                </p>

                {/* Lista elegante de apontamentos */}
                <div className="mt-3.5 space-y-2">
                  {avisos.map((aviso, idx) => {
                    const matchTag = aviso.match(/\{([^}]+)\}/);
                    const tag = matchTag ? matchTag[1] : null;
                    const textoAviso = matchTag ? aviso.replace(/\{[^}]+\}:\s*/, '') : aviso;

                    return (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-amber-100 bg-white/90 px-3.5 py-2 text-xs text-amber-900 shadow-2xs"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0"></span>
                        <div className="flex-1 leading-relaxed">
                          {tag && (
                            <code className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                              {`{${tag}}`}
                            </code>
                          )}
                          <span>{textoAviso}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {!editando && (
              <button
                type="button"
                onClick={() => setEditando(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-700 transition-all shrink-0 active:scale-95"
              >
                <Pencil size={13} />
                Editar valores agora
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toggle modos */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-sm">
        {[['campos','Campos',Table2],['json','JSON',Braces]].map(([id,r,Ic]) => (
          <button key={id} onClick={() => setModo(id)}
            className={`flex items-center gap-2 rounded-lg px-4 py-1.5 font-medium transition-all ${modo===id ? 'bg-slate-900 text-white shadow' : 'text-slate-500 hover:text-slate-800'}`}>
            <Ic size={13} /> {r}
          </button>
        ))}
      </div>

      {modo === 'json' ? (
        <pre className="max-h-96 overflow-auto rounded-xl bg-slate-900 p-5 font-mono text-xs leading-relaxed text-emerald-300 shadow-inner">
          {JSON.stringify(dados, null, 2)}
        </pre>
      ) : (
        <div className="space-y-4">
          {/* Campos simples */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Campos do documento</h4>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-50">
                {simples.map(([tag, valor]) => (
                  <tr key={tag} className="hover:bg-slate-50/80 transition-colors">
                    <td className="w-1/3 px-4 py-2.5 font-mono text-xs text-indigo-500">{`{${tag}}`}</td>
                    <td className="px-4 py-2">
                      {editando ? (
                        <input value={valor||''} onChange={e => upSimples(tag, e.target.value)}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 outline-none" />
                      ) : (
                        valor === '' ? <span className="text-slate-300 italic">em branco</span> : String(valor)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Programas */}
          {programas.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Programação do Equipamento ({programas.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm">
                  <thead className="border-b border-slate-100 bg-white text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Programa</th>
                      <th className="px-4 py-2.5 text-left">Setpoint Temp.</th>
                      <th className="px-4 py-2.5 text-left">Tempo Desinfecção / Exposição</th>
                      <th className="px-4 py-2.5 text-left">Material Lavado / Secagem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {programas.map((p, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2">
                          {editando ? (
                            <input
                              value={p.programa_nome || ''}
                              onChange={ev => upProg(i, 'programa_nome', ev.target.value)}
                              className="w-full min-w-[140px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400"
                            />
                          ) : (
                            <span className="font-semibold text-slate-700">{p.programa_nome || '-'}</span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input
                              value={p.programa_temperatura || ''}
                              onChange={ev => upProg(i, 'programa_temperatura', ev.target.value)}
                              className="w-full min-w-[90px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400"
                            />
                          ) : (
                            p.programa_temperatura || '-'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input
                              value={p.programa_tempo_exposicao || ''}
                              onChange={ev => upProg(i, 'programa_tempo_exposicao', ev.target.value)}
                              className="w-full min-w-[120px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400"
                            />
                          ) : (
                            p.programa_tempo_exposicao || '-'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input
                              value={p.programa_tempo_secagem || ''}
                              onChange={ev => upProg(i, 'programa_tempo_secagem', ev.target.value)}
                              className="w-full min-w-[120px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400"
                            />
                          ) : (
                            p.programa_tempo_secagem || '-'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Estudos */}
          {estudos.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Estatísticas dos Estudos ({estudos.length})</h4>
                <a href={`/api/jobs/${jobId}/bruto`} className="flex items-center gap-1 text-xs text-indigo-600 hover:underline">
                  <Download size={11} /> JSON Bruto
                </a>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm">
                  <thead className="border-b border-slate-100 bg-white text-xs uppercase tracking-wide text-slate-400">
                    <tr>{colunas.map(([,r]) => <th key={r} className="px-4 py-2.5">{r}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {estudos.map((e,i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                        {colunas.map(([k]) => (
                          <td key={k} className="px-4 py-2">
                            {editando ? (
                              <input value={e[k]||''} onChange={ev => upEstudo(i,k,ev.target.value)}
                                className="w-full min-w-[70px] rounded-lg border border-slate-200 px-2 py-1 text-xs focus:border-indigo-400 outline-none" />
                            ) : (
                              e[k]||<span className="text-slate-300">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Câmaras: Estudos de 24h */}
          {isCamara && dados.estudos_24h && dados.estudos_24h.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Estudos de Distribuição Térmica 24h ({dados.estudos_24h.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm">
                  <thead className="border-b border-slate-100 bg-white text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Condição / Carga</th>
                      <th className="px-4 py-2.5 text-left">Setpoint</th>
                      <th className="px-4 py-2.5 text-left">Data/Hora Início</th>
                      <th className="px-4 py-2.5 text-left">Data/Hora Fim</th>
                      <th className="px-4 py-2.5 text-left">T. Mín (°C)</th>
                      <th className="px-4 py-2.5 text-left">T. Máx (°C)</th>
                      <th className="px-4 py-2.5 text-left">T. Média (°C)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {dados.estudos_24h.map((e24, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.tipo || ''} onChange={ev => up24h(i, 'tipo', ev.target.value)}
                              className="w-full min-w-[90px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            <span className="font-medium text-slate-700 capitalize">{e24.tipo || 'Carga'}</span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.setpoint || ''} onChange={ev => up24h(i, 'setpoint', ev.target.value)}
                              className="w-full min-w-[70px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            e24.setpoint || '—'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.inicio || ''} onChange={ev => up24h(i, 'inicio', ev.target.value)}
                              className="w-full min-w-[140px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            e24.inicio || '—'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.fim || ''} onChange={ev => up24h(i, 'fim', ev.target.value)}
                              className="w-full min-w-[140px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            e24.fim || '—'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.t_min || ''} onChange={ev => up24h(i, 't_min', ev.target.value)}
                              className="w-full min-w-[70px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            e24.t_min || '—'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.t_max || ''} onChange={ev => up24h(i, 't_max', ev.target.value)}
                              className="w-full min-w-[70px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            e24.t_max || '—'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {editando ? (
                            <input value={e24.t_media || ''} onChange={ev => up24h(i, 't_media', ev.target.value)}
                              className="w-full min-w-[70px] rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            e24.t_media || '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Câmaras: Abertura de Porta */}
          {isCamara && dados.tem_abertura_porta && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm space-y-4 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">Simulação de Abertura de Porta</h4>
                  <p className="text-xs text-slate-500">Recuperação térmica pós-abertura de porta</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  Retorno: {dados.ap_tempo_retorno || '—'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  ['ap_setpoint', 'Setpoint'],
                  ['ap_tempo_retorno', 'Tempo de Retorno'],
                  ['ap_inicio', 'Início do Estudo'],
                  ['ap_abertura', 'Abertura da Porta'],
                  ['ap_primeiro_fora', '1º Sensor Fora'],
                  ['ap_fechamento', 'Fechamento da Porta'],
                  ['ap_ultimo_retorno', 'Último a Retornar'],
                  ['ap_fim', 'Fim do Estudo'],
                ].map(([k, label]) => (
                  <div key={k} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <span className="block text-[11px] font-medium text-slate-400">{label}</span>
                    {editando ? (
                      <input
                        value={dados[k] || ''}
                        onChange={e => upSimples(k, e.target.value)}
                        className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-400"
                      />
                    ) : (
                      <span className="text-xs font-semibold text-slate-700">{dados[k] || '—'}</span>
                    )}
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="px-3 py-2 text-left">Fase do Ensaio</th>
                      <th className="px-3 py-2 text-left">Mínima (°C)</th>
                      <th className="px-3 py-2 text-left">Máxima (°C)</th>
                      <th className="px-3 py-2 text-left">Média (°C)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ['Fase 1: Antes da Abertura', 'ap_fase1_min', 'ap_fase1_max', 'ap_fase1_media'],
                      ['Fase 2: Porta Aberta', 'ap_fase2_min', 'ap_fase2_max', 'ap_fase2_media'],
                      ['Fase 3: Estabilizado', 'ap_fase3_min', 'ap_fase3_max', 'ap_fase3_media'],
                    ].map(([faseNome, minK, maxK, medK]) => (
                      <tr key={faseNome}>
                        <td className="px-3 py-2 font-medium text-slate-700">{faseNome}</td>
                        <td className="px-3 py-2">
                          {editando ? (
                            <input value={dados[minK] || ''} onChange={e => upSimples(minK, e.target.value)}
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            dados[minK] || '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {editando ? (
                            <input value={dados[maxK] || ''} onChange={e => upSimples(maxK, e.target.value)}
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            dados[maxK] || '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {editando ? (
                            <input value={dados[medK] || ''} onChange={e => upSimples(medK, e.target.value)}
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            dados[medK] || '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Câmaras: Queda de Energia */}
          {isCamara && dados.tem_queda_energia && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm space-y-4 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">Simulação de Queda de Energia</h4>
                  <p className="text-xs text-slate-500">Inércia térmica e recuperação pós-restabelecimento</p>
                </div>
                <div className="flex gap-2">
                  <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                    Inércia: {dados.qe_tempo_sem_energia || '—'}
                  </span>
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                    Retorno: {dados.qe_tempo_retorno || '—'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  ['qe_setpoint', 'Setpoint'],
                  ['qe_tempo_sem_energia', 'Tempo sem energia (Inércia)'],
                  ['qe_tempo_retorno', 'Tempo de Retorno'],
                  ['qe_inicio', 'Início do Estudo'],
                  ['qe_queda', 'Queda de Energia'],
                  ['qe_primeiro_fora', '1º Sensor Fora'],
                  ['qe_restabelecimento', 'Restabelecimento'],
                  ['qe_ultimo_retorno', 'Último a Retornar'],
                  ['qe_fim', 'Fim do Estudo'],
                ].map(([k, label]) => (
                  <div key={k} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <span className="block text-[11px] font-medium text-slate-400">{label}</span>
                    {editando ? (
                      <input
                        value={dados[k] || ''}
                        onChange={e => upSimples(k, e.target.value)}
                        className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-400"
                      />
                    ) : (
                      <span className="text-xs font-semibold text-slate-700">{dados[k] || '—'}</span>
                    )}
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="px-3 py-2 text-left">Fase do Ensaio</th>
                      <th className="px-3 py-2 text-left">Mínima (°C)</th>
                      <th className="px-3 py-2 text-left">Máxima (°C)</th>
                      <th className="px-3 py-2 text-left">Média (°C)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ['Fase 1: Antes da Queda', 'qe_fase1_min', 'qe_fase1_max', 'qe_fase1_media'],
                      ['Fase 2: Sem Energia', 'qe_fase2_min', 'qe_fase2_max', 'qe_fase2_media'],
                      ['Fase 3: Estabilizado', 'qe_fase3_min', 'qe_fase3_max', 'qe_fase3_media'],
                    ].map(([faseNome, minK, maxK, medK]) => (
                      <tr key={faseNome}>
                        <td className="px-3 py-2 font-medium text-slate-700">{faseNome}</td>
                        <td className="px-3 py-2">
                          {editando ? (
                            <input value={dados[minK] || ''} onChange={e => upSimples(minK, e.target.value)}
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            dados[minK] || '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {editando ? (
                            <input value={dados[maxK] || ''} onChange={e => upSimples(maxK, e.target.value)}
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            dados[maxK] || '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {editando ? (
                            <input value={dados[medK] || ''} onChange={e => upSimples(medK, e.target.value)}
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs outline-none focus:border-indigo-400" />
                          ) : (
                            dados[medK] || '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Imagens Identificadas no Anexo A */}
          {imagens && imagens.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                    <ImageIcon size={14} />
                  </div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Imagens Identificadas no Anexo A ({imagens.length})
                  </h4>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-100">
                  <Check size={12} /> Prontas para inclusão
                </span>
              </div>
              <div className="p-4">
                <p className="mb-3 text-xs text-slate-500">
                  As imagens abaixo foram detectadas no Anexo A e serão transferidas integralmente para o relatório Word:
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {imagens.map((img, i) => (
                    <div key={i} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2.5 transition hover:shadow-md hover:border-indigo-200">
                      <div className="relative flex h-40 w-full items-center justify-center overflow-hidden rounded-lg bg-white border border-slate-100">
                        <img
                          src={img.url}
                          alt={img.nome}
                          className="max-h-full max-w-full object-contain transition duration-200 group-hover:scale-105"
                          loading="lazy"
                        />
                        <a
                          href={img.url}
                          target="_blank"
                          rel="noreferrer"
                          title="Visualizar imagem completa"
                          className="absolute right-2 top-2 rounded-lg bg-slate-900/75 p-1.5 text-white opacity-0 transition group-hover:opacity-100 hover:bg-slate-900 shadow-sm"
                        >
                          <Eye size={14} />
                        </a>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-slate-700 truncate" title={img.nome}>
                          {img.nome}
                        </span>
                        <span className="text-slate-400 shrink-0 ml-2 font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-slate-100">
                          {img.tamanhoFormatado}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Stepper principal ─────────────────────────────────────────────────────────
const ETAPAS = [
  { id: 'ficha',   titulo: 'Ficha de Ensaio',   subtitulo: 'Dados do cliente e equipamento' },
  { id: 'estudos', titulo: 'Estudos (PDFs)',     subtitulo: 'Matrizes de temperatura' },
  { id: 'anexoA',  titulo: 'Anexo A',            subtitulo: 'Gráficos e imagens' },
  { id: 'manuais', titulo: 'Campos Manuais',     subtitulo: 'Informações complementares' },
  { id: 'preview', titulo: 'Pré-visualização',   subtitulo: 'Revise antes de gerar' },
];

export default function StepperWizard({ equipamento, onVoltar }) {
  const [etapa, setEtapa] = useState(0);
  const [estudos, setEstudos] = useState([]);
  const [ficha, setFicha] = useState([]);
  const [anexoA, setAnexoA] = useState([]);
  const [camposManuais, setCamposManuais] = useState([]);
  const [manuais, setManuais] = useState({});
  const [mapeamentoCustomizado, setMapeamentoCustomizado] = useState({});
  const [carregando, setCarregando] = useState('');
  const [erro, setErro] = useState('');
  const [jobId, setJobId] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [editando, setEditando] = useState(false);
  const [download, setDownload] = useState('');
  const [previewPdf, setPreviewPdf] = useState('');
  const [concluido, setConcluido] = useState(false);

  useEffect(() => {
    buscarCamposManuais(equipamento?.id).then(r => setCamposManuais(r.campos)).catch(()=>{});
  }, [equipamento?.id]);

  async function processarEIrParaPreview() {
    setErro('');
    setCarregando('Enviando arquivos...');
    try {
      const job = await enviarArquivos({ equipamentoId: equipamento?.id, estudos, ficha: ficha[0], anexoA: anexoA[0], manuais, mapeamento: mapeamentoCustomizado });
      setJobId(job.jobId);
      setCarregando('Lendo dados dos PDFs e Ficha de Ensaio...');
      setResultado(await buscarDados(job.jobId));
      setEtapa(4);
    } catch(e) { setErro(e.message); }
    finally { setCarregando(''); }
  }

  async function gerar() {
    setErro('');
    setCarregando('Gerando relatório para a Lulu');
    try {
      let r;
      try {
        r = await gerarRelatorio(jobId, resultado.dados);
      } catch (initialErr) {
        console.warn('Verificando se o relatório já foi concluído...', initialErr);
        // Em caso de instabilidade transitória de rede enquanto o arquivo final é gravado,
        // aguarda alguns instantes e verifica se o download já está disponível
        let confirmado = false;
        for (let i = 0; i < 5; i++) {
          await new Promise(res => setTimeout(res, 800));
          try {
            const check = await fetch(`/api/jobs/${jobId}/download`, { method: 'HEAD' });
            if (check.ok) {
              r = { ok: true, download: `/api/jobs/${jobId}/download` };
              confirmado = true;
              break;
            }
          } catch (_) {}
        }
        if (!confirmado) throw initialErr;
      }
      setDownload(r.download);
      setSituacao(r.situacao || '');
      if (r.previewPdf) setPreviewPdf(r.previewPdf);
      setConcluido(true);
    } catch(e) {
      setErro(e.message);
    } finally {
      setCarregando('');
    }
  }

  const progresso = Math.round(((etapa + 1) / ETAPAS.length) * 100);

  const [salvo, setSalvo] = useState(false);
  const [situacao, setSituacao] = useState('');

  function salvarNoHistorico() {
    if (salvo) return;
    const historico = getHistorico();
    const novo = {
      id: Date.now(),
      cliente: resultado.dados.cliente_nome || 'Cliente não informado',
      equipamento: resultado.dados.equipamento_nome || equipamento.nome,
      data: new Date().toLocaleDateString('pt-BR'),
      usuario: 'Usuário',
      status: ROTULO_SITUACAO[situacao] || 'Rascunho',
      downloadUrl: download
    };
    setHistorico([novo, ...historico]);
    setSalvo(true);
  }

  if (concluido) {
    const pdfUrl = previewPdf || (jobId ? `/api/jobs/${jobId}/preview-pdf` : '');

    return (
      <div className="space-y-6">
        {/* Barra superior de status e ações */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shadow-sm">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">Relatório gerado com sucesso!</h2>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Concluído
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Visualize a prévia em PDF abaixo ou utilize os botões para download e histórico.
              </p>
            </div>
          </div>

          {/* Botões perfeitamente alinhados na mesma linha */}
          <div className="flex items-center gap-2.5 shrink-0 flex-nowrap overflow-x-auto pb-1 sm:pb-0">
            <a
              href={download}
              download={`${resultado?.dados?.numero_relatorio || 'Relatorio'} - ${equipamento?.nome ? equipamento.nome.split('/')[0].trim() : 'Equipamento'}.docx`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition-all shrink-0 whitespace-nowrap active:scale-95"
            >
              <Download size={15} /> Baixar Relatório (.docx)
            </a>

            <button
              onClick={salvarNoHistorico}
              disabled={salvo}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all shrink-0 whitespace-nowrap ${
                salvo
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs active:scale-95'
              }`}
            >
              {salvo ? <><Check size={15} className="text-emerald-600" /> Salvo no Histórico</> : <><Save size={15} /> Salvar no Histórico</>}
            </button>

            <button
              onClick={onVoltar}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all shadow-xs shrink-0 whitespace-nowrap active:scale-95"
            >
              <ChevronLeft size={15} /> Voltar para Equipamentos
            </button>
          </div>
        </div>

        {/* Visualizador de PDF Embutido na Página Web */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Barra de cabeçalho do visualizador */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-medium text-slate-700">
              <FileText size={15} className="text-indigo-600" />
              <span>Prévia do Relatório Oficial (PDF)</span>
              {resultado?.dados?.numero_relatorio && (
                <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                  {resultado.dados.numero_relatorio}
                </span>
              )}
            </div>
            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
              >
                <Eye size={13} /> Abrir em tela cheia
              </a>
            )}
          </div>

          {/* Área do visualizador iframe */}
          <div className="h-[800px] w-full bg-slate-100">
            {pdfUrl ? (
              <iframe
                src={`${pdfUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                className="h-full w-full border-0"
                title="Pré-visualização do Relatório"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                <Loader2 size={24} className="animate-spin text-indigo-600" />
                <span className="text-xs">Carregando visualizador de PDF...</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Cabeçalho com info do equipamento */}
      <div className="flex items-center gap-4">
        <button onClick={onVoltar} className="flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-slate-800 transition-colors">
          <ChevronLeft size={16} /> Equipamentos
        </button>
        <span className="text-slate-200">/</span>
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${equipamento.cor} shadow`}>
          <equipamento.icone size={16} className="text-white" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">{equipamento.nome}</h2>
      </div>

      {/* Barra de progresso + etapas estilo Apple */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] transition-all">
        {/* Barra visual suave */}
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-500">
            <span className="font-semibold text-slate-700">Progresso da validação</span>
            <span className="tabular-nums font-mono text-indigo-600 font-bold">{progresso}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-600 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-xs"
              style={{ width: `${progresso}%` }}
            />
          </div>
        </div>

        {/* Etapas estilo Apple Segmented Bar */}
        <div className="flex items-center gap-2 overflow-x-auto p-1.5 rounded-2xl bg-slate-50/80 border border-slate-100">
          {ETAPAS.map((e, i) => (
            <div key={e.id} className="flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => { if (i < etapa) setEtapa(i); }}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  i === etapa
                    ? 'bg-white text-indigo-900 shadow-md shadow-indigo-100/50 ring-2 ring-indigo-500/20 scale-[1.02]'
                    : i < etapa
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/60 hover:bg-emerald-100/70 cursor-pointer active:scale-95'
                    : 'text-slate-400 hover:text-slate-600 cursor-default'
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold transition-all duration-200 ${
                  i === etapa
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : i < etapa
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200 text-slate-500'
                }`}>
                  {i < etapa ? <Check size={11} strokeWidth={3} /> : i + 1}
                </span>
                <span className="whitespace-nowrap">{e.titulo}</span>
              </button>
              {i < ETAPAS.length - 1 && <ChevronRight size={14} className="mx-1 text-slate-300 shrink-0" />}
            </div>
          ))}
        </div>
      </div>

      {/* Subtítulo da etapa */}
      <div>
        <h3 className="text-lg font-semibold text-slate-900">{ETAPAS[etapa].titulo}</h3>
        <p className="text-sm text-slate-500">{ETAPAS[etapa].subtitulo}</p>
      </div>

      {/* Erro */}
      {erro && !carregando && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
          <AlertTriangle size={16} className="shrink-0 text-rose-500 mt-0.5" />
          <p className="text-sm text-rose-700">{erro}</p>
        </div>
      )}

      {/* Conteúdo da etapa com animação suave estilo Apple */}
      <div key={etapa} className="animate-apple-step">
        {etapa === 0 && (
          <div className="space-y-4">
            <DropzoneWizard titulo="Ficha de Ensaio (Excel)" descricao="Dados do cliente, programas e equipamento" extensao=".xlsx" icone={FileSpreadsheet} arquivos={ficha} onChange={setFicha} />
            
            {ficha.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-indigo-50/40 p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                    <CheckCircle2 size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">
                      Ficha de Ensaio carregada ({ficha[0].name})
                    </h4>
                    <p className="text-xs text-slate-500">
                      Você pode avançar logo para a próxima etapa ou conferir e ajustar os valores validados abaixo.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEtapa(1)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition-all shrink-0 active:scale-[0.98]"
                >
                  <span>Próxima etapa: Estudos</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {ficha.length > 0 && (
              <MapeadorFichaVisual
                arquivoFicha={ficha[0]}
                mapeamento={mapeamentoCustomizado}
                onChangeMapeamento={setMapeamentoCustomizado}
                equipamentoId={equipamento?.id}
              />
            )}
          </div>
        )}
        {etapa === 1 && (
          <div className="space-y-4">
            <DropzoneWizard titulo="Estudos de Temperatura (PDFs)" descricao="Arraste para reordenar — a ordem define o número do estudo no relatório" extensao=".pdf" icone={FileText} multiplo max={60} arquivos={estudos} onChange={setEstudos} />
            
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-700 leading-relaxed">
              {equipamento?.id === 'camara' ? (
                <><strong>💡 Dica para Câmaras Térmicas e Estufas (ValSuite):</strong> Anexe os relatórios de estatísticas com curvas e marcadores (ex: arquivos da pasta <em>Gráficos</em> do ValSuite). O ThermalGen extrairá automaticamente os marcadores de tempo de Abertura de Porta, Queda de Energia e os estudos de 24 horas.</>
              ) : equipamento?.id === 'ultrassonica' ? (
                <><strong>💡 Dica para Lavadora Ultrassônica:</strong> Para leitura automática de temperaturas dos ensaios em câmara vazia e com carga, anexe os relatórios de <strong>Estatísticas (Statistics Report)</strong> de cada estudo. Imagens e detalhamento das cargas serão extraídos diretamente do Anexo A.</>
              ) : (
                <><strong>💡 Dica sobre relatórios de estudos (XValHP):</strong> Para leitura automática de temperaturas e letalidade A0, anexe os arquivos de <strong>Relatório de Estatísticas (Statistics Report)</strong>. Arquivos de curvas/gráficos (<strong>Trend Report / Gráficos</strong>) contêm apenas imagens visuais das curvas (podem ser anexados no Anexo A). Caso anexe apenas os gráficos aqui, preencha as temperaturas diretamente na tabela de Pré-visualização.</>
              )}
            </div>

            {estudos.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/80 via-white to-blue-50/40 p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                    <CheckCircle2 size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">
                      {estudos.length} {estudos.length === 1 ? 'estudo anexado' : 'estudos anexados'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      Você pode avançar logo para o Anexo A ou conferir os valores identificados de temperatura e ciclo abaixo.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEtapa(2)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition-all shrink-0 active:scale-[0.98]"
                >
                  <span>Próxima etapa: Anexo A</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {estudos.length > 0 && (
              <InspecaoEstudos
                arquivosEstudos={estudos}
                equipamentoId={equipamento?.id}
              />
            )}
          </div>
        )}
        {etapa === 2 && (
          <div className="space-y-4">
            <DropzoneWizard titulo="Anexo A (Word)" descricao="Gráficos e imagens do equipamento" extensao=".docx" icone={FileType2} arquivos={anexoA} onChange={setAnexoA} />
            
            {anexoA.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-gradient-to-r from-violet-50/80 via-white to-violet-50/40 p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm">
                    <CheckCircle2 size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">
                      Anexo A carregado ({anexoA[0].name})
                    </h4>
                    <p className="text-xs text-slate-500">
                      Você pode avançar logo ou conferir as imagens e gráficos extraídos do documento abaixo.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEtapa(3)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition-all shrink-0 active:scale-[0.98]"
                >
                  <span>Próxima etapa</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {anexoA.length > 0 && (
              <InspecaoAnexoA arquivoAnexo={anexoA[0]} />
            )}
          </div>
        )}
        {etapa === 3 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {camposManuais.length === 0 ? (
              <p className="text-center text-sm text-slate-400 py-8">Nenhum campo manual configurado no momento.</p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                {camposManuais.map(({ tag, rotulo }) => (
                  <label key={tag} className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">{rotulo}</span>
                    <input value={manuais[tag]||''} onChange={e => setManuais({...manuais,[tag]:e.target.value})}
                      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all" />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
        {etapa === 4 && resultado && (
          <PreviewPanel
            jobId={jobId}
            equipamentoId={equipamento?.id}
            dados={resultado.dados}
            avisos={resultado.avisos}
            editando={editando}
            anexoImagens={resultado?.anexoImagens || resultado?.dados?.anexoImagens || []}
            onChangeDados={nd => setResultado({ ...resultado, dados: nd })}
          />
        )}
      </div>

      {/* Navegação inferior */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
        <button
          onClick={() => etapa === 0 ? onVoltar() : setEtapa(e => e - 1)}
          className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ChevronLeft size={16} /> {etapa === 0 ? 'Voltar' : 'Etapa anterior'}
        </button>

        <div className="flex items-center gap-3">
          {/* Botão Editar — só no preview */}
          {etapa === 4 && resultado && (
            editando ? (
              <button onClick={() => setEditando(false)}
                className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors">
                <Check size={15} /> Concluir edição
              </button>
            ) : (
              <button onClick={() => setEditando(true)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors">
                <Pencil size={15} /> Editar
              </button>
            )
          )}

          {/* Avançar / Processar / Gerar */}
          {etapa < 3 ? (
            <button onClick={() => setEtapa(e => e + 1)}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors">
              Próxima etapa <ChevronRight size={16} />
            </button>
          ) : etapa === 3 ? (
            <button onClick={processarEIrParaPreview} disabled={!!carregando}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-all">
              {carregando ? <><Loader2 size={16} className="animate-spin" /> {carregando}</> : <>Processar arquivos <ChevronRight size={16} /></>}
            </button>
          ) : (
            <button onClick={gerar} disabled={!!carregando}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-all">
              {carregando ? <><Loader2 size={16} className="animate-spin" /> Gerando relatório para a Lulu...</> : <>{editando ? 'Salvar e Gerar' : 'Gerar relatório'} <Download size={16} /></>}
            </button>
          )}
        </div>
      </div>

      {/* Overlay animado: Gerando relatório para a Lulu */}
      {carregando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 transition-all">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-2xl">
            {/* Ícone brilhante */}
            <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
              <div className="absolute inset-0 animate-ping rounded-full bg-indigo-400 opacity-20"></div>
              <div className="absolute inset-0 animate-pulse rounded-full bg-gradient-to-tr from-indigo-500 to-violet-500 opacity-25"></div>
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-200">
                <Sparkles className="animate-spin text-amber-300" size={28} style={{ animationDuration: '4s' }} />
              </div>
            </div>

            <h3 className="text-xl font-bold text-slate-800 tracking-tight">
              Gerando relatório para a Lulu
            </h3>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              Formatando tabelas em negrito e centralizadas, alinhando estudos e transferindo todos os conteúdos e imagens do Anexo A...
            </p>

            {/* Barra animada de progresso */}
            <div className="mt-6">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="absolute top-0 bottom-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 animate-progress-shimmer"></div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 font-medium">
                <span className="flex items-center gap-1.5 text-indigo-600">
                  <Loader2 size={12} className="animate-spin" /> Processando relatório Word
                </span>
                <span>Quase pronto...</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
