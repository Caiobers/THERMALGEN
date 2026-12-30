// Cliente, endereço e número achados fora da ficha. Dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { enderecosDoTexto } = require('../src/ingestao/classificar');
const { acharIdentificacao, enderecosDoCliente } = require('../src/ingestao/identificacao');
const { montarDados } = require('../src/mapping');
const { impressao } = require('../src/gerado');

const ordem = (cliente, endereco) => ({ id: 'o', nome: 'OS.pdf', tipo: 'ordem_servico', pasta: 'x', info: { cliente, endereco } });
const certificado = (nome, endereco) => ({ id: 'c', nome: 'Termo 01.pdf', tipo: 'certificado_outro', pasta: 'x', info: { enderecos: [{ perto: [nome], endereco }] } });
const meta = (...itens) => ({ zipNome: '1_Autoclave L01T02L2026-03 (L.zip', itens });
const FICHA = (cliente, numero = '') => ({
  nome: 'F.xlsx', abas: ['F'],
  grade: [['A4', 'Número do relatório'], ['C4', numero], ['A6', 'Cliente'], ['C6', cliente]].filter(([, v]) => v)
    .map(([endereco, valor]) => ({ aba: 'F', endereco, coluna: endereco.charCodeAt(0) - 64, linha: Number(endereco.slice(1)), valor })),
});
const ler = (cliente, m, mais = {}) => montarDados({ fichas: [FICHA(cliente, mais.numero)], pdfs: [], equipamentoId: 'autoclave', achados: acharIdentificacao(m), ...mais });

test('endereço da ordem de serviço entra quando o cliente é o mesmo', () => {
  const m = meta(ordem('HOSPITAL SAO JOSE', 'AVENIDA\u00a0DAS\u00a0FLORES,\u00a010 - CENTRO - Santos/SP'));
  const { dados, origens } = ler('Hospital São José', m);
  assert.equal(dados.cliente_endereco, 'Avenida das Flores, 10 - Centro - Santos/SP');
  assert.equal(origens.cliente_endereco, 'Ordem de serviço');
  assert.ok(!ler('Hospital São José - Unidade 2', m).dados.cliente_endereco, 'outra unidade não recebe o endereço');
  assert.equal(ler('Hospital São José', m, { manuais: { cliente_endereco: 'Rua Digitada, 1' } }).dados.cliente_endereco, 'Rua Digitada, 1');
});

test('certificado do cliente também traz o endereço; dois diferentes não entram sozinhos', () => {
  assert.deepEqual(enderecosDoTexto('Certificado\nRua  A, 5 - Santos/SP\nN° 1\nHospital Um\nFim'), [{ perto: ['Certificado', 'N° 1', 'Hospital Um'], endereco: 'Rua A, 5 - Santos/SP' }]);
  const c = certificado('Hospital Um', 'Rua A, 5');
  assert.equal(ler('Hospital Um', meta(c)).dados.cliente_endereco, 'Rua A, 5');
  const dois = meta(c, ordem('HOSPITAL UM', 'RUA B, 9'));
  assert.ok(!ler('Hospital Um', dois).dados.cliente_endereco);
  assert.equal(enderecosDoCliente(acharIdentificacao(dois).enderecos, 'Hospital Um').length, 2);
});

test('número do zip e cliente da ordem só preenchem o que a ficha deixou vazio', () => {
  const m = meta(ordem('HOSPITAL MODELO', 'RUA B, 9'));
  const vazia = ler('', m);
  assert.equal(vazia.dados.numero_relatorio, 'L01T02L2026-03');
  assert.equal(vazia.dados.cliente_nome, 'Hospital Modelo');
  assert.equal(vazia.origens.numero_relatorio, 'Nome do zip');
  const cheia = ler('Hospital Dois', m, { numero: 'L09T09L2026-09' });
  assert.equal(cheia.dados.numero_relatorio, 'L09T09L2026-09');
  assert.equal(cheia.dados.cliente_nome, 'Hospital Dois');
  assert.deepEqual(cheia.origens, {});
});

test('Word fica velho quando muda o endereço que veio do zip, não quando foi digitado', () => {
  const com = (achados, manuais = {}) => impressao({ manuais, achados });
  const [a, b] = ['RUA B, 9', 'RUA C, 1'].map((e) => acharIdentificacao(meta(ordem('X', e))));
  assert.notEqual(com(a), com(b));
  assert.equal(com(a, { cliente_endereco: 'Rua Z' }), com(undefined, { cliente_endereco: 'Rua Z' }));
});

test('revisor padrão é Victor Marques', () => {
  assert.equal(ler('Hospital Um', meta()).dados.revisor_ltl_nome, 'Victor Marques');
});
