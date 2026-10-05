const mammoth = require('mammoth');

async function lerAnexoA(caminho) {
  try {
    const result = await mammoth.extractRawText({ path: caminho });
    const text = result.value;
    
    const linhas = text.split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);
      
    let gravando = false;
    let textoExtraido = [];
    
    for (const linha of linhas) {
      if (linha.startsWith('1.1') || linha.startsWith('1.2')) {
        gravando = true;
        textoExtraido.push(linha);
        continue;
      }
      
      if (linha.startsWith('1.3')) {
        break; // Condição de Parada (Break)
      }
      
      if (gravando) {
        textoExtraido.push(linha);
      }
    }
    
    return textoExtraido.join('\n');
  } catch (error) {
    console.error(`Erro ao ler o Anexo A: ${error.message}`);
    throw error;
  }
}

module.exports = { lerAnexoA };
