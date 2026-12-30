// Abre o .zip do equipamento com segurança.
//
// - Nenhum nome de dentro do zip vira caminho no disco: cada arquivo é gravado
//   como "item-0001.pdf" e o nome original fica só no inventário.
// - Limites de quantidade e de tamanho depois de aberto (contra "zip bomba").
// - Nomes acentuados de zips feitos no Windows (CP850/CP1252) são recuperados.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const yauzl = require('yauzl');
const cfg = require('../config');

// Posições 0x80-0xFF da tabela CP850 (Windows em português, "Pasta compactada").
const CP850 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00AD±‗¾¶§÷¸°¨·¹³²■\u00A0';

const deCp850 = (buf) => Array.from(buf, (b) => (b < 128 ? String.fromCharCode(b) : CP850[b - 128])).join('');
const pontosPt = (t) => (t.match(/[áéíóúâêôãõçàÁÉÍÓÚÂÊÔÃÕÇÀºª°]/g) || []).length;

function decodificarNome(entry) {
  const bruto = entry.fileNameRaw || entry.fileName;
  if (typeof bruto === 'string') return bruto.normalize('NFC');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bruto).normalize('NFC');
  } catch {
    const extra = lerNomeUnicode(entry, bruto);
    if (extra) return extra.normalize('NFC');
    const a = deCp850(bruto);
    const b = new TextDecoder('windows-1252').decode(bruto);
    return (pontosPt(b) > pontosPt(a) ? b : a).normalize('NFC');
  }
}

// Campo extra 0x7075: alguns programas guardam o nome certo aqui.
function lerNomeUnicode(entry, bruto) {
  const campos = entry.extraFields || (entry.extraFieldRaw ? yauzl.parseExtraFields(entry.extraFieldRaw) : []);
  const campo = campos.find((c) => c.id === 0x7075 && c.data.length > 5 && c.data[0] === 1);
  if (!campo) return null;
  const zlib = require('zlib');
  if (typeof zlib.crc32 === 'function' && zlib.crc32(bruto) !== campo.data.readUInt32LE(1)) return null;
  return campo.data.subarray(5).toString('utf8');
}

const LIXO = [/(^|\/)__MACOSX\//i, /(^|\/)(thumbs\.db|\.ds_store|desktop\.ini)$/i, /(^|\/)~\$[^/]*$/, /(^|\/)\._[^/]*$/];
const PROIBIDOS = new Set(['.exe', '.bat', '.cmd', '.com', '.scr', '.msi', '.ps1', '.vbs', '.js', '.jse', '.wsf', '.hta', '.jar', '.lnk', '.url', '.reg', '.dll']);

const nomeInseguro = (n) => n.includes('\0') || n.startsWith('/') || /^[a-z]:/i.test(n) || n.split('/').includes('..');
const ehAtalho = (e) => (((e.externalFileAttributes >>> 16) & 0o170000) === 0o120000);

function erroAmigavel(e) {
  const m = String(e?.message || e);
  if (/End of central directory|invalid central|not a zip|multi-disk/i.test(m)) {
    return new Error('Este arquivo não é um .zip válido ou veio incompleto. Compacte a pasta de novo e reenvie.');
  }
  return e instanceof Error ? e : new Error(m);
}

async function abrirZip(caminhoZip, destino, { limites = cfg.ZIP, aoAvancar = () => {} } = {}) {
  fs.mkdirSync(destino, { recursive: true });
  const itens = [];
  const recusados = [];
  const MB = 1024 * 1024;
  let abertos = 0;
  let entradas = 0;
  let zip;

  try {
    zip = await yauzl.openPromise(caminhoZip, { decodeStrings: false });
    for await (const entry of zip.eachEntry()) {
      if (++entradas > limites.MAX_ARQUIVOS) {
        throw new Error(`O zip tem mais de ${limites.MAX_ARQUIVOS} itens. Envie só a pasta de um equipamento.`);
      }
      const nome = decodificarNome(entry).replace(/\\/g, '/');
      if (nome.endsWith('/')) continue;
      if (LIXO.some((r) => r.test(nome))) continue;

      const ext = path.posix.extname(nome).toLowerCase();
      const recusar = (motivo) => recusados.push({ nome, motivo });
      if (nomeInseguro(nome)) { recusar('Caminho inválido dentro do zip.'); continue; }
      if (ehAtalho(entry)) { recusar('É um atalho, não o arquivo.'); continue; }
      if (PROIBIDOS.has(ext)) { recusar('Tipo de arquivo não permitido.'); continue; }
      if (entry.isEncrypted()) { recusar('Protegido por senha. Compacte de novo sem senha.'); continue; }
      if (![0, 8].includes(entry.compressionMethod)) { recusar('Compactação não suportada. Compacte de novo pelo Windows ou 7-Zip no formato ZIP comum.'); continue; }
      if (entry.uncompressedSize === 0) { recusar('Arquivo vazio (0 KB).'); continue; }
      if (entry.uncompressedSize > limites.MAX_MB_POR_ARQUIVO * MB) { recusar(`Maior que ${limites.MAX_MB_POR_ARQUIVO} MB.`); continue; }

      const id = `item-${String(itens.length + 1).padStart(4, '0')}`;
      const caminho = path.join(destino, id + (/^\.[a-z0-9]{1,8}$/.test(ext) ? ext : ''));
      const hash = crypto.createHash('sha256');
      let tamanho = 0;
      const contador = new Transform({
        transform(bloco, _enc, cb) {
          tamanho += bloco.length;
          abertos += bloco.length;
          if (abertos > limites.MAX_MB_ABERTO * MB) {
            return cb(Object.assign(new Error(`O conteúdo do zip passa de ${limites.MAX_MB_ABERTO} MB depois de aberto.`), { fatal: true }));
          }
          hash.update(bloco);
          cb(null, bloco);
        },
      });
      try {
        await pipeline(await zip.openReadStreamPromise(entry), contador, fs.createWriteStream(caminho));
      } catch (e) {
        fs.rmSync(caminho, { force: true });
        if (e.fatal || e.code === 'ENOSPC') throw e;
        recusar('Arquivo corrompido dentro do zip.');
        continue;
      }
      itens.push({ id, nome: path.posix.basename(nome), pasta: path.posix.dirname(nome), ext, caminho, tamanho, hash: hash.digest('hex') });
      aoAvancar(itens.length, zip.entryCount);
    }
  } catch (e) {
    throw erroAmigavel(e);
  } finally {
    if (zip?.isOpen) zip.close();
  }
  if (!itens.length) throw new Error('O zip está vazio ou não tem nenhum arquivo aproveitável.');
  return { itens, recusados };
}

module.exports = { abrirZip, decodificarNome, deCp850 };
