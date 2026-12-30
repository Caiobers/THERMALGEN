import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronDown, ClipboardCopy, Download, Eye,
  FileArchive, Info, Loader2, Plus, RefreshCw, Trash2, UserRound, X, XCircle,
} from 'lucide-react';
import { ajustarPacote, buscarPacote, gerarPacote, trocarPacote, urlItemPacote } from '../api.js';
import { EQUIPAMENTOS } from '../equipamentos.js';
import { Erro, botao, caixa, entrada, primario, secundario, zipValido } from '../ui.jsx';

const ROTULO_SITUACAO = { aprovado: 'aprovado', reprovado: 'reprovado', pendente: 'rascunho', rascunho: 'rascunho' };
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
  ['correcoes.campos', 'aprovador1_nome', 'Responsável no cliente'],
  ['manuais', 'material_lavado', 'Material lavado', ['ultrassonica']],
  ['manuais', 'f0_minimo_requerido', 'F0 mínimo requerido (minutos)', ['autoclave']],
  ['manuais', 'transdutor_pressao', 'Transdutor de pressão', ['autoclave']],
  ['manuais', 'calibracao_transdutor', 'Certificado do transdutor', ['autoclave']],
  ...[['indicador_micro', 'Indicador microbiológico'], ['integrador_quimico', 'Integrador químico']].flatMap(([pref, rot]) => (
    ['fabricante', 'modelo', 'lote', 'validade'].map((c) => ['manuais', `${pref}_${c}`, `${rot}: ${c}`, ['autoclave', 'peroxido']])
  )),
];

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

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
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
            <button key={o.valor} type="button" aria-pressed={marcado} onClick={() => aoResponder(o.valor, o)} className={`${curto ? '' : 'w-full'} flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-sm hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600 ${marcado ? 'border-emerald-500 bg-emerald-50' : 'border-slate-300'}`}>
              <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded text-xs font-semibold ${marcado ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{marcado ? <Check size={13} /> : LETRAS[i]}</span>
              <span className="min-w-0">
                <span className="break-words font-medium text-slate-800">{o.rotulo || o.valor}</span>
                {(o.detalhe || o.origem) && <span className="block break-words text-xs text-slate-500">{[o.detalhe, o.origem].filter(Boolean).join(' · ')}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {q.digitar && (
        <div className="mt-2 flex items-center gap-2">
          <input
            id={id} aria-label={`${q.rotulo ? `${q.rotulo}: ` : ''}digitar outro valor`} placeholder={`${q.opcoes.length ? 'Ou digite outro' : 'Digite'}${regra ? ` (${regra.dica})` : ''}`}
            className={`${entrada} ${digitado ? '!border-emerald-500 !bg-emerald-50' : ''}`} value={texto}
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && usar()}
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

function Pendencia({ p, dados, escolhas, aoAjustar }) {
  const cor = p.resolvido ? 'border-l-emerald-500' : p.nivel === 'falta' ? 'border-l-rose-500' : p.confirmado ? 'border-l-emerald-500' : 'border-l-amber-500';
  const idCampo = `p-${p.chave}`;
  return (
    <li className={`border-l-4 ${cor} bg-white px-5 py-4`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{p.resolvido ? p.titulo.replace(/^Falta: /, '') : p.titulo}</p>
          {!p.resolvido && <p className="mt-0.5 text-sm text-slate-600 break-words">{p.detalhe}</p>}
          {!p.resolvido && p.comoResolver && <p className="mt-1 text-sm text-slate-600"><strong className="font-medium text-slate-800">Como resolver:</strong> {p.comoResolver}</p>}
          {!p.resolvido && !p.confirmado && p.validarCom && <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600"><UserRound size={15} className="mt-0.5 shrink-0 text-slate-500" /> {p.validarCom}</p>}
        </div>
        {p.resolvido && <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-800"><Check size={14} /> Preenchido</span>}
        {!p.resolvido && p.nivel === 'conferir' && p.perguntas && !p.confirmavel && (
          <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${p.confirmado ? 'text-emerald-800' : 'text-amber-800'}`}>{p.confirmado ? <><Check size={14} /> Respondido</> : 'Escolha uma opção'}</span>
        )}
        {!p.resolvido && p.nivel === 'conferir' && (!p.perguntas || p.confirmavel) && (
          <button
            type="button"
            aria-pressed={p.confirmado}
            onClick={() => aoAjustar(p.confirmado ? { desconfirmar: [p.chave] } : { confirmar: [p.chave] })}
            className={`${botao} shrink-0 !px-3 !py-1.5 !text-xs ${p.confirmado ? 'bg-emerald-50 text-emerald-800' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
          >
            <Check size={14} /> {p.confirmado ? 'Conferido' : p.confirmavel || 'Conferi'}
          </button>
        )}
      </div>

      <div className="mt-3 max-w-xl space-y-3 empty:hidden">
        {p.perguntas && <Perguntas p={p} aoAjustar={aoAjustar} />}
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
              <button key={o.id} type="button" onClick={() => aoAjustar({ escolhas: montar(p.escolha, o.id) })} aria-pressed={ler(escolhas, p.escolha) === o.id} className={`block w-full rounded-lg border px-3 py-2 text-left text-sm hover:border-indigo-400 hover:bg-indigo-50 ${ler(escolhas, p.escolha) === o.id ? 'border-emerald-500 bg-emerald-50' : 'border-slate-300'}`}>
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

function Secao({ id, titulo, resumo, aberta = false, children }) {
  return (
    <details id={id} open={aberta} className="group scroll-mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
        <span className="text-sm font-semibold text-slate-900">{titulo}</span>
        <span className="flex items-center gap-2 text-xs text-slate-500">{resumo}<ChevronDown size={16} className="transition-transform group-open:rotate-180" /></span>
      </summary>
      <div className="border-t border-slate-100 p-5">{children}</div>
    </details>
  );
}

export default function EnvioZip({ id }) {
  const [r, setR] = useState(null);
  const [andamento, setAndamento] = useState({ etapa: 'Abrindo o relatório' });
  const [erro, setErro] = useState('');
  const [fatal, setFatal] = useState(null); // não abriu: { texto, tentar }
  const [salvando, setSalvando] = useState(false);
  const [semSalvar, setSemSalvar] = useState('');
  const [gerando, setGerando] = useState(false);
  const [avisosGeracao, setAvisosGeracao] = useState([]);
  const [trocado, setTrocado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const fila = useRef([]);
  const enviando = useRef(null);
  const posicao = useRef(new Map());
  const escolherZip = useRef(null);
  const topo = useRef(null);

  // Acompanha a leitura do zip até a revisão ficar pronta.
  useEffect(() => {
    if (r || fatal || andamento?.enviando) return undefined;
    let vivo = true;
    let timer;
    const olhar = async () => {
      try {
        const x = await buscarPacote(id);
        if (!vivo) return;
        if (x.estado === 'pronto') { setR(x); setAndamento(null); return; }
        if (x.estado === 'erro' && !x.troca) { setFatal({ texto: x.erro }); return; }
        if (x.estado === 'erro') { setErro(x.erro); setTrocado(false); } else setAndamento(x);
        timer = setTimeout(olhar, 700);
      } catch (e) {
        if (vivo) setFatal(e.status === 404 || e.status === 400 ? { texto: 'Este relatório não está mais neste computador.' } : { texto: e.message, tentar: true });
      }
    };
    olhar();
    return () => { vivo = false; clearTimeout(timer); };
  }, [id, r, fatal, andamento?.enviando]);

  // Fechar a aba com algo por salvar pede confirmação do navegador.
  useEffect(() => {
    const f = (e) => { if (fila.current.length) e.preventDefault(); };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, []);

  // Um ajuste de cada vez, na ordem em que a pessoa fez. Sem conexão, a fila
  // para e guarda o que falta salvar.
  function esvaziarFila() {
    enviando.current ||= (async () => {
      setSalvando(true);
      setSemSalvar('');
      while (fila.current.length) {
        try {
          const x = await ajustarPacote(id, fila.current[0]);
          fila.current.shift();
          if (!fila.current.length) setR(x);
        } catch (e) {
          if (e.semConexao) { setSemSalvar(e.message); break; }
          fila.current.shift();
          setErro(e.message);
        }
      }
      setSalvando(false);
      enviando.current = null;
      return !fila.current.length;
    })();
    return enviando.current;
  }

  function ajustar(corpo) {
    setErro('');
    // Mostra a marcação na hora; a resposta do servidor confirma logo depois.
    setR((x) => ({
      ...x,
      ajustes: { ...x.ajustes, manuais: { ...x.ajustes?.manuais, ...corpo.manuais } },
      pendencias: x.pendencias.map((p) => ({
        ...p,
        confirmado: corpo.confirmar?.includes(p.chave) || (p.confirmado && !corpo.desconfirmar?.includes(p.chave)),
      })),
    }));
    fila.current.push(corpo);
    esvaziarFila();
  }

  const mostrarErro = (msg) => { setErro(msg); topo.current?.scrollIntoView({ behavior: 'smooth' }); };

  async function gerar(rascunho) {
    setErro('');
    if (!(await esvaziarFila())) return;
    setGerando(true);
    try {
      const g = await gerarPacote(id, rascunho);
      setAvisosGeracao(g.avisos || []);
      setR(await buscarPacote(id));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      mostrarErro(e.message);
    } finally {
      setGerando(false);
    }
  }

  async function trocar(arquivo) {
    const motivo = zipValido(arquivo);
    if (motivo) { mostrarErro(motivo); return; }
    if (!(await esvaziarFila())) return;
    setErro('');
    setAndamento({ etapa: 'Enviando o zip novo', enviando: true, feito: 0, total: 1 });
    try {
      await trocarPacote(id, arquivo, (f) => setAndamento({ etapa: 'Enviando o zip novo', enviando: true, feito: f, total: 1 }));
      setTrocado(true);
      setR(null);
      setAndamento({ etapa: 'Abrindo o zip novo' });
    } catch (e) {
      setAndamento(null);
      setErro(e.message);
    }
  }

  const voltar = <a href="#/inicio" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Todos os relatórios</a>;
  if (fatal) {
    return (
      <div className="space-y-4">
        {voltar}
        <Erro texto={fatal.texto} acao={fatal.tentar ? () => { setFatal(null); setAndamento({ etapa: 'Abrindo o relatório' }); } : null} />
        {fatal.tentar && <p className="text-sm text-slate-600">Nada foi perdido. O que você já salvou continua neste computador.</p>}
      </div>
    );
  }
  if (andamento || !r) {
    const pct = andamento?.total ? Math.round((andamento.feito / andamento.total) * 100) : null;
    return (
      <div className="space-y-4">
        {voltar}
        <div className={`${caixa} mx-auto max-w-xl py-14 text-center`} role="status">
          <Loader2 size={28} className="mx-auto mb-4 animate-spin text-indigo-600" />
          <p className="font-semibold text-slate-900">{andamento?.etapa}</p>
          {pct !== null && (
            <div className="mx-auto mt-4 h-2 max-w-xs overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // Item resolvido fica no mesmo lugar da lista, para a tela não pular.
  const todos = [...r.pendencias, ...(r.resolvidos || []).map((p) => ({ ...p, resolvido: true }))];
  todos.forEach((p) => { if (!posicao.current.has(p.codigo)) posicao.current.set(p.codigo, posicao.current.size); });
  const naOrdem = (nivel) => todos.filter((p) => p.nivel === nivel).sort((a, b) => posicao.current.get(a.codigo) - posicao.current.get(b.codigo));
  const listaFalta = naOrdem('falta');
  const listaConferir = naOrdem('conferir');
  const falta = listaFalta.filter((p) => !p.resolvido);
  const conferir = listaConferir.filter((p) => !p.resolvido);
  const gerado = r.gerado;
  const velho = gerado?.desatualizado;
  const infos = r.pendencias.filter((p) => p.nivel === 'info');
  const doTecnico = falta.filter((p) => p.tecnico || /certificado_ausente/.test(p.codigo));
  const fotos = r.itens.filter((i) => i.tipo === 'foto' && !i.repetidoDe);
  const lavadora = r.equipamentoId === 'termodesinfectora';
  const limpeza = lavadora || r.equipamentoId === 'ultrassonica';
  const listaTestes = lavadora ? TESTES : TESTES_ULTRASSONICA;
  const testes = r.ajustes?.manuais?.testes_limpeza;
  const listar = (p) => p.codigo !== 'insumos' && p.codigo !== 'testes_limpeza' && p.escolha !== 'equipamentoId';

  const autoclave = r.equipamentoId === 'autoclave';
  const comPdf = r.dados.estudos.filter((e) => e.arquivo);
  const comPressao = comPdf.filter((e) => ['p_min', 'p_max', 'p_media'].every((c) => e[c] && e[c] !== '-')).length;
  const verEstudos = () => {
    const el = document.getElementById('estudos');
    el.open = true;
    el.scrollIntoView({ behavior: 'smooth' });
  };
  const tecnico = r.tecnico?.digitado || (r.tecnico?.lidos.length === 1 ? r.tecnico.lidos[0] : '');

  async function copiarParaTecnico() {
    const texto = [`Olá${tecnico ? `, ${tecnico.split(' ')[0]}` : ''}! No zip "${r.zipNome}" faltou:`, '', ...doTecnico.map((p) => `- ${p.titulo}. ${p.detalhe}${p.comoResolver ? ` ${p.comoResolver}` : ''}`), '', 'Pode me mandar o zip completo de novo?'].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch { setErro('O navegador não deixou copiar.'); }
  }

  return (
    <div ref={topo} className="space-y-6 pb-24">
      {voltar}
      {erro && <Erro texto={erro} />}
      {semSalvar && <Erro texto={`A última alteração ainda não foi salva. ${semSalvar}`} acao={esvaziarFila} rotulo="Salvar agora" />}
      {trocado && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> Zip trocado. O que você preencheu continua aqui, e o que mudou nos arquivos voltou para a lista "Confira".
        </p>
      )}

      {gerado && (
        <section className={`rounded-2xl border p-5 ${gerado.rascunho || velho ? 'border-amber-300 bg-amber-50' : 'border-emerald-300 bg-emerald-50'}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                {velho && <AlertTriangle size={18} className="text-amber-700" />}
                {velho ? (gerado.rascunho ? 'O rascunho está desatualizado' : 'O Word gerado está desatualizado') : gerado.rascunho ? 'Rascunho pronto' : `Relatório pronto (${ROTULO_SITUACAO[gerado.situacao] || 'confira'})`}
              </h2>
              <p className="mt-0.5 text-sm text-slate-700">
                {velho && gerado.rascunho ? 'Você mudou dados depois de gerar. Se precisar dele, gere outro.'
                  : velho ? 'Algum dado mudou depois que ele foi gerado. Gere de novo antes de enviar ao cliente.'
                  : gerado.rascunho ? 'O que falta está marcado com [PENDENTE] no Word. Não envie ao cliente.' : 'Já está no Histórico. Confira o Word antes de assinar.'}
              </p>
            </div>
            <div className="flex gap-2">
              {gerado.previewPdf && !velho && <a href={gerado.previewPdf} target="_blank" rel="noreferrer" className={secundario}><Eye size={16} /> Ver em PDF</a>}
              <a href={gerado.download} className={velho ? secundario : primario}><Download size={16} /> {velho ? 'Baixar versão anterior' : 'Baixar Word'}</a>
            </div>
          </div>
          {!gerado.previewPdf && !velho && <p className="mt-3 text-sm text-slate-700">As páginas do índice não foram atualizadas. No Word, clique no índice, aperte F9 e escolha "Atualizar apenas os números de página".</p>}
          {!velho && avisosGeracao.map((a) => <p key={a} className="mt-2 text-sm text-slate-700">{a}</p>)}
        </section>
      )}

      <section className={caixa}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <FileArchive size={22} className="mt-0.5 shrink-0 text-indigo-600" />
            <div className="min-w-0">
              <h2 className="font-semibold text-slate-900 break-words">{[r.dados.equipamento_nome, r.dados.cliente_nome].filter((x) => x && x !== '-').join(' · ') || r.zipNome}</h2>
              <p className="mt-0.5 text-sm text-slate-600 break-words">{r.zipNome}</p>
              <p className="text-sm text-slate-600">{r.itens.length} arquivos, {r.dados.estudos.length} estudos</p>
            </div>
          </div>
          <button type="button" className={secundario} onClick={() => escolherZip.current.click()}><RefreshCw size={15} /> Trocar o zip e manter o que preenchi</button>
          <input ref={escolherZip} type="file" accept=".zip" aria-label="Zip novo" className="hidden" onChange={(e) => { if (e.target.files[0]) trocar(e.target.files[0]); e.target.value = ''; }} />
        </div>
        <label className="mt-4 block max-w-sm text-xs font-medium text-slate-600">
          Tipo de equipamento
          <select className={`${entrada} mt-1`} value={r.equipamentoId || ''} onChange={(e) => ajustar({ equipamentoId: e.target.value })}>
            <option value="" disabled>Escolha</option>
            {EQUIPAMENTOS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
        <div className="mt-4 max-w-sm">
          <Campo id="tecnico" rotulo="Técnico do ensaio" valor={r.tecnico?.digitado || r.tecnico?.lidos.join(' ou ') || ''} aoSalvar={(v) => ajustar({ escolhas: { tecnico: v } })} />
          <p className="mt-1 text-xs text-slate-500">{r.tecnico?.digitado ? 'Você digitou este nome.' : r.tecnico?.lidos.length ? 'Lido no campo Operador dos PDFs.' : 'Os PDFs não trazem o nome.'} Só aparece aqui na revisão, não vai para o relatório.</p>
        </div>
        {autoclave && comPdf.length > 0 && (
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-700">
            {comPressao === comPdf.length ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertCircle size={16} className="text-amber-600" />}
            Pressão lida em {comPressao} de {comPdf.length} estudos.
            <button type="button" className="font-medium text-indigo-700 hover:underline" onClick={verEstudos}>Ver pressão e temperatura</button>
          </p>
        )}
      </section>

      {listaFalta.length > 0 && (
        <section aria-labelledby="t-falta" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <h2 id="t-falta" className="flex items-center gap-2 font-semibold text-slate-900">{falta.length ? <><XCircle size={18} className="text-rose-600" /> Falta para gerar ({falta.length})</> : <><CheckCircle2 size={18} className="text-emerald-600" /> Nada faltando</>}</h2>
            {doTecnico.length > 0 && (
              <button type="button" className={`${secundario} !py-2`} onClick={copiarParaTecnico}><ClipboardCopy size={15} /> {copiado ? 'Copiado' : 'Copiar lista para o técnico'}</button>
            )}
          </div>
          <ul className="divide-y divide-slate-100">
            {listaFalta.filter(listar).map((p) => <Pendencia key={p.codigo} p={p} dados={r.dados} escolhas={r.escolhas} aoAjustar={ajustar} />)}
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

      {listaConferir.length > 0 && (
        <section aria-labelledby="t-conferir" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 id="t-conferir" className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 font-semibold text-slate-900">
            {conferir.some((p) => !p.confirmado) ? <AlertCircle size={18} className="text-amber-600" /> : <CheckCircle2 size={18} className="text-emerald-600" />} {conferir.length ? `Confira (${conferir.filter((p) => p.confirmado).length} de ${conferir.length})` : 'Nada para conferir'}
          </h2>
          <ul className="divide-y divide-slate-100">
            {listaConferir.map((p) => <Pendencia key={p.resolvido || p.campo || p.perguntas ? p.codigo : p.chave} p={p} dados={r.dados} escolhas={r.escolhas} aoAjustar={ajustar} />)}
          </ul>
        </section>
      )}

      <Secao titulo="Dados do relatório" resumo="Clique para ver e corrigir">
        {r.dados.elaborador_nome && <p className="mb-4 text-sm text-slate-700"><span className="font-medium">Elaboração:</span> {r.dados.elaborador_nome}, {r.dados.elaborador_departamento}. Sai assim em todos os relatórios.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {CAMPOS.filter(([, , , so]) => !so || so.includes(r.equipamentoId)).map(([base, tag, rot]) => (
            <Campo key={tag} id={`c-${tag}`} rotulo={rot} valor={r.dados[tag] === '-' ? '' : r.dados[tag]} aoSalvar={(v) => ajustar(montar(`${base}.${tag}`, v))} />
          ))}
        </div>
      </Secao>

      <Secao id="estudos" titulo={autoclave ? 'Estudos: temperatura, pressão e F0' : 'Estudos'} aberta={autoclave} resumo={`${r.dados.estudos.filter((e) => e.arquivo).length} de ${r.dados.estudos.length} com PDF`}>
        <div className="max-h-[32rem] overflow-auto">
          <table className={`w-full ${r.equipamentoId === 'autoclave' ? 'min-w-[64rem]' : 'min-w-[46rem]'} text-left text-sm tabular-nums`}>
            <thead className="sticky top-0 bg-white text-xs text-slate-500">
              <tr>{['Nº', 'Programa', 'Tipo', 'Data', ...(r.equipamentoId === 'autoclave' ? ['Temp. mín.', 'Temp. máx.', 'Temp. média', 'Pressão mín. (Bar)', 'Pressão máx. (Bar)', 'Pressão média (Bar)'] : ['Mín.', 'Máx.', 'Média']), r.equipamentoId === 'autoclave' ? 'F0' : 'A0 (min)', 'Resultado', 'PDF'].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {r.dados.estudos.map((e) => (
                <tr key={e.numero} className={e.arquivo ? '' : 'bg-rose-50'}>
                  <td className="px-2 py-2">{e.numero}{e.ficha && <span className="block whitespace-nowrap text-xs text-slate-500">ficha {e.ficha}, nº {e.numero_ficha}</span>}</td><td className="px-2 py-2">{e.programa}</td><td className="px-2 py-2">{e.tipo}</td><td className="px-2 py-2 whitespace-nowrap">{e.data}</td>
                  <td className="px-2 py-2">{e.t_min}</td><td className="px-2 py-2">{e.t_max}</td><td className="px-2 py-2">{e.t_media}</td>
                  {r.equipamentoId === 'autoclave' && ['p_min', 'p_max', 'p_media'].map((c) => <td key={c} className="px-2 py-2">{e[c] || '-'}</td>)}
                  <td className="px-2 py-2">{String(e.f0 ?? '').replace(/ minutos$/, '')}</td>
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
          {gerando || salvando ? <Loader2 size={16} className="animate-spin text-indigo-600" /> : r.podeGerar && !semSalvar ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertCircle size={16} className="text-amber-600" />}
          {gerando ? 'Montando o Word. Pode levar alguns segundos.' : salvando ? 'Salvando' : semSalvar ? 'Há alteração sem salvar'
            : r.podeGerar ? 'Nada pendente. Tudo salvo.' : `${[r.bloqueiam && `${r.bloqueiam} ${r.bloqueiam === 1 ? 'item faltando' : 'itens faltando'}`, r.aConferir && `${r.aConferir} para conferir`].filter(Boolean).join(', ')}. Tudo salvo.`}
        </p>
        <div className="flex gap-2">
          {!r.podeGerar && <button type="button" className={secundario} disabled={salvando || gerando || !r.equipamentoId} onClick={() => gerar(true)}>Gerar rascunho</button>}
          <button type="button" className={primario} disabled={salvando || gerando || !r.podeGerar} onClick={() => gerar(false)}>{velho && !gerado.rascunho ? 'Gerar de novo' : 'Gerar relatório'}</button>
        </div>
      </div>
    </div>
  );
}
