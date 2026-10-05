// Liga o backend e o frontend juntos com um único comando: npm run dev
const { spawn } = require('child_process');
const path = require('path');

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const filhos = [
  { nome: 'API ', cor: '\x1b[34m', pasta: 'backend' },
  { nome: 'TELA', cor: '\x1b[32m', pasta: 'frontend' },
].map(({ nome, cor, pasta }) => {
  const p = spawn(npm, ['run', 'dev'], {
    cwd: path.join(__dirname, pasta),
    shell: process.platform === 'win32',
  });
  const prefixo = (buf) =>
    buf.toString().split('\n').filter(Boolean).forEach((l) => console.log(`${cor}[${nome}]\x1b[0m ${l}`));
  p.stdout.on('data', prefixo);
  p.stderr.on('data', prefixo);
  p.on('exit', (c) => console.log(`[${nome}] encerrou (${c})`));
  return p;
});

const sair = () => { filhos.forEach((p) => p.kill()); process.exit(); };
process.on('SIGINT', sair);
process.on('SIGTERM', sair);
