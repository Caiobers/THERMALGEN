// Duas fichas e dois Anexos A que se completam no mesmo relatório. Dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const ExcelJS = require('exceljs');
const PizZip = require('pizzip');
const cfg = require('../src/config');
const { montarDados, numeroDoEstudo } = require('../src/mapping');
const { levantarPendencias } = require('../src/ingestao/pendencias');
const { levarEscolhas } = require('../src/ingestao/troca');
const { impressao } = require('../src/gerado');
const { rodarPython } = require('../src/python');

const utc = (d) => { const [a, b, c] = d.split('/').map(Number); return Date.UTC(c, b - 1, a); };
const ficha = (nome, celulas) => ({
  nome, abas: ['F'],
  grade: Object.entries(celulas).filter(([, v]) => v !== '').map(([endereco, valor]) => ({
    aba: 'F', endereco, coluna: endereco.charCodeAt(0) - 64, linha: Number(endereco.slice(1)), valor,
    ...(/^\d\d\/\d\d\/\d{4}$/.test(valor) ? { data: utc(valor) } : {}),
  })),
});
const comCodigos = (estudos, mais = {}) => {
  const c = { B58: 'N° do Estudo', ...mais };
  [['ID-001', 'Número do relatório', 'L01T01L2026-01'], ['CL-001', 'Cliente', 'Hospital Um'], ['EQ-001', 'Equipamento', 'Autoclave Horizontal'], ['EQ-004', 'Série', 'S-1'], ['EN-002', 'Umidade', '52'], ['IN-004', 'Transdutor', 'T-10'], ['PR-001-01', 'Programa', '03']]
    .forEach(([a, b, v], i) => Object.assign(c, { [`A${i + 5}`]: a, [`B${i + 5}`]: b, [`C${i + 5}`]: v }));
  estudos.forEach(([n, prog, tipo, res, data], i) => Object.assign(c, { [`B${59 + i}`]: n, [`C${59 + i}`]: prog, [`D${59 + i}`]: tipo, [`E${59 + i}`]: res, [`F${59 + i}`]: data }));
  return ficha('Ficha A.xlsx', c);
};
const semCodigos = (estudos, mais = {}) => {
  const c = { A4: 'Número do relatório', C4: 'L01T01L2026-01', A6: 'Cliente', C6: 'Hospital Um', A16: 'Nome do equipamento', C16: 'Autoclave Horizontal', A19: 'Número de série', C19: 'N/A', A25: 'Umidade relativa (%)', C25: '62',
    A29: 'Nome do programa', A30: '17-Liquidos', C30: '121', D30: '15', A44: 'Patrimônio e NS do Transdutor de Pressão', B44: 'Patrimônio e NS do Transdutor de Pressão', C44: 'T-20', A47: 'N° do Estudo', C46: estudos.length, ...mais };
  estudos.forEach(([n, prog, data, tipo, res], i) => Object.assign(c, { [`A${48 + i}`]: n, [`B${48 + i}`]: prog, [`C${48 + i}`]: data, [`D${48 + i}`]: tipo, [`E${48 + i}`]: res }));
  return ficha('Ficha B.xlsx', c);
};
const pdf = (nome, data, produto, secao, min, p = [2.1, 2.2, 2.15]) => ({
  id: `id-${nome}`, nome, matriz: [], fases: [], linhasTexto: [], ensaio: { nome: 'NN_Autoclave', data, produto }, valsuite: { secaoTexto: secao },
  estatisticasGlobais: { temperatura: { min, max: 123, media: 122 }, pressao: { min: p[0], max: p[1], media: p[2] }, letalidade: null },
});
const PDFS = () => [
  pdf('01_Vazio_01_Prog_03.pdf', '16/11/2026', 'Autoclave | Câmara Vazia 01', 'Programa 03', 121.01, [2.1356, 2.2681, 2.18]),
  pdf('02_Vazio_02_Prog_03.pdf', '17/11/2026', 'Autoclave | Câmara Vazia 02', 'Programa 03', 121.02),
  pdf('03_Carga_01_Prog_15.pdf', '27/11/2026', 'Autoclave | Carga 01 Inox', 'Programa 15', 121.03),
  pdf('04_Autoclave.pdf', '14/12/2026', 'Autoclave | 17 - Liquidos (Meios)', '121°C / 15 Minutos', 121.04),
  pdf('05_Autoclave.pdf', '14/12/2026', 'Autoclave | 17 - Liquidos (Meios)', '121°C / 15 Minutos Carga 2/2', 121.05),
];
const A = (mais) => comCodigos([
  ['1', 'Prog 03 Inst 01', 'Vazio', 'Aprovado', '16/11/2026'], ['2', 'Prog 03 Inst 01', 'Vazio', 'Aprovado', '16/11/2026'],
  ['3', '', '', '', ''], ['Estudo 3', '', 'Carga', 'Reprovado', ''], ['Estudo 4', '', 'Carga', 'Aprovado', ''],
  ['Comentários Gerais', 'Comentários Gerais', 'Comentários Gerais', '', ''], ['Bioindicador lote 7', 'texto', 'texto', 'texto', ''],
], mais);
const B = (mais) => semCodigos([['1', '17-Liquidos', '14/12/2026', 'Carga', 'Aprovado'], ['2', '17-Liquidos', '14/12/2026', 'Carga', 'Aprovado']], mais);
const juntar = (fichas, pdfs = PDFS(), mais = {}) => montarDados({ fichas, pdfs, equipamentoId: 'autoclave', ...mais });
const resumo = (r) => r.dados.estudos.map((e) => `${e.numero}<${e.ficha || ''}/${e.numero_ficha || ''}:${e.arquivo.slice(0, 2)}`);

test('número repetido nas duas fichas: vale data, programa e carga', () => {
  // a ordem em que as fichas chegam não muda nada
  for (const fichas of [[A(), B()], [B(), A()]]) {
    const r = juntar(fichas);
    assert.deepEqual(resumo(r), ['1<1/1:01', '2<1/2:02', '3<1/3:03', '4<2/1:04', '5<2/2:05']);
    assert.equal(r.dados.estudos[3].t_min, '121,04ºC');
    assert.equal(r.dados.estudos[3].data, '14/12/2026');
    assert.equal(r.dados.estudos[2].resultado, 'Reprovado');
    assert.deepEqual(r.ligacao.duvidas, []);
    assert.deepEqual(r.ligacao.porOrdem.map((x) => [x.ficha, x.numero_ficha, x.pdf.nome]), [[2, '1', '04_Autoclave.pdf'], [2, '2', '05_Autoclave.pdf']]);
    assert.deepEqual(r.semProgramaNemData, ['3']);
    assert.ok(r.avisos.some((a) => /fora do ensaio: 4 da ficha 1/.test(a)), 'a linha 4 da primeira ficha é resto do formulário');
    assert.equal(r.dados.data_ensaio, '16/11/2026 à 14/12/2026');
  }
});

test('uma ficha só: PDFs de outra rodada com o mesmo número não entram no lugar errado', () => {
  const r = juntar([B()]);
  const ligados = r.dados.estudos.filter((e) => e.programa).map((e) => e.arquivo);
  assert.deepEqual(ligados, ['04_Autoclave.pdf', '05_Autoclave.pdf']);
  assert.deepEqual(r.dados.estudos.filter((e) => !e.programa).map((e) => e.numero), ['1', '2', '3'], 'os outros aparecem sem ficha');
});

test('uma ficha só: linhas depois das em branco são lidas, e o resto do formulário não', () => {
  const r = juntar([A()], PDFS().slice(0, 3));
  assert.deepEqual(r.dados.estudos.map((e) => [e.numero, e.arquivo.slice(0, 2), e.resultado]), [['1', '01', 'Aprovado'], ['2', '02', 'Aprovado'], ['3', '03', 'Reprovado']]);
});

test('número do programa na ficha, no PDF e no Anexo A', () => {
  const { numerosDePrograma } = require('../src/ligacao');
  const casos = { 'Prog 03 Inst 01': '3', '17-Liquidos': '17', '17 - Liquidos (Meios)': '17', '02 Uniformes': '2', '15  Instrumental 3': '15', '121°C / 15 Minutos': '', '15 min': '' };
  for (const [t, n] of Object.entries(casos)) assert.equal([...numerosDePrograma(t)].join(), n, t);
});

test('Vazio depois de Carga: os quadros do Word não se juntam', () => {
  const { gerarRelatorio } = require('../src/gerador');
  const est = (numero, f0) => ({ numero, tipo: f0 ? 'Carga' : 'Vazio', t_min: '1', t_max: '2', t_media: '3', p_min: '1', p_max: '2', p_media: '3', f0, resultado: 'Aprovado', fases: [] });
  const { prepararParaTemplate } = require('../src/finalizar');
  for (const eq of ['autoclave', 'termodesinfectora']) {
    const doc = new PizZip(gerarRelatorio(cfg.TEMPLATES[eq], prepararParaTemplate({ estudos: [est('71', '20'), est('72', ''), est('73', '20')] }, eq))).file('word/document.xml').asText();
    const quadros = doc.slice(doc.lastIndexOf('<w:tbl>', doc.search(/Estudo (?:<[^>]+>)*71</)));
    assert.doesNotMatch(quadros.slice(0, quadros.lastIndexOf('73')), /<\/w:tbl>\s*<w:tbl>/, eq);
  }
});

test('sem certeza, não liga: a pessoa escolhe e a escolha vale', () => {
  const pdfs = [...PDFS(), pdf('06_Autoclave.pdf', '14/12/2026', 'Autoclave | 17 - Liquidos (Meios)', '', 121.06)];
  const r = juntar([A(), B()], pdfs);
  assert.deepEqual(r.ligacao.duvidas.map((d) => [d.chave, d.candidatos.length]), [['F2-1', 3], ['F2-2', 3]]);
  assert.ok(r.dados.estudos.filter((e) => e.ficha === 2).every((e) => !e.arquivo && e.t_min === '-'));
  const s = juntar([A(), B()], pdfs, { escolhas: { ligacoes: { 'F2-1': 'id-06_Autoclave.pdf', 'F2-2': 'id-04_Autoclave.pdf' } } });
  assert.deepEqual(s.dados.estudos.filter((e) => e.ficha === 2).map((e) => [e.numero, e.numero_ficha]), [['4', '2'], ['6', '1']]);
});

test('correção da pessoa vale pelo número do relatório, não pelo da ficha', () => {
  const r = juntar([A(), B()], PDFS(), { correcoes: { estudos: { 4: { resultado: 'Reprovado' } } } });
  assert.deepEqual(r.dados.estudos.map((e) => e.resultado), ['Aprovado', 'Aprovado', 'Reprovado', 'Reprovado', 'Aprovado']);
});

test('uma ficha completa a outra; o que diverge é mostrado', () => {
  const r = juntar([A(), B()]);
  assert.equal(r.dados.equipamento_serie, 'S-1');
  assert.deepEqual(r.diferencas.map((d) => [d.tag, d.usado, d.outro]).sort(), [['ambiente_umidade', '52 % UR', '62 % UR'], ['transdutor_pressao', 'T-10', 'T-20']]);
  assert.equal(juntar([B()], PDFS().slice(3)).dados.transdutor_pressao, 'T-20', 'lido pelo rótulo na ficha sem códigos');
  assert.equal(juntar([A(), B()], PDFS(), { manuais: { transdutor_pressao: 'T-30' } }).dados.transdutor_pressao, 'T-30', 'o digitado vale mais que a ficha');
});

test('pressão com as casas do PDF e Vazio sem F0', () => {
  const [um, , , quatro] = juntar([A(), B()]).dados.estudos;
  assert.deepEqual([um.p_min, um.p_max, um.p_media, um.f0], ['2,1356', '2,2681', '2,1800', '-']);
  assert.deepEqual([quatro.p_min, quatro.p_max, quatro.p_media], ['2,10', '2,20', '2,15']);
});

test('pendências das duas fichas', () => {
  const pdfs = PDFS();
  const { dados, avisos, ...leitura } = juntar([A(), B()], pdfs);
  const meta = {
    zipNome: 'x.zip', itens: [], manuais: {}, estudos: [], recusados: [], equipamentoId: 'autoclave', escolhas: { ficha: 'todas' },
    fichas: [{ id: 'a' }, { id: 'b' }], ficha: { id: 'a' }, ajustes: {},
  };
  const ver = (m) => levantarPendencias({ meta: m, dados, avisos, ficha: A(), pdfs, leitura, numeroDoArquivo: (i) => numeroDoEstudo({ nome: i.nome, ensaio: i.info?.ensaio }) });
  const p = ver(meta);
  const cod = (c) => p.find((x) => x.codigo === c);
  for (const c of ['ligacao_na_ordem', 'estudo_so_pelo_numero', 'fichas_diferem_ambiente_umidade', 'fichas_diferem_transdutor_pressao', 'linhas_sobrando']) assert.equal(cod(c)?.nivel, 'conferir', c);
  for (const c of ['pressao_ausente', 'estatistica_ausente', 'pdf_sem_estudo', 'ficha_ilegivel', 'quantidade']) assert.equal(cod(c), undefined, c);
  assert.doesNotMatch(cod('letalidade_ausente').detalhe, /\b[12]\b/, 'Vazio não é cobrado de F0');
  const t = cod('fichas_diferem_transdutor_pressao');
  assert.deepEqual(t.perguntas[0].caminho, ['manuais', 'transdutor_pressao']);
  assert.deepEqual(t.perguntas[0].opcoes.map((o) => [o.valor, o.origem]), [['T-10', 'Ficha A.xlsx'], ['T-20', 'Ficha B.xlsx']]);
  const so = cod('estudo_so_pelo_numero');
  assert.deepEqual(so.perguntas.map((q) => [q.rotulo, q.opcoes.map((o) => `${o.valor}${o.origem ? '*' : ''}`).join()]), [['Estudo 3', 'Aprovado,Reprovado*']]);
  assert.deepEqual(cod('data_divergente').perguntas.map((q) => q.opcoes.map((o) => o.valor)), [['16/11/2026', '17/11/2026'], ['27/11/2026']]);
});

test('a dúvida diz com quem validar: quem rodou o estudo, o nome digitado ou "o técnico"', () => {
  const { interpretarTexto } = require('../src/extratores/pdf');
  const lido = (t) => interpretarTexto(`Gerado por ValSuite Pro\n${t}\nInício da Seção:Pausa da Seção:\n`).ensaio.operador;
  assert.equal(lido('Operador:Ana Técnica'), 'Ana Técnica');
  assert.equal(lido('Operador:'), undefined);
  const pdfs = PDFS();
  const ver = (ops, tecnico) => {
    pdfs.forEach((x, i) => { x.ensaio.operador = ops[i]; });
    const { dados, avisos, ...leitura } = juntar([A(), B()], pdfs);
    const meta = { zipNome: 'x.zip', itens: [], manuais: {}, estudos: [], recusados: [], equipamentoId: 'autoclave', escolhas: { ficha: 'todas', tecnico }, fichas: [{ id: 'a' }, { id: 'b' }], ajustes: {} };
    const p = levantarPendencias({ meta, dados, avisos, ficha: A(), pdfs, leitura, numeroDoArquivo: () => null });
    return (c) => p.find((x) => x.codigo === c).validarCom;
  };
  const dois = ver(['Ana', 'Ana', 'Beto', 'Beto', 'Beto']);
  assert.equal(dois('estudo_so_pelo_numero'), 'Talvez seja necessário validar com Beto sobre o dado "Resultado dos estudos".');
  assert.equal(dois('fichas_diferem_ambiente_umidade'), 'Talvez seja necessário validar com Ana ou Beto sobre o dado "Umidade relativa".');
  assert.match(ver([])('fichas_diferem_ambiente_umidade'), /validar com o técnico sobre/);
  assert.match(ver(['Ana'], 'Caio')('fichas_diferem_ambiente_umidade'), /validar com Caio sobre/);
});

test('ajustes das perguntas: ordem trocada, nome curto do técnico, programas e carga parecida', () => {
  const pdfs = PDFS();
  ['Ana', 'Ana  Souza', 'Ana Souza', 'Beto', 'Beto'].forEach((n, i) => { pdfs[i].ensaio.operador = n; });
  const itens = [{ id: 'x', tipo: 'anexo_a', nome: 'x.docx', pasta: 'p', ext: '.docx', info: { cargas: [{ programa: '02 Uniformes', material: 'Pacotes' }, { programa: '07 - Líquidos', material: 'Meio' }] } }];
  const ver = (escolhas = {}) => {
    const { dados, avisos, ...leitura } = juntar([A(), B()], pdfs, { escolhas });
    const meta = { zipNome: 'x.zip', itens, manuais: {}, estudos: [], recusados: [], equipamentoId: 'autoclave', escolhas: { ficha: 'todas', ...escolhas }, fichas: [{ id: 'a' }, { id: 'b' }], anexos: [{ id: 'x' }], anexoA: { id: 'x' }, ajustes: {} };
    const p = levantarPendencias({ meta, dados, avisos, ficha: A(), pdfs, leitura, numeroDoArquivo: () => null });
    return (c) => p.find((x) => x.codigo === c);
  };
  let v = ver();
  assert.match(v('ligacao_na_ordem').validarCom, /com Beto sobre/);
  assert.match(v('fichas_diferem_ambiente_umidade').validarCom, /com Ana Souza ou Beto sobre/);
  assert.match(v('anexo_programa_ausente').validarCom, /com Beto sobre/);
  assert.equal(v('anexo_programa_ausente').perguntas[0].opcoes[0].valor, 'Mesma carga do programa 07 - Líquidos');
  const orfao = v('programa_desconhecido').perguntas.find((q) => q.rotulo === 'Prog 03 Inst 01');
  assert.deepEqual([orfao.opcoes[0].valor, orfao.caminho[2], orfao.tambem.map((c) => c[2])], ['Prog 03 Inst 01', '1', ['2']]);

  // trocar o PDF de um estudo troca os dois, e a pergunta continua inteira
  const outro = v('ligacao_na_ordem').perguntas[0].opcoes[1];
  v = ver({ ligacoes: { 'F2-1': outro.valor, [outro.mais[0][0][2]]: outro.mais[0][1] } });
  assert.deepEqual(v('ligacao_na_ordem').perguntas.map((q) => [q.atual, q.opcoes.find((o) => o.origem).valor]), [['id-05_Autoclave.pdf', 'id-05_Autoclave.pdf'], ['id-04_Autoclave.pdf', 'id-04_Autoclave.pdf']]);
  assert.equal(ver({ ligacoes: { 'F2-1': 'id-04_Autoclave.pdf' } })('ligacao_na_ordem').perguntas.length, 2);
});

test('a elaboração sai preenchida no modelo de todos os equipamentos', () => {
  const { gerarRelatorio } = require('../src/gerador');
  for (const eq of ['autoclave', 'peroxido', 'termodesinfectora', 'camara', 'ultrassonica']) {
    const { dados } = montarDados({ ficha: null, pdfs: [], equipamentoId: eq });
    const texto = new PizZip(gerarRelatorio(cfg.TEMPLATES[eq], dados)).file('word/document.xml').asText().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(dados.elaborador_nome.length > 5);
    assert.match(texto, new RegExp(`Nome: ${dados.elaborador_nome} Departamento: Relatório Responsabilidade: Elaboração`), eq);
  }
});

test('usar juntas: escolha no zip, troca do zip e Word desatualizado', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-duas-'));
  for (const [k, n] of [['PASTA_UPLOADS', 'u'], ['PASTA_SAIDA', 's'], ['PASTA_DADOS', 'd']]) { cfg[k] = path.join(tmp, n); fs.mkdirSync(cfg[k]); }
  try {
    const { pastaDoJob, lerMeta } = require('../src/jobs');
    const pacote = require('../src/ingestao/pacote');
    const xlsx = async (f) => {
      const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('F');
      for (const c of f.grade) ws.getCell(c.endereco).value = c.data ? new Date(c.data) : c.valor;
      return Buffer.from(await wb.xlsx.writeBuffer());
    };
    const z = new PizZip();
    z.file('p/Ficha A.xlsx', await xlsx(A())); z.file('p/Ficha B.xlsx', await xlsx(B()));
    const id = crypto.randomUUID();
    fs.mkdirSync(pastaDoJob(id));
    const caminho = path.join(pastaDoJob(id), 'pacote.zip');
    fs.writeFileSync(caminho, z.generate({ type: 'nodebuffer' }));
    await pacote.criarPacote(id, caminho, 'Autoclave.zip');
    let r = await pacote.revisar(id);
    assert.ok(r.pendencias.some((p) => p.codigo === 'ficha_multipla' && p.nivel === 'falta'));
    const antes = impressao(lerMeta(id));
    r = await pacote.ajustar(id, { escolhas: { ficha: 'todas' } });
    assert.equal(lerMeta(id).fichas.length, 2);
    assert.ok(!r.pendencias.some((p) => p.codigo === 'ficha_multipla') && r.resolvidos.some((p) => p.codigo === 'ficha_multipla'));
    assert.equal(r.dados.estudos.filter((e) => e.ficha === 2).length, 2);
    assert.notEqual(impressao(lerMeta(id)), antes);
    // Conflito: escolher uma opção resolve; a pergunta fica na tela e volta se os arquivos mudarem.
    const acha = (x, c) => x.pendencias.find((p) => p.codigo === c);
    let t = acha(r, 'fichas_diferem_transdutor_pressao');
    assert.equal(t.confirmado, false);
    const responder = async (v) => pacote.ajustar(id, { manuais: { transdutor_pressao: v }, confirmar: [t.chave] });
    r = await responder('T-20');
    assert.equal(r.dados.transdutor_pressao, 'T-20');
    assert.deepEqual([acha(r, t.codigo).confirmado, acha(r, t.codigo).perguntas[0].atual], [true, 'T-20']);
    r = await responder('T-99 digitado');
    assert.deepEqual([r.dados.transdutor_pressao, acha(r, t.codigo).confirmado, acha(r, t.codigo).perguntas[0].opcoes.length], ['T-99 digitado', true, 2]);
    const meta = lerMeta(id);
    const outros = meta.itens.map((i) => ({ ...i, id: `n-${i.id}` }));
    assert.deepEqual(levarEscolhas(meta.escolhas, meta.itens, outros), { ficha: 'todas' });
    assert.deepEqual(levarEscolhas(meta.escolhas, meta.itens, outros.map((i, k) => (k ? i : { ...i, hash: 'novo' }))), {}, 'ficha nova: pergunta de novo');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('dois Anexos A: entram em ordem, sem trocar as fotos nem repetir a identificação', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-anexos-'));
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  const p = (t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
  const foto = (id) => `<w:tbl><w:tr><w:tc><w:p><w:r><w:drawing><wp:inline><a:blip r:embed="${id}"/></wp:inline></w:drawing></w:r></w:p></w:tc></w:tr></w:tbl>`;
  const docx = (nome, corpo, fotos) => {
    const z = new PizZip();
    z.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
    z.file('word/document.xml', `<w:document ${ns}><w:body>${corpo}<w:sectPr/></w:body></w:document>`);
    z.file('word/_rels/document.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Object.keys(fotos).map((id) => `<Relationship Id="${id}" Type="x/image" Target="media/image${id}.png"/>`).join('')}</Relationships>`);
    for (const [id, c] of Object.entries(fotos)) z.file(`word/media/image${id}.png`, c);
    fs.writeFileSync(path.join(pasta, nome), z.generate({ type: 'nodebuffer' }));
    return path.join(pasta, nome);
  };
  try {
    const rel = docx('rel.docx', p('Início') + p('[cole o anexo A aqui]') + p('Fim'), {});
    const grande = 'G'.repeat(6000);
    const um = docx('um.docx', p('Apresenta o posicionamento 1') + foto('rId1') + p('Identificação do equipamento') + foto('rId2'), { rId1: 'FOTO-UM', rId2: grande });
    const dois = docx('dois.docx', p('Apresenta o posicionamento 2') + foto('rId1') + p('Identificação do equipamento') + foto('rId2'), { rId1: 'FOTO-DOIS', rId2: 'x' });
    await rodarPython(path.join(__dirname, '../src/extratores/mesclar_anexo.py'), [rel, um, dois]);
    const z = new PizZip(fs.readFileSync(rel));
    const doc = z.file('word/document.xml').asText();
    const textos = [...doc.matchAll(/<w:t>([^<]*)</g)].map((m) => m[1]);
    assert.deepEqual(textos, ['Início', 'Apresenta o posicionamento 1', 'Identificação do equipamento', 'Apresenta o posicionamento 2', 'Fim']);
    const rels = z.file('word/_rels/document.xml.rels').asText();
    const fotos = [...doc.matchAll(/r:embed="([^"]+)"/g)].map((m) => z.file(`word/${rels.match(new RegExp(`Id="${m[1]}"[^>]*Target="([^"]+)"`))?.[1] || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${m[1]}"`))[1]}`).asText());
    assert.deepEqual(fotos.map((x) => x.slice(0, 9)), ['FOTO-UM', 'GGGGGGGGG', 'FOTO-DOIS']);
    assert.match(doc.split('posicionamento 1')[1].split('posicionamento 2')[0], /pageBreakBefore[^]*$/);
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
});
