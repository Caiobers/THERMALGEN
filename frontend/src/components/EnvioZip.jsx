import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, ClipboardCopy, Download, Eye,
  FileArchive, Info, Loader2, Plus, RefreshCw, Trash2, UploadCloud, X, XCircle,
} from 'lucide-react';
import { ajustarPacote, buscarPacote, enviarPacote, gerarPacote, urlItemPacote } from '../api.js';
import { ROTULO_SITUACAO, getHistorico, setHistorico } from '../store.js';

const ABERTO_KEY = 'thermalgen_pacote_aberto';
const EQUIPAMENTOS = [
  ['termodesinfectora', 'Lavadora Termodesinfectora'],
  ['ultrassonica', 'Lavadora Ultrassônica'],
  ['autoclave', 'Autoclave a vapor'],
  ['peroxido', 'Autoclave de peróxido'],
  ['camara', 'Câmara Térmica / Estufa'],
];
const TESTES = [
  ['soil', 'Soil Test'],
  ['proteina', 'Residual de proteína'],
  ['sono', 'Sono Check'],
];
const TESTES_ULTRASSONICA = [...TESTES, ['gke', 'Gke Clean Record'], ['washcheck', 'Wash-Check']];
const semTeste = (lista) => Object.fromEntries(lista.map(([k]) => [k, false]));
const CAMPOS = [
  ['correcoes.campos', 'numero_relatorio', 'Número do relatório'],
  ['correcoes.campos', 'cliente_nome', 'Cliente'],
  ['manuais', 'cliente_endereco', 'Endereço do cliente'],
  ['correcoes.campos', 'equipamento_nome', 'Equipamento'],
  ['correcoes.campos', 'equipamento_fabricante', 'Fabricante'],
  ['correcoes.campos', 'equipamento_modelo', 'Modelo'],
  ['correcoes.campos', 'equipamento_serie', 'Número de série'],
  ['correcoes.campos', 'equipamento_tag', 'TAG'],
  ['correcoes.campos', 'equipamento_ano', 'Ano de fabricação'],
  ['correcoes.campos', 'equipamento_local', 'Local de instalação'],
  ['correcoes.campos', 'ambiente_temperatura', 'Temperatura ambiente'],
  ['correcoes.campos', 'ambiente_umidade', 'Umidade relativa'],
  ['manuais', 'sistema_validador', 'Sistema validador'],
  ['manuais', 'certificado_validador', 'Certificado do validador'],
  ['manuais', 'a0_temperatura_minima', 'A0 conta a partir de (°C)', ['termodesinfectora']],
  ['manuais', 'revisor_ltl_nome', 'Revisor (LTL)'],
];

const caixa = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const entrada = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100';
const botao = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const primario = `${botao} bg-indigo-600 text-white hover:bg-indigo-700`;
const secundario = `${botao} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

const partes = (c) => (Array.isArray(c) ? c : c.split('.'));
const montar = (caminho, valor) => partes(caminho).reduceRight((v, k) => ({ [k]: v }), valor);
const ler = (obj, caminho) => partes(caminho).reduce((o, k) => o?.[k], obj);

// Campo que só salva quando a pessoa sai dele ou aperta Enter.
function Campo({ id, rotulo, valor, sugestao, longo, aoSalvar }) {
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
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">{rotulo}</label>
      {longo ? <textarea rows={3} {...props} /> : <input {...props} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />}
      {sugestao && String(sugestao) !== texto && (
        <button type="button" onClick={() => { setTexto(String(sugestao)); aoSalvar(String(sugestao)); }} className="mt-1.5 text-left text-xs font-medium text-indigo-700 hover:underline">
          Usar: {sugestao}
        </button>
      )}
    </div>
  );
}

function Pendencia({ p, dados, aoAjustar }) {
  const cor = p.nivel === 'falta' ? 'border-l-rose-500' : p.confirmado ? 'border-l-emerald-500' : 'border-l-amber-500';
  const idCampo = `p-${p.chave}`;
  return (
    <li className={`border-l-4 ${cor} bg-white px-5 py-4`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{p.titulo}</p>
          <p className="mt-0.5 text-sm text-slate-600 break-words">{p.detalhe}</p>
          {p.comoResolver && <p className="mt-1 text-sm text-slate-600"><strong className="font-medium text-slate-800">Como resolver:</strong> {p.comoResolver}</p>}
        </div>
        {p.nivel === 'conferir' && (
          <button
            type="button"
            aria-pressed={p.confirmado}
            onClick={() => aoAjustar(p.confirmado ? { desconfirmar: [p.chave] } : { confirmar: [p.chave] })}
            className={`${botao} shrink-0 !px-3 !py-1.5 !text-xs ${p.confirmado ? 'bg-emerald-50 text-emerald-800' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
          >
            <Check size={14} /> {p.confirmado ? 'Conferido' : 'Conferi'}
          </button>
        )}
      </div>

      <div className="mt-3 max-w-xl space-y-3 empty:hidden">
        {p.campo && (
          <Campo
            id={idCampo}
            rotulo={p.campo.rotulo}
            longo={p.campo.longo}
            valor={p.campo.valor ?? ''}
            sugestao={p.campo.sugestao}
            aoSalvar={(v) => aoAjustar(montar(p.campo.caminho, v))}
          />
        )}
        {p.opcoes && (
          <div className="space-y-2">
            {p.opcoes.map((o) => (
              <button key={o.id} type="button" onClick={() => aoAjustar({ escolhas: montar(p.escolha, o.id) })} className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-left text-sm hover:border-indigo-400 hover:bg-indigo-50">
                <span className="font-medium text-slate-800">{o.nome}</span>
                <span className="block text-xs text-slate-500">{o.pasta}</span>
              </button>
            ))}
          </div>
        )}
        {p.corrigirEstudos && (
          <div className="grid gap-2 sm:grid-cols-2">
            {p.corrigirEstudos.numeros.map((n) => (
              <label key={n} className="flex items-center gap-2 text-sm text-slate-700">
                Estudo {n}
                <select
                  className={entrada}
                  value={dados.estudos.find((e) => String(e.numero) === String(n))?.[p.corrigirEstudos.campo] || ''}
                  onChange={(e) => aoAjustar({ correcoes: { estudos: { [n]: { [p.corrigirEstudos.campo]: e.target.value } } } })}
                >
                  <option value="">Escolha</option>
                  {(p.corrigirEstudos.campo === 'tipo' ? ['Vazio', 'Carga'] : ['Aprovado', 'Reprovado']).map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}
        {p.sugestaoEstudos && (
          <button
            type="button"
            className={`${secundario} !py-1.5 !text-xs`}
            onClick={() => aoAjustar({ correcoes: { estudos: Object.fromEntries(Object.entries(p.sugestaoEstudos.valores).map(([n, v]) => [n, { [p.sugestaoEstudos.campo]: v }])) } })}
          >
            {p.sugestaoEstudos.rotulo}
          </button>
        )}
      </div>
    </li>
  );
}

function Insumos({ lista, fotos, pacoteId, aoSalvar }) {
  const vazio = { nome: '', fabricante: '', lote: '', validade: '' };
  const [linhas, setLinhas] = useState(lista?.length ? lista : [vazio]);
  const [foto, setFoto] = useState(null);
  const mudar = (i, k, v) => setLinhas(linhas.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const salvar = (l = linhas) => aoSalvar(l.filter((x) => Object.values(x).some((v) => String(v).trim())));
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      <div className="space-y-3">
        {linhas.map((l, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[2fr_2fr_1.4fr_1.2fr_auto]">
            {[['nome', 'Nome'], ['fabricante', 'Fabricante'], ['lote', 'Lote'], ['validade', 'Validade']].map(([k, r]) => (
              <label key={k} className="text-xs font-medium text-slate-600">
                {r}
                <input className={`${entrada} mt-1`} value={l[k] || ''} onChange={(e) => mudar(i, k, e.target.value)} onBlur={() => salvar()} />
              </label>
            ))}
            <button type="button" aria-label={`Remover insumo ${i + 1}`} className="self-end rounded-lg p-2.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700" onClick={() => { const n = linhas.filter((_, j) => j !== i); setLinhas(n.length ? n : [vazio]); salvar(n); }}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <button type="button" className={`${secundario} !py-2`} onClick={() => setLinhas([...linhas, vazio])}><Plus size={15} /> Adicionar insumo</button>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-slate-600">{fotos.length ? `Fotos do zip (${fotos.length}). Clique para ampliar.` : 'Não há fotos no zip.'}</p>
        <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto pr-1">
          {fotos.map((f) => (
            <button key={f.id} type="button" title={`${f.pasta}/${f.nome}`} onClick={() => setFoto(f)} className="aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100 hover:border-indigo-500">
              <img loading="lazy" src={urlItemPacote(pacoteId, f.id)} alt={f.nome} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      {foto && <Foto foto={foto} pacoteId={pacoteId} aoFechar={() => setFoto(null)} />}
    </div>
  );
}

// Painel lateral, para dar para digitar o lote olhando a foto.
function Foto({ foto, pacoteId, aoFechar }) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [aoFechar]);
  return (
    <aside aria-label="Foto ampliada" className="fixed bottom-4 right-4 z-30 flex max-h-[80vh] w-[min(34rem,calc(100vw-2rem))] flex-col rounded-2xl border border-slate-300 bg-white shadow-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
        <p className="truncate text-xs text-slate-600">{foto.nome}</p>
        <div className="flex shrink-0 items-center gap-1">
          <a href={urlItemPacote(pacoteId, foto.id)} target="_blank" rel="noreferrer" className="rounded-lg px-2 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50">Abrir inteira</a>
          <button type="button" aria-label="Fechar foto" onClick={aoFechar} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X size={16} /></button>
        </div>
      </div>
      <img src={urlItemPacote(pacoteId, foto.id)} alt={foto.nome} className="min-h-0 flex-1 overflow-auto rounded-b-2xl object-contain" />
    </aside>
  );
}

function Secao({ titulo, resumo, aberta = false, children }) {
  return (
    <details open={aberta} className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
        <span className="text-sm font-semibold text-slate-900">{titulo}</span>
        <span className="flex items-center gap-2 text-xs text-slate-500">{resumo}<ChevronDown size={16} className="transition-transform group-open:rotate-180" /></span>
      </summary>
      <div className="border-t border-slate-100 p-5">{children}</div>
    </details>
  );
}

function Envio({ aoEnviar, erro }) {
  const ref = useRef(null);
  const [sobre, setSobre] = useState(false);
  return (
    <div className="space-y-4">
      {erro && <Erro texto={erro} />}
      <button
        type="button"
        onClick={() => ref.current.click()}
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); aoEnviar(e.dataTransfer.files[0]); }}
        className={`flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-20 text-center transition-colors ${sobre ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-white hover:border-indigo-400'}`}
      >
        <UploadCloud size={36} className="text-indigo-600" />
        <span className="text-base font-semibold text-slate-900">Arraste o .zip aqui ou clique para escolher</span>
        <span className="max-w-md text-sm text-slate-600">Um zip por equipamento, do jeito que o técnico mandou. Os arquivos ficam neste computador.</span>
      </button>
      <input ref={ref} type="file" accept=".zip" className="hidden" onChange={(e) => { aoEnviar(e.target.files[0]); e.target.value = ''; }} />
    </div>
  );
}

const Erro = ({ texto }) => (
  <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
    <AlertCircle size={18} className="mt-0.5 shrink-0" /> <span>{texto}</span>
  </div>
);

export default function EnvioZip() {
  const [id, setId] = useState(() => localStorage.getItem(ABERTO_KEY));
  const [r, setR] = useState(null);
  const [andamento, setAndamento] = useState(id ? { etapa: 'Reabrindo o último envio' } : null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [gerado, setGerado] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const fila = useRef(Promise.resolve());

  const recomecar = useCallback((msg = '') => {
    localStorage.removeItem(ABERTO_KEY);
    setId(null); setR(null); setGerado(null); setAndamento(null); setErro(msg);
  }, []);

  // Acompanha o processamento até a revisão ficar pronta.
  useEffect(() => {
    if (!id || r) return undefined;
    let vivo = true;
    let timer;
    const olhar = async () => {
      try {
        const x = await buscarPacote(id);
        if (!vivo) return;
        if (x.estado === 'pronto') { setR(x); setAndamento(null); }
        else if (x.estado === 'erro') recomecar(x.erro);
        else { setAndamento(x); timer = setTimeout(olhar, 700); }
      } catch (e) {
        if (vivo) recomecar(/não encontrado/i.test(e.message) ? '' : e.message);
      }
    };
    olhar();
    return () => { vivo = false; clearTimeout(timer); };
  }, [id, r, recomecar]);

  async function enviar(arquivo) {
    if (!arquivo) return;
    if (!/\.zip$/i.test(arquivo.name)) { setErro('Envie um arquivo .zip. Se for .rar ou .7z, compacte de novo como ZIP.'); return; }
    setErro('');
    setAndamento({ etapa: 'Enviando o zip', feito: 0, total: 1 });
    try {
      const { id: novo } = await enviarPacote(arquivo, (f) => setAndamento({ etapa: 'Enviando o zip', feito: f, total: 1 }));
      localStorage.setItem(ABERTO_KEY, novo);
      setR(null);
      setId(novo);
    } catch (e) {
      recomecar(e.message);
    }
  }

  // Um ajuste de cada vez, na ordem em que a pessoa fez.
  function ajustar(corpo) {
    setSalvando(true);
    setGerado(null);
    // Mostra a marcação na hora; a resposta do servidor confirma logo depois.
    setR((x) => ({
      ...x,
      ajustes: { ...x.ajustes, manuais: { ...x.ajustes?.manuais, ...corpo.manuais } },
      pendencias: x.pendencias.map((p) => ({
        ...p,
        confirmado: corpo.confirmar?.includes(p.chave) || (p.confirmado && !corpo.desconfirmar?.includes(p.chave)),
      })),
    }));
    fila.current = fila.current.then(async () => {
      try { setR(await ajustarPacote(id, corpo)); setErro(''); } catch (e) { setErro(e.message); }
    });
    const minha = fila.current;
    minha.then(() => { if (fila.current === minha) setSalvando(false); });
  }

  async function gerar(rascunho) {
    setErro('');
    setSalvando(true);
    try {
      await fila.current;
      const g = await gerarPacote(id, rascunho);
      setGerado(g);
      const item = {
        id, cliente: r.dados.cliente_nome || 'Cliente não informado',
        equipamento: r.dados.equipamento_nome || EQUIPAMENTOS.find(([e]) => e === r.equipamentoId)?.[1],
        data: new Date().toLocaleDateString('pt-BR'), usuario: 'Usuário',
        status: ROTULO_SITUACAO[g.situacao] || 'Rascunho', downloadUrl: g.download,
      };
      setHistorico([item, ...getHistorico().filter((h) => h.id !== id)]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  if (andamento) {
    const pct = andamento.total ? Math.round((andamento.feito / andamento.total) * 100) : null;
    return (
      <div className={`${caixa} mx-auto max-w-xl py-14 text-center`} role="status">
        <Loader2 size={28} className="mx-auto mb-4 animate-spin text-indigo-600" />
        <p className="font-semibold text-slate-900">{andamento.etapa}</p>
        {pct !== null && (
          <div className="mx-auto mt-4 h-2 max-w-xs overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    );
  }
  if (!r) return <Envio aoEnviar={enviar} erro={erro} />;

  const falta = r.pendencias.filter((p) => p.nivel === 'falta');
  const conferir = r.pendencias.filter((p) => p.nivel === 'conferir');
  const infos = r.pendencias.filter((p) => p.nivel === 'info');
  const doTecnico = falta.filter((p) => p.tecnico || /certificado_ausente/.test(p.codigo));
  const fotos = r.itens.filter((i) => i.tipo === 'foto' && !i.repetidoDe);
  const lavadora = r.equipamentoId === 'termodesinfectora';
  const limpeza = lavadora || r.equipamentoId === 'ultrassonica';
  const listaTestes = lavadora ? TESTES : TESTES_ULTRASSONICA;
  const testes = r.ajustes?.manuais?.testes_limpeza;
  const listar = (p) => p.codigo !== 'insumos' && p.codigo !== 'testes_limpeza' && p.escolha !== 'equipamentoId';

  async function copiarParaTecnico() {
    const texto = [`Olá! No zip "${r.zipNome}" faltou:`, '', ...doTecnico.map((p) => `- ${p.titulo}. ${p.detalhe}${p.comoResolver ? ` ${p.comoResolver}` : ''}`), '', 'Pode me mandar o zip completo de novo?'].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch { setErro('O navegador não deixou copiar.'); }
  }

  return (
    <div className="space-y-6 pb-24">
      {erro && <Erro texto={erro} />}

      {gerado && (
        <section className={`rounded-2xl border p-5 ${gerado.rascunho ? 'border-amber-300 bg-amber-50' : 'border-emerald-300 bg-emerald-50'}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold text-slate-900">{gerado.rascunho ? 'Rascunho pronto' : `Relatório pronto (${ROTULO_SITUACAO[gerado.situacao]?.toLowerCase() || 'confira'})`}</h2>
              <p className="mt-0.5 text-sm text-slate-700">{gerado.rascunho ? 'O que falta está marcado com [PENDENTE] no Word. Não envie ao cliente.' : 'Já está no Histórico. Confira o Word antes de assinar.'}</p>
            </div>
            <div className="flex gap-2">
              {gerado.previewPdf && <a href={gerado.previewPdf} target="_blank" rel="noreferrer" className={secundario}><Eye size={16} /> Ver em PDF</a>}
              <a href={gerado.download} className={primario}><Download size={16} /> Baixar Word</a>
            </div>
          </div>
          {!gerado.previewPdf && <p className="mt-3 text-sm text-slate-700">As páginas do índice não foram atualizadas. No Word, clique no índice, aperte F9 e escolha "Atualizar apenas os números de página".</p>}
          {gerado.avisos?.map((a) => <p key={a} className="mt-2 text-sm text-slate-700">{a}</p>)}
        </section>
      )}

      <section className={caixa}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <FileArchive size={22} className="mt-0.5 shrink-0 text-indigo-600" />
            <div className="min-w-0">
              <h2 className="font-semibold text-slate-900 break-words">{r.zipNome}</h2>
              <p className="mt-0.5 text-sm text-slate-600">{r.itens.length} arquivos, {r.dados.estudos.length} estudos</p>
            </div>
          </div>
          <button type="button" className={secundario} onClick={() => recomecar()}><RefreshCw size={15} /> Enviar outro zip</button>
        </div>
        <label className="mt-4 block max-w-sm text-xs font-medium text-slate-600">
          Tipo de equipamento
          <select className={`${entrada} mt-1`} value={r.equipamentoId || ''} onChange={(e) => ajustar({ equipamentoId: e.target.value })}>
            <option value="" disabled>Escolha</option>
            {EQUIPAMENTOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        {conferir.filter((p) => p.codigo === 'equipamento_divergente').map((p) => <p key={p.chave} className="mt-2 text-sm text-amber-800">{p.titulo}. {p.detalhe}</p>)}
      </section>

      {falta.length > 0 && (
        <section aria-labelledby="t-falta" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <h2 id="t-falta" className="flex items-center gap-2 font-semibold text-slate-900"><XCircle size={18} className="text-rose-600" /> Falta para gerar ({falta.length})</h2>
            {doTecnico.length > 0 && (
              <button type="button" className={`${secundario} !py-2`} onClick={copiarParaTecnico}><ClipboardCopy size={15} /> {copiado ? 'Copiado' : 'Copiar lista para o técnico'}</button>
            )}
          </div>
          <ul className="divide-y divide-slate-100">
            {falta.filter(listar).map((p) => <Pendencia key={p.codigo} p={p} dados={r.dados} aoAjustar={ajustar} />)}
            {falta.filter((p) => !listar(p)).map((p) => (
              <li key={p.codigo} className="border-l-4 border-l-rose-500 px-5 py-4 text-sm">
                <p className="font-semibold text-slate-900">{p.titulo}</p>
                <p className="mt-0.5 text-slate-600">{p.detalhe}</p>
                {p.escolha !== 'equipamentoId' && <a href="#limpeza" className="mt-1 inline-block font-medium text-indigo-700 hover:underline">Preencher abaixo</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {limpeza && (
        <section id="limpeza" className={`${caixa} scroll-mt-28 space-y-5`}>
          <fieldset>
            <legend className="mb-2 font-semibold text-slate-900">Testes de limpeza feitos</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {listaTestes.map(([k, n]) => (
                <label key={k} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox" className="size-4 accent-indigo-600" checked={!!testes?.[k]}
                    onChange={(e) => ajustar({ manuais: { testes_limpeza: { ...semTeste(listaTestes), ...testes, [k]: e.target.checked } } })}
                  /> {n}
                </label>
              ))}
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox" className="size-4 accent-indigo-600" checked={!!testes && !listaTestes.some(([k]) => testes[k])}
                  onChange={(e) => e.target.checked && ajustar({ manuais: { testes_limpeza: semTeste(listaTestes) } })}
                /> Nenhum
              </label>
            </div>
          </fieldset>
          {limpeza && (
            <div>
              <h2 className="mb-3 font-semibold text-slate-900">Insumos usados</h2>
              <Insumos key={r.id} pacoteId={r.id} fotos={fotos} lista={r.ajustes?.manuais?.insumos} aoSalvar={(l) => JSON.stringify(l) !== JSON.stringify(r.ajustes?.manuais?.insumos || []) && ajustar({ manuais: { insumos: l } })} />
            </div>
          )}
        </section>
      )}

      {conferir.length > 0 && (
        <section aria-labelledby="t-conferir" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 id="t-conferir" className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 font-semibold text-slate-900">
            <AlertCircle size={18} className="text-amber-600" /> Confira ({conferir.length - r.aConferir} de {conferir.length})
          </h2>
          <ul className="divide-y divide-slate-100">
            {conferir.map((p) => <Pendencia key={p.chave} p={p} dados={r.dados} aoAjustar={ajustar} />)}
          </ul>
        </section>
      )}

      <Secao titulo="Dados do relatório" resumo="Clique para ver e corrigir">
        <div className="grid gap-4 sm:grid-cols-2">
          {CAMPOS.filter(([, , , so]) => !so || so.includes(r.equipamentoId)).map(([base, tag, rot]) => (
            <Campo key={tag} id={`c-${tag}`} rotulo={rot} valor={r.dados[tag] === '-' ? '' : r.dados[tag]} aoSalvar={(v) => ajustar(montar(`${base}.${tag}`, v))} />
          ))}
        </div>
      </Secao>

      <Secao titulo="Estudos" resumo={`${r.dados.estudos.filter((e) => e.arquivo).length} de ${r.dados.estudos.length} com PDF`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-left text-sm tabular-nums">
            <thead className="text-xs text-slate-500">
              <tr>{['Nº', 'Programa', 'Tipo', 'Data', 'Mín.', 'Máx.', 'Média', r.equipamentoId === 'autoclave' ? 'F0' : 'A0 (min)', 'Resultado', 'PDF'].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {r.dados.estudos.map((e) => (
                <tr key={e.numero} className={e.arquivo ? '' : 'bg-rose-50'}>
                  <td className="px-2 py-2">{e.numero}</td><td className="px-2 py-2">{e.programa}</td><td className="px-2 py-2">{e.tipo}</td><td className="px-2 py-2 whitespace-nowrap">{e.data}</td>
                  <td className="px-2 py-2">{e.t_min}</td><td className="px-2 py-2">{e.t_max}</td><td className="px-2 py-2">{e.t_media}</td><td className="px-2 py-2">{String(e.f0 ?? '').replace(/ minutos$/, '')}</td>
                  <td className="px-2 py-2">{e.resultado || '-'}</td>
                  <td className="max-w-52 truncate px-2 py-2 text-xs text-slate-500" title={e.arquivo || ''}>{e.arquivo || 'não veio'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao titulo="Arquivos do zip" resumo={`${r.itens.length} arquivos`}>
        {infos.map((p) => <p key={p.chave} className="mb-3 flex items-start gap-2 text-sm text-slate-600"><Info size={16} className="mt-0.5 shrink-0" /> {p.titulo}: {p.detalhe}</p>)}
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto text-sm">
          {r.itens.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-4 py-2">
              <a href={urlItemPacote(r.id, i.id)} target="_blank" rel="noreferrer" className="min-w-0 truncate text-slate-800 hover:text-indigo-700 hover:underline" title={`${i.pasta}/${i.nome}`}>{i.nome}</a>
              <span className="shrink-0 text-xs text-slate-500">{i.rotulo}{i.numero ? ` ${i.numero}` : ''}{i.repetidoDe ? ', repetido' : ''}{i.reprovado ? ', reprovado' : ''}</span>
            </li>
          ))}
        </ul>
      </Secao>

      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-lg">
        <p className="flex items-center gap-2 text-sm text-slate-700" role="status">
          {salvando ? <Loader2 size={16} className="animate-spin text-indigo-600" /> : r.podeGerar ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertCircle size={16} className="text-amber-600" />}
          {salvando ? 'Salvando' : r.podeGerar ? 'Tudo conferido.' : [r.bloqueiam && `${r.bloqueiam} ${r.bloqueiam === 1 ? 'item faltando' : 'itens faltando'}`, r.aConferir && `${r.aConferir} para conferir`].filter(Boolean).join(', ')}
        </p>
        <div className="flex gap-2">
          {!r.podeGerar && <button type="button" className={secundario} disabled={salvando || !r.equipamentoId} onClick={() => gerar(true)}>Gerar rascunho</button>}
          <button type="button" className={primario} disabled={salvando || !r.podeGerar} onClick={() => gerar(false)}>Gerar relatório</button>
        </div>
      </div>
    </div>
  );
}
