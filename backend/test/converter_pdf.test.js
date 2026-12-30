// O Word de verdade só existe no Windows; aqui um Word de mentira confere quando
// o app pode fechá-lo e quando tem que deixá-lo aberto.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rodarPython } = require('../src/python');

const FALSO = `
import json, os
CENA = os.environ['TG_CENA']
class Colecao(list):
    @property
    def Count(self): return len(self)
    def __call__(self, i): return self[i - 1]
class Doc:
    def __init__(self, word, nome): self.word, self.FullName, self.TablesOfContents = word, nome, Colecao()
    def SaveAs(self, nome, FileFormat=None):
        open(nome, 'w').write('novo')
        if FileFormat == 16: self.FullName = nome
        elif CENA != 'normal': self.word.chegou()
    def Close(self, salvar):
        if CENA == 'close_falha': raise RuntimeError('ocupado')
        self.word.docs.remove(self)
class Docs(Colecao):
    def Open(self, nome, ReadOnly=False):
        self.append(Doc(self.word, nome)); return self[-1]
class Word:
    def __init__(self):
        self.docs = Docs(); self.docs.word = self; self.ProtectedViewWindows = Colecao(); self.quit = False
    @property
    def Documents(self):
        if CENA == 'sem_resposta' and getattr(self, 'mudo', False): raise RuntimeError('ocupado')
        return self.docs
    def chegou(self):
        if CENA == 'documento': self.docs.append(Doc(self, 'C:/pessoa/outro.docx'))
        if CENA == 'protegido': self.ProtectedViewWindows.append(1)
        self.mudo = True
    def Quit(self): self.quit = True
W = Word()
def DispatchEx(nome): return W
import atexit
atexit.register(lambda: open(os.environ['TG_SAIDA'], 'w').write(json.dumps({'quit': W.quit, 'visivel': W.Visible, 'avisos': W.DisplayAlerts})))
`;

async function converter(cena) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-word-'));
  const antes = { ...process.env };
  try {
    fs.mkdirSync(path.join(tmp, 'win32com'));
    fs.writeFileSync(path.join(tmp, 'win32com', '__init__.py'), '');
    fs.writeFileSync(path.join(tmp, 'win32com', 'client.py'), FALSO);
    const docx = path.join(tmp, 'r.docx');
    const pdf = path.join(tmp, 'r.pdf');
    fs.writeFileSync(docx, 'antigo');
    Object.assign(process.env, { PYTHONPATH: tmp, TG_CENA: cena, TG_SAIDA: path.join(tmp, 'fim.json') });
    await rodarPython(path.join(__dirname, '../src/extratores/converter_pdf.py'), [docx, pdf]);
    return { ...JSON.parse(fs.readFileSync(path.join(tmp, 'fim.json'), 'utf8')), docx: fs.readFileSync(docx, 'utf8'), pdf: fs.existsSync(pdf) };
  } finally {
    for (const k of ['PYTHONPATH', 'TG_CENA', 'TG_SAIDA']) if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k];
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

for (const cena of ['normal', 'close_falha']) {
  test(`Word sem outro documento é fechado (${cena})`, async () => {
    assert.deepEqual(await converter(cena), { quit: true, visivel: false, avisos: 0, docx: 'novo', pdf: true });
  });
}
for (const cena of ['documento', 'protegido', 'sem_resposta']) {
  test(`Word com documento da pessoa fica aberto e visível (${cena})`, async () => {
    assert.deepEqual(await converter(cena), { quit: false, visivel: true, avisos: -1, docx: 'novo', pdf: true });
  });
}
