// Configurações gerais do backend. Mexa aqui só se precisar.
const path = require('path');

const RAIZ = path.join(__dirname, '..');

module.exports = {
  PORTA: 3001,

  PASTA_UPLOADS: path.join(RAIZ, 'uploads'),
  PASTA_SAIDA: path.join(RAIZ, 'saida'),
  PASTA_DADOS: path.join(RAIZ, 'dados'), // Histórico
  PASTA_FRONT_BUILD: path.join(RAIZ, '..', 'frontend', 'dist'),

  // Templates Word do sistema
  TEMPLATES: {
    autoclave: path.join(RAIZ, 'templates', 'modelo_autoclave.docx'),
    peroxido: path.join(RAIZ, 'templates', 'modelo_peroxido.docx'),
    termodesinfectora: path.join(RAIZ, 'templates', 'modelo_lavadora.docx'),
    camara: path.join(RAIZ, 'templates', 'modelo_camara.docx'),
    ultrassonica: path.join(RAIZ, 'templates', 'modelo_ultrassonica.docx'),
    padrao: path.join(RAIZ, 'templates', 'modelo_autoclave.docx'), // Fallback
  },
  TEMPLATE: path.join(RAIZ, 'templates', 'modelo_autoclave.docx'),

  // Pacote único (.zip) por equipamento
  ZIP: {
    MAX_MB: 1024, // tamanho do .zip
    MAX_MB_ABERTO: 3072, // soma de tudo depois de aberto
    MAX_ARQUIVOS: 5000,
    MAX_MB_POR_ARQUIVO: 500,
  },

  // Limites de upload
  MAX_PDFS: 200,
  MAX_MB_POR_ARQUIVO: 50,
};
