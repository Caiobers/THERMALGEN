// Garante conformidade de fontes sem desfigurar a formatação original do Word.
// Não altera tamanhos, negritos, alinhamentos ou estilos do template base.
function normalizarFontesZip(zip) {
  // 1. styles.xml
  if (zip.files['word/styles.xml']) {
    let sXml = zip.files['word/styles.xml'].asText();
    sXml = sXml.replace(/w:(ascii|hAnsi|cs|eastAsia)="Times New Roman"/g, 'w:$1="Arial"');
    zip.file('word/styles.xml', sXml);
  }

  // 2. document.xml
  if (zip.files['word/document.xml']) {
    let dXml = zip.files['word/document.xml'].asText();
    dXml = dXml.replace(/w:(ascii|hAnsi|cs|eastAsia)="Times New Roman"/g, 'w:$1="Arial"');
    zip.file('word/document.xml', dXml);
  }
}

module.exports = { normalizarFontesZip };
