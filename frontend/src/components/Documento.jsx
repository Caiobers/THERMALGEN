import { Fragment, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { textoDoItem, urlItemPacote } from '../api.js';
import { extensao } from '../revisao.js';
import { entrada } from '../ui.jsx';

const IMAGENS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
const simples = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Ficha (.xlsx) e Anexo A (.docx) como texto, com os valores em dúvida destacados.
function Texto({ pacoteId, doc }) {
  const [t, setT] = useState(null);
  useEffect(() => {
    let vivo = true;
    setT(null);
    textoDoItem(pacoteId, doc.id).then((x) => vivo && setT(x)).catch((e) => vivo && setT({ erro: e.message }));
    return () => { vivo = false; };
  }, [pacoteId, doc.id]);
  const valores = doc.valores.map(simples).filter(Boolean);
  const marcar = (c) => valores.some((v) => simples(c) === v || (v.length > 3 && simples(c).includes(v)));
  const pronto = !!t?.linhas;
  useEffect(() => {
    if (!pronto) return;
    const m = document.querySelector('[data-destaque]');
    const caixa = m?.closest('[data-rolagem]');
    if (caixa) caixa.scrollTop += m.getBoundingClientRect().top - caixa.getBoundingClientRect().top - 80;
  }, [pronto, doc.id, valores.join('|')]);
  if (!t) return <p className="p-5 text-sm text-slate-600">Abrindo o arquivo</p>;
  if (t.erro) return <p className="p-5 text-sm text-slate-700">Não consegui mostrar aqui: {t.erro}</p>;
  return (
    <div data-rolagem className="max-h-[65vh] overflow-auto">
      <table className="w-full text-left text-sm">
        <tbody className="divide-y divide-slate-100">
          {t.linhas.map((l, n) => (
            <Fragment key={n}>
            {l.aba && l.aba !== t.linhas[n - 1]?.aba && <tr><th scope="colgroup" colSpan={2} className="bg-marca-50 px-3 py-2 font-semibold text-slate-900">{l.aba}</th></tr>}
            <tr>
              <th scope="row" className="w-14 px-3 py-2 align-top text-xs font-normal text-slate-500">{l.onde}</th>
              <td className="px-3 py-2 text-slate-800">
                {l.celulas.map((c, i) => (marcar(c)
                  ? <mark key={i} data-destaque className="mr-4 inline-block rounded bg-amber-200 px-1.5 font-semibold text-slate-900">{c}</mark>
                  : <span key={i} className="mr-4 inline-block">{c}</span>))}
              </td>
            </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      {t.cortado && <p className="p-3 text-xs text-slate-600">Mostrando só o começo. Abra o arquivo para ver o resto.</p>}
    </div>
  );
}

export default function Documento({ docs, pacoteId }) {
  const [id, setId] = useState(null);
  const doc = docs.find((d) => d.id === id) || docs[0];
  if (!doc) return null;
  const ext = extensao(doc.nome);
  const url = urlItemPacote(pacoteId, doc.id);
  const imagens = docs.filter((d) => IMAGENS.includes(extensao(d.nome)));
  const nome = (d) => `${d.letras.length ? `${d.letras.join(', ')}: ` : ''}${d.nome}`;
  return (
    <section aria-label="Documento para consultar" className="lg:sticky lg:top-4">
      <div className="mb-3 flex items-end justify-between gap-3">
        <label className="min-w-0 flex-1 text-sm font-medium text-slate-700">
          {doc.letras.length ? 'Onde encontrei' : 'Para consultar'}
          {docs.length > 1 ? (
            <select className={`${entrada} mt-1`} value={doc.id} onChange={(e) => setId(e.target.value)}>
              {docs.map((d) => <option key={d.id} value={d.id}>{nome(d)}</option>)}
            </select>
          ) : <span className="mt-1 block truncate font-normal text-slate-600" title={doc.nome}>{nome(doc)}</span>}
        </label>
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 text-sm font-medium text-marca-700 hover:underline"><ExternalLink size={15} /> Abrir</a>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {ext === '.pdf' ? <iframe key={doc.id} title={doc.nome} src={`${url}#view=FitH`} className="h-[65vh] w-full" />
          : IMAGENS.includes(ext) ? <img src={url} alt={doc.nome} className="h-[52vh] w-full object-contain" />
          : ['.xlsx', '.docx'].includes(ext) ? <Texto pacoteId={pacoteId} doc={doc} />
          : <p className="p-5 text-sm text-slate-700">Este tipo de arquivo não abre aqui. Use o link Abrir.</p>}
      </div>
      {imagens.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-2">
          {imagens.map((d) => (
            <li key={d.id} className="shrink-0">
              <button type="button" aria-label={`Ver ${d.nome}`} aria-pressed={d.id === doc.id} title={d.nome} onClick={() => setId(d.id)} className={`size-16 overflow-hidden rounded-xl border-2 ${d.id === doc.id ? 'border-marca-600' : 'border-transparent hover:border-marca-300'}`}>
                <img loading="lazy" src={urlItemPacote(pacoteId, d.id)} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
