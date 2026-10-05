import { useState } from 'react';
import { AlertTriangle, Braces, Download, Table2 } from 'lucide-react';

const CAMPOS_TABELA = [
  ['numero', 'Nº'],
  ['programa', 'Programa'],
  ['data', 'Data'],
  ['tipo', 'Tipo'],
  ['resultado', 'Resultado'],
  ['t_min', 'T. Mín (°C)'],
  ['t_max', 'T. Máx (°C)'],
  ['t_media', 'T. Média (°C)'],
];

// Mostra o que foi extraído e o JSON EXATO que vai para o Word.
export default function DadosPanel({ jobId, dados, avisos, bruto, editando, onChangeDados }) {
  const [modo, setModo] = useState('campos');

  // Campos simples (texto) — ignora listas e as tags estudoN_*
  const simples = Object.entries(dados).filter(
    ([k, v]) => typeof v !== 'object' && !/^estudo\d+_/.test(k)
  );
  const estudos = dados.estudos || [];
  const programas = dados.programas || [];

  const handleSimples = (chave, valor) => {
    onChangeDados({ ...dados, [chave]: valor });
  };

  const handleEstudo = (i, chave, valor) => {
    const novos = [...estudos];
    novos[i] = { ...novos[i], [chave]: valor };
    onChangeDados({ ...dados, estudos: novos });
  };

  const handlePrograma = (i, chave, valor) => {
    const novos = [...programas];
    novos[i] = { ...novos[i], [chave]: valor };
    onChangeDados({ ...dados, programas: novos });
  };

  return (
    <div className="space-y-5">
      {avisos.length > 0 && !editando && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800">
            <AlertTriangle size={16} /> {avisos.length} aviso(s) — verifique os campos em branco
          </p>
          <ul className="list-disc space-y-1 pl-5 text-xs text-amber-800">
            {avisos.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}

      {editando && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-indigo-800">
            Modo de Edição Ativo
          </p>
          <p className="text-xs text-indigo-700 mt-1">Altere os valores incorretos diretamente nos campos abaixo antes de gerar o relatório.</p>
        </div>
      )}

      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-sm">
        {[
          ['campos', 'Campos', Table2],
          ['json', 'JSON enviado ao Word', Braces],
        ].map(([id, rotulo, Icone]) => (
          <button
            key={id}
            onClick={() => setModo(id)}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 font-medium ${
              modo === id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icone size={14} /> {rotulo}
          </button>
        ))}
      </div>

      {modo === 'json' ? (
        <pre className="max-h-[420px] overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-emerald-300">
          {JSON.stringify(dados, null, 2)}
        </pre>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 w-1/3 border-b border-slate-200">Campo (Tag)</th>
                  <th className="px-4 py-2.5 border-b border-slate-200">Valor Extraído</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {simples.map(([tag, valor]) => (
                  <tr key={tag} className={editando ? "hover:bg-slate-50" : ""}>
                    <td className="px-4 py-3 font-mono text-xs text-indigo-600 align-middle">{`{${tag}}`}</td>
                    <td className="px-4 py-2 align-middle">
                      {editando ? (
                        <input
                          value={valor || ''}
                          onChange={(e) => handleSimples(tag, e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 focus:outline-none"
                        />
                      ) : (
                        valor === '' ? <span className="text-slate-300">— em branco —</span> : String(valor)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {programas.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <h4 className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
                Programas
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 border-b border-slate-100">Programa</th>
                      <th className="px-4 py-2.5 border-b border-slate-100">Temperatura</th>
                      <th className="px-4 py-2.5 border-b border-slate-100">T. exposição</th>
                      <th className="px-4 py-2.5 border-b border-slate-100">T. secagem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {programas.map((p, i) => (
                      <tr key={i} className={editando ? "hover:bg-slate-50" : ""}>
                        {['programa_nome', 'programa_temperatura', 'programa_tempo_exposicao', 'programa_tempo_secagem'].map((chave) => (
                          <td key={chave} className="px-4 py-2">
                            {editando ? (
                              <input
                                value={p[chave] || ''}
                                onChange={(e) => handlePrograma(i, chave, e.target.value)}
                                className="w-full min-w-[100px] rounded-md border border-slate-300 px-2 py-1 text-sm focus:border-indigo-400 focus:outline-none"
                              />
                            ) : (
                              p[chave]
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

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h4 className="text-sm font-semibold text-slate-700">Estudos ({estudos.length})</h4>
              <a
                href={`/api/jobs/${jobId}/bruto`}
                className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline"
              >
                <Download size={13} /> JSON Bruto
              </a>
            </div>
            {estudos.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">Nenhum estudo encontrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      {CAMPOS_TABELA.map(([, r]) => (
                        <th key={r} className="px-4 py-2.5 border-b border-slate-100">
                          {r}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {estudos.map((e, i) => (
                      <tr key={i} className={editando ? "hover:bg-slate-50" : ""}>
                        {CAMPOS_TABELA.map(([k]) => (
                          <td key={k} className="px-4 py-2">
                            {editando ? (
                              <input
                                value={e[k] || ''}
                                onChange={(ev) => handleEstudo(i, k, ev.target.value)}
                                className="w-full min-w-[80px] rounded-md border border-slate-300 px-2 py-1 text-sm focus:border-indigo-400 focus:outline-none"
                              />
                            ) : (
                              e[k] === '' ? <span className="text-slate-300">—</span> : e[k]
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
