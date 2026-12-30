// Casos que apareceram em pacotes de campo, com dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { interpretarTexto } = require('../src/extratores/pdf');
const { montarDados } = require('../src/mapping');
const { acharPrograma } = require('../src/programas');
const { gerarRelatorio } = require('../src/gerador');
const cfg = require('../src/config');
const PizZip = require('pizzip');

const texto = (buf) => [...new PizZip(buf).file('word/document.xml').asText().matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(' ').replace(/\s+/g, ' ');
const pdf = (nome, t) => ({ nome, ...interpretarTexto(t) });
const ficha = (celulas) => ({
  abas: ['F'],
  grade: Object.entries(celulas).map(([endereco, valor]) => ({
    aba: 'F', endereco, coluna: endereco.charCodeAt(0) - 64, linha: Number(endereco.slice(1)), valor: Array.isArray(valor) ? valor[0] : valor, ...(Array.isArray(valor) ? { data: valor[1] } : {}),
  })),
});
const estudos = (linhas, inicio = 48) => Object.assign({ A47: 'N° do Estudo' }, ...linhas.map((l, i) => Object.fromEntries(l.map((v, c) => [`${'ABCDE'[c]}${inicio + i}`, v]).filter(([, v]) => v !== ''))));
const dia = (d) => [`${String(d).padStart(2, '0')}/08/2026`, Date.UTC(2026, 7, d)];

const cabecalho = (nome, secao, produto = 'Carga Frascos') => `Gerado por ValSuite Pro ver. 6
17/08/2026 16:00:18 18/08/2026 16:30:18
${nome}
Recipiente (equip):
Produto:
Estufa
${produto}
Texto da Seção: ${secao}
Relatório marcador de tempo
Nome Marcação de Tempo Intervalo de
tempo
Descrição
`;
const estat = (nome, min, max, media, un = '°C', tipo = 'Temperatura') => `Relatório de Estatísticas - ${nome}
Nome: Relatório de Estatísticas - ${nome}
Dados Serie Tipo: ${tipo}
Análise global dos dados
mín. ${min} ${un} 20/08/2026 09:26:01 TA - 100003 - CH 3
máx. ${max} ${un} 20/08/2026 09:20:51 TA - 100009 - CH 9
Média ${media} ${un}
`;

const ESTUFA = () => [
  pdf('01_Estufa.pdf', cabecalho('01_Estufa', 'Estudo 24 horas_150°C') + 'Início do estudo 17/08/2026 16:20:18 00:00:00 Marca de Tempo 1\nFinal do estudo 18/08/2026 16:20:18 1.00:00:00 Marca de Tempo 2\nCritérios: 140,00 °C >= Valor <= 160,00 °C\n' + estat('Temperatura', '141,91', '151,75', '147,42')),
  pdf('02_Estufa.pdf', cabecalho('02_Estufa', 'Estudo de 24 horas_180°C') + 'Início do estudo 19/08/2026 08:50:37 00:00:00 Marca de Tempo 1\nFinal do estudo 20/08/2026 08:50:37 1.00:00:00 Marca de Tempo 2\nCritérios: 170,00 °C >= Valor <= 190,00 °C\n' + estat('Temperatura', '170,34', '187,01', '177,77')),
  pdf('03_Estufa.pdf', cabecalho('03_Estufa', 'Estudo de Abertura de Porta') + `Início do estudo 20/08/2026 09:03:21 00:00:00 Marca de Tempo 1
Abertura de Porta 20/08/2026 09:28:51 00:25:30 Marca de Tempo 2
Primeiro sensor a sair
dos critérios
20/08/2026 09:29:11 00:00:20 Marca de Tempo 3
Fechamento de Porta 20/08/2026 09:33:51 00:04:40 Marca de Tempo 4
Último sensor a
retornar aos critérios
20/08/2026 09:57:41 00:23:50 Marca de Tempo 5
Equipamento
estabilizado
20/08/2026 10:29:21 00:31:40 Marca de Tempo 6
Final do estudo 20/08/2026 10:40:21 00:11:00 Marca de Tempo 7
` + estat('Início do Estudo à Abertura de Porta', '174,54', '184,72', '179,08') + estat('Abertura ao Fechamento de Porta', '57,77', '183,84', '90,44') + estat('Equip.Estabilizado ao Final do Estudo', '173,51', '185,09', '178,78')),
  pdf('04_Estufa.pdf', cabecalho('04_Estufa', 'Estudo de Queda de Energia') + `Início do estudo 20/08/2026 10:44:04 00:00:00 Marca de Tempo 1
Queda de energia 20/08/2026 11:06:04 00:22:00 Marca de Tempo 2
Primeiro sensor a sair
dos critérios
20/08/2026 11:12:54 00:06:50 Marca de Tempo 3
Restabelecimento de
energia
20/08/2026 12:06:04 00:53:10 Marca de Tempo 4
Último sensor a
retornar aos critérios
20/08/2026 12:45:04 00:39:00 Marca de Tempo 5
Final do estudo 20/08/2026 13:33:34 00:14:00 Marca de Tempo 7
` + estat('Início do Estudo à Queda de Energia', '173,24', '183,41', '177,84') + estat('Queda ao Restabelecimento de Energia', '94,53', '184,06', '137,69') + estat('Equip.Estabilizado ao Final do Estudo', '173,04', '183,04', '177,62')),
];
const FICHA_ESTUFA = () => ficha({
  A12: 'Pessoa Um', C12: 'Aprovação', A13: 'Pessoa Dois', C13: 'Revisão', A24: 'Temperatura ambiente (°C)', C24: '20,0°C', A25: 'Umidade relativa (%)', C25: 0.575,
  A29: 'Nome do programa', A30: 'N/C', C30: '150°C', D30: '24 horas', A31: 'N/C', C31: '180°C', D31: '24 horas',
  A39: 'Descreva os critérios:', C39: 'Temperatura 140°C à 160°C e 170°C à 190°C', A46: 'Quantidade de Estudos:', C46: 4,
  ...estudos([['1', 'N/C', dia(17), 'Carga', 'Aprovado'], ['2', 'N/C', dia(19), 'Carga', 'Aprovado'], ['3', 'N/C', dia(20), 'Carga', 'Aprovado'], ['4', 'N/C', dia(20), 'Carga', 'Aprovado'], ['5', '', dia(1), 'Carga', 'Aprovado'], ['6', '', dia(2), 'Carga', 'Aprovado'], ['7']]),
});

test('critério escolhido ou digitado na revisão vale mais que o da ficha', () => {
  const f = FICHA_ESTUFA();
  f.grade.find((c) => c.endereco === 'C39').valor = 'Temperatura 140°C à 160°C';
  const sem = montarDados({ ficha: f, pdfs: ESTUFA(), equipamentoId: 'camara' });
  assert.deepEqual(sem.dados.criterio_opcoes, ['140,0°C a 160,0°C', '140,0°C a 160,0°C e 170,0°C a 190,0°C']);
  for (const escolhido of [sem.dados.criterio_opcoes[1], '140 a 160; 170 a 190']) {
    const { dados } = montarDados({ ficha: f, pdfs: ESTUFA(), equipamentoId: 'camara', manuais: { criterio_faixas: escolhido } });
    assert.deepEqual(dados.criterios, [{ min: '140,0°C', max: '160,0°C' }, { min: '170,0°C', max: '190,0°C' }]);
  }
});

test('estufa: dois estudos de 24 h, porta, energia e sobras da ficha', () => {
  const { dados, avisos } = montarDados({ ficha: FICHA_ESTUFA(), pdfs: ESTUFA(), equipamentoId: 'camara' });
  assert.equal(dados.estudos.length, 4);
  assert.equal(dados.data_ensaio, '17/08/2026 à 20/08/2026');
  assert.ok(avisos.some((a) => /fora do ensaio: 5, 6/.test(a)));
  assert.deepEqual(dados.estudos_24h.map((e) => [e.setpoint, e.t_min, e.t_max, e.t_media]), [['150°C', '141,91°C', '151,75°C', '147,42°C'], ['180°C', '170,34°C', '187,01°C', '177,77°C']]);
  assert.equal(dados.aberturas[0].tempo_retorno, '23 minutos e 50 segundos');
  assert.equal(dados.aberturas[0].setpoint, '180°C');
  assert.equal(dados.quedas[0].tempo_retorno, '39 minutos');
  assert.equal(dados.quedas[0].tempo_sem_energia, '6 minutos e 50 segundos');
  assert.equal(dados.ambiente_temperatura, '20,0°C');
  assert.equal(dados.ambiente_umidade, '57,5 % UR');
  const t = texto(gerarRelatorio(cfg.TEMPLATES.camara, dados));
  for (const x of ['Pessoa Um', 'Pessoa Dois', '170,34°C', '187,01°C', '20/08/2026 - 09h57min41s', '23 minutos e 50 segundos', '39 minutos', 'com carga', '190,0°C', '140,0°C']) assert.ok(t.includes(x), x);
  assert.doesNotMatch(t, /vazia|Umidade máxima|\{/);
});

test('estufa: editar no passo a passo muda o quadro do Word', () => {
  const { prepararParaTemplate } = require('../src/finalizar');
  const { dados } = montarDados({ ficha: FICHA_ESTUFA(), pdfs: ESTUFA(), equipamentoId: 'camara' });
  assert.equal(prepararParaTemplate({ ...dados, ap_tempo_retorno: '24 minutos' }, 'camara').aberturas[0].tempo_retorno, '24 minutos');
});

test('peróxido: faixa de critério, sensores sem fio, nada de F0 nem pressão', () => {
  const p = pdf('01_Peroxido.pdf', cabecalho('01_Peroxido', 'Estudo Programa - Ciclo Express', 'Câmara Vazia') + 'Critérios: 38,00 °C <= Valor <= 71,00 °C\nCritérios de tempo: 00:15:00 = Sumário de Tempo\n' + estat('Temperatura', '41,12', '70,15', '54,77').replace(/TA - 10000(\d) - CH \d/g, 'LC 0$1') + '700001 LC 01 47,89 °C 21/09/2026 09:47:45 64,22 °C 21/09/2026 09:56:30\n30002 LC 02 49,32 °C 21/09/2026 09:47:45 67,84 °C 21/09/2026 09:56:30\n700001 LC 01 54,92 °C 9,30 °C\n');
  const f = ficha({ A29: 'Nome do programa', A30: 'Programa Ciclo Express', C30: '38°C a 71°C', D30: 15, C36: 'NBR ISO 17665 e NBR 16328', C37: '38°C a 71°C', C38: 'NBR ISO 17665 e NBR 16328', C39: '38°C a 71°C', ...estudos([['1', 'Programa Ciclo Express', dia(21), 'Vazio', 'Aprovado']]) });
  const { dados, avisos } = montarDados({ ficha: f, pdfs: [p], equipamentoId: 'peroxido' });
  assert.deepEqual(avisos.filter((a) => /Crit/.test(a)), []);
  assert.equal(dados.sensores_utilizados, '700001 e 30002');
  const t = texto(gerarRelatorio(cfg.TEMPLATES.peroxido, dados));
  for (const x of ['38,0°C', '71,0°C', '15 minutos', 'NBR 16328', '41,12']) assert.ok(t.includes(x), x);
  // o índice é refeito no acabamento; aqui confere só o corpo
  assert.doesNotMatch(t.slice(t.indexOf('Descrever os métodos')), /Bowie|estanqueidade|F0|Bar\)|[Tt]ransdutor|Stearo|\{/);
});

test('lavadora: seção da temperatura chamada "A0" e formulário numerado até 50', () => {
  const p = pdf('15_x.pdf', cabecalho('18_x', 'P') + estat('Temperatura_Lavagem', '40,00', '45,00', '42,00') + estat('A0', '86,77', '88,87', '88,11') + 'Relatório de A0 Temperatura de Referência (°C): 80,00 Letalidade - mín. Série Letalidade:1859,40');
  assert.equal(p.estatisticasGlobais.temperatura.min, 86.77);
  const f = ficha({ A29: 'Nome do programa', A30: 'Anestesia', C30: 85, C46: 1, ...estudos([['15', 'Anestesia (detergente X)', dia(5), 'Carga', 'Aprovado'], ['16'], ['17']]), A51: 'Comentários Gerais', B51: 'Comentários Gerais', A52: 'texto', B52: 'texto' });
  const { dados } = montarDados({ ficha: f, pdfs: [p], equipamentoId: 'termodesinfectora', manuais: { materiais: { 'Anestesia 85°C/5Min': 'Traqueias' } } });
  assert.equal(dados.estudos.length, 1);
  assert.equal(dados.estudos[0].numero, '15');
  assert.equal(dados.estudos[0].f0, '30,99 minutos');
  assert.equal(dados.programas[0].programa_material, 'Traqueias');
});

test('autoclave: F0 mínimo e letalidade do "Relatório de validação"', () => {
  const r = interpretarTexto('ValSuite Pro\nLetalidade - Valor de Letalidade Mín.: 20,40\nLetalidade - Temperatura de Referência: 121,10 °C\nCálculo de temperatura mín. de letalidade: 100,00 °C\nLetalidade - mín. Série Letalidade: 50,85').estatisticasGlobais.letalidadeDetalhe;
  assert.deepEqual([r.tipo, r.minutos, r.minimoExigido, r.temperaturaReferencia, r.temperaturaMinima], ['F0', 50.85, 20.4, 121.1, 100]);
});

test('programa escrito de outro jeito só casa quando há um candidato', () => {
  const l = ['Instrumental pesado', 'Anestesia'];
  assert.equal(acharPrograma('Anestesia (detergente X)', l), 'Anestesia');
  assert.equal(acharPrograma('Ciclo Express', ['Programa Express', 'Programa Standard']), 'Programa Express');
  assert.equal(acharPrograma('Anestesia', ['Anestesia 85°C', 'Anestesia 93°C']), null);
  assert.equal(acharPrograma('Respiratória', l), null);
});

test('XValHP: estatística de temperatura guardada na seção "A0"', () => {
  const r = interpretarTexto(`Test (Template): 15_x
Statistic's name: Relatório de estatisticas - A0
Advanced Statistics : Temp:
Min(min) : 86.77
Max(max) : 88,87
Overall Mean : 88,115
Statistic's name: Relatório A0
F Acc. 30,99 31,50
`).estatisticasGlobais;
  assert.deepEqual([r.temperatura.min, r.temperatura.max, r.temperatura.media, r.letalidade], [86.77, 88.87, 88.115, 30.99]);
});
