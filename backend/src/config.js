// Configurações gerais do backend. Mexa aqui só se precisar.
const path = require('path');

const RAIZ = path.join(__dirname, '..');

module.exports = {
  PORTA: 3001,

  PASTA_UPLOADS: path.join(RAIZ, 'uploads'),
  PASTA_SAIDA: path.join(RAIZ, 'saida'),
  PASTA_FRONT_BUILD: path.join(RAIZ, '..', 'frontend', 'dist'),

  // Templates Word do sistema
  TEMPLATES: {
    autoclave: path.join(RAIZ, 'templates', 'modelo_autoclave.docx'),
    termodesinfectora: path.join(RAIZ, 'templates', 'modelo_lavadora.docx'),
    camara: path.join(RAIZ, 'templates', 'modelo_camara.docx'),
    ultrassonica: path.join(RAIZ, 'templates', 'modelo_ultrassonica.docx'),
    padrao: path.join(RAIZ, 'templates', 'modelo_autoclave.docx'), // Fallback
  },
  TEMPLATE: path.join(RAIZ, 'templates', 'modelo_autoclave.docx'),

  // Limites de upload
  MAX_PDFS: 60,
  MAX_MB_POR_ARQUIVO: 50,
};
