// Chama os scripts Python do projeto. No Windows o comando costuma ser "python"
// ou "py"; no Linux/Mac, "python3". THERMALGEN_PYTHON força um caminho.
const { execFile } = require('child_process');

const candidatos = [process.env.THERMALGEN_PYTHON, 'python', 'py', 'python3'].filter(Boolean);
let escolhido = null;

function executar(cmd, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }, (erro, stdout, stderr) => {
      if (!erro) return resolve(String(stdout || '').trim());
      const e = new Error(String(stderr || erro.message).trim().split('\n').slice(-1)[0] || erro.message);
      e.code = erro.code;
      e.detalhe = String(stderr || '');
      reject(e);
    });
  });
}

async function rodarPython(script, args = [], { timeout = 180000 } = {}) {
  const lista = escolhido ? [escolhido] : candidatos;
  for (const cmd of lista) {
    try {
      const saida = await executar(cmd, [script, ...args], timeout);
      escolhido = cmd;
      return saida;
    } catch (e) {
      // ENOENT: não existe. 9009: atalho da Microsoft Store que não é o Python.
      if (e.code === 'ENOENT' || e.code === 9009) continue;
      if (/No module named '?(lxml|win32com)/.test(e.detalhe)) {
        const faltou = /lxml/.test(e.detalhe) ? 'lxml' : 'pywin32';
        throw new Error(`Falta o componente "${faltou}" do Python. Rode o Instalar_Dependencias.bat de novo.`);
      }
      throw e;
    }
  }
  throw new Error('Não encontrei o Python neste computador. Rode o Instalar_Dependencias.bat.');
}

module.exports = { rodarPython };
