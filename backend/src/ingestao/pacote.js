// Junta tudo o que veio no zip de UM equipamento: escolhe os arquivos certos,
// liga cada PDF ao seu estudo e guarda o resultado como um envio normal
// (uploads/<id>/meta.json), para o resto do sistema funcionar igual.
const fs = require('fs');
const path = require('path');
const cfg = require('../config');
const { pastaDoJob, lerMeta, salvarMeta, processarJob } = require('../jobs');
const { numeroDoEstudo, normalizar, indexarFicha, celulaDaFicha, valorParaTexto } = require('../mapping');
const { lerFicha } = require('../extratores/xlsx');
const { abrirZip } = require('./zip');
const { classificar, compactar, ROTULOS } = require('./classificar');
const { levantarPendencias, tecnicosDosPdfs } = require('./pendencias');
const { valoresDosArquivos, acharConflitos, sinaisDeOutro, levarEscolhas, levarConfirmacoes, ler, limpo, TODAS } = require('./troca');
const { marcarBrancos } = require('./em_branco');
const { acharIdentificacao } = require('./identificacao');
const { fichasDe, anexosDe } = require('../arquivos');
const { fixarGeradoAntigo, situacaoDoWord } = require('../gerado');

const andamento = new Map(); // id -> { estado, etapa, feito, total, erro }

const PADROES_EQUIPAMENTO = [
  ['peroxido', /peroxido|sterrad|plasma/],
  ['ultrassonica', /ultrass/],
  ['termodesinfectora', /lavadora|termodesinf|termo desinf/],
  ['autoclave', /autoclave|esteriliza/],
  ['camara', /camara (fria|climat|term|de conserv)|estufa|freezer|refrigerador|geladeira|incubadora/],
];
const equipamentoPeloTexto = (t) => PADROES_EQUIPAMENTO.find(([, re]) => re.test(normalizar(t)))?.[0] || null;

const numeroDoArquivo = (i) => numeroDoEstudo({ nome: i.nome, ensaio: i.info?.ensaio });
const porNumero = (a, b) => (Number(numeroDoArquivo(a)) || 999) - (Number(numeroDoArquivo(b)) || 999) || a.nome.localeCompare(b.nome, 'pt', { numeric: true });

function tirarRepetidos(itens) {
  const vistos = new Map();
  for (const i of itens) {
    // fotos repetidas não atrapalham; o que decide é o conteúdo, não o nome
    if (vistos.has(i.hash)) i.repetidoDe = vistos.get(i.hash);
    else vistos.set(i.hash, i.id);
  }
}

// Escolhas automáticas. Quando há mais de um candidato diferente, a pessoa decide.
function escolher(meta) {
  const escolhas = meta.escolhas || {};
  const uteis = meta.itens.filter((i) => !i.repetidoDe && !i.reprovado);
  const doTipo = (t) => uteis.filter((i) => i.tipo === t);
  const usar = (tipo) => {
    const lista = doTipo(tipo);
    if (lista.length === 1 || escolhas[tipo] === TODAS) return lista;
    return lista.filter((i) => i.id === escolhas[tipo]);
  };

  const fichas = usar('ficha').sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true }));
  // O Anexo que mostra a câmara vazia abre a seção
  const anexos = usar('anexo_a').sort((a, b) => !!b.info?.temVazio - !!a.info?.temVazio || a.nome.localeCompare(b.nome, 'pt', { numeric: true }));
  const estatisticas = doTipo('estatistica').sort(porNumero);

  const porEstudo = new Map();
  for (const i of estatisticas) {
    // com duas fichas, o número 1 de cada rodada é outro estudo: a data separa
    const n = [numeroDoArquivo(i) || i.id, ...(fichas.length > 1 && i.info?.ensaio?.data ? [i.info.ensaio.data] : [])].join(' de ');
    if (!porEstudo.has(n)) porEstudo.set(n, []);
    porEstudo.get(n).push(i);
  }
  const estudos = [];
  const repetidos = [];
  for (const [n, lista] of porEstudo) {
    const escolhido = lista.length === 1 ? lista[0] : lista.find((i) => i.id === escolhas.estudos?.[n]);
    if (escolhido) estudos.push(escolhido);
    else repetidos.push({ numero: n, itens: lista.map((i) => i.id) });
  }

  const arq = (i) => (i ? { id: i.id, nome: i.nome, caminho: i.caminho } : null);
  meta.fichas = fichas.map(arq);
  meta.anexos = anexos.map(arq);
  meta.ficha = meta.fichas[0] || null;
  meta.anexoA = meta.anexos[0] || null;
  meta.estudos = estudos.map(arq);
  meta.estudosRepetidos = repetidos;
}

async function detectarEquipamento(meta) {
  let daFicha = null;
  for (const arq of fichasDe(meta)) {
    try {
      const f = indexarFicha(await lerFicha(arq.caminho));
      const cod = f.grade.find((c) => c.coluna === 1 && String(c.valor).toUpperCase() === 'EQ-001');
      daFicha ||= equipamentoPeloTexto(celulaDaFicha(f, cod ? `${cod.aba}!C${cod.linha}` : 'C16')?.valor);
    } catch { /* ficha ilegível vira pendência */ }
  }
  const nomes = [meta.zipNome, ...meta.itens.slice(0, 1).map((i) => i.pasta.split('/')[0])];
  const doNome = nomes.map(equipamentoPeloTexto).find(Boolean) || null;
  const contagem = {};
  for (const i of meta.itens.filter((x) => ['estatistica', 'grafico', 'dados', 'visao_geral', 'original'].includes(x.tipo))) {
    const e = equipamentoPeloTexto(`${i.nome} ${i.info?.ensaio?.nome || ''} ${i.info?.ensaio?.produto || ''}`);
    if (e) contagem[e] = (contagem[e] || 0) + 1;
  }
  const dosEstudos = Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  return { daFicha, doNome, dosEstudos, escolhido: daFicha || doNome || dosEstudos };
}

// O que a ficha diz do equipamento e do validador, para reconhecer certificados.
async function lerIdentidade(meta) {
  const ids = fichasDe(meta).map((f) => f.id).join('+') || null;
  if (meta.identidade?.ficha === ids) return;
  const r = { ficha: ids, validador: [], equipamento: [] };
  for (const arq of fichasDe(meta)) {
    try {
      const f = indexarFicha(await lerFicha(arq.caminho));
      const cod = (c) => f.grade.find((x) => x.coluna === 1 && String(x.valor).toUpperCase() === c);
      const valor = (codigo, celula) => {
        const c = cod(codigo);
        return valorParaTexto(celulaDaFicha(f, c ? `${c.aba}!C${c.linha}` : celula)?.valor);
      };
      const temCodigos = !!cod('EQ-001');
      const pegar = (codigo, celula) => (temCodigos && !cod(codigo) ? '' : valor(codigo, celula));
      const series = (t) => t.split(/[\/;,\s]+/).map(compactar).filter((x) => x.length >= 5 && /\d/.test(x));
      r.validador.push(...series(pegar('IN-003', 'C43')));
      r.equipamento.push(...series(pegar('EQ-004', 'C19')), ...series(pegar('EQ-005', 'C20')));
    } catch { /* ficha ilegível vira pendência */ }
  }
  meta.identidade = r;
}

// Certificado certo é o que cita o número de série do validador ou algum sensor
// usado nos estudos. O que cita o equipamento do cliente é dele, não do validador.
function escolherCertificados(meta) {
  const { validador = [], equipamento = [] } = meta.identidade || {};
  const usados = [...new Set(meta.itens.filter((i) => i.tipo === 'estatistica' && !i.repetidoDe).flatMap((i) => i.info?.sensores || []))];
  const tem = (c, lista) => lista.some((n) => c.info.texto?.includes(n));
  const certs = meta.itens.filter((i) => i.tipo === 'certificado_validador' && !i.repetidoDe && i.info?.numero);
  for (const c of certs) if (tem(c, equipamento) && !tem(c, validador) && !tem(c, usados)) c.tipo = 'certificado_outro';
  const validos = certs.filter((c) => c.tipo === 'certificado_validador');
  const escolhido = validos.find((c) => c.id === meta.escolhas?.certificado_validador);
  const comProva = validos.filter((c) => tem(c, validador) || tem(c, usados));
  const unicos = new Set(validos.map((c) => c.info.numero));
  const lista = escolhido ? [escolhido] : comProva.length ? comProva : unicos.size === 1 ? validos.slice(0, 1) : [];
  meta.certificados = lista.map((c) => ({ id: c.id, comProva: comProva.includes(c) }));
  return [...new Set(lista.map((c) => c.info.numero))].sort();
}

function prepararManuais(meta) {
  const cargas = anexosDe(meta).flatMap((a) => meta.itens.find((i) => i.id === a.id)?.info?.cargas || []);
  const doAnexo = {};
  for (const c of cargas) if (!doAnexo[c.programa]?.split(' / ').includes(c.material)) doAnexo[c.programa] = doAnexo[c.programa] ? `${doAnexo[c.programa]} / ${c.material}` : c.material;
  const digitados = meta.ajustes?.manuais || {};
  const materiais = { ...doAnexo };
  for (const [k, v] of Object.entries(digitados.materiais || {})) {
    const igual = Object.keys(materiais).find((x) => normalizar(x) === normalizar(k));
    if (igual) delete materiais[igual];
    materiais[k] = v;
  }

  const numeros = escolherCertificados(meta);
  const cert = numeros.length > 1 ? `${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}` : numeros[0];

  meta.manuais = {
    ...(cert ? { certificado_validador: cert } : {}),
    ...Object.fromEntries(Object.entries(digitados).filter(([, v]) => v !== '' && v !== null)),
    materiais,
  };
  meta.achados = acharIdentificacao(meta);
  // Correção apagada na tela = volta a valer o que veio nos arquivos.
  const c = meta.ajustes?.correcoes || {};
  const preenchidos = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v !== null));
  meta.correcoes = {
    campos: preenchidos(c.campos),
    estudos: Object.fromEntries(Object.entries(c.estudos || {}).map(([n, v]) => [n, preenchidos(v)])),
  };
}

// Uma operação de cada vez por relatório: duas gravações juntas perderiam dados.
const filas = new Map();
function emFila(id, fn) {
  const vez = (filas.get(id) || Promise.resolve()).then(fn);
  const fim = vez.catch(() => {});
  filas.set(id, fim);
  fim.then(() => { if (filas.get(id) === fim) filas.delete(id); });
  return vez;
}

const naoEncontrado = () => Object.assign(new Error('Pacote não encontrado'), { status: 404 });
function exigirLivre(id) {
  if (andamento.get(id)?.estado === 'processando') throw Object.assign(new Error('O zip ainda está sendo lido. Aguarde terminar.'), { status: 409 });
}

async function identificar(itens, status) {
  Object.assign(status, { etapa: 'Identificando os arquivos', feito: 0, total: itens.length });
  for (const item of itens) {
    Object.assign(item, await classificar(item));
    status.feito++;
  }
  tirarRepetidos(itens);
}

async function criarPacote(id, caminhoZip, zipNome) {
  const status = { estado: 'processando', etapa: 'Abrindo o zip', feito: 0, total: 0, zipNome };
  andamento.set(id, status);
  try {
    const pasta = pastaDoJob(id);
    const { itens, recusados } = await abrirZip(caminhoZip, path.join(pasta, 'itens'), {
      aoAvancar: (feito, total) => Object.assign(status, { feito, total }),
    });
    fs.rmSync(caminhoZip, { force: true }); // já está aberto na pasta; não ocupar duas vezes

    await identificar(itens, status);

    const meta = {
      id, pacote: true, zipNome, criadoEm: new Date().toISOString(),
      itens, recusados, escolhas: {}, ajustes: {}, confirmados: [], manuais: {}, mapeamento: {},
    };
    escolher(meta);
    meta.equipamentoDetectado = await detectarEquipamento(meta);
    meta.equipamentoId = meta.equipamentoDetectado.escolhido;
    await lerIdentidade(meta);
    prepararManuais(meta);
    salvarMeta(id, meta);

    Object.assign(status, { etapa: 'Conferindo os dados', feito: 0, total: 0 });
    await revisar(id);
    status.estado = 'pronto';
  } catch (e) {
    console.error('[ERRO pacote]', e);
    Object.assign(status, { estado: 'erro', erro: e.message });
    fs.rmSync(pastaDoJob(id), { recursive: true, force: true });
  }
}

// Troca o zip de um relatório aberto. O antigo só sai depois que o novo deu certo.
async function trocarZip(id, caminhoZip, zipNome) {
  const status = { estado: 'processando', troca: true, etapa: 'Abrindo o zip novo', feito: 0, total: 0, zipNome };
  andamento.set(id, status);
  const pasta = pastaDoJob(id);
  const destino = path.join(pasta, `itens-${Date.now()}`);
  let antiga = null;
  try {
    const { itens, recusados } = await abrirZip(caminhoZip, destino, { aoAvancar: (feito, total) => Object.assign(status, { feito, total }) });
    await identificar(itens, status);
    Object.assign(status, { etapa: 'Levando o que você preencheu', feito: 0, total: 0 });

    await emFila(id, async () => {
      const rAntes = await processarEPendencias(id);
      const original = lerMeta(id);
      const nova = {
        ...structuredClone(original), zipNome, itens, recusados, trocadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString(), arquivado: false,
        escolhas: levarEscolhas(original.escolhas, original.itens, itens), identidade: null,
      };
      escolher(nova);
      nova.equipamentoDetectado = await detectarEquipamento(nova);
      if (!original.equipamentoConfirmado) nova.equipamentoId = nova.equipamentoDetectado.escolhido || original.equipamentoId;
      await lerIdentidade(nova);
      prepararManuais(nova);

      const soArquivos = (m) => { const c = structuredClone(m); c.ajustes = {}; prepararManuais(c); return c; };
      const antes = valoresDosArquivos(soArquivos(original), rAntes);
      antiga = original;
      salvarMeta(id, nova);
      const depois = valoresDosArquivos(soArquivos(nova), await processarJob(id));
      const atual = lerMeta(id); // processarJob pode ter acertado o número do relatório
      atual.conflitos = acharConflitos(original.ajustes, antes, depois, original.conflitos);
      atual.outroEquipamento = sinaisDeOutro(original, antes, nova, depois);
      salvarMeta(id, atual);
      const rDepois = await processarEPendencias(id);
      const hashDoAnexo = (m) => anexosDe(m).map((a) => m.itens.find((i) => i.id === a.id)?.hash).join();
      atual.confirmados = levarConfirmacoes(original.confirmados, rAntes.pendencias, rDepois.pendencias, hashDoAnexo(original) !== hashDoAnexo(atual));
      salvarMeta(id, atual);
      await revisarSemFila(id);
    });
    antiga = null;
    status.estado = 'pronto';
    for (const n of fs.readdirSync(pasta)) if (/^itens(-\d+)?$/.test(n) && n !== path.basename(destino)) fs.rmSync(path.join(pasta, n), { recursive: true, force: true });
  } catch (e) {
    console.error('[ERRO troca de zip]', e);
    if (status.estado === 'pronto') return; // só a limpeza falhou; o relatório está certo
    if (antiga) salvarMeta(id, antiga);
    fs.rmSync(destino, { recursive: true, force: true });
    Object.assign(status, { estado: 'erro', erro: `Não consegui usar o zip novo: ${e.message} O relatório continua com o zip anterior.` });
  } finally {
    fs.rmSync(caminhoZip, { force: true });
  }
}

const resumoItem = (i) => ({
  id: i.id, nome: i.nome, pasta: i.pasta, tamanho: i.tamanho, tipo: i.tipo, rotulo: ROTULOS[i.tipo],
  motivo: i.motivo || null, reprovado: !!i.reprovado, repetidoDe: i.repetidoDe || null,
  numero: ['estatistica', 'grafico', 'dados', 'original'].includes(i.tipo) ? numeroDoArquivo(i) : null,
  info: i.info ? { software: i.info.software, ensaio: i.info.ensaio, numero: i.info.numero, data: i.info.data, endereco: i.info.endereco, temDados: i.info.temDados, temGrafico: i.info.temGrafico } : null,
});

async function processarEPendencias(id) {
  const meta = lerMeta(id);
  if (!meta?.pacote) throw naoEncontrado();
  let mudou = fixarGeradoAntigo(meta);
  // Relatório aberto numa versão anterior ainda não tem o que foi achado fora da ficha.
  if (!meta.achados) { meta.achados = acharIdentificacao(meta); mudou = true; }
  if (mudou) salvarMeta(id, meta);
  const r = await processarJob(id);
  return { ...r, meta, pendencias: levantarPendencias({ meta, ...r, numeroDoArquivo }) };
}

// Última revisão, para a lista "Em andamento" e para lembrar o que já foi resolvido.
const arquivoRevisao = (id) => path.join(pastaDoJob(id), 'revisao.json');
function lerRevisao(id) {
  try { return JSON.parse(fs.readFileSync(arquivoRevisao(id), 'utf8')); } catch { return null; }
}

// Item que a pessoa resolveu digitando ou escolhendo continua na tela, para poder corrigir.
function manterResolvidos(anterior, pendencias, meta) {
  const agora = new Set(pendencias.map((p) => p.codigo));
  const r = new Map();
  for (const p of [...(anterior?.resolvidos || []), ...(anterior?.pendencias || [])]) {
    if (agora.has(p.codigo) || r.has(p.codigo)) continue;
    const valor = p.campo && ler(meta.ajustes, p.campo.caminho);
    const estudos = p.corrigirEstudos;
    const nums = p.corrigirEstudos?.numeros || [];
    const perguntas = p.perguntas?.map((q) => {
      const atual = limpo(ler({ ...meta.ajustes, escolhas: meta.escolhas, equipamentoId: meta.equipamentoConfirmado ? meta.equipamentoId : '' }, q.caminho));
      return { ...q, atual, respondido: !!atual };
    });
    const feito = perguntas ? perguntas.some((q) => q.respondido) : p.campo ? limpo(valor)
      : estudos ? nums.some((n) => limpo(meta.ajustes?.correcoes?.estudos?.[n]?.[estudos.campo]))
        : p.opcoes ? p.opcoes.some((o) => o.id === ler(meta.escolhas, p.escolha)) : false;
    if (feito) r.set(p.codigo, { ...p, confirmado: false, ...(perguntas ? { perguntas } : {}), ...(p.campo ? { campo: { ...p.campo, valor } } : {}) });
  }
  return [...r.values()];
}

async function revisarSemFila(id) {
  const r = await processarEPendencias(id);
  const { meta, pendencias } = r;
  const resolvidos = manterResolvidos(lerRevisao(id), pendencias, meta);
  const confirmados = new Set(meta.confirmados || []);
  for (const p of pendencias) p.confirmado = p.nivel === 'conferir' && (confirmados.has(p.chave) || (!p.porChave && !!p.perguntas?.length && p.perguntas.every((q) => q.respondido)));
  marcarBrancos(pendencias, meta.emBranco);
  const bloqueiam = pendencias.filter((p) => p.nivel === 'falta').length;
  const aConferir = pendencias.filter((p) => p.nivel === 'conferir' && !p.confirmado).length;
  const { linhasTexto, ...dados } = r.dados;
  const resumo = {
    cliente: limpo(dados.cliente_nome), equipamento: limpo(dados.equipamento_nome), numero: limpo(dados.numero_relatorio), serie: limpo(dados.equipamento_serie),
    estudos: dados.estudos.length, bloqueiam, aConferir, doTecnico: pendencias.filter((p) => p.nivel === 'falta' && p.tecnico).length,
  };
  fs.writeFileSync(arquivoRevisao(id), JSON.stringify({ resumo, resolvidos, pendencias }));
  return {
    id,
    estado: 'pronto',
    zipNome: meta.zipNome,
    equipamentoId: meta.equipamentoId,
    numero_relatorio: dados.numero_relatorio,
    itens: meta.itens.map(resumoItem),
    recusados: meta.recusados,
    escolhas: meta.escolhas,
    ajustes: meta.ajustes,
    dados,
    origens: r.leitura.origens || {},
    pendencias,
    resolvidos,
    tecnico: { lidos: tecnicosDosPdfs(r.pdfs), digitado: limpo(meta.escolhas?.tecnico) },
    gerado: situacaoDoWord(meta),
    trocadoEm: meta.trocadoEm || null,
    bloqueiam,
    aConferir,
    podeGerar: bloqueiam === 0 && aConferir === 0,
  };
}

const ehObjeto = (v) => v && typeof v === 'object' && !Array.isArray(v);
const PERIGOSAS = new Set(['__proto__', 'constructor', 'prototype']);
function juntar(a, b) {
  const r = { ...(ehObjeto(a) ? a : {}) };
  for (const [k, v] of Object.entries(b || {})) {
    if (PERIGOSAS.has(k)) continue;
    r[k] = ehObjeto(v) ? juntar(r[k], v) : v;
  }
  return r;
}

async function ajustarSemFila(id, corpo) {
  const meta = lerMeta(id);
  if (!meta?.pacote) throw naoEncontrado();
  fixarGeradoAntigo(meta);
  if (ehObjeto(corpo.manuais) || ehObjeto(corpo.correcoes)) {
    meta.ajustes = juntar(meta.ajustes, { manuais: corpo.manuais || {}, correcoes: corpo.correcoes || {} });
  }
  if (ehObjeto(corpo.escolhas)) meta.escolhas = juntar(meta.escolhas, corpo.escolhas);
  if (typeof corpo.equipamentoId === 'string' && PADROES_EQUIPAMENTO.some(([e]) => e === corpo.equipamentoId)) {
    meta.equipamentoId = corpo.equipamentoId;
    meta.equipamentoConfirmado = true;
  }
  if (Array.isArray(corpo.confirmar)) meta.confirmados = [...new Set([...(meta.confirmados || []), ...corpo.confirmar.map(String)])];
  if (Array.isArray(corpo.desconfirmar)) meta.confirmados = (meta.confirmados || []).filter((c) => !corpo.desconfirmar.includes(c));
  if (Array.isArray(corpo.deixarEmBranco)) meta.emBranco = [...new Set([...(meta.emBranco || []), ...corpo.deixarEmBranco.map(String)])];
  if (Array.isArray(corpo.tirarDoBranco)) meta.emBranco = (meta.emBranco || []).filter((c) => !corpo.tirarDoBranco.includes(c));
  meta.atualizadoEm = new Date().toISOString();
  meta.arquivado = false;
  escolher(meta);
  await lerIdentidade(meta);
  prepararManuais(meta);
  salvarMeta(id, meta);
  const r = await revisarSemFila(id);
  // Respondeu depois: a marca sai, para não voltar sozinha se a resposta for apagada.
  const valem = new Set(r.pendencias.filter((p) => p.emBranco).map((p) => p.branco));
  if (meta.emBranco?.some((c) => !valem.has(c))) {
    const atual = lerMeta(id);
    atual.emBranco = atual.emBranco.filter((c) => valem.has(c));
    salvarMeta(id, atual);
  }
  return r;
}

const revisar = (id) => emFila(id, () => revisarSemFila(id));
const ajustar = async (id, corpo = {}) => { exigirLivre(id); return emFila(id, () => ajustarSemFila(id, corpo)); };

const arquivar = (id, arquivado) => emFila(id, () => {
  const meta = lerMeta(id);
  if (!meta?.pacote) throw naoEncontrado();
  fixarGeradoAntigo(meta);
  meta.arquivado = !!arquivado;
  salvarMeta(id, meta);
});

// Todos os relatórios por zip, do mais recente para o mais antigo.
async function listarPacotes() {
  const lista = [];
  for (const id of fs.readdirSync(cfg.PASTA_UPLOADS)) {
    if (!/^[0-9a-f-]{36}$/.test(id)) continue;
    const lendo = andamento.get(id)?.estado === 'processando' ? andamento.get(id) : null;
    let meta = null;
    try { meta = lerMeta(id); } catch { continue; }
    if (!meta) { if (lendo) lista.push({ id, zipNome: lendo.zipNome, lendo: true, atualizadoEm: new Date().toISOString() }); continue; }
    if (!meta.pacote || meta.arquivado) continue;
    try {
      if (!lerRevisao(id)?.resumo && !lendo) await revisar(id); // aberto numa versão anterior
      meta = lerMeta(id);
      lista.push({
        id, zipNome: meta.zipNome, lendo: !!lendo, equipamentoId: meta.equipamentoId, atualizadoEm: meta.atualizadoEm || meta.criadoEm,
        ...lerRevisao(id)?.resumo, gerado: situacaoDoWord(meta),
      });
    } catch (e) {
      lista.push({ id, zipNome: meta.zipNome, equipamentoId: meta.equipamentoId, atualizadoEm: meta.criadoEm, erro: e.message });
    }
  }
  return lista.sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)));
}

function situacaoDoPacote(id) {
  const s = andamento.get(id);
  if (!s || s.estado === 'pronto') return null;
  // Troca que falhou: avisa uma vez e volta ao relatório, que continua inteiro.
  if (s.estado === 'erro' && s.troca) andamento.delete(id);
  return s;
}

module.exports = { criarPacote, trocarZip, revisar, revisarSemFila, ajustar, arquivar, listarPacotes, emFila, exigirLivre, situacaoDoPacote, equipamentoPeloTexto };
