import { useState, useEffect } from 'react';
import {
  Plus, Pencil, Trash2, Check, X, Calendar, User, Monitor, ArrowUpDown, FileDown
} from 'lucide-react';
import { getHistorico, setHistorico } from '../store.js';

export default function Historico() {
  const [itens, setItensState] = useState([]);
  
  useEffect(() => {
    setItensState(getHistorico());
  }, []);

  const setItens = (novosItens) => {
    setItensState(novosItens);
    setHistorico(novosItens);
  };

  const [editandoId, setEditandoId] = useState(null);
  const [editBuffer, setEditBuffer] = useState({});
  const [adicionando, setAdicionando] = useState(false);
  const [novoItem, setNovoItem] = useState({ cliente: '', equipamento: '', data: '', usuario: '', status: 'Rascunho' });
  const [filtroMesAno, setFiltroMesAno] = useState('');

  function iniciarEdicao(item) {
    setEditandoId(item.id);
    setEditBuffer({ ...item });
  }

  function salvarEdicao() {
    setItens(itens.map(i => i.id === editandoId ? editBuffer : i));
    setEditandoId(null);
  }

  function excluir(id) {
    setItens(itens.filter(i => i.id !== id));
  }

  function simularDownload(item) {
    if (item.downloadUrl) {
      window.location.href = item.downloadUrl;
    } else {
      alert(`O relatório original deste item (${item.cliente}) não está mais disponível localmente.`);
    }
  }

  function confirmarNovo() {
    if (!novoItem.cliente.trim()) return;
    setItens([...itens, { ...novoItem, id: Date.now(), data: novoItem.data || new Date().toLocaleDateString('pt-BR') }]);
    setNovoItem({ cliente: '', equipamento: '', data: '', usuario: '', status: 'Rascunho' });
    setAdicionando(false);
  }

  const statusBadge = (status) => {
    if (status === 'Aprovado') return 'bg-emerald-50 text-emerald-700 border border-emerald-100';
    if (status === 'Reprovado') return 'bg-rose-50 text-rose-700 border border-rose-100';
    return 'bg-amber-50 text-amber-700 border border-amber-100';
  };

  const CelEdit = ({ campo, placeholder }) => (
    <input
      value={editBuffer[campo] || ''}
      onChange={e => setEditBuffer({ ...editBuffer, [campo]: e.target.value })}
      placeholder={placeholder}
      className="w-full rounded-lg border border-indigo-200 bg-indigo-50/50 px-2 py-1 text-sm focus:outline-none focus:border-indigo-400"
    />
  );

  const itensFiltrados = itens.filter(item => {
    if (!filtroMesAno) return true;
    const mesAnoItem = item.data.split('/').slice(1).join('/'); // '09/2026'
    return mesAnoItem === filtroMesAno;
  });

  // Extrai todas as datas (Mês/Ano) únicas disponíveis no histórico para popular o dropdown
  const mesesDisponiveis = Array.from(new Set(itens.map(item => item.data.split('/').slice(1).join('/'))))
    .sort((a, b) => {
      const [mesA, anoA] = a.split('/');
      const [mesB, anoB] = b.split('/');
      return new Date(`${anoB}-${mesB}-01`) - new Date(`${anoA}-${mesA}-01`);
    });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Histórico</h2>
          <p className="mt-1 text-sm text-slate-500">Todos os relatórios gerados pela plataforma.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <select
              value={filtroMesAno}
              onChange={(e) => setFiltroMesAno(e.target.value)}
              className="w-56 appearance-none rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 shadow-sm cursor-pointer"
            >
              <option value="">Todos os meses</option>
              {mesesDisponiveis.map(mesAno => (
                <option key={mesAno} value={mesAno}>{mesAno}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <Calendar size={14} className="text-slate-400" />
            </div>
          </div>
          <button
            onClick={() => setAdicionando(true)}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
          >
            <Plus size={16} /> Novo registro
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80">
              {[
                ['Cliente', User], ['Equipamento', Monitor],
                ['Data', Calendar], ['Usuário', User], ['Status', null], ['', null]
              ].map(([label, Ic]) => (
                <th key={label} className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <div className="flex items-center gap-1.5">
                    {Ic && <Ic size={11} />}
                    {label}
                    {label && <ArrowUpDown size={10} className="opacity-40" />}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {adicionando && (
              <tr className="bg-indigo-50/30">
                <td className="px-4 py-3"><input value={novoItem.cliente} onChange={e => setNovoItem({...novoItem, cliente: e.target.value})} placeholder="Nome do cliente" className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 text-sm focus:outline-none focus:border-indigo-400" /></td>
                <td className="px-4 py-3"><input value={novoItem.equipamento} onChange={e => setNovoItem({...novoItem, equipamento: e.target.value})} placeholder="Equipamento" className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 text-sm focus:outline-none focus:border-indigo-400" /></td>
                <td className="px-4 py-3"><input value={novoItem.data} onChange={e => setNovoItem({...novoItem, data: e.target.value})} placeholder="dd/mm/aaaa" className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 text-sm focus:outline-none focus:border-indigo-400" /></td>
                <td className="px-4 py-3"><input value={novoItem.usuario} onChange={e => setNovoItem({...novoItem, usuario: e.target.value})} placeholder="Usuário" className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 text-sm focus:outline-none focus:border-indigo-400" /></td>
                <td className="px-4 py-3">
                  <select value={novoItem.status} onChange={e => setNovoItem({...novoItem, status: e.target.value})} className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-sm focus:outline-none">
                    <option>Rascunho</option><option>Aprovado</option><option>Reprovado</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={confirmarNovo} className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700"><Check size={14} /></button>
                    <button onClick={() => setAdicionando(false)} className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-slate-50"><X size={14} /></button>
                  </div>
                </td>
              </tr>
            )}
            {itensFiltrados.map(item => (
              <tr key={item.id} className="group hover:bg-slate-50/80 transition-colors">
                <td className="px-5 py-4">
                  {editandoId === item.id ? <CelEdit campo="cliente" placeholder="Cliente" /> : <span className="font-medium text-slate-800">{item.cliente}</span>}
                </td>
                <td className="px-5 py-4 text-slate-600">
                  {editandoId === item.id ? <CelEdit campo="equipamento" placeholder="Equipamento" /> : item.equipamento}
                </td>
                <td className="px-5 py-4 text-slate-500 text-xs">
                  {editandoId === item.id ? <CelEdit campo="data" placeholder="dd/mm/aaaa" /> : item.data}
                </td>
                <td className="px-5 py-4 text-slate-500 text-xs">
                  {editandoId === item.id ? <CelEdit campo="usuario" placeholder="Usuário" /> : item.usuario}
                </td>
                <td className="px-5 py-4">
                  {editandoId === item.id ? (
                    <select value={editBuffer.status} onChange={e => setEditBuffer({...editBuffer, status: e.target.value})} className="rounded-lg border border-indigo-200 px-2 py-1 text-xs">
                      <option>Rascunho</option><option>Aprovado</option><option>Reprovado</option>
                    </select>
                  ) : (
                    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusBadge(item.status)}`}>{item.status}</span>
                  )}
                </td>
                <td className="px-5 py-4">
                  <div className={`flex items-center gap-1.5 transition-opacity ${editandoId === item.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                    {editandoId === item.id ? (
                      <>
                        <button onClick={salvarEdicao} className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700"><Check size={13} /></button>
                        <button onClick={() => setEditandoId(null)} className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-slate-50"><X size={13} /></button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => simularDownload(item)} className="rounded-lg border border-slate-200 p-1.5 text-indigo-500 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-100"><FileDown size={13} /></button>
                        <button onClick={() => iniciarEdicao(item)} className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"><Pencil size={13} /></button>
                        <button onClick={() => excluir(item.id)} className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100"><Trash2 size={13} /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {itensFiltrados.length === 0 && !adicionando && (
              <tr><td colSpan={6} className="py-16 text-center text-sm text-slate-400">Nenhum registro encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
