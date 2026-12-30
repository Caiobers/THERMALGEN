// Tudo o que serve para responder um item da revisão.
import { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { EQUIPAMENTOS } from '../equipamentos.js';
import { letra } from '../revisao.js';
import { entrada, secundario } from '../ui.jsx';

const TESTES = [
  ['soil', 'Soil Test'],
  ['proteina', 'Residual de proteína'],
  ['sono', 'Sono Check'],
];
const TESTES_ULTRASSONICA = [...TESTES, ['gke', 'Gke Clean Record'], ['washcheck', 'Wash-Check']];
const semTeste = (lista) => Object.fromEntries(lista.map(([k]) => [k, false]));
const partes = (c) => (Array.isArray(c) ? c : c.split('.'));
export const montar = (caminho, valor) => partes(caminho).reduceRight((v, k) => ({ [k]: v }), valor);
const ler = (obj, caminho) => partes(caminho).reduce((o, k) => o?.[k], obj);

// Campo que só salva quando a pessoa sai dele ou aperta Enter.
export function Campo({ id, rotulo, valor, sugestao, longo, aoSalvar }) {
  const [texto, setTexto] = useState(valor ?? '');
  useEffect(() => setTexto(valor ?? ''), [valor]);
  const salvar = (t = texto) => t.trim() !== String(valor ?? '') && aoSalvar(t.trim());
  const props = {
    id,
    value: texto,
    className: entrada,
    onChange: (e) => setTexto(e.target.value),
    onBlur: () => salvar(),
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">{rotulo}</label>
      {longo ? <textarea rows={3} {...props} /> : <input {...props} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />}
      {sugestao && String(sugestao) !== texto && (
        <button type="button" onClick={() => { setTexto(String(sugestao)); aoSalvar(String(sugestao)); }} className="mt-1.5 text-left text-xs font-medium text-marca-700 hover:underline">
          Usar: {sugestao}
        </button>
      )}
    </div>
  );
}

const VALIDAR = {
  data: { dica: 'dd/mm/aaaa', ok: (t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t) },
  faixa: { dica: 'Ex.: 38°C a 71°C', ok: (t) => /\d\s*(?:°\s*C)?\s*(?:a|à)\s*-?\d/i.test(t) },
};

// Dúvida com as opções achadas nos arquivos (A, B, C...) e, no fim, outro valor.
function Pergunta({ q, id, escolhido, aoResponder }) {
  const digitado = escolhido && !q.opcoes.some((o) => o.valor === escolhido) ? escolhido : '';
  const [texto, setTexto] = useState(digitado);
  useEffect(() => setTexto(digitado), [digitado]);
  const regra = VALIDAR[q.digitar];
  const valido = texto.trim() && (!regra || regra.ok(texto.trim()));
  const usar = () => valido && aoResponder(texto.trim());
  const curto = q.opcoes.every((o) => (o.rotulo || o.valor).length < 14) && q.opcoes.length < 4;
  return (
    <fieldset>
      {q.rotulo && <legend className="mb-1.5 text-sm font-medium text-slate-800">{q.rotulo}{q.contexto && <span className="font-normal text-slate-500"> · {q.contexto}</span>}</legend>}
      <div className={curto ? 'flex flex-wrap gap-2' : 'space-y-2'}>
        {q.opcoes.map((o, i) => {
          const marcado = escolhido === o.valor;
          return (
            <button key={o.valor} type="button" aria-pressed={marcado} onClick={() => aoResponder(o.valor, o)} className={`${curto ? '' : 'w-full'} flex min-h-14 items-center gap-3 rounded-xl border-2 px-3.5 py-2 text-left text-base hover:border-marca-400 hover:bg-marca-50 focus-visible:outline-2 focus-visible:outline-marca-600 ${marcado ? 'border-marca-600 bg-marca-50' : 'border-slate-200'}`}>
              <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${marcado ? 'bg-marca-600 text-white' : 'bg-marca-100 text-marca-700'}`}>{marcado ? <Check size={17} /> : letra(i)}</span>
              <span className="min-w-0">
                <span className="break-words font-medium text-slate-800">{o.rotulo || o.valor}</span>
                {(o.detalhe || o.origem) && <span className="block break-words text-sm text-slate-600">{[o.detalhe, o.origem].filter(Boolean).join(' · ')}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {q.digitar && (
        <div className="mt-2 flex items-center gap-2">
          <input
            id={id} aria-label={`${q.rotulo ? `${q.rotulo}: ` : ''}digitar outro valor`} placeholder={`${q.opcoes.length ? 'Nenhuma dessas? Digite aqui' : 'Digite'}${regra ? ` (${regra.dica})` : ''}`}
            className={`${entrada} ${digitado ? '!border-emerald-500 !bg-emerald-50' : ''}`} value={texto}
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && usar()} onBlur={() => texto.trim() !== escolhido && usar()}
          />
          <button type="button" disabled={!valido || texto.trim() === escolhido} onClick={usar} className={`${secundario} shrink-0 !px-3 !py-2 !text-xs`}>Usar este</button>
        </div>
      )}
    </fieldset>
  );
}

const juntar = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, a[k] && b[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? juntar(a[k], b[k]) : b[k] ?? a[k]]));

function Perguntas({ p, aoAjustar }) {
  const falta = p.perguntas.filter((q) => !q.respondido).length;
  const responder = (q, valor, o) => {
    let corpo = montar(q.caminho, valor);
    for (const c of q.tambem || []) corpo = juntar(corpo, montar(c, valor));
    for (const [c, v] of o?.mais || []) corpo = juntar(corpo, montar(c, v));
    aoAjustar({ ...corpo, ...(p.porChave ? { confirmar: [p.chave] } : {}) });
  };
  return (
    <div className="space-y-4">
      {p.todos && p.perguntas.length > 1 && Object.keys(p.todos.valores).length > 0 && (
        <button type="button" className={`${secundario} !py-1.5 !text-xs`} onClick={() => aoAjustar({ correcoes: { estudos: Object.fromEntries(Object.entries(p.todos.valores).map(([n, v]) => [n, { [p.todos.campo]: v }])) } })}>
          {p.todos.rotulo}
        </button>
      )}
      {p.perguntas.map((q, i) => (
        <Pergunta key={q.caminho.join('.')} id={`p-${p.codigo}-${i}`} q={q} escolhido={p.porChave && !p.confirmado && !p.resolvido ? '' : q.atual} aoResponder={(v, o) => responder(q, v, o)} />
      ))}
      {!p.porChave && !p.confirmavel && p.perguntas.length > 1 && falta > 0 && !p.confirmado && <p className="text-xs text-slate-500">Falta responder {falta} de {p.perguntas.length}.</p>}
    </div>
  );
}

function Insumos({ lista, aoSalvar }) {
  const vazio = { nome: '', fabricante: '', lote: '', validade: '' };
  const [linhas, setLinhas] = useState(lista?.length ? lista : [vazio]);
  const mudar = (i, k, v) => setLinhas(linhas.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const salvar = (l = linhas) => aoSalvar(l.filter((x) => Object.values(x).some((v) => String(v).trim())));
  return (
    <div>
      <div className="space-y-3">
        {linhas.map((l, i) => (
          <div key={i} className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3">
            {[['nome', 'Nome'], ['fabricante', 'Fabricante'], ['lote', 'Lote'], ['validade', 'Validade']].map(([k, r]) => (
              <label key={k} className="text-xs font-medium text-slate-600">
                {r}
                <input className={`${entrada} mt-1`} value={l[k] || ''} onChange={(e) => mudar(i, k, e.target.value)} onBlur={() => salvar()} />
              </label>
            ))}
            {(linhas.length > 1 || Object.values(l).some(Boolean)) && <button type="button" aria-label={`Remover insumo ${i + 1}`} className="col-span-2 inline-flex min-h-10 items-center gap-1.5 justify-self-end rounded-lg px-2.5 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => { const n = linhas.filter((_, j) => j !== i); setLinhas(n.length ? n : [vazio]); salvar(n); }}>
              <Trash2 size={16} /> Remover
            </button>}
          </div>
        ))}
        <button type="button" className={`${secundario} !py-2`} onClick={() => setLinhas([...linhas, vazio])}><Plus size={15} /> Adicionar insumo</button>
      </div>
    </div>
  );
}

function Testes({ lista, testes, aoAjustar }) {
  const caixa = 'flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 px-3.5 text-base text-slate-800';
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">Testes de limpeza feitos</legend>
      {lista.map(([k, n]) => (
        <label key={k} className={caixa}>
          <input type="checkbox" className="size-5 accent-marca-600" checked={!!testes?.[k]} onChange={(e) => aoAjustar({ manuais: { testes_limpeza: { ...semTeste(lista), ...testes, [k]: e.target.checked } } })} /> {n}
        </label>
      ))}
      <label className={caixa}>
        <input type="checkbox" className="size-5 accent-marca-600" checked={!!testes && !lista.some(([k]) => testes[k])} onChange={(e) => e.target.checked && aoAjustar({ manuais: { testes_limpeza: semTeste(lista) } })} /> Nenhum
      </label>
    </fieldset>
  );
}

const Escolha = ({ marcado, i, titulo, detalhe, aoClicar }) => (
  <button type="button" aria-pressed={marcado} onClick={aoClicar} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-3.5 py-2 text-left text-base hover:border-marca-400 hover:bg-marca-50 focus-visible:outline-2 focus-visible:outline-marca-600 ${marcado ? 'border-marca-600 bg-marca-50' : 'border-slate-200'}`}>
    <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${marcado ? 'bg-marca-600 text-white' : 'bg-marca-100 text-marca-700'}`}>{marcado ? <Check size={17} /> : letra(i)}</span>
    <span className="min-w-0"><span className="block break-words font-medium text-slate-800">{titulo}</span>{detalhe && <span className="block break-words text-sm text-slate-600">{detalhe}</span>}</span>
  </button>
);

export default function Resposta({ p, r, aoAjustar }) {
  const manuais = r.ajustes?.manuais;
  if (p.codigo === 'insumos') {
    return <Insumos key={r.id} lista={manuais?.insumos} aoSalvar={(l) => JSON.stringify(l) !== JSON.stringify(manuais?.insumos || []) && aoAjustar({ manuais: { insumos: l } })} />;
  }
  if (p.codigo === 'testes_limpeza') {
    return <Testes lista={r.equipamentoId === 'ultrassonica' ? TESTES_ULTRASSONICA : TESTES} testes={manuais?.testes_limpeza} aoAjustar={aoAjustar} />;
  }
  if (p.escolha === 'equipamentoId') {
    return <div className="space-y-2">{EQUIPAMENTOS.map((e, i) => <Escolha key={e.id} i={i} titulo={e.nome} detalhe={e.descricao} marcado={false} aoClicar={() => aoAjustar({ equipamentoId: e.id })} />)}</div>;
  }
  return (
    <div className="space-y-4 empty:hidden">
      {p.perguntas && <Perguntas p={p} aoAjustar={aoAjustar} />}
      {p.campo && (
        <Campo id={`p-${p.codigo}`} rotulo={p.campo.rotulo} longo={p.campo.longo} valor={p.campo.valor ?? ''} sugestao={p.campo.sugestao} aoSalvar={(v) => aoAjustar(montar(p.campo.caminho, v))} />
      )}
      {p.opcoes && (
        <div className="space-y-2">
          {p.opcoes.map((o, i) => <Escolha key={o.id} i={i} titulo={o.nome} detalhe={o.pasta} marcado={ler(r.escolhas, p.escolha) === o.id} aoClicar={() => aoAjustar({ escolhas: montar(p.escolha, o.id) })} />)}
        </div>
      )}
      {p.corrigirEstudos && (
        <div className="grid gap-3 sm:grid-cols-2">
          {p.corrigirEstudos.numeros.map((n) => (
            <label key={n} className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-700">
              Estudo {n}
              <select className={entrada} value={r.dados.estudos.find((e) => String(e.numero) === String(n))?.[p.corrigirEstudos.campo] || ''} onChange={(e) => aoAjustar({ correcoes: { estudos: { [n]: { [p.corrigirEstudos.campo]: e.target.value } } } })}>
                <option value="">Escolha</option>
                {(p.corrigirEstudos.campo === 'tipo' ? ['Vazio', 'Carga'] : ['Aprovado', 'Reprovado']).map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
