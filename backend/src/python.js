// Chama os scripts Python do projeto. No Windows o comando costuma ser "python"
// ou "py"; no Linux/Mac, "python3". THERMALGEN_PYTHON força um caminho.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

// Instalações comuns do Windows, para quando o "python" do terminal é só o
// atalho da Microsoft Store. A versão mais nova vem primeiro.
function instaladosNoWindows() {
  if (process.platform !== 'win32') return [];
  const pastas = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Python'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Python'),
    process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:\\',
  ].filter(Boolean);
  const versao = (p) => Number((path.basename(path.dirname(p)).match(/3\.?(\d+)/) || [])[1] || 0);
  return pastas
    .flatMap((p) => {
      try { return fs.readdirSync(p).filter((n) => /^(Python3\d*|pythoncore-3)/i.test(n)).map((n) => path.join(p, n, 'python.exe')); } catch { return []; }
    })
    .filter((p) => fs.existsSync(p))
    .sort((a, b) => versao(b) - versao(a));
}

const candidatos = [process.env.THERMALGEN_PYTHON, 'python', 'py', 'python3', ...instaladosNoWindows()].filter(Boolean);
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
  const lista = escolhido ? [escolhido, ...candidatos.filter((c) => c !== escolhido)] : candidatos;
  let faltou = null;
  for (const cmd of lista) {
    try {
      const saida = await executar(cmd, [script, ...args], timeout);
      escolhido = cmd;
      return saida;
    } catch (e) {
      // ENOENT: não existe. 9009: atalho da Microsoft Store que não é o Python.
      if (e.code === 'ENOENT' || e.code === 9009) continue;
      if (/No module named '?(lxml|win32com)/.test(e.detalhe)) {
        // Outro Python deste computador pode ter o componente.
        faltou = faltou || (/lxml/.test(e.detalhe) ? 'lxml' : 'pywin32');
        continue;
      }
      throw e;
    }
  }
  if (faltou) throw new Error(`Falta o componente "${faltou}" do Python. Rode o Instalar_Dependencias.bat de novo.`);
  throw new Error('Não encontrei o Python neste computador. Rode o Instalar_Dependencias.bat.');
}

module.exports = { rodarPython };
