import { useState, useEffect, useRef } from 'react';
import {
  FileSpreadsheet, FileText, FileType2, GripVertical,
  UploadCloud, X, CheckCircle2, ChevronRight, ChevronLeft,
  Loader2, Download, Pencil, Check, AlertTriangle, Braces, Table2,
  Save, Image as ImageIcon, Sparkles, Eye
} from 'lucide-react';
import { buscarCamposManuais, buscarDados, enviarArquivos, gerarRelatorio } from '../api.js';
import { getHistorico, setHistorico } from '../store.js';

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

  const colunas = isCamara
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
      {avisos.length > 0 && !editando && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800">
            <AlertTriangle size={15} /> {avisos.length} aviso(s) — verifique os campos em branco
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-700">
            {avisos.map((a,i) => <li key={i}>{a}</li>)}
          </ul>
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
  const [carregando, setCarregando] = useState('');
  const [erro, setErro] = useState('');
  const [jobId, setJobId] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [editando, setEditando] = useState(false);
  const [download, setDownload] = useState('');
  const [concluido, setConcluido] = useState(false);

  useEffect(() => {
    buscarCamposManuais(equipamento?.id).then(r => setCamposManuais(r.campos)).catch(()=>{});
  }, [equipamento?.id]);

  async function processarEIrParaPreview() {
    setErro('');
    setCarregando('Enviando arquivos...');
    try {
      const job = await enviarArquivos({ equipamentoId: equipamento?.id, estudos, ficha: ficha[0], anexoA: anexoA[0], manuais });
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
      setConcluido(true);
    } catch(e) {
      setErro(e.message);
    } finally {
      setCarregando('');
    }
  }

  const progresso = Math.round(((etapa + 1) / ETAPAS.length) * 100);

  const [salvo, setSalvo] = useState(false);

  function salvarNoHistorico() {
    if (salvo) return;
    const historico = getHistorico();
    const novo = {
      id: Date.now(),
      cliente: resultado.dados.cliente_nome || 'Cliente não informado',
      equipamento: resultado.dados.equipamento_nome || equipamento.nome,
      data: new Date().toLocaleDateString('pt-BR'),
      usuario: 'Usuário',
      status: 'Aprovado',
      downloadUrl: download
    };
    setHistorico([novo, ...historico]);
    setSalvo(true);
  }

  if (concluido) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 py-24 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-500 shadow-lg shadow-emerald-100">
          <CheckCircle2 size={40} />
        </div>
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Relatório gerado!</h2>
          <p className="mt-1 text-sm text-slate-500">Documento Word criado com a formatação original preservada.</p>
        </div>
        <div className="flex gap-3">
          <a href={download} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors">
            <Download size={16} /> Baixar relatório
          </a>
          <button 
            onClick={salvarNoHistorico}
            disabled={salvo}
            className={`flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
              salvo ? 'bg-emerald-100 text-emerald-700 cursor-default' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
            }`}
          >
            {salvo ? <><Check size={16} /> Salvo no Histórico</> : <><Save size={16} /> Salvar no Histórico</>}
          </button>
        </div>
        <button onClick={onVoltar} className="mt-4 text-sm font-medium text-slate-500 hover:text-slate-800 underline transition-colors">
          Voltar ao início
        </button>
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

      {/* Barra de progresso + etapas */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {/* Barra visual */}
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Progresso do relatório</span>
            <span className="tabular-nums">{progresso}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
              style={{ width: `${progresso}%` }}
            />
          </div>
        </div>

        {/* Etapas */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {ETAPAS.map((e, i) => (
            <div key={e.id} className="flex shrink-0 items-center">
              <button
                onClick={() => { if (i < etapa) setEtapa(i); }}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                  i === etapa ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' :
                  i < etapa ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer' :
                  'text-slate-400 cursor-default'
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                  i === etapa ? 'bg-white/20 text-white' :
                  i < etapa ? 'bg-emerald-200 text-emerald-700' :
                  'bg-slate-200 text-slate-500'
                }`}>
                  {i < etapa ? <Check size={10} /> : i+1}
                </span>
                {e.titulo}
              </button>
              {i < ETAPAS.length - 1 && <ChevronRight size={14} className="mx-1 text-slate-200 shrink-0" />}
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

      {/* Conteúdo da etapa */}
      <div>
        {etapa === 0 && (
          <DropzoneWizard titulo="Ficha de Ensaio (Excel)" descricao="Dados do cliente, programas e equipamento" extensao=".xlsx" icone={FileSpreadsheet} arquivos={ficha} onChange={setFicha} />
        )}
        {etapa === 1 && (
          <div className="space-y-3">
            <DropzoneWizard titulo="Estudos de Temperatura (PDFs)" descricao="Arraste para reordenar — a ordem define o número do estudo no relatório" extensao=".pdf" icone={FileText} multiplo max={60} arquivos={estudos} onChange={setEstudos} />
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-700 leading-relaxed">
              {equipamento?.id === 'camara' ? (
                <><strong>💡 Dica para Câmaras Térmicas e Estufas (ValSuite):</strong> Anexe os relatórios de estatísticas com curvas e marcadores (ex: arquivos da pasta <em>Gráficos</em> do ValSuite). O ThermalGen extrairá automaticamente os marcadores de tempo de Abertura de Porta, Queda de Energia e os estudos de 24 horas.</>
              ) : (
                <><strong>💡 Dica sobre relatórios de estudos (XValHP):</strong> Para leitura automática de temperaturas e letalidade A0, anexe os arquivos de <strong>Relatório de Estatísticas (Statistics Report)</strong>. Arquivos de curvas/gráficos (<strong>Trend Report / Gráficos</strong>) contêm apenas imagens visuais das curvas (podem ser anexados no Anexo A). Caso anexe apenas os gráficos aqui, preencha as temperaturas diretamente na tabela de Pré-visualização.</>
              )}
            </div>
          </div>
        )}
        {etapa === 2 && (
          <DropzoneWizard titulo="Anexo A (Word)" descricao="Gráficos e imagens do equipamento" extensao=".docx" icone={FileType2} arquivos={anexoA} onChange={setAnexoA} />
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
