import { useCallback, useEffect, useState } from 'react';
import { Check, FileDown, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { criarNoHistorico, editarNoHistorico, excluirDoHistorico, listarHistorico, restaurarNoHistorico } from '../api.js';
import { maisRecentes, tipoDoRegistro } from '../equipamentos.js';
import { Erro, entrada, irPara, pequeno, primario, secundario, useDesfazer } from '../ui.jsx';

const DOCUMENTO = {
  pronto: ['Pronto', 'bg-emerald-50 text-emerald-800'],
  rascunho: ['Rascunho', 'bg-amber-50 text-amber-900'],
  desatualizado: ['Desatualizado', 'bg-amber-100 text-amber-900'],
  sem_arquivo: ['Word não encontrado', 'bg-slate-100 text-slate-700'],
};
const RESULTADO = { aprovado: ['Aprovado', 'text-emerald-800'], reprovado: ['Reprovado', 'text-rose-700'] };
const NOVO = { cliente: '', equipamento: '', numero: '', data: '', status: 'Rascunho' };
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function LinhaEdicao({ item, aoSalvar, aoCancelar }) {
  const [f, setF] = useState(item);
  const campo = (k, rotulo) => (
    <input aria-label={rotulo} placeholder={rotulo} className={entrada} value={f[k] || ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') aoSalvar(f); if (e.key === 'Escape') aoCancelar(); }} />
  );
  return (
    <tr className="bg-indigo-50/50 align-top">
      <td className="px-4 py-3">{campo('cliente', 'Cliente')}</td>
      <td className="space-y-2 px-4 py-3">{campo('equipamento', 'Equipamento')}{campo('numero', 'Número do relatório')}</td>
      <td className="px-4 py-3">{campo('data', 'dd/mm/aaaa')}</td>
      <td className="px-4 py-3" colSpan={2}>
        {item.jobId ? <p className="py-2 text-xs text-slate-600">A situação vem do relatório.</p> : (
          <select aria-label="Situação" className={entrada} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option>Rascunho</option><option>Aprovado</option><option>Reprovado</option>
          </select>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-2">
          <button type="button" className={`${primario} ${pequeno}`} disabled={!f.cliente?.trim()} onClick={() => aoSalvar(f)}><Check size={14} /> Salvar</button>
          <button type="button" className={`${secundario} ${pequeno}`} onClick={aoCancelar}><X size={14} /> Cancelar</button>
        </div>
      </td>
    </tr>
  );
}

export default function Historico({ tipo }) {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState(null);
  const [busca, setBusca] = useState('');
  const [mes, setMes] = useState('');
  const [faixa, avisar] = useDesfazer();

  const carregar = useCallback(async () => {
    try { setItens(maisRecentes(await listarHistorico())); setErro(''); } catch (e) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const fazer = async (fn) => {
    try { await fn(); } catch (e) { setErro(e.message); return false; }
    await carregar();
    return true;
  };
  const salvar = async (f) => {
    const { cliente, equipamento, numero, data, status } = f;
    const corpo = { cliente, equipamento, numero, data, status };
    if (await fazer(() => (f.id ? editarNoHistorico(f.id, corpo) : criarNoHistorico(corpo)))) setEditando(null);
  };
  const excluir = async (h) => {
    if (await fazer(() => excluirDoHistorico(h.id))) avisar(`Registro de ${h.cliente} excluído.`, () => fazer(() => restaurarNoHistorico(h.id)));
  };

  if (!itens) return erro ? <Erro texto={erro} acao={carregar} /> : <p className="text-sm text-slate-600">Carregando</p>;

  const mesDe = (h) => String(h.data).split('/').slice(1).join('/');
  const doTipo = itens.filter((h) => !tipo || tipoDoRegistro(h) === tipo);
  const meses = [...new Set(doTipo.map(mesDe))];
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  const vistos = doTipo.filter((h) => (!mes || mesDe(h) === mes) && termos.every((t) => semAcento(`${h.cliente} ${h.equipamento} ${h.numero}`).includes(t)));

  return (
    <div className="space-y-4">
      {erro && <Erro texto={erro} acao={carregar} />}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-60 flex-1">
          <span className="sr-only">Buscar</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className={`${entrada} !py-2.5 !pl-9`} placeholder="Buscar por cliente, equipamento ou número do relatório" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <select aria-label="Mês" className={`${entrada} !w-44 !py-2.5`} value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m}>{m}</option>)}
        </select>
        {!tipo && <button type="button" className={secundario} onClick={() => setEditando('novo')}><Plus size={16} /> Registrar à mão</button>}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>{['Cliente', 'Equipamento', 'Data', 'Documento', 'Resultado'].map((h) => <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}<th className="px-4 py-3"><span className="sr-only">Ações</span></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {editando === 'novo' && <LinhaEdicao item={NOVO} aoSalvar={salvar} aoCancelar={() => setEditando(null)} />}
            {vistos.map((h) => {
              if (editando === h.id) return <LinhaEdicao key={h.id} item={h} aoSalvar={salvar} aoCancelar={() => setEditando(null)} />;
              const [doc, corDoc] = DOCUMENTO[h.documento];
              const [res, corRes] = RESULTADO[h.resultado] || ['-', 'text-slate-500'];
              const velho = h.documento === 'desatualizado';
              return (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{h.cliente}</td>
                  <td className="px-4 py-3 text-slate-700">{h.equipamento}{h.numero && <span className="block text-xs text-slate-600">{h.numero}</span>}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">{h.data}</td>
                  <td className="px-4 py-3"><span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${corDoc}`}>{doc}</span></td>
                  <td className={`px-4 py-3 font-medium ${corRes}`}>{res}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {h.pacote && <button type="button" className={`${velho ? primario : secundario} ${pequeno}`} onClick={() => irPara(`relatorio/${h.jobId}`)}>{velho ? 'Abrir e gerar de novo' : 'Abrir'}</button>}
                      {h.download && !velho && <a href={h.download} className={`${secundario} ${pequeno}`}><FileDown size={14} /> Baixar Word</a>}
                      {velho && <a href={h.download} className="px-1.5 text-xs font-medium text-slate-600 hover:underline">Versão anterior</a>}
                      <button type="button" title="Editar" aria-label={`Editar ${h.cliente}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" onClick={() => setEditando(h.id)}><Pencil size={15} /></button>
                      <button type="button" title="Excluir" aria-label={`Excluir ${h.cliente}`} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700" onClick={() => excluir(h)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!vistos.length && editando !== 'novo' && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-600">{doTipo.length ? 'Nada encontrado com esse filtro.' : 'Nenhum relatório gerado ainda. Eles aparecem aqui sozinhos.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {faixa}
    </div>
  );
}
