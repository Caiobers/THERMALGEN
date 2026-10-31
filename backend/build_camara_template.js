const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

const pBasePath = 'C:/Users/Caio/Downloads/LTL - AMOSTRAS/31682_002794__Estufa de Secagem Fanem TAG CQL-111 L17T08L2026-31 (L/Relatório Câmaras Térmicas.docx';
const pAutoPath = path.join(__dirname, 'templates', 'modelo_autoclave.docx');

const zipBase = new PizZip(fs.readFileSync(pBasePath));
const zipAuto = new PizZip(fs.readFileSync(pAutoPath));

let docXml = zipBase.file('word/document.xml').asText();
const docAutoXml = zipAuto.file('word/document.xml').asText();

const pListBase = docXml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) || [];
const pListAuto = docAutoXml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) || [];

function criarP(texto) {
  return `<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${texto}</w:t></w:r></w:p>`;
}

// 1. Capa (P8 a P23 -> índices 7 a 22)
for (let i = 7; i <= 22; i++) {
  docXml = docXml.replace(pListBase[i], pListAuto[i]);
}

// 2. Tabelas de Aprovação (Elaboração LTL + Revisão Cliente)
const tblsBase = docXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g) || [];
const tblsAuto = docAutoXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g) || [];

docXml = docXml.replace(tblsBase[0], tblsAuto[0]);
docXml = docXml.replace(tblsBase[1], tblsAuto[1]);

// 4. Seção 5.1 (Condições ambientais)
docXml = docXml.replace(pListBase[134], criarP('Temperatura: {ambiente_temperatura}'));
docXml = docXml.replace(pListBase[135], criarP('Umidade: {ambiente_umidade}'));

// 5. Seção 5.2 (Programação do equipamento)
docXml = docXml.replace(pListBase[137], criarP('Nome do programa: {programa_nome}'));
docXml = docXml.replace(pListBase[138], criarP('Temperatura de exposição: {programa_temperatura}'));
docXml = docXml.replace(pListBase[139], '');
docXml = docXml.replace(pListBase[140], criarP('Tempo de exposição: {programa_tempo_exposicao}'));

// 6. Seção 5.4 (Critérios de aceitação)
docXml = docXml.replace(pListBase[146], criarP('{criterios_aceitacao_texto}'));
docXml = docXml.replace(pListBase[147], '');
docXml = docXml.replace(pListBase[148], '');
docXml = docXml.replace(pListBase[149], '');
docXml = docXml.replace(pListBase[150], '');

// 7. Seção 5.5 (Certificados de calibração)
docXml = docXml.replace(pListBase[152], criarP('Sistema validador: {sistema_validador}'));
docXml = docXml.replace(pListBase[153], criarP('Certificado: {certificado_validador}'));
docXml = docXml.replace(pListBase[154], criarP('Sensores utilizados: {sensores_utilizados}'));

// 8. Seção 5.6 (Resumo dos resultados)
const tbl3Base = tblsBase[2];
const trsTbl3 = tbl3Base.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [];
const trEstudosAuto = (tblsAuto[2].match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [])[1];
const novaTbl3 = tbl3Base.replace(trsTbl3.slice(1).join(''), trEstudosAuto);
docXml = docXml.replace(tbl3Base, novaTbl3);

// 9. Seção 5.7 (Estatísticas dos estudos realizados)
function setCellText(rowXml, cellIndex, text, align = 'center') {
  const tcs = rowXml.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || [];
  if (!tcs[cellIndex]) return rowXml;
  const targetTc = tcs[cellIndex];
  const tcPr = (targetTc.match(/<w:tcPr\b[^>]*>[\s\S]*?<\/w:tcPr>/) || [''])[0];
  const newP = `<w:p><w:pPr><w:jc w:val="${align}"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const newTc = `<w:tc>${tcPr}${newP}</w:tc>`;
  return rowXml.replace(targetTc, newTc);
}

function processTable(xml, replacements) {
  const rows = xml.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [];
  let newXml = xml;
  replacements.forEach(({ rIdx, cIdx, text, align }) => {
    const oldRow = rows[rIdx];
    const newRow = setCellText(oldRow, cIdx, text, align);
    newXml = newXml.replace(oldRow, newRow);
    rows[rIdx] = newRow;
  });
  return newXml;
}

// Extrai e prepara tabelas 24h, Abertura e Queda a partir do Relatório Completo de Câmaras Térmicas
const pCompletoPath = 'C:/Users/Caio/Downloads/LTL - AMOSTRAS/31682_002794__Estufa de Secagem Fanem TAG CQL-111 L17T08L2026-31 (L/Relatório/Relatório Completo Câmaras térmicas.docx';
const zipCompleto = new PizZip(fs.readFileSync(pCompletoPath));
const docCompletoXml = zipCompleto.file('word/document.xml').asText();
const tblsCompleto = docCompletoXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g) || [];

// tblsCompleto[4] = 24h, [6] = Abertura, [7] = Queda
let t24 = processTable(tblsCompleto[4], [
  { rIdx: 0, cIdx: 0, text: 'Estudo 24 horas ({tipo}) {setpoint}' },
  { rIdx: 1, cIdx: 1, text: '{inicio}' },
  { rIdx: 2, cIdx: 1, text: '{fim}' },
  { rIdx: 4, cIdx: 0, text: '{t_min}ºC' },
  { rIdx: 4, cIdx: 1, text: '{t_max}ºC' },
  { rIdx: 4, cIdx: 2, text: '{t_media}ºC' },
]);

let tAb = processTable(tblsCompleto[6], [
  { rIdx: 0, cIdx: 0, text: 'Simulação de abertura de porta ({ap_setpoint})' },
  { rIdx: 1, cIdx: 1, text: '{ap_inicio}' },
  { rIdx: 2, cIdx: 1, text: '{ap_abertura}' },
  { rIdx: 3, cIdx: 1, text: '{ap_primeiro_fora}' },
  { rIdx: 4, cIdx: 1, text: '{ap_fechamento}' },
  { rIdx: 5, cIdx: 1, text: '{ap_ultimo_retorno}' },
  { rIdx: 6, cIdx: 1, text: '{ap_fim}' },
  { rIdx: 8, cIdx: 1, text: '{ap_fase1_min}ºC' },
  { rIdx: 8, cIdx: 2, text: '{ap_fase1_max}ºC' },
  { rIdx: 8, cIdx: 3, text: '{ap_fase1_media}ºC' },
  { rIdx: 9, cIdx: 1, text: '{ap_fase2_min}ºC' },
  { rIdx: 9, cIdx: 2, text: '{ap_fase2_max}ºC' },
  { rIdx: 9, cIdx: 3, text: '{ap_fase2_media}ºC' },
  { rIdx: 10, cIdx: 1, text: '{ap_fase3_min}ºC' },
  { rIdx: 10, cIdx: 2, text: '{ap_fase3_max}ºC' },
  { rIdx: 10, cIdx: 3, text: '{ap_fase3_media}ºC' },
  { rIdx: 11, cIdx: 1, text: '{ap_tempo_retorno}' },
]);

let tQe = processTable(tblsCompleto[7], [
  { rIdx: 0, cIdx: 0, text: 'Simulação de queda de energia ({qe_setpoint})' },
  { rIdx: 1, cIdx: 1, text: '{qe_inicio}' },
  { rIdx: 2, cIdx: 1, text: '{qe_queda}' },
  { rIdx: 3, cIdx: 1, text: '{qe_primeiro_fora}' },
  { rIdx: 4, cIdx: 1, text: '{qe_restabelecimento}' },
  { rIdx: 5, cIdx: 1, text: '{qe_ultimo_retorno}' },
  { rIdx: 6, cIdx: 1, text: '{qe_fim}' },
  { rIdx: 8, cIdx: 1, text: '{qe_fase1_min}ºC' },
  { rIdx: 8, cIdx: 2, text: '{qe_fase1_max}ºC' },
  { rIdx: 8, cIdx: 3, text: '{qe_fase1_media}ºC' },
  { rIdx: 9, cIdx: 1, text: '{qe_fase2_min}ºC' },
  { rIdx: 9, cIdx: 2, text: '{qe_fase2_max}ºC' },
  { rIdx: 9, cIdx: 3, text: '{qe_fase2_media}ºC' },
  { rIdx: 10, cIdx: 1, text: '{qe_fase3_min}ºC' },
  { rIdx: 10, cIdx: 2, text: '{qe_fase3_max}ºC' },
  { rIdx: 10, cIdx: 3, text: '{qe_fase3_media}ºC' },
  { rIdx: 11, cIdx: 1, text: '{qe_tempo_retorno}' },
  { rIdx: 12, cIdx: 1, text: '{qe_tempo_sem_energia}' },
]);

const blocoEstatisticas = 
  criarP('{#estudos_24h}') +
  t24 +
  criarP('{/estudos_24h}') +
  criarP('') +
  criarP('{#tem_abertura_porta}') +
  tAb +
  criarP('{/tem_abertura_porta}') +
  criarP('') +
  criarP('{#tem_queda_energia}') +
  tQe +
  criarP('{/tem_queda_energia}');

docXml = docXml.replace(tblsBase[3], blocoEstatisticas);
docXml = docXml.replace(tblsBase[4], '');

zipBase.file('word/document.xml', docXml);
const buf = zipBase.generate({ type: 'nodebuffer' });
const pDest = path.join(__dirname, 'templates', 'modelo_camara.docx');
fs.writeFileSync(pDest, buf);

console.log('Template modelo_camara.docx reconstruído com sucesso!');

try {
  const testZip = new PizZip(fs.readFileSync(pDest));
  const doc = new Docxtemplater(testZip, { paragraphLoop: true, linebreaks: true });
  console.log('Docxtemplater compilou sem erros!');
} catch (err) {
  console.error('Erro de compilação:', err);
}
