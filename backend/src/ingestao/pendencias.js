// Diz o que falta e o que precisa de olho humano antes de emitir o relatório.
//
// nivel 'falta'    -> sem isto o relatório final não sai
// nivel 'conferir' -> a pessoa precisa marcar que olhou
// nivel 'info'     -> só para saber
const crypto = require('crypto');
const { normalizar, numeroNoNome } = require('../mapping');
const { acharPrograma } = require('../programas');
const { classificarResultado } = require('../finalizar');
const { ler, igual, limpo, TODAS } = require('./troca');
const { fichasDe, anexosDe } = require('../arquivos');
const { numerosDePrograma } = require('../ligacao');
const { enderecosDoCliente } = require('./identificacao');
const { CAMPOS } = require('../mapping');

const vazio = (v) => v === null || v === undefined || ['', '-'].includes(String(v).trim());
const num = (t) => { const m = String(t ?? '').match(/-?\d+(?:[.,]\d+)?/); return m ? Number(m[0].replace(',', '.')) : null; };
const lista = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}` : String(a[0] ?? ''));
const plural = (n, um, varios) => (n === 1 ? um : varios);
const naoConsta = (v) => /^n\/?[ac]$/i.test(String(v ?? '').trim());
const dataTs = (t) => { const m = String(t || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null; };
const compacto = (t) => normalizar(t).replace(/\s+/g, '');

const COMO_EXPORTAR = {
  ValSuite: 'No ValSuite, abra o estudo e exporte em PDF o relatório com "Gráfico" e "Relatório de Estatísticas" (e o "Relatório de A0/F0").',
  XValHP: 'No XValHP, abra o ensaio e exporte em PDF o "Statistics Report".',
};

const ROTULOS_DIFERENCA = {
  numero_relatorio: 'Número do relatório', cliente_nome: 'Cliente', cliente_endereco: 'Endereço do cliente', equipamento_nome: 'Equipamento',
  equipamento_fabricante: 'Fabricante', equipamento_modelo: 'Modelo', equipamento_serie: 'Número de série', equipamento_tag: 'TAG',
  equipamento_ano: 'Ano de fabricação', equipamento_local: 'Local de instalação', ambiente_temperatura: 'Temperatura ambiente',
  ambiente_umidade: 'Umidade relativa', aprovador1_nome: 'Responsável no cliente', transdutor_pressao: 'Transdutor de pressão', sistema_validador: 'Sistema validador',
};

const EQUIPAMENTOS = { autoclave: 'Autoclave', termodesinfectora: 'Termodesinfectora', ultrassonica: 'Lavadora ultrassônica', camara: 'Câmara, estufa ou freezer', peroxido: 'Peróxido de hidrogênio' };
const FALTA_NO_ANEXO = 'falta';

// "Ana" e "Ana Souza" são a mesma pessoa, se não houver outra Ana.
function tecnicosDosPdfs(pdfs, todos = pdfs) {
  const partes = (n) => normalizar(n).split(/\s+/);
  const nomes = (l) => [...new Map(l.map((x) => limpo(x.ensaio?.operador)).filter(Boolean).map((n) => [normalizar(n), n])).values()];
  const completos = nomes(todos).filter((n, _, l) => !l.some((m) => m !== n && partes(m).length > partes(n).length && partes(n).every((x) => partes(m).includes(x))));
  const completo = (n) => {
    const c = completos.filter((m) => partes(m)[0] === partes(n)[0] && partes(n).every((x) => partes(m).includes(x)));
    return c.length === 1 ? c[0] : n;
  };
  return [...new Set(nomes(pdfs).map(completo))];
}
// O nome digitado vale mais; sem nome nenhum, fica "o técnico".
function nomesDosTecnicos(meta, doAssunto, todos) {
  if (limpo(meta.escolhas?.tecnico)) return limpo(meta.escolhas.tecnico);
  const achados = tecnicosDosPdfs(doAssunto, todos).length ? tecnicosDosPdfs(doAssunto, todos) : tecnicosDosPdfs(todos);
  return achados.length ? achados.join(' ou ') : 'o técnico';
}
// "Prog 18 Liquidos 2" e "07 - Líquidos 02" -> "liquidos 2"
const parteDoNome = (t) => normalizar(String(t || '').replace(/_/g, ' ')).replace(/\bprog(rama)?\s*\d+\b/, '').replace(/^\W*\d+[\W]+(?=[a-z])/, '').replace(/\b0+(\d)/g, '$1').trim();

function levantarPendencias({ meta, dados, avisos, ficha, pdfs, numeroDoArquivo, leitura = {} }) {
  const { ligacao = { porOrdem: [], duvidas: [] }, diferencas = [], semProgramaNemData = [], fichasLidas = [], original = {}, estudosOriginais = {} } = leitura;
  const variasFichas = fichasLidas.length > 1;
  const p = [];
  const add = (nivel, codigo, grupo, titulo, detalhe, { assinatura = `${titulo}|${detalhe}`, ...extra } = {}) => {
    const chave = `${codigo}:${crypto.createHash('sha1').update(assinatura).digest('hex').slice(0, 10)}`;
    p.push({ nivel, codigo, chave, grupo, titulo, detalhe, ...extra });
  };
  const campo = (caminho, rotulo, extra = {}) => ({ campo: { caminho, rotulo, ...extra } });

  // Dúvida que a pessoa resolve aqui mesmo: as opções achadas nos arquivos e,
  // quando faz sentido, um campo para digitar outro valor.
  const partes = (c) => (Array.isArray(c) ? c : c.split('.'));
  const pergunta = (caminho, opcoes, { digitar = true, ...extra } = {}) => {
    const juntas = [];
    for (const o of opcoes) {
      if (!limpo(o.valor)) continue;
      const ja = juntas.find((x) => igual(x.valor, o.valor));
      if (ja) { if (o.origem && !ja.origem?.includes(o.origem)) ja.origem = [ja.origem, o.origem].filter(Boolean).join('; '); }
      else juntas.push({ ...o, valor: String(o.valor) });
    }
    const atual = limpo(ler({ ...meta.ajustes, escolhas: meta.escolhas }, partes(caminho)));
    return { caminho: partes(caminho), opcoes: juntas, digitar, atual, respondido: !!atual, ...extra };
  };
  // Uma pergunta só. A chave vem das opções: se os arquivos mudarem, pergunta de novo.
  const decidir = (codigo, titulo, detalhe, q, extra = {}) => add('conferir', codigo, 'dados', titulo, detalhe, {
    assinatura: `${codigo}|${q.opcoes.map((o) => limpo(o.valor).toLowerCase()).sort().join('|')}`, perguntas: [q], porChave: true, ...extra,
  });
  const dosEstudos = (es, campoDoEstudo, montarOpcoes, extra = {}) => es.map((e) => pergunta(['correcoes', 'estudos', String(e.numero), campoDoEstudo], montarOpcoes(e), { rotulo: `Estudo ${e.numero}`, ...extra }));
  const veio = (e) => estudosOriginais[e.numero] || e;

  const eq = meta.equipamentoId;
  const uteis = meta.itens.filter((i) => !i.repetidoDe);
  const ativos = uteis.filter((i) => !i.reprovado);
  const doTipo = (t) => ativos.filter((i) => i.tipo === t);
  const originais = doTipo('original');
  const software = pdfs.length
    ? meta.itens.find((i) => i.id === meta.estudos[0]?.id)?.info?.software
    : originais[0]?.info?.software || doTipo('visao_geral')[0]?.info?.software;

  // ---------- Equipamento ----------
  const det = meta.equipamentoDetectado || {};
  if (!eq) {
    add('falta', 'equipamento', 'dados', 'Escolha o tipo de equipamento', 'Não consegui descobrir pelo conteúdo do zip qual modelo de relatório usar.', { escolha: 'equipamentoId' });
  } else {
    let palpites = [...new Set([det.daFicha, det.doNome, det.dosEstudos].filter(Boolean))];
    // "Autoclave" sozinho não contradiz "autoclave de peróxido"
    if (palpites.includes('peroxido')) palpites = palpites.filter((x) => x !== 'autoclave');
    if (palpites.length > 1 && !meta.equipamentoConfirmado) {
      add('conferir', 'equipamento_divergente', 'dados', 'O tipo de equipamento não bate entre os arquivos', 'A ficha, o nome do zip e os PDFs apontam para equipamentos diferentes. Confira se não há arquivos de outro equipamento.', {
        porChave: true,
        perguntas: [pergunta('equipamentoId', [['daFicha', 'Ficha'], ['doNome', 'Nome do zip'], ['dosEstudos', 'PDFs dos estudos']].map(([k, origem]) => ({ valor: palpites.includes(det[k]) ? det[k] : '', rotulo: EQUIPAMENTOS[det[k]], origem })), { digitar: false })],
      });
    }
  }

  // ---------- Zip trocado ----------
  if (meta.outroEquipamento?.length) {
    add('conferir', 'zip_outro', 'arquivos', 'O zip novo pode ser de outro equipamento', `${meta.outroEquipamento.join('. ')}. O que você preencheu antes continua aqui. Se for outro equipamento, envie esse zip como um relatório novo.`);
  }
  for (const c of meta.conflitos || []) {
    const digitado = ler(meta.ajustes, c.caminho);
    if (!limpo(digitado) || igual(digitado, c.novo)) continue;
    decidir(`conflito_${c.caminho.join('_')}`, `${c.rotulo}: o zip novo traz outro valor`, 'Escolha qual vale ou digite outro.', pergunta(c.caminho, [{ valor: digitado, origem: 'O que você digitou' }, { valor: c.novo, origem: 'Zip novo' }]), { assinatura: `${c.caminho.join('.')}|${limpo(c.novo).toLowerCase()}` });
  }

  // ---------- Ficha e Anexo A ----------
  for (const [tipo, titulo, como] of [
    ['ficha', 'Ficha de ensaio (Excel)', 'Peça ao técnico a FOR-INT-09-01 preenchida, em .xlsx.'],
    ['anexo_a', 'Anexo A com a posição dos sensores (Word)', 'Peça ao técnico o Anexo A em .docx.'],
  ]) {
    const achados = doTipo(tipo);
    const escolhido = tipo === 'ficha' ? meta.ficha : meta.anexoA;
    if (!achados.length) add('falta', `${tipo}_ausente`, 'arquivos', `Falta: ${titulo}`, 'Não veio no zip.', { comoResolver: como, tecnico: true });
    else if (!escolhido) {
      add('falta', `${tipo}_multipla`, 'arquivos', `Vieram ${achados.length} versões diferentes: ${titulo}`, 'Escolha qual vale para este relatório, ou use os arquivos juntos se um completa o outro.', {
        escolha: tipo, opcoes: [
          { id: TODAS, nome: `Usar os ${achados.length} arquivos juntos`, pasta: 'Quando um arquivo complementa o outro no mesmo relatório.' },
          ...achados.map((i) => ({ id: i.id, nome: `Só ${i.nome}`, pasta: i.pasta })),
        ],
      });
    }
  }
  if (fichasDe(meta).length && (!ficha || (variasFichas ? fichasLidas.length : 1) < fichasDe(meta).length)) {
    add('falta', 'ficha_ilegivel', 'arquivos', 'A ficha de ensaio não abriu', avisos.find((a) => /Ficha/.test(a)) || 'Arquivo com defeito.', { comoResolver: 'Abra no Excel, salve de novo como .xlsx e reenvie.', tecnico: true });
  }

  // ---------- Estudos ----------
  const daFicha = ficha ? dados.estudos.filter((e) => e.programa || e.resultado || e.data) : [];
  const emDuvida = new Set(ligacao.duvidas.map((d) => d.numero));
  const semPdf = daFicha.filter((e) => !e.arquivo && !emDuvida.has(e.numero));
  const mapaOriginais = new Map(originais.map((i) => [numeroDoArquivo(i), i]).filter(([n]) => n));
  const semNumero = originais.filter((i) => !numeroDoArquivo(i));
  const como = COMO_EXPORTAR[software] || COMO_EXPORTAR.ValSuite;
  const faltantes = ficha ? semPdf.map((e) => String(e.numero)) : [...mapaOriginais.keys()].filter((n) => !pdfs.some((x) => numeroDoArquivo({ nome: x.nome, info: { ensaio: x.ensaio } }) === n));
  const repetidos = new Set((meta.estudosRepetidos || []).map((r) => r.numero));
  const semNada = faltantes.filter((n) => !repetidos.has(n));
  if (semNada.length) {
    semNada.sort((a, b) => a - b);
    const comOriginal = semNada.filter((n) => mapaOriginais.has(n));
    const partes = [`${plural(semNada.length, 'Estudo', 'Estudos')} ${lista(semNada)}.`];
    if (comOriginal.length) {
      const ext = originais[0].ext;
      partes.push(`O arquivo original (${ext}) ${comOriginal.length === semNada.length ? 'veio' : `veio só para ${lista(comOriginal)}`}, mas ele só abre no ${software || 'programa do validador'}: falta o PDF exportado.`);
    }
    if (semNumero.length) partes.push(`Originais sem número no nome: ${lista(semNumero.map((i) => i.nome))}.`);
    add('falta', 'estatistica_ausente', 'arquivos', `Falta o PDF de estatística de ${semNada.length} ${plural(semNada.length, 'estudo', 'estudos')}`, partes.join(' '), { comoResolver: como, tecnico: true, estudos: semNada });
  } else if (!pdfs.length && !repetidos.size) {
    add('falta', 'estatistica_ausente', 'arquivos', 'Falta: PDFs de estatística dos estudos', 'Nenhum PDF com as temperaturas dos estudos veio no zip.', { comoResolver: como, tecnico: true });
  }
  for (const r of meta.estudosRepetidos || []) {
    add('falta', `estudo_repetido_${r.numero.replace(/\W+/g, '_')}`, 'estudos', `Vieram ${r.itens.length} PDFs diferentes para o estudo ${r.numero}`, 'Escolha qual vale.', {
      escolha: ['estudos', r.numero], opcoes: r.itens.map((id) => meta.itens.find((i) => i.id === id)).map((i) => ({ id: i.id, nome: i.nome, pasta: i.pasta })),
    });
  }
  const foraDaFicha = ficha ? dados.estudos.filter((e) => e.arquivo && !daFicha.includes(e)) : [];
  for (const d of ligacao.duvidas) {
    const qual = `${d.numero_ficha}${variasFichas ? ` da ficha ${d.ficha}` : ''}`;
    add('falta', `ligacao_${d.chave}`, 'estudos', `Qual é o PDF do estudo ${qual}?`, `A ficha diz: ${[d.programa || 'sem programa', d.tipo, d.data || 'sem data'].filter(Boolean).join(', ')}. Não consegui ter certeza só pelos arquivos. Se nenhum for o certo, falta o PDF desse estudo.`, {
      dado: `PDF do estudo ${qual}`, arquivos: d.candidatos.map((c) => c.nome), escolha: ['ligacoes', d.chave], opcoes: d.candidatos.map((c) => ({ id: c.id, nome: c.nome, pasta: c.data ? `Ensaio de ${c.data}` : 'Sem data no PDF' })),
    });
  }
  if (ligacao.porOrdem.length) {
    const doGrupo = (x) => ligacao.porOrdem.filter((y) => y.grupo === x.grupo).map((y) => ({ valor: y.pdf.id, rotulo: y.pdf.nome, detalhe: y.pdf.produto, origem: y === x ? 'é o que estou usando' : '',
      // trocar um é trocar com o outro
      ...(y === x ? {} : { mais: [[['escolhas', 'ligacoes', y.chave], x.pdf.id]] }) }));
    add('conferir', 'ligacao_na_ordem', 'estudos', 'Confira a ligação entre a ficha e os PDFs', `Data e programa batem, mas há mais de um estudo igual no dia, então segui a ordem: ${ligacao.porOrdem.map((x) => `estudo ${x.numero_ficha}${variasFichas ? ` da ficha ${x.ficha}` : ''} é o ${x.pdf.nome}`).join('; ')}.`, {
      dado: 'Ordem dos estudos no dia', arquivos: ligacao.porOrdem.map((x) => x.pdf.nome), confirmavel: 'A ordem está certa',
      perguntas: ligacao.porOrdem.map((x) => pergunta(['escolhas', 'ligacoes', x.chave], doGrupo(x), { digitar: false, rotulo: `Estudo ${x.numero_ficha}${variasFichas ? ` da ficha ${x.ficha}` : ''}` })),
    });
  }
  const semDadosNaFicha = dados.estudos.filter((e) => semProgramaNemData.includes(e.numero));
  if (semDadosNaFicha.length) {
    add('conferir', 'estudo_so_pelo_numero', 'estudos', 'Estudo sem programa e sem data na ficha', `Estudo ${lista(semDadosNaFicha.map((e) => e.numero))}. Liguei só pelo número do PDF. Qual é o resultado de cada um?`, {
      perguntas: dosEstudos(semDadosNaFicha, 'resultado', (e) => ['Aprovado', 'Reprovado'].map((v) => ({ valor: v, origem: classificarResultado(veio(e).resultado) === v.toLowerCase() ? 'está na ficha' : '' })), { digitar: false }).map((q, i) => ({ ...q, contexto: semDadosNaFicha[i].arquivo })),
      dado: 'Resultado dos estudos', todos: { rotulo: 'Todos como está na ficha', valores: Object.fromEntries(semDadosNaFicha.map((e) => [e.numero, veio(e).resultado]).filter(([, v]) => v)), campo: 'resultado' },
    });
  }
  if (foraDaFicha.length) {
    const outraFicha = doTipo('ficha').length > fichasDe(meta).length && meta.escolhas?.ficha;
    add('falta', 'pdf_sem_estudo', 'estudos', 'Há PDF de estudo que não está na ficha', `Estudo ${lista(foraDaFicha.map((e) => `${e.numero} (${e.arquivo})`))}.`, { comoResolver: `${outraFicha ? 'Veio mais de uma ficha no zip: se elas se completam, escolha usar juntas. Senão, peça' : 'Peça'} ao técnico para corrigir a ficha ou retire o PDF do zip.`, tecnico: true });
  }
  if (avisos.some((a) => /usei a ordem dos arquivos/.test(a))) {
    add('conferir', 'ligacao_por_ordem', 'estudos', 'Os PDFs não têm o número do estudo no nome', 'Liguei cada PDF ao estudo pela ordem dos arquivos. Confira a tabela de estudos.');
  }
  avisos.filter((a) => /^Linhas da ficha fora do ensaio/.test(a)).forEach((a) => add('conferir', 'linhas_sobrando', 'dados', 'Linhas da ficha que não usei', `${a.replace(/^Linhas da ficha fora do ensaio/, 'Linhas').replace(/\.$/, '')}. Parecem sobra de outro ensaio.`));
  const trocados = pdfs.filter((x) => { const [a, b] = [numeroNoNome(x.nome), numeroNoNome(x.ensaio?.nome)]; return a && b && a !== b; });
  if (trocados.length) add('conferir', 'numero_interno', 'estudos', 'Número do estudo diferente dentro do PDF', `${trocados.map((x) => `${x.nome}: por dentro diz ${x.ensaio.nome}`).join('; ')}. Usei o número do nome do arquivo.`);
  const copias = meta.itens.filter((i) => i.repetidoDe && /dados/i.test(i.pasta.split('/').pop()) && meta.itens.find((x) => x.id === i.repetidoDe)?.pasta !== i.pasta && meta.itens.find((x) => x.id === i.repetidoDe)?.tipo === 'estatistica');
  if (copias.length) add('conferir', 'arquivo_trocado', 'arquivos', 'Arquivo repetido no lugar da lista de dados', `${lista(copias.map((i) => `${i.pasta.split('/').pop()}/${i.nome}`))}: é igual ao PDF de gráficos.`, { tecnico: true });
  avisos.filter((a) => /^PDF .*não consegui ler/.test(a)).forEach((a) => add('falta', 'pdf_ilegivel', 'arquivos', 'Um PDF de estudo não abriu', a, { tecnico: true }));

  const comPdf = dados.estudos.filter((e) => e.arquivo);
  const nums = (l) => lista(l.map((e) => e.numero));
  const semTemp = comPdf.filter((e) => ['t_min', 't_max', 't_media'].some((c) => vazio(e[c])));
  if (semTemp.length) add('falta', 'temperatura_ausente', 'estudos', 'Temperaturas não encontradas no PDF', `Estudo ${nums(semTemp)}.`, { comoResolver: como, tecnico: true });
  const ehVazio = (e) => /vazi/i.test(e.tipo);
  if (['termodesinfectora', 'autoclave'].includes(eq)) {
    const nome = eq === 'autoclave' ? 'F0' : 'A0';
    const sem = comPdf.filter((e) => !ehVazio(e) && vazio(e.f0));
    if (sem.length) add('falta', 'letalidade_ausente', 'estudos', `Falta o ${nome} dos estudos com carga`, `Estudo ${nums(sem)}: o PDF não traz o relatório de ${nome}.`, { comoResolver: `Exporte de novo incluindo o Relatório de ${nome}.`, tecnico: true });
  }
  if (eq === 'autoclave') {
    const sem = comPdf.filter((e) => vazio(e.p_min) || vazio(e.p_max));
    if (sem.length) add('falta', 'pressao_ausente', 'estudos', 'Falta a pressão no PDF de estatística', `Estudo ${nums(sem)}.`, { comoResolver: 'Exporte de novo incluindo a estatística de Pressão.', tecnico: true });
  }
  const temPeca = (tipo, flag) => new Set(ativos.filter((i) => i.tipo === tipo || i.info?.[flag]).map(numeroDoArquivo).filter(Boolean));
  for (const [tipo, flag, rot] of [['grafico', 'temGrafico', 'gráfico'], ['dados', 'temDados', 'lista de dados']]) {
    const tem = temPeca(tipo, flag);
    const sem = comPdf.filter((e) => !tem.has(String(e.numero)));
    if (sem.length) add('conferir', `${tipo}_ausente`, 'arquivos', `Sem PDF de ${rot} em ${sem.length} ${plural(sem.length, 'estudo', 'estudos')}`, `Estudo ${nums(sem)}. Não muda os números do relatório, mas vai nos anexos.`);
  }

  // Resultado e coerência com a ficha
  if (ficha) {
    if (!daFicha.length) add('falta', 'ficha_sem_estudos', 'dados', 'A ficha não tem nenhum estudo preenchido', 'A tabela "N° do Estudo" está vazia.', { tecnico: true });
    const semRes = daFicha.filter((e) => classificarResultado(e.resultado) === 'pendente');
    if (semRes.length) add('falta', 'resultado_ausente', 'estudos', 'Estudo sem Aprovado/Reprovado na ficha', `Estudo ${nums(semRes)}.`, { corrigirEstudos: { campo: 'resultado', numeros: semRes.map((e) => e.numero) } });
    const rep = daFicha.filter((e) => classificarResultado(e.resultado) === 'reprovado');
    if (rep.length && !meta.manuais.conclusao_manual) {
      add('falta', 'conclusao', 'dados', 'Há estudo reprovado: escreva a conclusão', `Estudo ${nums(rep)}. O texto padrão "QUALIFICADO" não se aplica.`, campo('manuais.conclusao_manual', 'Conclusão técnica', { longo: true }));
    }
    const semTipo = daFicha.filter((e) => vazio(e.tipo));
    if (semTipo.length) add('falta', 'tipo_ausente', 'estudos', 'Estudo sem Vazio/Carga na ficha', `Estudo ${nums(semTipo)}.`, { corrigirEstudos: { campo: 'tipo', numeros: semTipo.map((e) => e.numero) } });

    // data da ficha x data em que o ensaio rodou
    const pdfDe = (e) => pdfs.find((x) => (e.arquivo_id ? x.id === e.arquivo_id : x.nome === e.arquivo));
    const datas = daFicha.filter((e) => e.arquivo && pdfDe(e)?.ensaio?.data && pdfDe(e).ensaio.data !== veio(e).data);
    if (datas.length) {
      add('conferir', 'data_divergente', 'estudos', 'Data da ficha diferente da data do PDF', datas.map((e) => `Estudo ${e.numero}: ficha ${veio(e).data || 'vazia'}, PDF ${pdfDe(e).ensaio.data}`).join('; ') + '.', {
        perguntas: dosEstudos(datas, 'data', (e) => [{ valor: veio(e).data, origem: 'Ficha' }, { valor: pdfDe(e).ensaio.data, origem: 'PDF' }], { digitar: 'data' }),
        dado: 'Data do estudo', todos: { campo: 'data', valores: Object.fromEntries(datas.map((e) => [e.numero, pdfDe(e).ensaio.data])), rotulo: 'Usar as datas dos PDFs em todos' },
      });
    }
    // Vazio/Carga da ficha x PDF
    const cargas = daFicha.filter((e) => {
      const x = e.arquivo && pdfDe(e);
      if (!x || vazio(veio(e).tipo)) return false;
      const t = normalizar(`${x.ensaio?.nome || ''} ${x.ensaio?.produto || ''}`);
      const v = /\bvazi[oa]\b/.test(t), c = /\bcarga\b/.test(t);
      return v !== c && v !== ehVazio(veio(e));
    });
    if (cargas.length) add('conferir', 'tipo_divergente', 'estudos', 'Vazio/Carga da ficha não bate com o PDF', `Estudo ${nums(cargas)}.`, {
      perguntas: dosEstudos(cargas, 'tipo', (e) => [{ valor: veio(e).tipo, origem: 'Ficha' }, { valor: ehVazio(veio(e)) ? 'Carga' : 'Vazio', origem: 'PDF' }]),
      dado: 'Vazio/Carga do estudo',
    });
    // programa citado no estudo precisa existir na lista
    const daLista = (t) => acharPrograma(t, dados.programas, (x) => x.programa_nome);
    const orfaos = [...new Set(daFicha.map((e) => veio(e).programa).filter((t) => t && !naoConsta(t) && !daLista(t)))];
    // nomes com o mesmo número de programa, do jeito que a ficha escreve
    const mesmoNumero = (t, nomes) => { const ns = [...numerosDePrograma(t)]; return [...new Set(nomes.filter((n) => n && !naoConsta(n) && [...numerosDePrograma(n)].some((x) => ns.includes(x))))]; };
    const semProg = eq === 'camara' ? [] : daFicha.filter((e) => !veio(e).programa || naoConsta(veio(e).programa));
    if (semProg.length) {
      const doPdf = Object.fromEntries(semProg.map((e) => [e.numero, pdfDe(e)?.valsuite?.secaoTexto?.replace(/_/g, ' ')]).filter(([, t]) => t));
      const curtos = Object.fromEntries(semProg.map((e) => [e.numero, mesmoNumero(doPdf[e.numero], [...daFicha.map((x) => veio(x).programa), ...dados.programas.map((x) => x.programa_nome)])]));
      add('conferir', 'programa_ausente', 'estudos', 'Estudo sem programa na ficha', `Estudo ${nums(semProg)}. O resumo do relatório mostra o programa de cada estudo.`, {
        perguntas: dosEstudos(semProg, 'programa', (e) => [...curtos[e.numero].map((valor) => ({ valor, origem: 'Ficha, mesmo número de programa' })), { valor: doPdf[e.numero], origem: 'PDF' }]).map((q, i) => ({ ...q, contexto: semProg[i].arquivo })),
        dado: 'Programa do estudo',
        ...(Object.keys(doPdf).length ? { todos: { campo: 'programa', valores: Object.fromEntries(Object.entries(doPdf).map(([n, t]) => [n, curtos[n][0] || t])), rotulo: 'Usar a opção A em todos' } } : { confirmavel: 'Deixar em branco' }),
      });
    }
    if (orfaos.length && eq !== 'camara') {
      add('conferir', 'programa_desconhecido', 'dados', 'Programa do estudo não está na lista de programas da ficha', `${lista(orfaos)}. Como cada nome deve sair no resumo dos estudos?`, {
        dado: 'Programa do estudo', confirmavel: 'Manter como na ficha',
        perguntas: orfaos.map((nome) => {
          const es = daFicha.filter((e) => veio(e).programa === nome);
          const caminhos = es.map((e) => ['correcoes', 'estudos', String(e.numero), 'programa']);
          return pergunta(caminhos[0], [{ valor: nome, origem: 'como está no estudo' }, ...mesmoNumero(nome, dados.programas.map((x) => x.programa_nome)).map((valor) => ({ valor, origem: 'lista de programas da ficha' }))], { rotulo: nome, contexto: `Estudo ${nums(es)}`, tambem: caminhos.slice(1) });
        }),
      });
    }
  }

  // ---------- Critérios de aceitação ----------
  if (['termodesinfectora', 'autoclave'].includes(eq)) {
    const folga = eq === 'autoclave' ? 3 : 5;
    const faixa = eq === 'autoclave' ? 2 : 4;
    const fora = [];
    const vistos = new Set();
    for (const e of comPdf) {
      if (classificarResultado(e.resultado) === 'reprovado') continue;
      const alvos = [...new Set(dados.programas.map((x) => num(x.programa_temperatura)))];
      const doEstudo = acharPrograma(e.programa, dados.programas, (x) => x.programa_nome);
      const alvo = doEstudo ? num(doEstudo.programa_temperatura) : alvos.length === 1 ? alvos[0] : null;
      const [a, b] = [num(e.t_min), num(e.t_max)];
      if (alvo === null || a === null || b === null) continue;
      const primeiro = !vistos.has(ehVazio(e) ? 'v' : 'c');
      vistos.add(ehVazio(e) ? 'v' : 'c');
      const m = [];
      if (a < alvo) m.push(`mínima ${e.t_min} abaixo de ${alvo} °C`);
      if (b > alvo + folga) m.push(`máxima ${e.t_max} acima de ${alvo + folga} °C`);
      if ((eq === 'autoclave' || (!ehVazio(e) && !primeiro)) && b - a > faixa + 1e-9) m.push(`diferença de ${(b - a).toFixed(2).replace('.', ',')} °C (máx. ${faixa})`);
      if (eq === 'termodesinfectora' && !ehVazio(e) && num(e.f0) !== null && num(e.f0) < 10) m.push(`A0 de ${e.f0}, abaixo de 10 minutos`);
      if (m.length) fora.push(`Estudo ${e.numero}: ${m.join('; ')}`);
    }
    if (fora.length) add('conferir', 'criterio', 'estudos', 'Valor fora do critério de aceitação em estudo não reprovado', `${fora.join('. ')}.`);
  }

  // Critério por faixa: o do próprio PDF ou, sem ele, o da ficha
  if (['camara', 'peroxido'].includes(eq)) {
    const deTexto = (c) => (dados[`criterio_${c}_min`] ? [num(dados[`criterio_${c}_min`]), num(dados[`criterio_${c}_max`])] : null);
    const fora = [];
    for (const e of comPdf) {
      if (classificarResultado(e.resultado) === 'reprovado' || /^Simulação/.test(e.programa)) continue;
      const x = pdfs.find((q) => (e.arquivo_id ? q.id === e.arquivo_id : q.nome === e.arquivo));
      const f = x?.valsuite?.limites || (eq === 'peroxido' ? deTexto(ehVazio(e) ? 'vazio' : 'carga') : null);
      const [a, b] = [num(e.t_min), num(e.t_max)];
      if (f && a !== null && b !== null && (a < f[0] || b > f[1])) fora.push(`Estudo ${e.numero}: ${e.t_min} a ${e.t_max}, critério ${f.join(' a ').replace(/\./g, ',')} °C`);
      else if (/n[ãa]o|reprov|negad/i.test(x?.valsuite?.resultadoLimite || '')) fora.push(`Estudo ${e.numero}: o PDF diz "${x.valsuite.resultadoLimite}"`);
    }
    if (fora.length) add('conferir', 'criterio', 'estudos', 'Valor fora do critério de aceitação em estudo não reprovado', `${fora.join('. ')}.`);
    avisos.filter((a) => /^Critério:/.test(a)).forEach((a) => decidir('criterio_divergente', 'Critério da ficha diferente do usado no PDF', a.replace(/^Critério: a/, 'A'), pergunta('manuais.criterio_faixas', (dados.criterio_opcoes || []).map((valor, i) => ({ valor, origem: ['Ficha', 'PDF'][i] })), { digitar: 'faixa' })));
  }
  if (eq === 'camara') {
    if (ficha && !dados.criterios?.length && vazio(dados.criterios_aceitacao_texto)) add('falta', 'criterio_ausente', 'dados', 'Falta o critério de aceitação', 'Nem a ficha nem os PDFs trazem a faixa de temperatura.', campo('manuais.criterios_aceitacao_texto', 'Critérios de aceitação', { longo: true }));
    const semHora = [...(dados.estudos_24h || []), ...(dados.aberturas || []), ...(dados.quedas || [])].filter((e) => Object.values(e).includes('-'));
    if (semHora.length) add('falta', 'marcador_ausente', 'estudos', 'Falta horário ou fase no PDF', `Estudo ${lista(semHora.map((e) => e.numero))}: os quadros de 24 h, porta e energia usam os marcadores de tempo e a estatística de cada fase.`, { comoResolver: 'No ValSuite, inclua todos os marcadores (início, abertura/queda, primeiro sensor a sair, fechamento/restabelecimento, último a retornar, estabilizado, fim) e as três estatísticas, e exporte de novo.', tecnico: true });
    if (dados.tem_umidade) add('conferir', 'umidade', 'dados', 'Os PDFs trazem umidade', 'O programa ainda não lê umidade: preencha os valores de UR no Word depois de gerar.');
  }
  if (eq === 'peroxido') {
    if (ficha && !['vazio', 'carga'].every((c) => dados[`criterio_${c}_min`])) add('falta', 'criterio_ausente', 'dados', 'Falta a faixa de temperatura do critério', 'Nem a ficha (critérios de aceitação) nem os PDFs trazem a faixa.', { comoResolver: 'Preencha na ficha, por exemplo "38°C a 71°C".', tecnico: true });
    add('conferir', 'modelo_peroxido', 'dados', 'Confira os textos do modelo de peróxido', `Adaptei o modelo de vapor: tirei estanqueidade, Bowie & Dick, F0 e pressão.${(dados.normas || []).some((n) => /17665/.test(n.norma)) ? ' A ficha cita a ISO 17665, que é de esterilização a vapor.' : ''}`);
  }

  // ---------- A0 ----------
  const minimosF0 = new Map();
  for (const x of eq === 'autoclave' ? pdfs : []) {
    const d = x.estatisticasGlobais?.letalidadeDetalhe;
    if (d?.tipo === 'F0' && d.minimoExigido) minimosF0.set(d.minimoExigido, [...(minimosF0.get(d.minimoExigido) || []), numeroDoArquivo({ nome: x.nome, info: { ensaio: x.ensaio } })]);
  }
  if (minimosF0.size > 1) {
    decidir('f0_minimo', 'F0 mínimo diferente entre os PDFs', 'Qual F0 mínimo requerido vai no relatório, em minutos?', pergunta('manuais.f0_minimo_requerido', [...minimosF0].map(([v, ns]) => ({ valor: v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 }), origem: `PDF do estudo ${lista(ns)}` }))), { dado: 'F0 mínimo requerido' });
  }
  avisos.filter((a) => /^Estudo .*A0 de/.test(a)).forEach((a) => add('conferir', 'a0_unidade', 'estudos', 'Confira a unidade do A0', a));
  if (eq === 'termodesinfectora' && comPdf.some((e) => !ehVazio(e))) {
    const limites = pdfs.map((x) => ({ n: numeroDoArquivo({ nome: x.nome, info: { ensaio: x.ensaio } }), v: x.estatisticasGlobais?.letalidadeDetalhe?.temperaturaMinima })).filter((x) => x.v !== null && x.v !== undefined);
    const informado = meta.manuais.a0_temperatura_minima;
    const c = campo('manuais.a0_temperatura_minima', 'Contar o A0 a partir de (°C)', { sugestao: dados.a0_temperatura_minima?.startsWith('[') ? '' : dados.a0_temperatura_minima });
    const br = (v) => String(v).replace('.', ',');
    const distintosA0 = [...new Set(limites.map((x) => x.v))];
    if (distintosA0.length > 1) {
      const opcoes = distintosA0.map((v) => ({ valor: br(v), rotulo: `${br(v)} °C`, origem: `PDF do estudo ${lista(limites.filter((x) => x.v === v).map((x) => x.n))}` }));
      decidir('a0_limite', 'Os PDFs contam o A0 a partir de temperaturas diferentes', `Lido dos PDFs: ${distintosA0.map((v) => `${br(v)} °C (estudo ${lista(limites.filter((x) => x.v === v).map((x) => x.n))})`).join('; ')}. Qual vai escrita no relatório? Os valores de A0 continuam os dos PDFs.`, pergunta('manuais.a0_temperatura_minima', opcoes));
    } else if (!limites.length && !informado) {
      add('falta', 'a0_limite', 'dados', 'Falta a temperatura a partir da qual o A0 conta', 'Os PDFs dos estudos não trazem esse limite.', c);
    } else if (!informado) {
      if (distintosA0[0] !== 80) {
        add('conferir', 'a0_limite', 'dados', 'Confira a temperatura a partir da qual o A0 conta', `Lido dos PDFs: ${br(distintosA0[0])} °C em todos os estudos. O modelo antigo do relatório dizia 80 °C. Vou escrever ${dados.a0_temperatura_minima} °C.`, c);
      }
    } else if (limites.some((x) => x.v !== Number(String(informado).replace(',', '.')))) {
      add('conferir', 'a0_limite', 'dados', 'O limite do A0 informado é diferente do usado no cálculo', `Você informou ${informado} °C, mas os PDFs calcularam a partir de ${lista([...new Set(limites.map((x) => br(x.v)))])} °C. Os valores de A0 continuam os dos PDFs.`, c);
    }
  }

  // ---------- Campos obrigatórios ----------
  const obrig = [
    ['numero_relatorio', 'Número do relatório'], ['cliente_nome', 'Cliente'], ['cliente_endereco', 'Endereço do cliente'],
    ['equipamento_nome', 'Nome do equipamento'], ['equipamento_fabricante', 'Fabricante'], ['equipamento_modelo', 'Modelo'],
    ['equipamento_serie', 'Número de série'], ['equipamento_tag', 'TAG'], ['equipamento_ano', 'Ano de fabricação'], ['equipamento_local', 'Local de instalação'],
    ['ambiente_temperatura', 'Temperatura ambiente'], ['ambiente_umidade', 'Umidade relativa'],
    ['sistema_validador', 'Sistema validador'],
  ];
  if (eq === 'autoclave') obrig.push(['f0_minimo_requerido', 'F0 mínimo requerido (minutos)'], ['transdutor_pressao', 'Transdutor de pressão'], ['calibracao_transdutor', 'Certificado do transdutor']);
  const manuais = new Set(['cliente_endereco', 'sistema_validador', 'f0_minimo_requerido', 'transdutor_pressao', 'calibracao_transdutor']);
  for (const [tag, rot] of obrig) {
    if (tag === 'f0_minimo_requerido' && minimosF0.size > 1) continue; // já é uma pergunta
    if (!vazio(dados[tag]) && dados[tag] !== 'LXXTXXL2026-XXX') continue;
    if (!ficha && !manuais.has(tag)) continue; // sem ficha, um aviso só já basta
    const enderecos = tag === 'cliente_endereco' ? enderecosDoCliente(meta.achados?.enderecos, dados.cliente_nome) : [];
    if (enderecos.length > 1) {
      add('falta', 'campo_cliente_endereco', 'dados', 'Endereço do cliente: os arquivos trazem mais de um', 'Escolha qual vai no relatório ou digite outro.', { perguntas: [pergunta('manuais.cliente_endereco', enderecos)], dado: rot });
      continue;
    }
    const daOrdem = tag === 'cliente_endereco' && meta.achados?.enderecos?.find((e) => e.origem === 'Ordem de serviço');
    const c = campo(`${manuais.has(tag) ? 'manuais' : 'correcoes.campos'}.${tag}`, rot, daOrdem ? { sugestao: daOrdem.valor, origem: `Ordem de serviço de ${daOrdem.nomes[0] || 'outro cliente'}` } : {});
    add('falta', `campo_${tag}`, 'dados', `Falta: ${rot}`, tag === 'cliente_endereco' ? (daOrdem ? `A ordem de serviço traz um endereço, mas para "${daOrdem.nomes[0] || 'cliente sem nome'}".` : 'Nenhum arquivo do zip traz o endereço.') : 'Não está preenchido na ficha.', c);
  }
  if (ficha && !dados.aprovadores?.length) add('falta', 'aprovador', 'dados', 'Falta o responsável pela aprovação no cliente', 'Não está preenchido na ficha.', campo('correcoes.campos.aprovador1_nome', 'Nome do responsável'));

  // ---------- Certificado do validador ----------
  const certs = doTipo('certificado_validador');
  const numerosCert = [...new Set(certs.map((c) => c.info.numero))];
  if (vazio(dados.certificado_validador)) {
    if (numerosCert.length > 1) {
      add('falta', 'certificado_multiplo', 'arquivos', 'Vieram certificados de mais de um validador', 'Escolha o do validador usado neste ensaio.', { escolha: 'certificado_validador', opcoes: certs.map((c) => ({ id: c.id, nome: `${c.info.numero} · ${c.info.fabricante || ''} ${c.info.modelo || ''} · ${c.info.identificacao || ''}`, pasta: c.nome })), ...campo('manuais.certificado_validador', 'Ou digite o número do certificado') });
    } else {
      add('falta', 'certificado_ausente', 'arquivos', 'Falta: certificado de calibração do validador', 'Não veio no zip.', { comoResolver: 'Inclua o PDF do certificado no zip ou digite o número.', ...campo('manuais.certificado_validador', 'Número do certificado') });
    }
  }
  const usados = (meta.certificados || []).map((u) => ({ ...certs.find((c) => c.id === u.id), comProva: u.comProva })).filter((c) => c.info && String(dados.certificado_validador).includes(c.info.numero));
  if (usados.length > 1) add('conferir', 'certificado_varios', 'dados', `Usei ${usados.length} certificados do validador`, `${lista([...new Set(usados.map((c) => c.info.numero))])}: todos citam o validador ou sensores usados nos estudos.`);
  for (const cert of ficha ? usados : []) {
    if (!cert.comProva && meta.identidade?.validador.length) {
      add('conferir', 'certificado_divergente', 'dados', 'O certificado pode não ser do validador usado', `O certificado ${cert.info.numero} não cita o número de série do validador nem os sensores dos estudos.`);
    }
    const tc = dataTs(cert.info.data);
    const ts = dados.estudos.map((e) => dataTs(e.data)).filter(Boolean);
    if (tc && ts.length) {
      if (tc > Math.min(...ts)) add('conferir', 'certificado_data', 'dados', 'Validador calibrado depois do início dos estudos', `Calibração em ${cert.info.data}.`);
      else if (Math.max(...ts) - tc > 366 * 864e5) add('conferir', 'certificado_data', 'dados', 'Certificado do validador com mais de 12 meses', `Calibração em ${cert.info.data}.`);
    }
  }

  // ---------- Insumos ----------
  const fotos = doTipo('foto');
  const verFotos = fotos.length ? ` Há ${fotos.length} fotos no zip para consultar.` : '';
  if (['termodesinfectora', 'ultrassonica'].includes(eq)) {
    const ins = Array.isArray(meta.manuais.insumos) ? meta.manuais.insumos : [];
    const incompletos = ins.filter((i) => ['nome', 'fabricante', 'lote', 'validade'].some((k) => vazio(i?.[k])));
    if (!ins.length) add('falta', 'insumos', 'dados', 'Preencha os insumos usados', `Indicadores de limpeza e detergentes, com fabricante, lote e validade. Eles só aparecem nas fotos dos rótulos.${verFotos}`, { insumos: true });
    else if (incompletos.length) add('falta', 'insumos', 'dados', 'Insumo incompleto', `${lista(incompletos.map((i) => i.nome || 'sem nome'))}: falta fabricante, lote ou validade.${verFotos}`, { insumos: true });
    if (!meta.manuais.testes_limpeza) add('falta', 'testes_limpeza', 'dados', 'Marque os testes de limpeza feitos', 'Só os marcados entram no item 5.3 do relatório.', { testes: true });
    if (ficha && eq === 'termodesinfectora') {
      const semMat = dados.programas.filter((x) => vazio(x.programa_material));
      semMat.forEach((x) => add('falta', `material_${compacto(x.programa_nome)}`, 'dados', `Falta: material lavado no programa ${x.programa_nome}`, 'Não encontrei no Anexo A nem nos PDFs.', campo(['manuais', 'materiais', x.programa_nome], 'Material lavado')));
    }
  }
  const grupos = ['autoclave', 'peroxido'].includes(eq)
    ? [['indicador_micro', 'Indicador microbiológico', ['fabricante', 'modelo', 'lote', 'validade']], ['integrador_quimico', 'Integrador químico', ['fabricante', 'modelo', 'lote', 'validade']]]
    : [];
  for (const [pref, rot, campos] of grupos) {
    for (const c of campos) if (vazio(dados[`${pref}_${c}`])) add('falta', `campo_${pref}_${c}`, 'dados', `Falta: ${rot} (${c})`, `Consulte a foto do rótulo.${verFotos}`, campo(`manuais.${pref}_${c}`, `${rot}: ${c}`));
  }
  if (eq === 'ultrassonica' && vazio(dados.material_lavado)) add('falta', 'campo_material_lavado', 'dados', 'Falta: material lavado', 'Não está na ficha.', campo('manuais.material_lavado', 'Material lavado'));

  const anexos = anexosDe(meta).map((a) => meta.itens.find((i) => i.id === a.id)?.info).filter(Boolean);
  const somar = (k) => anexos.reduce((n, a) => n + (Number(a[k]) || 0), 0);
  const anexo = { fotosVazias: somar('fotosVazias'), etiquetasSoltas: somar('etiquetasSoltas'), temVazio: anexos.some((a) => a.temVazio) };
  // Programa com carga que não aparece em nenhum Anexo A
  const noAnexo = new Set(anexos.flatMap((a) => a.cargas || []).flatMap((c) => [...numerosDePrograma(`${c.programa} | ${c.material}`), ...(/^\W*p?\W*0*\d{1,3}\W*$/i.test(c.programa) ? [String(num(c.programa.match(/\d+/)[0]))] : [])]));
  if (noAnexo.size && ficha) {
    const semPosicao = new Map();
    const progDe = (e) => veio(e).programa || e.programa; // a pergunta não muda se ela trocar o nome do programa
    for (const e of daFicha.filter((x) => !ehVazio(x))) {
      const ns = [...numerosDePrograma(progDe(e))];
      if (ns.length && !ns.some((n) => noAnexo.has(n))) semPosicao.set(progDe(e), [...(semPosicao.get(progDe(e)) || []), e.numero]);
    }
    if (semPosicao.size) {
      const doAnexo = [...new Map(anexos.flatMap((a) => a.cargas || []).map((c) => [`${c.programa}|${c.material}`, c])).values()];
      const parecido = (nome, c) => (parteDoNome(nome) && [c.programa, c.material].some((t) => parteDoNome(t) === parteDoNome(nome)) ? 0 : 1);
      const perguntas = [...semPosicao].map(([nome, ns]) => pergunta(['escolhas', 'cargas', nome], [
        ...[...doAnexo].sort((a, b) => parecido(nome, a) - parecido(nome, b)).map((c) => ({ valor: `Mesma carga do programa ${c.programa}`, origem: c.material })),
        { valor: FALTA_NO_ANEXO, rotulo: 'Falta no Anexo A', origem: 'vou pedir ao técnico' },
      ], { rotulo: nome, contexto: `Estudo ${lista(ns)}` }));
      const falta = perguntas.filter((q) => q.atual === FALTA_NO_ANEXO);
      add(falta.length ? 'falta' : 'conferir', 'anexo_programa_ausente', 'arquivos', 'Programa sem posição dos sensores no Anexo A', falta.length
        ? `Falta a posição dos sensores de ${lista(falta.map((q) => q.rotulo))}.`
        : `${[...semPosicao].map(([p2, ns]) => `${p2} (estudo ${lista(ns)})`).join('; ')}. Qual carga foi usada? A resposta fica guardada aqui e não muda o texto do relatório.`, { dado: 'Carga e posição dos sensores', arquivos: daFicha.filter((e) => semPosicao.has(progDe(e))).map((e) => e.arquivo), perguntas, ...(falta.length ? { tecnico: true, comoResolver: 'Peça ao técnico o Anexo A com essas cargas e troque o zip.' } : {}) });
    }
  }
  if (anexo.fotosVazias) add('conferir', 'anexo_foto_vazia', 'arquivos', 'O Anexo A tem espaço de foto sem foto', `${anexo.fotosVazias} no arquivo. Tirei do relatório. Se faltou uma foto, cole no Anexo A e envie de novo.`);
  if (anexo.etiquetasSoltas) add('conferir', 'anexo_etiquetas', 'arquivos', 'O Anexo A tem etiquetas de sensor fora da foto', 'Estão abaixo do quadro da foto e podem empurrar a "Obs." para outra página. Se não são usadas, apague do Anexo A.');
  if (ficha && anexo.temVazio && daFicha.length && !daFicha.some(ehVazio)) add('conferir', 'anexo_vazio', 'arquivos', 'O Anexo A mostra câmara vazia, mas não há estudo vazio', 'Se essa parte tiver foto, vai para o relatório como está no Anexo; sem foto, ela sai. Se não se aplica, tire do arquivo.');

  // ---------- Coerência geral ----------
  if (ficha) {
    // O que os arquivos dizem, sem a resposta da pessoa
    const arq = (tag) => (vazio(original[tag]) || original[tag] === 'LXXTXXL2026-XXX' ? dados[tag] : original[tag]);
    const caminhoDe = (tag) => `${CAMPOS[tag]?.origem === 'manual' ? 'manuais' : 'correcoes.campos'}.${tag}`;
    const nomeDe = (tag) => ROTULOS_DIFERENCA[tag] || CAMPOS[tag]?.rotulo || tag;
    const conflitos = new Map(); // um item por campo, com todas as opções achadas
    const divergiu = (tag, codigo, titulo, opcoes) => {
      if (!conflitos.has(tag)) conflitos.set(tag, { codigo, titulo, opcoes: codigo.startsWith('fichas_') ? [] : [{ valor: arq(tag), origem: vazio(original[tag]) && limpo(ler(meta.ajustes, caminhoDe(tag))) ? 'O que você digitou' : 'Ficha' }] });
      conflitos.get(tag).opcoes.push(...opcoes);
    };
    for (const d of diferencas.filter((x) => x.tag)) {
      const mais = (i) => (d.mais ? { mais: Object.entries(d.mais[i]).map(([t, v]) => [['correcoes', 'campos', t], v]), detalhe: Object.values(d.mais[i]).filter(Boolean).join(', ') } : {});
      divergiu(d.tag, `fichas_diferem_${d.tag}`, `${nomeDe(d.tag)}: as duas fichas dizem coisas diferentes`, [d.usado, d.outro].map((valor, i) => ({ valor, origem: d.origens?.[i] || `Ficha ${i + 1}`, ...mais(i) })));
    }
    const raiz = `${meta.zipNome} ${meta.itens[0]?.pasta.split('/')[0] || ''}`;
    const rel = raiz.match(/L\d{2}T\d{2}L\d{4}-\d+/i)?.[0];
    if (rel && !vazio(dados.numero_relatorio) && compacto(rel) !== compacto(arq('numero_relatorio'))) {
      divergiu('numero_relatorio', 'relatorio_divergente', 'Número do relatório da ficha diferente do nome do zip', [{ valor: rel, origem: 'Nome do zip' }]);
    }
    const nomes = [raiz, ...pdfs.map((x) => x.ensaio?.nome || x.nome), ...originais.map((i) => i.nome)];
    const achar = (re) => [...new Set(nomes.map((n) => n.replace(/_/g, ' ').match(re)?.[1]).filter(Boolean))];
    const series = achar(/\bNS\s*([A-Z0-9][A-Z0-9.]*\d)/i).filter((x) => compacto(x) !== compacto(arq('equipamento_serie')));
    if (series.length) divergiu('equipamento_serie', 'serie_divergente', 'Número de série não bate', series.map((valor) => ({ valor, origem: 'Nome dos arquivos' })));
    else if (!vazio(dados.equipamento_serie) && !meta.correcoes?.campos?.equipamento_serie && !achar(/\bNS\s*([A-Z0-9][A-Z0-9.]*\d)/i).length) {
      add('conferir', 'serie_foto', 'dados', 'Confira o número de série com a foto da placa', `Ficha: ${dados.equipamento_serie}. Nenhum outro arquivo confirma esse número.${verFotos}`, campo('correcoes.campos.equipamento_serie', 'Número de série', { valor: dados.equipamento_serie }));
    }
    const tags = achar(/\bTAG\.?\s*([A-Z0-9][A-Z0-9\-]*\d)/i).filter((x) => compacto(x) !== compacto(arq('equipamento_tag')));
    if (tags.length) divergiu('equipamento_tag', 'tag_divergente', 'TAG não bate', tags.map((valor) => ({ valor, origem: 'Nome dos arquivos' })));
    for (const [tag, c] of conflitos) decidir(c.codigo, c.titulo, 'Escolha qual vai no relatório ou digite outro.', pergunta(caminhoDe(tag), c.opcoes), { dado: nomeDe(tag) });
    const amb = num(dados.ambiente_temperatura);
    if (amb !== null && (amb < 10 || amb > 35)) add('conferir', 'ambiente', 'dados', 'Temperatura ambiente fora do normal', `A ficha diz ${dados.ambiente_temperatura}.`, campo('correcoes.campos.ambiente_temperatura', 'Temperatura ambiente', { valor: dados.ambiente_temperatura }));
    const naoFecha = fichasLidas.filter((f) => f.quantidade && f.quantidade !== f.estudos);
    if (naoFecha.length) add('conferir', 'quantidade', 'dados', 'Quantidade de estudos da ficha não fecha', naoFecha.map((f) => `${variasFichas ? `${f.nome}: diz` : 'Diz'} ${f.quantidade}, mas a tabela tem ${f.estudos}.`).join(' '));
    for (const d of diferencas.filter((x) => x.programa)) {
      decidir(`fichas_programa_${compacto(d.programa)}`, `Programa ${d.programa}: as fichas trazem valores diferentes`, 'Qual vai na tabela de programação do relatório?', pergunta(['escolhas', 'programas', d.programa], [...d.opcoes, { valor: 'todos', rotulo: 'Os dois', origem: 'cada um em uma linha' }], { digitar: false }));
    }
  }

  // Troca de sensor no meio do ensaio
  const canais = pdfs.filter((x) => x.valsuite?.sensores?.length).map((x) => ({ n: numeroDoArquivo({ nome: x.nome, info: { ensaio: x.ensaio } }), s: x.valsuite.sensores }));
  const xval = pdfs.map((x) => ({ n: numeroDoArquivo({ nome: x.nome, info: { ensaio: x.ensaio } }), s: (x.linhasTexto.find((l) => /^Date & Time\s+Action/i.test(l)) || '').match(/#\d+/g)?.filter((c) => ![21, 22].includes(Number(c.slice(1)) % 100)) || [] })).filter((x) => x.s.length);
  const serie = canais.length ? canais : xval;
  if (serie.length > 1) {
    const base = serie[0].s;
    const mud = serie.map((x) => ({ n: x.n, entrou: x.s.filter((c) => !base.includes(c)), saiu: base.filter((c) => !x.s.includes(c)) })).filter((x) => x.entrou.length || x.saiu.length);
    if (mud.length) {
      const g = new Map();
      for (const m of mud) { const k = [m.entrou.length && `entrou ${lista(m.entrou)}`, m.saiu.length && `saiu ${lista(m.saiu)}`].filter(Boolean).join(', '); g.set(k, [...(g.get(k) || []), m.n]); }
      add('conferir', 'sensor_trocado', 'estudos', 'Sensor diferente em parte dos estudos', `${[...g].map(([k, n]) => `Estudo ${lista(n)}: ${k}`).join('. ')}. Confira se os Comentários explicam a troca.`, { ...campo('correcoes.campos.comentarios', 'Comentários do relatório', { valor: dados.comentarios, longo: true }), dado: 'Troca de sensor' });
    }
  }

  // ---------- Arquivos ----------
  for (const r of meta.recusados || []) add('conferir', 'arquivo_recusado', 'arquivos', 'Arquivo do zip não foi aberto', `${r.nome}: ${r.motivo}`);
  const desc = uteis.filter((i) => i.tipo === 'desconhecido');
  desc.forEach((i) => add('conferir', 'arquivo_desconhecido', 'arquivos', 'Arquivo que não reconheci', `${i.nome}: ${i.motivo || ''}`));
  const rep = uteis.filter((i) => i.reprovado);
  if (rep.length) add('conferir', 'reprovados', 'arquivos', 'Há arquivos em pasta de reprovados', `${lista(rep.map((i) => i.nome))}. Não entraram no relatório.`);
  const finais = meta.itens.filter((i) => i.tipo === 'relatorio_final');
  if (finais.length) add('info', 'relatorio_final', 'arquivos', 'Relatório pronto dentro do zip', `${lista(finais.map((i) => i.nome))}. Não foi usado como fonte.`);

  // Com quem tirar a dúvida: quem rodou o ensaio, segundo o próprio PDF.
  for (const x of p) {
    const dado = x.dado || x.campo?.rotulo || (x.perguntas || x.tecnico || /^(insumos|estatistica|pdf_)/.test(x.codigo) ? x.titulo.replace(/^Falta: |\?$/g, '') : '');
    if (!dado || /^(conclusao|conflito_|equipamento)/.test(x.codigo)) continue;
    const nums2 = (x.perguntas || []).filter((q) => q.caminho[1] === 'estudos').map((q) => q.caminho[2]);
    const arquivos = new Set(dados.estudos.filter((e) => nums2.includes(String(e.numero))).map((e) => e.arquivo).concat(x.arquivos || []));
    x.validarCom = `Talvez seja necessário validar com ${nomesDosTecnicos(meta, pdfs.filter((q) => arquivos.has(q.nome)), pdfs)} sobre o dado "${dado}".`;
  }

  const ordem = { falta: 0, conferir: 1, info: 2 };
  return p.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}

module.exports = { levantarPendencias, tecnicosDosPdfs };
