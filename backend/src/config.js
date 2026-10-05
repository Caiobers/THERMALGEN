// Configurações gerais do backend. Mexa aqui só se precisar.
const path = require('path');

const RAIZ = path.join(__dirname, '..');

module.exports = {
  PORTA: 3001,

  PASTA_UPLOADS: path.join(RAIZ, 'uploads'),
  PASTA_SAIDA: path.join(RAIZ, 'saida'),
  PASTA_FRONT_BUILD: path.join(RAIZ, '..', 'frontend', 'dist'),

  // Template Word padrão do sistema (com as tags {}).
  TEMPLATE: path.join(RAIZ, 'templates', 'modelo.docx'),

  // Limites de upload
  MAX_PDFS: 12,
  MAX_MB_POR_ARQUIVO: 50,
};
