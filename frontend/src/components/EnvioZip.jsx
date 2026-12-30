import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronDown, Circle, ClipboardCopy, Download, Eye,
  Info, ListChecks, Loader2, RefreshCw, UserRound,
} from 'lucide-react';
import { ajustarPacote, buscarPacote, gerarPacote, trocarPacote, urlItemPacote } from '../api.js';
import { EQUIPAMENTOS } from '../equipamentos.js';
import { documentosDoPasso, emDuvida, faixa, idDoPasso, proximoPasso, resolvido, soDoTecnico } from '../revisao.js';
import { Erro, caixa, entrada, primario, secundario, zipValido } from '../ui.jsx';
import Documento from './Documento.jsx';
import Resposta, { Campo, montar } from './Resposta.jsx';

const ROTULO_SITUACAO = { aprovado: 'aprovado', reprovado: 'reprovado', pendente: 'rascunho', rascunho: 'rascunho' };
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

const resumoDosEstudos = (es) => {
  const n = (t) => es.filter((e) => String(e.resultado || '').toLowerCase().startsWith(t)).length;
  const [a, x] = [n('aprov'), n('reprov')];
  return [a && `${a} aprovado${a > 1 ? 's' : ''}`, x && `${x} reprovado${x > 1 ? 's' : ''}`, es.length - a - x && `${es.length - a - x} sem resultado`].filter(Boolean).join(', ');
};

function Secao({ id, titulo, resumo, aberta = false, children }) {
  return (
    <details id={id} open={aberta} className="group scroll-mt-4 rounded-3xl bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5">
        <span className="text-lg font-semibold text-slate-900">{titulo}</span>
        <span className="flex items-center gap-2 text-sm text-slate-600">{resumo}<ChevronDown size={16} className="transition-transform group-open:rotate-180" /></span>
      </summary>
      <div className="border-t border-marca-100 p-6">{children}</div>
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
  const ultimo = useRef(null); // revisão mais recente, para ler logo depois de salvar
  const [aba, setAba] = useState('dados');
  const [atual, setAtual] = useState(null); // passo aberto; vazio = o primeiro sem resposta
  const [lista, setLista] = useState(() => !!localStorage.getItem('thermalgen_lista'));
  const [adiados, setAdiados] = useState(() => new Set());
  const [aviso, setAviso] = useState('');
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
        if (x.estado === 'pronto') { ultimo.current = x; setR(x); setAndamento(null); return; }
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

  // Item resolvido fica no mesmo lugar da lista, para a tela não pular. O que só o
  // técnico resolve vira um passo só, no começo.
  function montarPassos(x) {
    const limpeza = ['termodesinfectora', 'ultrassonica'].includes(x.equipamentoId);
    const todos = [...x.pendencias, ...(x.resolvidos || []).map((p) => ({ ...p, resolvido: true }))];
    // Insumos e testes não voltam do servidor depois de preenchidos: ficam aqui para corrigir.
    if (limpeza) [['insumos', 'Insumos usados'], ['testes_limpeza', 'Testes de limpeza feitos']].forEach(([codigo, titulo]) => { if (!todos.some((p) => p.codigo === codigo)) todos.push({ codigo, titulo, nivel: 'falta', resolvido: true }); });
    todos.forEach((p) => { if (!posicao.current.has(p.codigo)) posicao.current.set(p.codigo, posicao.current.size); });
    const naOrdem = (nivel) => todos.filter((p) => p.nivel === nivel && !soDoTecnico(p)).sort((a, b) => posicao.current.get(a.codigo) - posicao.current.get(b.codigo));
    const pedir = todos.filter(soDoTecnico);
    return [
      ...(pedir.length ? [{ id: 'tecnico', nivel: 'falta', titulo: 'Peça estes arquivos ao técnico', detalhe: 'Eles não vieram no zip ou vieram com defeito. O resto você já pode responder.', itens: pedir, pronto: false }] : []),
      ...[...naOrdem('falta'), ...naOrdem('conferir')].map((p) => ({ ...p, id: idDoPasso(p), pronto: resolvido(p) || !!p.emBranco })),
    ];
  }

  // Um ajuste de cada vez, na ordem em que a pessoa fez. Sem conexão, a fila
  // para e guarda o que falta salvar.
  function esvaziarFila() {
    // Sem isto, a promessa de uma fila vazia ficaria guardada e nada mais seria salvo.
    if (!fila.current.length && !enviando.current) return Promise.resolve(true);
    enviando.current ||= (async () => {
      setSalvando(true);
      setSemSalvar('');
      while (fila.current.length) {
        try {
          const x = await ajustarPacote(id, fila.current[0]);
          fila.current.shift();
          if (!fila.current.length) { ultimo.current = x; setR(x); }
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
        emBranco: !!p.branco && (corpo.deixarEmBranco?.includes(p.branco) || (p.emBranco && !corpo.tirarDoBranco?.includes(p.branco))),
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
      setAba('dados');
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
          <Loader2 size={28} className="mx-auto mb-4 animate-spin text-marca-600" />
          <p className="font-semibold text-slate-900">{andamento?.etapa}</p>
          {pct !== null && (
            <div className="mx-auto mt-4 h-2 max-w-xs overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-marca-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  const passos = montarPassos(r);
  const gerado = r.gerado;
  const velho = gerado?.desatualizado;
  const infos = r.pendencias.filter((p) => p.nivel === 'info');
  const doTecnico = r.pendencias.filter((p) => p.nivel === 'falta' && (p.tecnico || /certificado_ausente/.test(p.codigo)));
  const passo = passos.find((p) => p.id === atual) || passos.find((p) => !p.pronto) || passos[0];
  const abertos = passos.filter((p) => !p.pronto).length;
  const naConferencia = aba === 'dados' || !passos.length;

  const autoclave = r.equipamentoId === 'autoclave';
  const comPdf = r.dados.estudos.filter((e) => e.arquivo);
  const tecnico = r.tecnico?.digitado || (r.tecnico?.lidos.length === 1 ? r.tecnico.lidos[0] : '');
  const tem = (v) => v && v !== '-' && v !== 'LXXTXXL2026-XXX';

  // Só entra aqui o que tem valor e não está em dúvida.
  const duvidosos = emDuvida(passos);
  const dado = (tag, rotulo, extra) => !duvidosos.has(tag) && tem(r.dados[tag]) && [rotulo, extra ? extra(r.dados[tag]) : r.dados[tag], r.origens?.[tag]];
  const comUnidade = (texto, unidade) => texto && `${texto} ${unidade}`;
  const pessoa = (...tags) => tags.map((t) => r.dados[t]).filter(tem).join(', ');
  const camposDe = (...tags) => CAMPOS.filter(([, t, , so]) => tags.includes(t) && (!so || so.includes(r.equipamentoId))).map(([, t, rot]) => dado(t, rot));
  const blocos = [
    ['Relatório e cliente', [...camposDe('numero_relatorio', 'cliente_nome', 'cliente_endereco'),
      dado('aprovador1_nome', 'Responsável no cliente', () => pessoa('aprovador1_nome', 'aprovador1_resp', 'aprovador1_depto')),
      dado('elaborador_nome', 'Elaboração', () => pessoa('elaborador_nome', 'elaborador_departamento')),
      dado('revisor_ltl_nome', 'Revisão', () => pessoa('revisor_ltl_nome', 'revisor_ltl_depto'))]],
    ['Equipamento', camposDe('equipamento_nome', 'equipamento_fabricante', 'equipamento_modelo', 'equipamento_serie', 'equipamento_tag', 'equipamento_ano', 'equipamento_local')],
    ['Estudos', [['Quantidade', r.dados.estudos.length > 0 && `${r.dados.estudos.length} (${resumoDosEstudos(r.dados.estudos)})`], dado('data_ensaio', 'Data do ensaio'),
      ['Temperatura', comUnidade(faixa(comPdf, 't_min', 't_max'), '°C')],
      ...(autoclave ? [['Pressão', comUnidade(faixa(comPdf, 'p_min', 'p_max'), 'Bar')]] : []),
      ...camposDe('f0_minimo_requerido', 'a0_temperatura_minima', 'material_lavado')]],
    ['Condições e instrumentos', camposDe('ambiente_temperatura', 'ambiente_umidade', 'sistema_validador', 'certificado_validador', 'transdutor_pressao', 'calibracao_transdutor', ...CAMPOS.map(([, t]) => t).filter((t) => /^(indicador|integrador)_/.test(t)))],
  ].map(([t, l]) => [t, l.filter((x) => x && x[1])]).filter(([, l]) => l.length);

  const irAba = (a) => { setAba(a); setAviso(''); window.scrollTo({ top: 0 }); };
  const irPasso = (id) => { setAtual(id); setAviso(''); setAba('duvidas'); window.scrollTo({ top: 0 }); };
  const verLista = () => { setLista(!lista); localStorage.setItem('thermalgen_lista', lista ? '' : '1'); };
  const seguir = (depois = adiados, lista2 = passos) => {
    const id2 = proximoPasso(lista2, passo.id, depois);
    if (id2) irPasso(id2); else irAba('dados');
  };
  const emBranco = passos.filter((p) => p.emBranco);
  const deixarEmBranco = () => { ajustar({ deixarEmBranco: [passo.branco] }); seguir(); };
  const deixarParaDepois = () => { const a = new Set(adiados).add(passo.id); setAdiados(a); seguir(a); };
  const simOuNao = passo && !passo.pronto && passo.nivel === 'conferir' && (!passo.perguntas || passo.confirmavel);

  // Salva o que estiver digitado e só anda quando o item ficou mesmo respondido.
  async function responderESeguir() {
    if (passo.pronto) { seguir(); return; }
    if (simOuNao) { ajustar({ confirmar: [passo.chave] }); seguir(); return; }
    setAviso('');
    if (!(await esvaziarFila())) return;
    const novos = montarPassos(ultimo.current);
    const p = novos.find((x) => x.id === passo.id);
    if (p && !p.pronto) { setAviso(p.perguntas?.length > 1 || p.corrigirEstudos ? 'Ainda falta responder uma parte.' : `Escolha ou digite uma resposta, ou ${passo.branco ? 'deixe em branco' : 'deixe para depois'}.`); return; }
    seguir(adiados, novos);
  }

  async function copiarParaTecnico() {
    const texto = [`Olá${tecnico ? `, ${tecnico.split(' ')[0]}` : ''}! No zip "${r.zipNome}" faltou:`, '', ...doTecnico.map((p) => `- ${p.titulo}. ${p.detalhe}${p.comoResolver ? ` ${p.comoResolver}` : ''}`), '', 'Pode me mandar o zip completo de novo?'].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch { setErro('O navegador não deixou copiar.'); }
  }
  const botaoTrocar = <button type="button" className={secundario} onClick={() => escolherZip.current.click()}><RefreshCw size={15} /> Trocar o zip e manter o que preenchi</button>;
  const docs = passo ? documentosDoPasso(passo, r) : [];
  const grupos = [['Pedir ao técnico', passos.filter((p) => p.id === 'tecnico')], ['Falta responder', passos.filter((p) => p.id !== 'tecnico' && p.nivel === 'falta')], ['Conferir', passos.filter((p) => p.nivel === 'conferir')]].filter(([, l]) => l.length);

  return (
    <div ref={topo} className={naConferencia ? 'space-y-6 pb-24' : 'space-y-6'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {voltar}
        <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
          {salvando && <Loader2 size={15} className="animate-spin" />}{salvando ? 'Salvando' : semSalvar ? 'Há alteração sem salvar' : 'Tudo salvo'}
        </p>
      </div>
      {erro && <Erro texto={erro} />}
      {semSalvar && <Erro texto={`A última alteração ainda não foi salva. ${semSalvar}`} acao={esvaziarFila} rotulo="Salvar agora" />}
      {trocado && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> Zip trocado. O que você preencheu continua aqui, e o que mudou nos arquivos voltou para as dúvidas.
        </p>
      )}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900">{[r.dados.equipamento_nome, r.dados.cliente_nome].filter(tem).join(' · ') || r.zipNome}</h1>
          <p className="mt-1 text-sm text-slate-600">{[tem(r.dados.numero_relatorio) && r.dados.numero_relatorio, tem(r.dados.equipamento_serie) && `série ${r.dados.equipamento_serie}`, `${r.dados.estudos.length} estudos`].filter(Boolean).join(', ')}</p>
        </div>
        {passos.length > 0 && (
          <nav aria-label="Etapas" className="flex rounded-2xl bg-marca-100 p-1">
            {[['dados', 'Dados lidos'], ['duvidas', `Dúvidas${abertos ? ` (${abertos})` : ''}`]].map(([a, t]) => {
              const on = (a === 'dados') === naConferencia;
              return <button key={a} type="button" aria-current={on ? 'step' : undefined} onClick={() => irAba(a)} className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${on ? 'bg-white text-marca-800 shadow-sm' : 'text-marca-800 hover:bg-marca-200'}`}>{t}</button>;
            })}
          </nav>
        )}
      </header>
      <input ref={escolherZip} type="file" accept=".zip" aria-label="Zip novo" className="hidden" onChange={(e) => { if (e.target.files[0]) trocar(e.target.files[0]); e.target.value = ''; }} />

      {!naConferencia && (
        <>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold text-slate-900">{passos.length - abertos} de {passos.length} {passos.length === 1 ? 'resolvida' : 'resolvidas'}</p>
              <button type="button" aria-expanded={lista} onClick={verLista} className={`${secundario} !py-2`}><ListChecks size={16} /> {lista ? 'Uma pergunta por vez' : 'Ver a lista completa'}</button>
            </div>
            <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-marca-200"><div className="h-full rounded-full bg-marca-600 transition-all" style={{ width: `${((passos.length - abertos) / passos.length) * 100}%` }} /></div>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            {lista && (
              <nav aria-label="Lista de perguntas" className="max-h-[75vh] min-w-0 flex-[1_1_15rem] overflow-y-auto rounded-3xl bg-white p-3 lg:max-w-72">
                {grupos.map(([g, l]) => (
                  <div key={g} className="mb-3 last:mb-0">
                    <h2 className="px-3 py-2 text-sm font-semibold text-slate-900">{g} ({l.filter((p) => !p.pronto).length})</h2>
                    <ul className="space-y-1">
                      {l.map((p) => (
                        <li key={p.id}>
                          <button type="button" aria-current={p.id === passo.id ? 'true' : undefined} onClick={() => irPasso(p.id)} className={`flex min-h-11 w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-sm ${p.id === passo.id ? 'bg-marca-100 font-semibold text-slate-900' : 'text-slate-700 hover:bg-marca-50'}`}>
                            {p.pronto ? <CheckCircle2 size={16} aria-label={p.emBranco ? 'Em branco' : 'Respondida'} className="mt-0.5 shrink-0 text-emerald-700" /> : <Circle size={16} aria-label="Sem resposta" className="mt-0.5 shrink-0 text-amber-700" />}
                            <span className="min-w-0 break-words">{p.titulo.replace(/^Falta: /, '')}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
            )}
            <section aria-labelledby="t-passo" className={`min-w-0 flex-[2_1_24rem] rounded-3xl bg-white p-6 sm:p-8 ${docs.length ? '' : 'mx-auto max-w-3xl'}`}>
              <h2 id="t-passo" className="text-balance break-words text-2xl font-bold leading-tight text-slate-900">{passo.resolvido ? passo.titulo.replace(/^Falta: /, '') : passo.titulo}</h2>
              {passo.pronto && <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800"><Check size={16} /> {passo.emBranco ? 'Vai sair em branco no Word' : passo.confirmado && !passo.perguntas ? 'Conferido' : 'Respondida'}</p>}
              {!passo.resolvido && passo.detalhe && <p className="mt-2 break-words text-base text-slate-700">{passo.detalhe}</p>}
              {!passo.resolvido && passo.comoResolver && <p className="mt-2 text-base text-slate-700"><strong className="font-semibold text-slate-900">Como resolver:</strong> {passo.comoResolver}</p>}
              {passo.itens && (
                <>
                  <ul className="mt-4 space-y-4">
                    {passo.itens.map((p) => (
                      <li key={p.codigo}>
                        <p className="font-semibold text-slate-900">{p.titulo}</p>
                        <p className="mt-0.5 break-words text-sm text-slate-700">{p.detalhe} {p.comoResolver}</p>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button type="button" className={primario} onClick={copiarParaTecnico}><ClipboardCopy size={15} /> {copiado ? 'Copiado' : 'Copiar lista para o técnico'}</button>
                    {botaoTrocar}
                  </div>
                </>
              )}
              <div className="mt-5 empty:hidden">{!passo.itens && <Resposta key={passo.id} p={passo} r={r} aoAjustar={ajustar} />}</div>
              {!passo.pronto && passo.validarCom && <p className="mt-5 flex items-start gap-2 text-sm text-slate-600"><UserRound size={16} className="mt-0.5 shrink-0" /> {passo.validarCom}</p>}
              {aviso && <p role="alert" className="mt-5 text-sm font-medium text-amber-800">{aviso}</p>}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <button type="button" className={secundario} disabled={passos[0].id === passo.id} onClick={() => irPasso(passos[passos.findIndex((p) => p.id === passo.id) - 1].id)}>Voltar</button>
                <div className="flex flex-wrap gap-2">
                  {passo.pronto && passo.confirmado && !passo.perguntas && <button type="button" className={secundario} onClick={() => ajustar({ desconfirmar: [passo.chave] })}>Desmarcar</button>}
                  {passo.emBranco && <button type="button" className={secundario} onClick={() => ajustar({ tirarDoBranco: [passo.branco] })}>Não deixar em branco</button>}
                  {!passo.pronto && (passo.branco
                    ? <button type="button" className={secundario} onClick={deixarEmBranco}>Deixar em branco</button>
                    : <button type="button" className={secundario} onClick={deixarParaDepois}>{passo.itens ? 'Seguir com o resto' : 'Deixar para depois'}</button>)}
                  {!passo.itens && <button type="button" className={`${primario} !min-h-12 !px-6 !text-base`} onClick={responderESeguir}>{passo.pronto ? (abertos ? 'Próxima' : 'Ver os dados e gerar') : simOuNao ? `${passo.confirmavel || 'Conferi'} e seguir`.replace('A ordem está certa e seguir', 'A ordem está certa') : 'Salvar e seguir'}</button>}
                </div>
              </div>
            </section>
            {docs.length > 0 && <div className="min-w-0 flex-[2_1_22rem]"><Documento key={passo.id} docs={docs} pacoteId={r.id} /></div>}
          </div>
        </>
      )}

      {naConferencia && (
        <>
          {gerado && (
            <section className={`rounded-3xl p-6 ${gerado.rascunho || velho ? 'bg-amber-100' : 'bg-marca-100'}`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
                    {velho && <AlertTriangle size={20} className="text-amber-800" />}
                    {velho ? (gerado.rascunho ? 'O rascunho está desatualizado' : 'O Word gerado está desatualizado') : gerado.rascunho ? 'Rascunho pronto' : `Relatório pronto (${ROTULO_SITUACAO[gerado.situacao] || 'confira'})`}
                  </h2>
                  <p className="mt-1 text-sm text-slate-800">
                    {velho && gerado.rascunho ? 'Você mudou dados depois de gerar. Se precisar dele, gere outro.'
                      : velho ? 'Algum dado mudou depois que ele foi gerado. Gere de novo antes de enviar ao cliente.'
                      : gerado.rascunho ? emBranco.length ? 'O que você deixou em branco saiu vazio. O resto que falta está marcado com [PENDENTE]. Não envie ao cliente.' : 'O que falta está marcado com [PENDENTE] no Word. Não envie ao cliente.' : 'Já está no Histórico. Confira o Word antes de assinar.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {gerado.previewPdf && !velho && <a href={gerado.previewPdf} target="_blank" rel="noreferrer" className={secundario}><Eye size={16} /> Ver em PDF</a>}
                  <a href={gerado.download} className={velho ? secundario : primario}><Download size={16} /> {velho ? 'Baixar versão anterior' : 'Baixar Word'}</a>
                </div>
              </div>
              {!gerado.previewPdf && !velho && <p className="mt-3 text-sm text-slate-800">As páginas do índice não foram atualizadas. No Word, clique no índice, aperte F9 e escolha "Atualizar apenas os números de página".</p>}
              {!velho && avisosGeracao.map((a) => <p key={a} className="mt-2 text-sm text-slate-800">{a}</p>)}
            </section>
          )}

          <section aria-labelledby="t-final" className="rounded-3xl bg-white p-6 sm:p-8">
            <h2 id="t-final" className="text-2xl font-bold text-slate-900">{abertos ? 'O que já está preenchido' : emBranco.length ? 'Nenhuma dúvida aberta. Confere?' : 'Tudo preenchido. Confere?'}</h2>
            <p className="mt-1 text-base text-slate-700">{abertos ? `${abertos === 1 ? 'Ficou 1 dúvida' : `Ficaram ${abertos} dúvidas`} na outra seção.` : 'É isto que vai no relatório.'}</p>
            {emBranco.length > 0 && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-slate-800"><strong className="font-semibold">Em branco no Word:</strong> {emBranco.map((p) => ({ insumos: 'Insumos usados', testes_limpeza: 'Testes de limpeza' }[p.codigo] || p.campo?.rotulo || p.titulo.replace(/^Falta: /, ''))).join('; ')}. Enquanto houver dado em branco, o Word sai como rascunho.</p>}
            <div className="mt-6 grid gap-x-10 gap-y-7 lg:grid-cols-2">
              {blocos.map(([titulo, linhas]) => (
                <div key={titulo} className="min-w-0">
                  <h3 className="font-semibold text-marca-800">{titulo}</h3>
                  <dl className="mt-1 divide-y divide-marca-100">
                    {linhas.map(([rotulo, valor, origem]) => (
                      <div key={rotulo} className="flex flex-wrap gap-x-4 gap-y-0.5 py-2.5">
                        <dt className="w-40 shrink-0 text-slate-600">{rotulo}</dt>
                        <dd className="min-w-0 flex-[1_1_12rem] break-words font-semibold text-slate-900">{valor}{origem && <span className="block text-sm font-normal text-slate-600">Fonte: {origem}</span>}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </section>

          <Secao id="estudos" titulo={autoclave ? 'Estudos: temperatura, pressão e F0' : 'Estudos'} aberta={autoclave} resumo={`${comPdf.length} de ${r.dados.estudos.length} com PDF`}>
            <div className="max-h-[32rem] overflow-auto">
              <table className={`w-full ${autoclave ? 'min-w-[64rem]' : 'min-w-[46rem]'} text-left text-sm tabular-nums`}>
                <thead className="sticky top-0 bg-white text-xs text-slate-500">
                  <tr>{['Nº', 'Programa', 'Tipo', 'Data', ...(autoclave ? ['Temp. mín.', 'Temp. máx.', 'Temp. média', 'Pressão mín. (Bar)', 'Pressão máx. (Bar)', 'Pressão média (Bar)'] : ['Mín.', 'Máx.', 'Média']), autoclave ? 'F0' : 'A0 (min)', 'Resultado', 'PDF'].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.dados.estudos.map((e) => (
                    <tr key={e.numero} className={e.arquivo ? '' : 'bg-rose-50'}>
                      <td className="px-2 py-2">{e.numero}{e.ficha && <span className="block whitespace-nowrap text-xs text-slate-500">ficha {e.ficha}, nº {e.numero_ficha}</span>}</td><td className="px-2 py-2">{e.programa}</td><td className="px-2 py-2">{e.tipo}</td><td className="px-2 py-2 whitespace-nowrap">{e.data}</td>
                      <td className="px-2 py-2">{e.t_min}</td><td className="px-2 py-2">{e.t_max}</td><td className="px-2 py-2">{e.t_media}</td>
                      {autoclave && ['p_min', 'p_max', 'p_media'].map((c) => <td key={c} className="px-2 py-2">{e[c] || '-'}</td>)}
                      <td className="px-2 py-2">{String(e.f0 ?? '').replace(/ minutos$/, '')}</td>
                      <td className="px-2 py-2">{e.resultado || '-'}</td>
                      <td className="max-w-52 truncate px-2 py-2 text-xs text-slate-500" title={e.arquivo || ''}>{e.arquivo || 'não veio'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Secao>

          <Secao titulo="Corrigir algum dado" resumo="Todos os campos do relatório">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Tipo de equipamento
                <select className={`${entrada} mt-1 font-normal`} value={r.equipamentoId || ''} onChange={(e) => ajustar({ equipamentoId: e.target.value })}>
                  <option value="" disabled>Escolha</option>
                  {EQUIPAMENTOS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                </select>
              </label>
              <div>
                <Campo id="tecnico" rotulo="Técnico do ensaio" valor={r.tecnico?.digitado || r.tecnico?.lidos.join(' ou ') || ''} aoSalvar={(v) => ajustar({ escolhas: { tecnico: v } })} />
                <p className="mt-1 text-xs text-slate-600">{r.tecnico?.digitado ? 'Você digitou este nome.' : r.tecnico?.lidos.length ? 'Lido no campo Operador dos PDFs.' : 'Os PDFs não trazem o nome.'} Só aparece na revisão, não vai para o relatório.</p>
              </div>
              {CAMPOS.filter(([, , , so]) => !so || so.includes(r.equipamentoId)).map(([base, tag, rot]) => (
                <Campo key={tag} id={`c-${tag}`} rotulo={rot} valor={r.dados[tag] === '-' ? '' : r.dados[tag]} aoSalvar={(v) => ajustar(montar(`${base}.${tag}`, v))} />
              ))}
            </div>
          </Secao>

          <Secao titulo="Arquivos do zip" resumo={`${r.itens.length} arquivos`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 break-words text-sm text-slate-700">{r.zipNome}</p>{botaoTrocar}</div>
            {infos.map((p) => <p key={p.chave} className="mb-3 flex items-start gap-2 text-sm text-slate-600"><Info size={16} className="mt-0.5 shrink-0" /> {p.titulo}: {p.detalhe}</p>)}
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto text-sm">
              {r.itens.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-4 py-2">
                  <a href={urlItemPacote(r.id, i.id)} target="_blank" rel="noreferrer" className="min-w-0 truncate text-slate-800 hover:text-marca-700 hover:underline" title={`${i.pasta}/${i.nome}`}>{i.nome}</a>
                  <span className="shrink-0 text-xs text-slate-500">{i.rotulo}{i.numero ? ` ${i.numero}` : ''}{i.repetidoDe ? ', repetido' : ''}{i.reprovado ? ', reprovado' : ''}</span>
                </li>
              ))}
            </ul>
          </Secao>

          <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-marca-200 bg-white px-6 py-4 shadow-lg">
            <p className="flex items-center gap-2 text-sm text-slate-700" role="status">
              {gerando || salvando ? <Loader2 size={16} className="animate-spin text-marca-600" /> : r.podeGerar && !semSalvar ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertCircle size={16} className="text-amber-600" />}
              {gerando ? 'Montando o Word. Pode levar alguns segundos.' : salvando ? 'Salvando' : semSalvar ? 'Há alteração sem salvar'
                : r.podeGerar ? 'Nada pendente. Tudo salvo.' : `${[abertos && `${abertos} ${abertos === 1 ? 'dúvida' : 'dúvidas'}`, emBranco.length && `${emBranco.length} em branco`].filter(Boolean).join(', ') || 'Conferindo'}. Tudo salvo.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {!r.podeGerar && <button type="button" className={abertos ? secundario : `${primario} !min-h-12 !px-6 !text-base`} disabled={salvando || gerando || !r.equipamentoId} onClick={() => gerar(true)}>Gerar rascunho</button>}
              {abertos > 0
                ? <button type="button" className={`${primario} !min-h-12 !px-6 !text-base`} onClick={() => { setAdiados(new Set()); irPasso(passos.find((p) => !p.pronto).id); }}>{abertos === 1 ? 'Responder a dúvida' : `Responder as ${abertos} dúvidas`}</button>
                : !emBranco.length && <button type="button" className={`${primario} !min-h-12 !px-6 !text-base`} disabled={salvando || gerando || !r.podeGerar} onClick={() => gerar(false)}>{velho && !gerado.rascunho ? 'Gerar de novo' : 'Gerar o relatório em Word'}</button>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
